#!/usr/bin/env node
/**
 * Build and publish an OTA web bundle (.zip) for the J&P Accounts mobile app.
 *
 * Usage:
 *   npm run release:zip -- --version=1.2.3
 *   npm run release:ota -- --version=1.2.3 --notes="Fixes and improvements"
 *
 * Environment variables (optional, or read from .env / server/.env):
 *   VITE_API_BASE_URL      Backend /api base URL
 *   MOBILE_RELEASE_SECRET  Optional shared release secret (or pass --token=<jwt>)
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(APP_ROOT, 'dist');
const RELEASES_DIR = path.join(APP_ROOT, 'releases');

function parseArgs(argv) {
  const args = {};
  for (const arg of argv) {
    if (!arg.startsWith('--')) continue;
    const eqIndex = arg.indexOf('=');
    if (eqIndex === -1) {
      args[arg.slice(2)] = true;
    } else {
      args[arg.slice(2, eqIndex)] = arg.slice(eqIndex + 1);
    }
  }
  return args;
}

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = {};
  const content = fs.readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key) result[key] = val;
  }
  return result;
}

function addDirectoryToZip(zipFolder, dirPath) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      addDirectoryToZip(zipFolder.folder(entry.name), fullPath);
    } else if (entry.isFile()) {
      zipFolder.file(entry.name, fs.readFileSync(fullPath));
    }
  }
}

function readNativeVersionCode() {
  const gradlePath = path.join(APP_ROOT, 'android', 'app', 'build.gradle');
  if (!fs.existsSync(gradlePath)) return 1;
  const text = fs.readFileSync(gradlePath, 'utf8');
  const match = text.match(/versionCode\s+(\d+)/);
  return match ? Number.parseInt(match[1], 10) : 1;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const pkg = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'package.json'), 'utf8'));
  const version = String(args.version || pkg.version || '1.0.0').trim();
  const minNative = Number.parseInt(String(args['min-native'] || readNativeVersionCode()), 10) || 1;
  const versionCode = Number.parseInt(String(args['version-code'] || minNative), 10) || minNative;
  const platform = String(args.platform || 'all').trim();
  const mandatory = Boolean(args.mandatory);
  const notes = String(args.notes || '').trim();
  const zipOnly = Boolean(args['zip-only']);

  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`Invalid SemVer version "${version}". Expected format like 1.2.3`);
  }

  if (!args['skip-build']) {
    console.log(`Building production web bundle for v${version}...`);
    execSync('npm run build', { cwd: APP_ROOT, stdio: 'inherit' });
  }

  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    throw new Error('dist/index.html was not found. Build failed or dist/ is empty.');
  }

  fs.mkdirSync(RELEASES_DIR, { recursive: true });
  const zip = new JSZip();
  addDirectoryToZip(zip, DIST_DIR);

  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  const zipName = `jp-accounts-ota-v${version}.zip`;
  const zipPath = path.join(RELEASES_DIR, zipName);
  fs.writeFileSync(zipPath, zipBuffer);
  console.log(`Created OTA bundle: ${zipPath} (${(zipBuffer.length / (1024 * 1024)).toFixed(2)} MB)`);

  if (zipOnly) {
    console.log('Done (--zip-only). Upload this file via Admin -> Mobile App Updates or run without --zip-only.');
    return;
  }

  const appEnv = readEnvFile(path.join(APP_ROOT, '.env'));
  const serverEnv = readEnvFile(path.resolve(APP_ROOT, '..', 'server', '.env'));

  const apiBase = String(
    args.api || process.env.VITE_API_BASE_URL || appEnv.VITE_API_BASE_URL || 'http://localhost:3001/api'
  ).replace(/\/$/, '');

  const releaseSecret = String(
    args.secret || process.env.MOBILE_RELEASE_SECRET || serverEnv.MOBILE_RELEASE_SECRET || ''
  ).trim();
  const bearerToken = String(args.token || process.env.ADMIN_TOKEN || '').trim();

  if (!releaseSecret && !bearerToken) {
    console.log('\nSkipping upload: neither MOBILE_RELEASE_SECRET nor --token was provided.');
    console.log(`You can upload ${zipName} manually in Admin -> Mobile App Updates on the website,`);
    console.log('or set MOBILE_RELEASE_SECRET in server/.env and pass --secret=<secret> / env var.');
    return;
  }

  const form = new FormData();
  form.append('releaseType', 'OTA');
  form.append('platform', platform);
  form.append('versionName', version);
  form.append('versionCode', String(versionCode));
  form.append('minNativeVersionCode', String(minNative));
  form.append('mandatory', String(mandatory));
  form.append('releaseNotes', notes);
  form.append('file', new Blob([zipBuffer], { type: 'application/zip' }), zipName);

  const headers = {};
  if (releaseSecret) headers['x-release-token'] = releaseSecret;
  if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;

  console.log(`Publishing OTA v${version} to ${apiBase}/mobile-updates ...`);
  const resp = await fetch(`${apiBase}/mobile-updates`, {
    method: 'POST',
    headers,
    body: form,
  });

  const body = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(`Upload failed (HTTP ${resp.status}): ${body.error || resp.statusText}`);
  }

  console.log(`Published successfully! Release ID: ${body.release?.id}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
