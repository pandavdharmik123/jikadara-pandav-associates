import axios from 'axios';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { API_BASE_URL, APP_VERSION } from './config';

const ApkInstaller = registerPlugin('ApkInstaller');

const SEMVER_RE = /^v?(\d+\.\d+\.\d+)/;

function extractSemver(raw, fallback = APP_VERSION) {
  if (typeof raw !== 'string') return fallback;
  const match = raw.trim().match(SEMVER_RE);
  return match ? match[1] : fallback;
}

/**
 * Must be called immediately on native boot so @capgo/capacitor-updater marks
 * the current OTA bundle as healthy and does not roll back after appReadyTimeout.
 */
export async function notifyBundleReady() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CapacitorUpdater.notifyAppReady();
  } catch (err) {
    console.warn('CapacitorUpdater.notifyAppReady failed:', err);
  }
}

export async function getInstalledVersionInfo() {
  const isNative = Capacitor.isNativePlatform();
  const platform = Capacitor.getPlatform();

  if (!isNative) {
    return {
      isNative: false,
      platform: 'web',
      versionCode: 0,
      versionName: APP_VERSION,
      bundleVersion: APP_VERSION,
      bundleId: 'web',
    };
  }

  let versionCode = 0;
  let versionName = APP_VERSION;
  let bundleVersion = APP_VERSION;
  let bundleId = 'builtin';

  try {
    const info = await NativeApp.getInfo();
    versionCode = Number.parseInt(String(info.build || '0'), 10) || 0;
    versionName = extractSemver(info.version, APP_VERSION);
  } catch {
    // Keep APP_VERSION fallback
  }

  try {
    const current = await CapacitorUpdater.current();
    if (current?.bundle) {
      bundleId = current.bundle.id || 'builtin';
      if (bundleId !== 'builtin' && current.bundle.version) {
        bundleVersion = extractSemver(current.bundle.version, versionName);
      } else {
        bundleVersion = versionName;
      }
    }
  } catch {
    bundleVersion = versionName;
  }

  return {
    isNative,
    platform,
    versionCode,
    versionName,
    bundleVersion,
    bundleId,
  };
}

export async function checkForAppUpdate() {
  const current = await getInstalledVersionInfo();
  if (!current.isNative) {
    return { current, recommendedAction: 'NONE', ota: null, apk: null };
  }

  const { data } = await axios.get(`${API_BASE_URL}/mobile-updates/latest`, {
    params: {
      platform: current.platform,
      versionCode: current.versionCode,
      bundleVersion: current.bundleVersion,
    },
    timeout: 15000,
  });

  return {
    current,
    recommendedAction: data?.recommendedAction || 'NONE',
    ota: data?.ota || null,
    apk: data?.apk || null,
  };
}

export async function downloadOtaBundle(otaRelease, onProgress) {
  let listener = null;
  try {
    if (typeof onProgress === 'function') {
      listener = await CapacitorUpdater.addListener('download', (event) => {
        onProgress(Math.max(0, Math.min(100, Number(event?.percent || 0))));
      });
    }

    const bundle = await CapacitorUpdater.download({
      url: otaRelease.downloadUrl,
      version: otaRelease.versionName,
      ...(otaRelease.checksum ? { checksum: otaRelease.checksum } : {}),
    });

    onProgress?.(100);
    return bundle;
  } finally {
    if (listener) {
      await listener.remove().catch(() => {});
    }
  }
}

export async function applyOtaBundleNow(bundleId) {
  await CapacitorUpdater.set({ id: bundleId });
}

export async function queueOtaBundleNext(bundleId) {
  await CapacitorUpdater.next({ id: bundleId });
}

export async function canInstallApkPackages() {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') {
    return false;
  }
  try {
    const res = await ApkInstaller.canInstallPackages();
    return Boolean(res?.allowed);
  } catch {
    return false;
  }
}

export async function openApkInstallPermissionSettings() {
  await ApkInstaller.openInstallPermissionSettings();
}

export async function downloadAndInstallApk(apkRelease, onProgress) {
  let listener = null;
  try {
    if (typeof onProgress === 'function') {
      listener = await ApkInstaller.addListener('downloadProgress', (event) => {
        if (typeof event?.percent === 'number' && event.percent >= 0) {
          onProgress(Math.max(0, Math.min(100, event.percent)));
        }
      });
    }

    const result = await ApkInstaller.downloadAndInstall({
      url: apkRelease.downloadUrl,
      fileName: apkRelease.fileName || `jp-accounts-${apkRelease.versionName}.apk`,
      checksum: apkRelease.checksum || '',
    });

    onProgress?.(100);
    return result;
  } finally {
    if (listener) {
      await listener.remove().catch(() => {});
    }
  }
}
