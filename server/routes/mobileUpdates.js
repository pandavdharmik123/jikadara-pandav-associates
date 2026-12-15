import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import prisma from '../lib/prisma.js';
import requireAuth from '../middleware/requireAuth.js';
import requireRole from '../middleware/requireRole.js';
import {
  buildPublicBaseUrl,
  isValidSemver,
  normalizeSemver,
  pickRecommendedUpdate,
  resolveDownloadUrl,
} from '../lib/mobileUpdates.js';

const router = Router();

const MAX_RELEASE_BYTES = 100 * 1024 * 1024; // 100 MB (covers OTA zips and signed APKs)

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RELEASE_BYTES },
  fileFilter: (req, file, cb) => {
    const name = (file.originalname || '').toLowerCase();
    if (name.endsWith('.zip') || name.endsWith('.apk')) {
      cb(null, true);
      return;
    }
    cb(new Error('Only .zip (OTA bundle) or .apk (Android package) files are allowed.'));
  },
});

function timingSafeEqualString(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function requireAdminOrReleaseSecret(req, res, next) {
  const configuredSecret = (process.env.MOBILE_RELEASE_SECRET || '').trim();
  const providedSecret = req.get('x-release-token');

  if (configuredSecret && providedSecret && timingSafeEqualString(providedSecret, configuredSecret)) {
    req.releaseAuthMethod = 'secret';
    return next();
  }

  return requireAuth(req, res, () => requireRole('ADMIN')(req, res, next));
}

function normalizePlatform(value) {
  const normalized = String(value || 'android').trim().toLowerCase();
  if (['android', 'ios', 'all'].includes(normalized)) return normalized;
  return 'android';
}

function sanitizeFilename(name, fallback) {
  const cleaned = String(name || fallback || 'release.bin')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
  return cleaned || fallback;
}

function toSummary(release, baseUrl) {
  return {
    id: release.id,
    platform: release.platform,
    releaseType: release.releaseType,
    versionName: release.versionName,
    versionCode: release.versionCode,
    minNativeVersionCode: release.minNativeVersionCode,
    mandatory: release.mandatory,
    releaseNotes: release.releaseNotes,
    checksum: release.checksum,
    fileName: release.fileName,
    mimeType: release.mimeType,
    fileSize: release.fileSize,
    externalUrl: release.externalUrl,
    downloadUrl: resolveDownloadUrl(release, baseUrl),
    isActive: release.isActive,
    createdBy: release.createdBy ? { id: release.createdBy.id, name: release.createdBy.name, email: release.createdBy.email } : null,
    createdAt: release.createdAt,
    updatedAt: release.updatedAt,
  };
}

const SUMMARY_SELECT = {
  id: true,
  platform: true,
  releaseType: true,
  versionName: true,
  versionCode: true,
  minNativeVersionCode: true,
  mandatory: true,
  releaseNotes: true,
  checksum: true,
  fileName: true,
  mimeType: true,
  fileSize: true,
  externalUrl: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  createdBy: {
    select: { id: true, name: true, email: true },
  },
};

/**
 * GET /api/mobile-updates/latest
 * Public endpoint polled by the mobile app on startup / foreground / manual check.
 */
router.get('/latest', async (req, res) => {
  try {
    const platform = normalizePlatform(req.query.platform);
    const installedVersionCode = Number.parseInt(String(req.query.versionCode || '0'), 10) || 0;
    const currentBundleVersion = String(req.query.bundleVersion || req.query.versionName || '0.0.0').trim();

    const platformFilter = platform === 'all' ? ['all'] : [platform, 'all'];

    const [latestOta, latestApk] = await Promise.all([
      prisma.mobileAppRelease.findFirst({
        where: {
          isActive: true,
          releaseType: 'OTA',
          platform: { in: platformFilter },
        },
        select: SUMMARY_SELECT,
        orderBy: [{ createdAt: 'desc' }],
      }),
      platform === 'ios'
        ? Promise.resolve(null)
        : prisma.mobileAppRelease.findFirst({
            where: {
              isActive: true,
              releaseType: 'APK',
              platform: { in: platformFilter },
            },
            select: SUMMARY_SELECT,
            orderBy: [{ versionCode: 'desc' }, { createdAt: 'desc' }],
          }),
    ]);

    const baseUrl = buildPublicBaseUrl(req);
    const decision = pickRecommendedUpdate({
      installedVersionCode,
      currentBundleVersion,
      latestOta,
      latestApk,
      baseUrl,
    });

    res.json({
      platform,
      installedVersionCode,
      currentBundleVersion,
      ...decision,
    });
  } catch (err) {
    console.error('Check mobile updates error:', err);
    res.status(500).json({ error: 'Failed to check mobile updates' });
  }
});

/**
 * GET /api/mobile-updates/download/:id
 * Streams the stored OTA .zip or Android .apk directly from PostgreSQL (or redirects if externalUrl).
 */
router.get('/download/:id', async (req, res) => {
  try {
    const release = await prisma.mobileAppRelease.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        isActive: true,
        fileName: true,
        mimeType: true,
        fileSize: true,
        checksum: true,
        externalUrl: true,
        fileData: true,
      },
    });

    if (!release || !release.isActive) {
      return res.status(404).json({ error: 'Release not found or inactive' });
    }

    if (release.externalUrl && !release.fileData) {
      return res.redirect(302, release.externalUrl);
    }

    if (!release.fileData) {
      return res.status(404).json({ error: 'Release binary is missing' });
    }

    const buffer = Buffer.from(release.fileData);
    res.setHeader('Content-Type', release.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${release.fileName}"`);
    res.setHeader('Content-Length', String(buffer.length));
    if (release.checksum) {
      res.setHeader('X-Checksum-Sha256', release.checksum);
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(buffer);
  } catch (err) {
    console.error('Download mobile release error:', err);
    return res.status(500).json({ error: 'Failed to download release' });
  }
});

