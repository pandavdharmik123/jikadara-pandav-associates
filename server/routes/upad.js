import { Router } from 'express';
import prisma from '../lib/prisma.js';
import requireAuth from '../middleware/requireAuth.js';
import { startOfDayIST, endOfDayIST } from '../lib/dateUtils.js';

const router = Router();

async function ensureUpadUser(ownerUserId, { upadUserId, userName }) {
  if (upadUserId) {
    const found = await prisma.upadUser.findFirst({
      where: { id: upadUserId, ownerUserId, isDeleted: false },
    });
    if (!found) {
      return { error: 'Selected Upad user not found', status: 404 };
    }
    return { upadUser: found };
  }

  const cleanName = String(userName || '').trim();
  if (!cleanName) {
    return { error: 'User name is required', status: 400 };
  }

  const existing = await prisma.upadUser.findFirst({
    where: {
      ownerUserId,
      name: { equals: cleanName, mode: 'insensitive' },
    },
  });

  if (existing) {
    if (existing.isDeleted) {
      const restored = await prisma.upadUser.update({
        where: { id: existing.id },
        data: { isDeleted: false, name: cleanName },
      });
      return { upadUser: restored };
    }
    return { upadUser: existing };
  }

  const created = await prisma.upadUser.create({
    data: { ownerUserId, name: cleanName },
  });
  return { upadUser: created };
}

// ─── Page-Local Upad Users (scoped to logged-in user) ──────────────────────

/**
 * GET /api/upad/users
 * List page-local Upad users for the logged-in user.
 * Safely backfills any distinct userName from existing Upad rows for this user.
 */
router.get('/users', requireAuth, async (req, res) => {
  try {
    const ownerUserId = req.user.id;

    // Non-destructive backfill from existing Upad entries owned by this user
    const distinctRows = await prisma.upad.findMany({
      where: { userId: ownerUserId, isDeleted: false },
      select: { userName: true },
      distinct: ['userName'],
    });
    const namesToSeed = distinctRows
      .map((r) => String(r.userName || '').trim())
      .filter(Boolean);

    if (namesToSeed.length > 0) {
      await prisma.upadUser.createMany({
        data: namesToSeed.map((name) => ({ ownerUserId, name })),
        skipDuplicates: true,
      });
    }

    const users = await prisma.upadUser.findMany({
      where: { ownerUserId, isDeleted: false },
      orderBy: { name: 'asc' },
    });

    res.json({ users });
  } catch (err) {
    console.error('Failed to fetch Upad users:', err);
    res.status(500).json({ error: 'Failed to fetch Upad users' });
  }
});

/**
 * POST /api/upad/users
 * Create (or restore) a page-local Upad user for the logged-in user
 */
router.post('/users', requireAuth, async (req, res) => {
  try {
    const ownerUserId = req.user.id;
    const cleanName = String(req.body?.name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'User name is required' });
    }

    const existing = await prisma.upadUser.findFirst({
      where: {
        ownerUserId,
        name: { equals: cleanName, mode: 'insensitive' },
      },
    });

    if (existing) {
      if (!existing.isDeleted) {
        return res.status(400).json({ error: 'User already exists in Upad list' });
      }
      const restored = await prisma.upadUser.update({
        where: { id: existing.id },
        data: { isDeleted: false, name: cleanName },
      });
      return res.status(201).json({ user: restored });
    }

    const user = await prisma.upadUser.create({
      data: { ownerUserId, name: cleanName },
    });

    res.status(201).json({ user });
  } catch (err) {
    console.error('Create Upad user error:', err);
    res.status(500).json({ error: 'Failed to create Upad user' });
  }
});

/**
 * PUT /api/upad/users/:userId
 * Rename a page-local Upad user (and keep linked Upad records' userName in sync)
 */
router.put('/users/:userId', requireAuth, async (req, res) => {
  try {
    const ownerUserId = req.user.id;
    const { userId } = req.params;
    const cleanName = String(req.body?.name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'User name is required' });
    }

    const existing = await prisma.upadUser.findFirst({
      where: { id: userId, ownerUserId, isDeleted: false },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Upad user not found' });
    }

    const duplicate = await prisma.upadUser.findFirst({
      where: {
        ownerUserId,
        id: { not: userId },
        name: { equals: cleanName, mode: 'insensitive' },
        isDeleted: false,
      },
    });
    if (duplicate) {
      return res.status(400).json({ error: 'Another user with this name already exists' });
    }

    const [updatedUser] = await prisma.$transaction([
      prisma.upadUser.update({
        where: { id: userId },
        data: { name: cleanName },
      }),
      prisma.upad.updateMany({
        where: {
          userId: ownerUserId,
          OR: [
            { upadUserId: userId },
            { upadUserId: null, userName: { equals: existing.name, mode: 'insensitive' } },
          ],
        },
        data: { userName: cleanName, upadUserId: userId },
      }),
    ]);

    res.json({ user: updatedUser });
  } catch (err) {
    console.error('Update Upad user error:', err);
    res.status(500).json({ error: 'Failed to update Upad user' });
  }
});

/**
 * DELETE /api/upad/users/:userId
 * Soft-delete a page-local Upad user (does not delete historical Upad entries)
 */
