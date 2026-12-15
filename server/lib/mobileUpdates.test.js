import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSemver, isValidSemver, pickRecommendedUpdate } from './mobileUpdates.js';

test('compareSemver compares multi-digit versions accurately', () => {
  assert.equal(compareSemver('1.2.10', '1.2.2'), 1);
  assert.equal(compareSemver('v1.2.2', '1.2.2'), 0);
  assert.equal(compareSemver('1.2.0', '1.3.0'), -1);
  assert.equal(isValidSemver('1.2.3'), true);
  assert.equal(isValidSemver('1.2'), false);
});

test('pickRecommendedUpdate prefers compatible OTA when bundle is newer', () => {
  const result = pickRecommendedUpdate({
    installedVersionCode: 4,
    currentBundleVersion: '1.2.2',
    latestOta: {
      id: 'ota-1',
      platform: 'android',
      releaseType: 'OTA',
      versionName: '1.2.3',
      versionCode: 4,
      minNativeVersionCode: 4,
      mandatory: false,
      fileName: 'bundle-1.2.3.zip',
      fileSize: 1024,
      createdAt: '2026-12-14T10:00:00Z',
    },
    latestApk: {
      id: 'apk-1',
      platform: 'android',
      releaseType: 'APK',
      versionName: '1.2.2',
      versionCode: 4,
      minNativeVersionCode: 1,
      mandatory: false,
      fileName: 'jp-accounts-1.2.2.apk',
      fileSize: 5000,
      createdAt: '2026-12-10T10:00:00Z',
    },
    baseUrl: 'https://example.com',
  });

  assert.equal(result.recommendedAction, 'OTA');
  assert.equal(result.ota.versionName, '1.2.3');
  assert.equal(result.ota.downloadUrl, 'https://example.com/api/mobile-updates/download/ota-1');
  assert.equal(result.apk, null);
});

test('pickRecommendedUpdate falls back to APK when OTA requires newer native versionCode', () => {
  const result = pickRecommendedUpdate({
    installedVersionCode: 4,
    currentBundleVersion: '1.2.2',
    latestOta: {
      id: 'ota-2',
      platform: 'android',
      releaseType: 'OTA',
      versionName: '1.3.1',
      versionCode: 5,
      minNativeVersionCode: 5,
      mandatory: false,
      fileName: 'bundle-1.3.1.zip',
      fileSize: 1024,
      createdAt: '2026-12-15T10:00:00Z',
    },
    latestApk: {
      id: 'apk-2',
      platform: 'android',
      releaseType: 'APK',
      versionName: '1.3.0',
      versionCode: 5,
      minNativeVersionCode: 1,
      mandatory: false,
      fileName: 'jp-accounts-1.3.0.apk',
      fileSize: 5000,
      createdAt: '2026-12-14T10:00:00Z',
    },
    baseUrl: 'https://example.com',
  });

  assert.equal(result.recommendedAction, 'APK');
  assert.equal(result.apk.versionCode, 5);
  assert.equal(result.ota, null);
});
