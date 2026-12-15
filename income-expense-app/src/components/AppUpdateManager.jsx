import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Modal, Progress, Space, Tag, Typography, message } from 'antd';
import { Download, RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import {
  applyOtaBundleNow,
  canInstallApkPackages,
  checkForAppUpdate,
  downloadAndInstallApk,
  downloadOtaBundle,
  notifyBundleReady,
  openApkInstallPermissionSettings,
  queueOtaBundleNext,
} from '../lib/appUpdater';

const { Text, Paragraph } = Typography;

const CHECK_COOLDOWN_MS = 15 * 60 * 1000;
export const CHECK_APP_UPDATE_EVENT = 'jp:check-app-update';

function formatBytes(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num < 1024 * 1024) return `${Math.round(num / 1024)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export function triggerManualUpdateCheck() {
  window.dispatchEvent(new CustomEvent(CHECK_APP_UPDATE_EVENT));
}

export default function AppUpdateManager() {
  const isNative = Capacitor.isNativePlatform();
  const lastCheckAtRef = useRef(0);
  const busyRef = useRef(false);
  const downloadedOtaRef = useRef(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [updateKind, setUpdateKind] = useState(null); // 'OTA_READY' | 'OTA_DOWNLOADING' | 'APK_AVAILABLE' | 'APK_PERMISSION'
  const [release, setRelease] = useState(null);
  const [progress, setProgress] = useState(0);
  const [installing, setInstalling] = useState(false);
  const [errorText, setErrorText] = useState('');

  const runUpdateCheck = useCallback(async ({ manual = false } = {}) => {
    if (!isNative || busyRef.current) return;

    const now = Date.now();
    if (!manual && now - lastCheckAtRef.current < CHECK_COOLDOWN_MS) {
      return;
    }

    busyRef.current = true;
    lastCheckAtRef.current = now;

    try {
      const result = await checkForAppUpdate();

      if (result.recommendedAction === 'OTA' && result.ota) {
        const ota = result.ota;
        setRelease(ota);
        setErrorText('');

        // Reuse already downloaded bundle if same version
        if (downloadedOtaRef.current?.version === ota.versionName) {
          setUpdateKind('OTA_READY');
          setModalOpen(true);
          return;
        }

        if (ota.mandatory) {
          setUpdateKind('OTA_DOWNLOADING');
          setProgress(0);
          setModalOpen(true);
        }

        const bundle = await downloadOtaBundle(ota, (pct) => {
          setProgress(pct);
        });

        downloadedOtaRef.current = { version: ota.versionName, id: bundle.id };

        if (ota.mandatory) {
          await applyOtaBundleNow(bundle.id);
          return;
        }

        // Queue for next restart/background automatically, and offer instant restart.
        await queueOtaBundleNext(bundle.id).catch(() => {});
        setUpdateKind('OTA_READY');
        setProgress(100);
        setModalOpen(true);
        return;
      }

      if (result.recommendedAction === 'APK' && result.apk) {
        setRelease(result.apk);
        setErrorText('');
        setProgress(0);
        setUpdateKind('APK_AVAILABLE');
        setModalOpen(true);
        return;
      }

      if (manual) {
        message.success(`You are on the latest version (v${result.current.bundleVersion}).`);
      }
    } catch (err) {
      if (manual) {
        message.error(err?.response?.data?.error || err?.message || 'Unable to check for updates.');
      }
    } finally {
      busyRef.current = false;
    }
  }, [isNative]);

  useEffect(() => {
    if (!isNative) return undefined;

    // Must run immediately at startup before network calls to prevent rollback.
    notifyBundleReady();

    // Check shortly after first paint so startup stays snappy.
    const timer = setTimeout(() => {
      runUpdateCheck({ manual: false });
    }, 1500);

    let cancelled = false;
    let appListener = null;

    NativeApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        runUpdateCheck({ manual: false });
      }
    }).then((handle) => {
      if (cancelled) handle.remove();
      else appListener = handle;
    });

    const handleManualTrigger = () => {
      runUpdateCheck({ manual: true });
    };
    window.addEventListener(CHECK_APP_UPDATE_EVENT, handleManualTrigger);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      appListener?.remove();
      window.removeEventListener(CHECK_APP_UPDATE_EVENT, handleManualTrigger);
    };
  }, [isNative, runUpdateCheck]);

  if (!isNative || !release) return null;

  const handleApplyOtaNow = async () => {
    if (!downloadedOtaRef.current?.id) return;
    setInstalling(true);
    try {
      await applyOtaBundleNow(downloadedOtaRef.current.id);
    } catch (err) {
      setInstalling(false);
      setErrorText(err?.message || 'Could not apply update. Please restart the app.');
    }
  };

  const handleInstallApk = async () => {
    setErrorText('');
    setInstalling(true);
    try {
      const allowed = await canInstallApkPackages();
      if (!allowed) {
        setInstalling(false);
        setUpdateKind('APK_PERMISSION');
        return;
      }

      setProgress(0);
      await downloadAndInstallApk(release, (pct) => {
        setProgress(pct);
      });
      setInstalling(false);
      if (!release.mandatory) {
        setModalOpen(false);
      }
    } catch (err) {
      setInstalling(false);
      if (String(err?.code || err?.message || '').includes('PERMISSION_REQUIRED')) {
        setUpdateKind('APK_PERMISSION');
        return;
      }
      setErrorText(err?.message || 'Failed to download APK update.');
    }
  };

  const handleOpenSettings = async () => {
    try {
      await openApkInstallPermissionSettings();
      setUpdateKind('APK_AVAILABLE');
    } catch (err) {
      setErrorText(err?.message || 'Could not open Android install settings.');
    }
  };

  const isMandatory = Boolean(release.mandatory);
  const sizeLabel = formatBytes(release.fileSize);

  return (
    <Modal
      open={modalOpen}
      closable={!isMandatory && !installing}
      maskClosable={!isMandatory && !installing}
      onCancel={() => setModalOpen(false)}
      footer={null}
      centered
      width={360}
      title={
        <Space size={8}>
          {updateKind === 'APK_PERMISSION' ? (
            <ShieldAlert size={18} color="#d97706" />
          ) : (
            <Sparkles size={18} color="#6366f1" />
          )}
          <span>
            {updateKind === 'APK_PERMISSION'
              ? 'One-Time Permission Needed'
              : updateKind === 'OTA_READY'
                ? 'Update Ready'
                : 'App Update Available'}
          </span>
          <Tag color="indigo" style={{ marginLeft: 2 }}>
            v{release.versionName}
          </Tag>
        </Space>
      }
    >
      {updateKind === 'OTA_DOWNLOADING' && (
        <div>
          <Paragraph style={{ marginBottom: 10 }}>
            Downloading required update v{release.versionName}
            {sizeLabel ? ` (${sizeLabel})` : ''}...
          </Paragraph>
          <Progress percent={progress} status="active" strokeColor="#6366f1" />
          <Text type="secondary" style={{ fontSize: 12 }}>
            The app will restart automatically once finished.
          </Text>
        </div>
      )}

      {updateKind === 'OTA_READY' && (
        <div>
          <Paragraph style={{ marginBottom: 8 }}>
            Version <strong>v{release.versionName}</strong> has been downloaded and is ready to apply.
          </Paragraph>
          {release.releaseNotes ? (
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: '8px 12px',
                marginBottom: 12,
                fontSize: 12,
                whiteSpace: 'pre-wrap',
              }}
            >
              {release.releaseNotes}
            </div>
          ) : null}
          {errorText ? (
            <Text type="danger" style={{ display: 'block', marginBottom: 10, fontSize: 12 }}>
              {errorText}
            </Text>
          ) : null}
          <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
            {!isMandatory ? (
              <Button onClick={() => setModalOpen(false)} disabled={installing}>
                On Next Restart
              </Button>
            ) : null}
            <Button
              type="primary"
              icon={<RefreshCw size={15} />}
              loading={installing}
              onClick={handleApplyOtaNow}
            >
              Update Now
            </Button>
          </Space>
        </div>
      )}

      {updateKind === 'APK_AVAILABLE' && (
        <div>
          <Paragraph style={{ marginBottom: 8 }}>
            A new version <strong>v{release.versionName}</strong>
            {sizeLabel ? ` (${sizeLabel})` : ''} is available. Tap below to download and install
            directly inside the app.
          </Paragraph>
          {release.releaseNotes ? (
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: '8px 12px',
                marginBottom: 12,
                fontSize: 12,
                whiteSpace: 'pre-wrap',
              }}
            >
              {release.releaseNotes}
            </div>
          ) : null}
          {installing ? (
            <div style={{ marginBottom: 12 }}>
              <Progress percent={progress} status="active" strokeColor="#6366f1" />
              <Text type="secondary" style={{ fontSize: 12 }}>
                Downloading installer...
              </Text>
            </div>
          ) : null}
          {errorText ? (
            <Text type="danger" style={{ display: 'block', marginBottom: 10, fontSize: 12 }}>
              {errorText}
            </Text>
          ) : null}
          <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
            {!isMandatory ? (
              <Button onClick={() => setModalOpen(false)} disabled={installing}>
                Later
              </Button>
            ) : null}
            <Button
              type="primary"
              icon={<Download size={15} />}
              loading={installing}
              onClick={handleInstallApk}
            >
              Download &amp; Install
            </Button>
          </Space>
        </div>
      )}

      {updateKind === 'APK_PERMISSION' && (
        <div>
          <Paragraph style={{ marginBottom: 10 }}>
            To install updates directly inside <strong>J&amp;P Accounts</strong>, please enable{' '}
            <strong>Allow from this source</strong> on the next screen, then return here and tap{' '}
            <strong>Download &amp; Install</strong>.
          </Paragraph>
          <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
            {!isMandatory ? (
              <Button onClick={() => setModalOpen(false)}>Cancel</Button>
            ) : null}
            <Button type="primary" onClick={handleOpenSettings}>
              Open Settings
            </Button>
          </Space>
        </div>
      )}
    </Modal>
  );
}