/**
 * GET /api/mobile-updates
 * Admin list of all mobile releases.
 */
router.get('/', requireAuth, requireRole('ADMIN'), async (req, res) => {
  try {
    const releases = await prisma.mobileAppRelease.findMany({
      select: SUMMARY_SELECT,
      orderBy: [{ createdAt: 'desc' }],
      take: 50,
    });
    const baseUrl = buildPublicBaseUrl(req);
    res.json({
      releases: releases.map((r) => toSummary(r, baseUrl)),
    });
  } catch (err) {
    console.error('List mobile updates error:', err);
    res.status(500).json({ error: 'Failed to list mobile releases' });
  }
});

/**
 * POST /api/mobile-updates
 * Upload a new OTA .zip bundle or signed Android .apk release (Admin JWT or MOBILE_RELEASE_SECRET).
 */
router.post(
  '/',
  requireAdminOrReleaseSecret,
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || 'Invalid upload' });
      }
      return next();
    });
  },
  async (req, res) => {
    try {
      const releaseType = String(req.body.releaseType || '').trim().toUpperCase();
      if (!['OTA', 'APK'].includes(releaseType)) {
        return res.status(400).json({ error: 'releaseType must be OTA or APK' });
      }

      const platform = releaseType === 'APK' ? 'android' : normalizePlatform(req.body.platform || 'all');
      const rawVersionName = String(req.body.versionName || '').trim();
      const versionName = normalizeSemver(rawVersionName);

      if (!versionName || !isValidSemver(rawVersionName)) {
        return res.status(400).json({ error: 'versionName must be valid SemVer (e.g. 1.2.3)' });
      }

      const versionCode = Number.parseInt(String(req.body.versionCode || '1'), 10);
      if (!Number.isFinite(versionCode) || versionCode < 1) {
        return res.status(400).json({ error: 'versionCode must be a positive integer' });
      }

      const minNativeVersionCode =
        Number.parseInt(String(req.body.minNativeVersionCode || '1'), 10) || 1;
      const mandatory = String(req.body.mandatory || 'false').toLowerCase() === 'true';
      const releaseNotes = String(req.body.releaseNotes || '').trim().slice(0, 2000);
      const externalUrl = String(req.body.externalUrl || '').trim() || null;

      if (!req.file && !externalUrl) {
        return res.status(400).json({ error: 'Either a release file (.zip / .apk) or externalUrl is required' });
      }

      if (externalUrl && !/^https:\/\//i.test(externalUrl)) {
        return res.status(400).json({ error: 'externalUrl must start with https://' });
      }

      let fileName = '';
      let mimeType = '';
      let fileSize = 0;
      let checksum = String(req.body.checksum || '').trim();
      let fileData = null;

      if (req.file) {
        const lowerName = (req.file.originalname || '').toLowerCase();
        if (releaseType === 'OTA' && !lowerName.endsWith('.zip')) {
          return res.status(400).json({ error: 'OTA releases must be a .zip bundle' });
        }
        if (releaseType === 'APK' && !lowerName.endsWith('.apk')) {
          return res.status(400).json({ error: 'APK releases must be a .apk file' });
        }

        const defaultExt = releaseType === 'OTA' ? 'zip' : 'apk';
        fileName = sanitizeFilename(req.file.originalname, `jp-accounts-${versionName}.${defaultExt}`);
        mimeType =
          releaseType === 'OTA'
            ? 'application/zip'
            : 'application/vnd.android.package-archive';
        fileSize = req.file.size;
        fileData = req.file.buffer;
        checksum = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
      } else {
        const defaultExt = releaseType === 'OTA' ? 'zip' : 'apk';
        fileName = sanitizeFilename(req.body.fileName, `jp-accounts-${versionName}.${defaultExt}`);
        mimeType =
          releaseType === 'OTA'
            ? 'application/zip'
            : 'application/vnd.android.package-archive';
        fileSize = Number.parseInt(String(req.body.fileSize || '0'), 10) || 0;
      }

      const created = await prisma.mobileAppRelease.create({
        data: {
          platform,
          releaseType,
          versionName,
          versionCode,
          minNativeVersionCode,
          mandatory,
          releaseNotes,
          checksum,
          fileName,
          mimeType,
          fileSize,
          fileData,
          externalUrl,
          isActive: true,
          createdById: req.user?.id || null,
        },
        select: SUMMARY_SELECT,
      });

      const baseUrl = buildPublicBaseUrl(req);
      return res.status(201).json({
        release: toSummary(created, baseUrl),
      });
    } catch (err) {
      console.error('Create mobile release error:', err);
      return res.status(500).json({ error: 'Failed to publish mobile release' });
    }
  }
);

