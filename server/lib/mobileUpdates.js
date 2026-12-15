/**
 * Pure helpers for self-hosted mobile app updates (OTA bundles & APK installers).
 */

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;

export function normalizeSemver(version) {
  if (typeof version !== 'string') return '';
  const match = version.trim().match(SEMVER_RE);
  if (!match) return '';
  return `${Number(match[1])}.${Number(match[2])}.${Number(match[3])}`;
}

export function isValidSemver(version) {
  return Boolean(normalizeSemver(version));
}

/**
 * Returns 1 if a > b, -1 if a < b, 0 if equal (or unparseable fallback).
 */
export function compareSemver(a, b) {
  const normA = normalizeSemver(a);
  const normB = normalizeSemver(b);
  if (!normA && !normB) return 0;
  if (!normA) return -1;
  if (!normB) return 1;

  const partsA = normA.split('.').map(Number);
  const partsB = normB.split('.').map(Number);

  for (let i = 0; i < 3; i += 1) {
    if (partsA[i] > partsB[i]) return 1;
    if (partsA[i] < partsB[i]) return -1;
  }
  return 0;
}

export function buildPublicBaseUrl(req) {
  const explicit = (process.env.PUBLIC_SERVER_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;

  const forwardedProto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim();
  const proto = forwardedProto || req.protocol || 'https';
  const host = String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  if (!host) return '';
  return `${proto}://${host}`;
}

export function resolveDownloadUrl(release, baseUrl) {
  if (!release) return '';
  if (release.externalUrl) return release.externalUrl;
  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  return `${cleanBase}/api/mobile-updates/download/${release.id}`;
}

function serializeRelease(release, baseUrl) {
  if (!release) return null;
  return {
    id: release.id,
    platform: release.platform,
    releaseType: release.releaseType,
    versionName: release.versionName,
    versionCode: release.versionCode,
    minNativeVersionCode: release.minNativeVersionCode,
    mandatory: Boolean(release.mandatory),
    releaseNotes: release.releaseNotes || '',
    checksum: release.checksum || '',
    fileName: release.fileName,
    fileSize: release.fileSize,
    downloadUrl: resolveDownloadUrl(release, baseUrl),
    createdAt: release.createdAt,
  };
}

/**
 * Decide whether the device should install an OTA bundle, an APK installer, or nothing.
 */
export function pickRecommendedUpdate({
  installedVersionCode = 0,
  currentBundleVersion = '0.0.0',
  latestOta = null,
  latestApk = null,
  baseUrl = '',
}) {
  const nativeCode = Number(installedVersionCode) || 0;

  const apkAvailable = Boolean(
    latestApk &&
      Number(latestApk.versionCode) > nativeCode
  );

  const otaCompatible = Boolean(
    latestOta &&
      nativeCode >= (Number(latestOta.minNativeVersionCode) || 1)
  );

  const otaNewer = Boolean(
    otaCompatible &&
      compareSemver(latestOta.versionName, currentBundleVersion) > 0
  );

  let recommendedAction = 'NONE';

  if (apkAvailable) {
    const otaRequiresNewerNative = Boolean(
      latestOta &&
        nativeCode < (Number(latestOta.minNativeVersionCode) || 1)
    );
    const apkIsNewerThanOta = Boolean(
      !latestOta ||
        new Date(latestApk.createdAt).getTime() >= new Date(latestOta.createdAt).getTime()
    );

    if (latestApk.mandatory || otaRequiresNewerNative || !otaNewer || apkIsNewerThanOta) {
      recommendedAction = 'APK';
    } else {
      recommendedAction = 'OTA';
    }
  } else if (otaNewer) {
    recommendedAction = 'OTA';
  }

  return {
    recommendedAction,
    ota: otaNewer ? serializeRelease(latestOta, baseUrl) : null,
    apk: apkAvailable ? serializeRelease(latestApk, baseUrl) : null,
  };
}