router.delete('/users/:userId', requireAuth, async (req, res) => {
  try {
    const ownerUserId = req.user.id;
    const { userId } = req.params;

    const existing = await prisma.upadUser.findFirst({
      where: { id: userId, ownerUserId, isDeleted: false },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Upad user not found' });
    }

    await prisma.upadUser.update({
      where: { id: userId },
      data: { isDeleted: true },
    });

    res.json({ message: 'Upad user removed' });
  } catch (err) {
    console.error('Delete Upad user error:', err);
    res.status(500).json({ error: 'Failed to delete Upad user' });
  }
});

// ─── Upad Entries (scoped to logged-in user) ───────────────────────────────

/**
 * GET /api/upad
 * Get all active Upad entries for the logged-in user with optional filters
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const { userName, startDate, endDate, fyStartDate, fyEndDate, search } = req.query;

    const whereClause = {
      userId: req.user.id,
      isDeleted: false,
    };

    if (userName && userName !== 'ALL') {
      whereClause.userName = { equals: userName.trim(), mode: 'insensitive' };
    }

    const effectiveStart = startDate || fyStartDate;
    const effectiveEnd = endDate || fyEndDate;

    if (effectiveStart || effectiveEnd) {
      whereClause.date = {};
      if (effectiveStart) whereClause.date.gte = startOfDayIST(effectiveStart);
      if (effectiveEnd) whereClause.date.lte = endOfDayIST(effectiveEnd);
    }

    if (search && search.trim()) {
      const searchTerm = search.trim();
      whereClause.OR = [
        { description: { contains: searchTerm, mode: 'insensitive' } },
        { userName: { contains: searchTerm, mode: 'insensitive' } },
      ];
    }

    const upads = await prisma.upad.findMany({
      where: whereClause,
      orderBy: [
        { date: 'desc' },
        { createdAt: 'desc' },
      ],
    });

    const totalAmount = upads.reduce((sum, item) => sum + Number(item.amount), 0);
    const uniqueUsers = new Set(
      upads
        .map((item) => item.userName?.trim().toLowerCase())
        .filter(Boolean)
    );

    res.json({
      upads,
      summary: {
        totalAmount,
        totalEntries: upads.length,
        totalUsers: uniqueUsers.size,
      },
    });
  } catch (err) {
    console.error('Failed to fetch Upads:', err);
    res.status(500).json({ error: 'Failed to fetch Upad records' });
  }
});

/**
 * GET /api/upad/:id
 * Get single active Upad record by ID (scoped to logged-in user)
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const upad = await prisma.upad.findFirst({
      where: { id: req.params.id, userId: req.user.id, isDeleted: false },
    });

    if (!upad) {
      return res.status(404).json({ error: 'Upad record not found' });
    }

    res.json({ upad });
  } catch (err) {
    console.error('Failed to fetch Upad record:', err);
    res.status(500).json({ error: 'Failed to fetch Upad record' });
  }
});

/**
 * POST /api/upad
 * Create a new Upad record linked to a page-local UpadUser
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const { date, upadUserId, userName, description, amount } = req.body;

    if (!date) {
      return res.status(400).json({ error: 'Date is required' });
    }

    const resolved = await ensureUpadUser(req.user.id, { upadUserId, userName });
    if (resolved.error) {
      return res.status(resolved.status).json({ error: resolved.error });
    }

    if (!description || !description.trim()) {
      return res.status(400).json({ error: 'Description is required' });
    }

    if (amount === undefined || amount === null || isNaN(amount) || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Valid amount greater than 0 is required' });
    }

    const newUpad = await prisma.upad.create({
      data: {
        date: startOfDayIST(date),
        userId: req.user.id,
        upadUserId: resolved.upadUser.id,
        userName: resolved.upadUser.name,
        description: description.trim(),
        amount: Number(amount),
      },
    });

    res.status(201).json({ upad: newUpad });
  } catch (err) {
    console.error('Create Upad error:', err);
    res.status(500).json({ error: err.message || 'Failed to create Upad record' });
  }
});

/**
 * PUT /api/upad/:id
 * Update an existing Upad record (scoped to logged-in user)
 */
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { date, upadUserId, userName, description, amount } = req.body;

    const existing = await prisma.upad.findFirst({
      where: { id, userId: req.user.id, isDeleted: false },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Upad record not found' });
    }

    const updateData = {};

    if (date) {
      updateData.date = startOfDayIST(date);
    }

    if (upadUserId !== undefined || userName !== undefined) {
      const resolved = await ensureUpadUser(req.user.id, { upadUserId, userName });
      if (resolved.error) {
        return res.status(resolved.status).json({ error: resolved.error });
      }
      updateData.upadUserId = resolved.upadUser.id;
      updateData.userName = resolved.upadUser.name;
    }

    if (description !== undefined) {
      if (!description.trim()) {
        return res.status(400).json({ error: 'Description cannot be empty' });
      }
      updateData.description = description.trim();
    }

    if (amount !== undefined) {
      if (isNaN(amount) || Number(amount) <= 0) {
        return res.status(400).json({ error: 'Valid amount greater than 0 is required' });
      }
      updateData.amount = Number(amount);
    }

    const updatedUpad = await prisma.upad.update({
      where: { id },
      data: updateData,
    });

    res.json({ upad: updatedUpad });
  } catch (err) {
    console.error('Update Upad error:', err);
    res.status(500).json({ error: err.message || 'Failed to update Upad record' });
  }
});

/**
 * DELETE /api/upad/:id
 * Soft delete an Upad record (scoped to logged-in user)
 */
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await prisma.upad.findFirst({
      where: { id, userId: req.user.id, isDeleted: false },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Upad record not found' });
    }

    await prisma.upad.update({
      where: { id },
      data: { isDeleted: true, deletedAt: new Date() },
    });

    res.json({ message: 'Upad record moved to Recycle Bin' });
  } catch (err) {
    console.error('Delete Upad error:', err);
    res.status(500).json({ error: 'Failed to delete Upad record' });
  }
});

export default router;