/**
 * PATCH /api/mobile-updates/:id
 * Toggle active/mandatory flags or edit release notes.
 */
router.patch('/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
  try {
    const data = {};
    if (typeof req.body.isActive === 'boolean') data.isActive = req.body.isActive;
    if (typeof req.body.mandatory === 'boolean') data.mandatory = req.body.mandatory;
    if (typeof req.body.releaseNotes === 'string') {
      data.releaseNotes = req.body.releaseNotes.trim().slice(0, 2000);
    }

    const updated = await prisma.mobileAppRelease.update({
      where: { id: req.params.id },
      data,
      select: SUMMARY_SELECT,
    });
    const baseUrl = buildPublicBaseUrl(req);
    return res.json({ release: toSummary(updated, baseUrl) });
  } catch (err) {
    if (err?.code === 'P2025') {
      return res.status(404).json({ error: 'Release not found' });
    }
    console.error('Update mobile release error:', err);
    return res.status(500).json({ error: 'Failed to update mobile release' });
  }
});

/**
 * DELETE /api/mobile-updates/:id
 * Remove a release from PostgreSQL.
 */
router.delete('/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
  try {
    await prisma.mobileAppRelease.delete({
      where: { id: req.params.id },
    });
    return res.json({ success: true });
  } catch (err) {
    if (err?.code === 'P2025') {
      return res.status(404).json({ error: 'Release not found' });
    }
    console.error('Delete mobile release error:', err);
    return res.status(500).json({ error: 'Failed to delete mobile release' });
  }
});

export default router;
