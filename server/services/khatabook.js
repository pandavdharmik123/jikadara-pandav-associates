import prisma from '../lib/prisma.js';
import { startOfDayIST, endOfDayIST } from '../lib/dateUtils.js';

export class KhatabookError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = 'KhatabookError';
    this.statusCode = statusCode;
  }
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(id, label = 'ID') {
  if (!id || typeof id !== 'string' || !UUID_REGEX.test(id.trim())) {
    throw new KhatabookError(`Invalid ${label}`, 400);
  }
  return id.trim();
}

function roundCurrency(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

function normalizeOptionalString(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function serializeEntry(entry) {
  return {
    ...entry,
    amount: roundCurrency(entry.amount),
  };
}

async function assertNoDuplicateUser({ ownerUserId, name, mobileNumber, excludeId = null }) {
  const existingUsers = await prisma.khatabookUser.findMany({
    where: {
      ownerUserId,
      isDeleted: false,
      name: { equals: name, mode: 'insensitive' },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, name: true, mobileNumber: true },
  });

  if (existingUsers.length === 0) return;

  const normMobile = normalizeOptionalString(mobileNumber);
  const duplicate = existingUsers.find((u) => {
    const existingMobile = normalizeOptionalString(u.mobileNumber);
    if (!normMobile && !existingMobile) return true;
    return normMobile && existingMobile && normMobile === existingMobile;
  });

  if (duplicate) {
    throw new KhatabookError(
      normMobile
        ? `A Khatabook user named "${name}" with mobile "${normMobile}" already exists.`
        : `A Khatabook user named "${name}" already exists.`,
      409
    );
  }
}

function buildPeriodDateRange({ startDate, endDate, month, year }) {
  if (startDate || endDate) {
    const range = {};
    if (startDate) range.gte = startOfDayIST(startDate);
    if (endDate) range.lte = endOfDayIST(endDate);
    return range;
  }
  if (year && month) {
    const y = Number(year);
    const m = Number(month);
    if (Number.isInteger(y) && Number.isInteger(m) && m >= 1 && m <= 12) {
      const mStart = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0) - 5.5 * 3600 * 1000);
      const mEnd = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999) - 5.5 * 3600 * 1000);
      return { gte: mStart, lte: mEnd };
    }
  }
  if (year) {
    const y = Number(year);
    if (Number.isInteger(y)) {
      const yStart = new Date(Date.UTC(y, 0, 1, 0, 0, 0) - 5.5 * 3600 * 1000);
      const yEnd = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999) - 5.5 * 3600 * 1000);
      return { gte: yStart, lte: yEnd };
    }
  }
  return null;
}

export async function listKhatabookUsers({ ownerUserId, status, search, month, year }) {
  const where = {
    ownerUserId,
    isDeleted: false,
  };

  if (status === 'ACTIVE' || status === 'INACTIVE') {
    where.status = status;
  }

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { mobileNumber: { contains: q, mode: 'insensitive' } },
      { address: { contains: q, mode: 'insensitive' } },
    ];
  }

  const entryWhere = { ownerUserId };
  const paymentWhere = { ownerUserId };
  const dateRange = buildPeriodDateRange({ month, year });
  if (dateRange) {
    entryWhere.expenseDate = dateRange;
    paymentWhere.paymentDate = dateRange;
  }

  const [
    users,
    groupedEntries,
    groupedPayments,
    prevGroupedEntries,
    prevGroupedPayments,
    allUsersCount,
    activeUsersCount,
  ] = await Promise.all([
    prisma.khatabookUser.findMany({
      where,
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    }),
    prisma.khatabookEntry.groupBy({
      by: ['khatabookUserId'],
      where: entryWhere,
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.khatabookPayment.groupBy({
      by: ['khatabookUserId'],
      where: paymentWhere,
      _count: { _all: true },
      _sum: { amount: true },
    }),
    dateRange?.gte
      ? prisma.khatabookEntry.groupBy({
          by: ['khatabookUserId'],
          where: { ownerUserId, expenseDate: { lt: dateRange.gte } },
          _sum: { amount: true },
        })
      : Promise.resolve([]),
    dateRange?.gte
      ? prisma.khatabookPayment.groupBy({
          by: ['khatabookUserId'],
          where: { ownerUserId, paymentDate: { lt: dateRange.gte } },
          _sum: { amount: true },
        })
      : Promise.resolve([]),
    prisma.khatabookUser.count({ where: { ownerUserId, isDeleted: false } }),
    prisma.khatabookUser.count({ where: { ownerUserId, isDeleted: false, status: 'ACTIVE' } }),
  ]);

  const statsMap = new Map();
  let totalAssignedExpenses = 0;
  let totalAssignedAmount = 0;

  for (const g of groupedEntries) {
    const count = g._count._all;
    const sum = roundCurrency(g._sum.amount);
    statsMap.set(g.khatabookUserId, { totalEntries: count, totalAmount: sum });
    totalAssignedExpenses += count;
    totalAssignedAmount = roundCurrency(totalAssignedAmount + sum);
  }

  const paymentStatsMap = new Map();
  let totalPaidAmount = 0;

  for (const g of groupedPayments) {
    const count = g._count._all;
    const sum = roundCurrency(g._sum.amount);
    paymentStatsMap.set(g.khatabookUserId, { totalPayments: count, totalPaid: sum });
    totalPaidAmount = roundCurrency(totalPaidAmount + sum);
  }

  const prevAssignedMap = new Map();
  for (const g of prevGroupedEntries) {
    prevAssignedMap.set(g.khatabookUserId, roundCurrency(g._sum.amount));
  }
  const prevPaidMap = new Map();
  for (const g of prevGroupedPayments) {
    prevPaidMap.set(g.khatabookUserId, roundCurrency(g._sum.amount));
  }

  let totalOpeningBalance = 0;
  const enrichedUsers = users.map((u) => {
    const stats = statsMap.get(u.id) || { totalEntries: 0, totalAmount: 0 };
    const pStats = paymentStatsMap.get(u.id) || { totalPayments: 0, totalPaid: 0 };
    const prevAssigned = prevAssignedMap.get(u.id) || 0;
    const prevPaid = prevPaidMap.get(u.id) || 0;
    const openingBalance = roundCurrency(prevAssigned - prevPaid);
    totalOpeningBalance = roundCurrency(totalOpeningBalance + openingBalance);

    return {
      ...u,
      openingBalance,
      totalEntries: stats.totalEntries,
      totalAmount: stats.totalAmount,
      totalPayments: pStats.totalPayments,
      totalPaid: pStats.totalPaid,
      pendingAmount: roundCurrency(openingBalance + stats.totalAmount - pStats.totalPaid),
    };
  });

  return {
    users: enrichedUsers,
    summary: {
      totalUsers: allUsersCount,
      activeUsers: activeUsersCount,
      totalOpeningBalance,
      totalAssignedExpenses,
      totalAssignedAmount,
      totalPaidAmount,
      totalPendingAmount: roundCurrency(
        totalOpeningBalance + totalAssignedAmount - totalPaidAmount
      ),
    },
  };
}

export async function createKhatabookUser({ ownerUserId, payload }) {
  const name = typeof payload?.name === 'string' ? payload.name.trim() : '';
  if (!name) {
    throw new KhatabookError('Full Name is required', 400);
  }

  const mobileNumber = normalizeOptionalString(payload?.mobileNumber);
  const address = normalizeOptionalString(payload?.address);
  const description = normalizeOptionalString(payload?.description);
  const status = payload?.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

  await assertNoDuplicateUser({ ownerUserId, name, mobileNumber });

  const user = await prisma.khatabookUser.create({
    data: {
      ownerUserId,
      name,
      mobileNumber,
      address,
      description,
      status,
    },
  });

  return {
    ...user,
    totalEntries: 0,
    totalAmount: 0,
    totalPayments: 0,
    totalPaid: 0,
    pendingAmount: 0,
  };
}

export async function getKhatabookUser({ ownerUserId, id, startDate, endDate, month, year }) {
  const userId = assertUuid(id, 'Khatabook user ID');
  const user = await prisma.khatabookUser.findFirst({
    where: { id: userId, ownerUserId, isDeleted: false },
  });

  if (!user) {
    throw new KhatabookError('Khatabook user not found', 404);
  }

  const dateRange = buildPeriodDateRange({ startDate, endDate, month, year });

  const [agg, payAgg, prevAgg, prevPayAgg] = await Promise.all([
    prisma.khatabookEntry.aggregate({
      where: {
        ownerUserId,
        khatabookUserId: userId,
        ...(dateRange ? { expenseDate: dateRange } : {}),
      },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.khatabookPayment.aggregate({
      where: {
        ownerUserId,
        khatabookUserId: userId,
        ...(dateRange ? { paymentDate: dateRange } : {}),
      },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    dateRange?.gte
      ? prisma.khatabookEntry.aggregate({
          where: { ownerUserId, khatabookUserId: userId, expenseDate: { lt: dateRange.gte } },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: 0 } }),
    dateRange?.gte
      ? prisma.khatabookPayment.aggregate({
          where: { ownerUserId, khatabookUserId: userId, paymentDate: { lt: dateRange.gte } },
          _sum: { amount: true },
        })
      : Promise.resolve({ _sum: { amount: 0 } }),
  ]);

  const openingBalance = roundCurrency(
    roundCurrency(prevAgg._sum.amount) - roundCurrency(prevPayAgg._sum.amount)
  );
  const totalAmount = roundCurrency(agg._sum.amount);
  const totalPaid = roundCurrency(payAgg._sum.amount);

  return {
    ...user,
    openingBalance,
    totalEntries: agg._count._all,
    totalAmount,
    totalPayments: payAgg._count._all,
    totalPaid,
    pendingAmount: roundCurrency(openingBalance + totalAmount - totalPaid),
  };
}

export async function updateKhatabookUser({ ownerUserId, id, payload }) {
  const userId = assertUuid(id, 'Khatabook user ID');
  const existing = await prisma.khatabookUser.findFirst({
    where: { id: userId, ownerUserId, isDeleted: false },
  });

  if (!existing) {
    throw new KhatabookError('Khatabook user not found', 404);
  }

  const name =
    payload?.name !== undefined
      ? String(payload.name || '').trim()
      : existing.name;

  if (!name) {
    throw new KhatabookError('Full Name is required', 400);
  }

  const mobileNumber =
    payload?.mobileNumber !== undefined
      ? normalizeOptionalString(payload.mobileNumber)
      : existing.mobileNumber;
  const address =
    payload?.address !== undefined
      ? normalizeOptionalString(payload.address)
      : existing.address;
  const description =
    payload?.description !== undefined
      ? normalizeOptionalString(payload.description)
      : existing.description;
  const status =
    payload?.status === 'ACTIVE' || payload?.status === 'INACTIVE'
      ? payload.status
      : existing.status;

  await assertNoDuplicateUser({ ownerUserId, name, mobileNumber, excludeId: userId });

  const updated = await prisma.khatabookUser.update({
    where: { id: userId },
    data: {
      name,
      mobileNumber,
      address,
      description,
      status,
    },
  });

  const agg = await prisma.khatabookEntry.aggregate({
    where: { ownerUserId, khatabookUserId: userId },
    _count: { _all: true },
    _sum: { amount: true },
  });

  return {
    ...updated,
    totalEntries: agg._count._all,
    totalAmount: roundCurrency(agg._sum.amount),
  };
}

export async function updateKhatabookUserStatus({ ownerUserId, id, status }) {
  const userId = assertUuid(id, 'Khatabook user ID');
  if (status !== 'ACTIVE' && status !== 'INACTIVE') {
    throw new KhatabookError('Status must be ACTIVE or INACTIVE', 400);
  }

  const existing = await prisma.khatabookUser.findFirst({
    where: { id: userId, ownerUserId, isDeleted: false },
  });

  if (!existing) {
    throw new KhatabookError('Khatabook user not found', 404);
  }

  return prisma.khatabookUser.update({
    where: { id: userId },
    data: { status },
  });
}

export async function deleteKhatabookUser({ ownerUserId, id }) {
  const userId = assertUuid(id, 'Khatabook user ID');
  const existing = await prisma.khatabookUser.findFirst({
    where: { id: userId, ownerUserId, isDeleted: false },
  });

  if (!existing) {
    throw new KhatabookError('Khatabook user not found', 404);
  }

  const [entriesCount, paymentsCount] = await Promise.all([
    prisma.khatabookEntry.count({
      where: { ownerUserId, khatabookUserId: userId },
    }),
    prisma.khatabookPayment.count({
      where: { ownerUserId, khatabookUserId: userId },
    }),
  ]);

  if (entriesCount > 0 || paymentsCount > 0) {
    throw new KhatabookError(
      `Cannot delete "${existing.name}" because existing Khatabook entries or payments are linked. Deactivate the user instead.`,
      409
    );
  }

  await prisma.khatabookUser.delete({ where: { id: userId } });
  return { success: true };
}

const VALID_PAYMENT_MODES = new Set(['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'OTHER']);

function serializePayment(payment) {
  return {
    ...payment,
    amount: roundCurrency(payment.amount),
  };
}

export async function listKhatabookUserPayments({
  ownerUserId,
  khatabookUserId,
  startDate,
  endDate,
  month,
  year,
  page = 1,
  pageSize = 50,
}) {
  const userId = assertUuid(khatabookUserId, 'Khatabook user ID');
  const user = await getKhatabookUser({
    ownerUserId,
    id: userId,
    startDate,
    endDate,
    month,
    year,
  });

  const where = {
    ownerUserId,
    khatabookUserId: userId,
  };

  const dateRange = buildPeriodDateRange({ startDate, endDate, month, year });
  if (dateRange) {
    where.paymentDate = dateRange;
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.min(500, Math.max(1, Number(pageSize) || 50));

  const [payments, totalCount, filteredAgg] = await Promise.all([
    prisma.khatabookPayment.findMany({
      where,
      orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
      skip: (safePage - 1) * safePageSize,
      take: safePageSize,
    }),
    prisma.khatabookPayment.count({ where }),
    prisma.khatabookPayment.aggregate({
      where,
      _sum: { amount: true },
    }),
  ]);

  return {
    user,
    payments: payments.map(serializePayment),
    pagination: {
      page: safePage,
      pageSize: safePageSize,
      total: totalCount,
    },
    filteredSummary: {
      totalPayments: totalCount,
      totalPaid: roundCurrency(filteredAgg._sum.amount),
    },
  };
}

export async function createKhatabookPayment({ ownerUserId, khatabookUserId, payload }) {
  const userId = assertUuid(khatabookUserId, 'Khatabook user ID');
  const kbUser = await prisma.khatabookUser.findFirst({
    where: { id: userId, ownerUserId, isDeleted: false },
  });
  if (!kbUser) {
    throw new KhatabookError('Khatabook user not found', 404);
  }

  const amount = roundCurrency(payload?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new KhatabookError('Payment amount must be greater than zero', 400);
  }

  const rawDate = payload?.paymentDate;
  if (!rawDate) {
    throw new KhatabookError('Payment date is required', 400);
  }
  const paymentDate = startOfDayIST(rawDate);
  const paymentMode = VALID_PAYMENT_MODES.has(payload?.paymentMode)
    ? payload.paymentMode
    : 'CASH';
  const reference = normalizeOptionalString(payload?.reference);

  const payment = await prisma.khatabookPayment.create({
    data: {
      ownerUserId,
      khatabookUserId: userId,
      amount,
      paymentDate,
      paymentMode,
      reference,
    },
  });

  return serializePayment(payment);
}

export async function updateKhatabookPayment({ ownerUserId, paymentId, payload }) {
  const id = assertUuid(paymentId, 'payment ID');
  const existing = await prisma.khatabookPayment.findFirst({
    where: { id, ownerUserId },
  });
  if (!existing) {
    throw new KhatabookError('Khatabook payment not found', 404);
  }

  const updateData = {};
  if (payload?.amount !== undefined) {
    const amount = roundCurrency(payload.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new KhatabookError('Payment amount must be greater than zero', 400);
    }
    updateData.amount = amount;
  }
  if (payload?.paymentDate !== undefined) {
    updateData.paymentDate = startOfDayIST(payload.paymentDate);
  }
  if (payload?.paymentMode !== undefined && VALID_PAYMENT_MODES.has(payload.paymentMode)) {
    updateData.paymentMode = payload.paymentMode;
  }
  if (payload?.reference !== undefined) {
    updateData.reference = normalizeOptionalString(payload.reference);
  }

  const updated = await prisma.khatabookPayment.update({
    where: { id },
    data: updateData,
  });

  return serializePayment(updated);
}

export async function deleteKhatabookPayment({ ownerUserId, paymentId }) {
  const id = assertUuid(paymentId, 'payment ID');
  const existing = await prisma.khatabookPayment.findFirst({
    where: { id, ownerUserId },
  });
  if (!existing) {
    throw new KhatabookError('Khatabook payment not found', 404);
  }

  await prisma.khatabookPayment.delete({ where: { id } });
  return { success: true };
}

export async function listKhatabookUserEntries({
  ownerUserId,
  khatabookUserId,
  search,
  startDate,
  endDate,
  month,
  year,
  sortBy = 'expenseDate',
  sortOrder = 'desc',
  page = 1,
  pageSize = 10,
}) {
  const userId = assertUuid(khatabookUserId, 'Khatabook user ID');
  const user = await getKhatabookUser({
    ownerUserId,
    id: userId,
    startDate,
    endDate,
    month,
    year,
  });

  const where = {
    ownerUserId,
    khatabookUserId: userId,
  };

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { description: { contains: q, mode: 'insensitive' } },
      { notes: { contains: q, mode: 'insensitive' } },
    ];
  }

  if (startDate || endDate) {
    where.expenseDate = {};
    if (startDate) where.expenseDate.gte = startOfDayIST(startDate);
    if (endDate) where.expenseDate.lte = endOfDayIST(endDate);
  } else if (year && month) {
    const y = Number(year);
    const m = Number(month);
    if (Number.isInteger(y) && Number.isInteger(m) && m >= 1 && m <= 12) {
      const mStart = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0) - 5.5 * 3600 * 1000);
      const mEnd = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999) - 5.5 * 3600 * 1000);
      where.expenseDate = { gte: mStart, lte: mEnd };
    }
  } else if (year) {
    const y = Number(year);
    if (Number.isInteger(y)) {
      const yStart = new Date(Date.UTC(y, 0, 1, 0, 0, 0) - 5.5 * 3600 * 1000);
      const yEnd = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999) - 5.5 * 3600 * 1000);
      where.expenseDate = { gte: yStart, lte: yEnd };
    }
  }

  const validSortField = sortBy === 'amount' ? 'amount' : 'expenseDate';
  const validSortOrder = sortOrder === 'asc' ? 'asc' : 'desc';
  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.min(500, Math.max(1, Number(pageSize) || 10));

  const [entries, totalCount, filteredAgg] = await Promise.all([
    prisma.khatabookEntry.findMany({
      where,
      orderBy: [{ [validSortField]: validSortOrder }, { createdAt: 'desc' }],
      skip: (safePage - 1) * safePageSize,
      take: safePageSize,
    }),
    prisma.khatabookEntry.count({ where }),
    prisma.khatabookEntry.aggregate({
      where,
      _sum: { amount: true },
    }),
  ]);

  const taskTxIds = entries
    .filter((e) => e.sourceExpenseType === 'TASK_TRANSACTION')
    .map((e) => e.sourceExpenseId);

  const taskDetailsMap = new Map();
  if (taskTxIds.length > 0) {
    const taskTxs = await prisma.taskTransaction.findMany({
      where: { id: { in: taskTxIds } },
      select: {
        id: true,
        taskId: true,
        documentType: true,
        clientName: true,
        referenceName: true,
        place: true,
        task: {
          select: {
            id: true,
            documentType: true,
            clientName: true,
            referenceName: true,
            place: true,
            client: { select: { name: true } },
          },
        },
      },
    });
    for (const tx of taskTxs) {
      taskDetailsMap.set(tx.id, {
        taskId: tx.task?.id || tx.taskId || null,
        taskTitle: tx.task?.documentType || tx.documentType || '',
        clientName: tx.task?.clientName || tx.task?.client?.name || tx.clientName || '',
        referenceName: tx.task?.referenceName || tx.referenceName || '',
        place: tx.task?.place || tx.place || '',
      });
    }
  }

  return {
    user,
    entries: entries.map((entry) => ({
      ...serializeEntry(entry),
      taskDetails: taskDetailsMap.get(entry.sourceExpenseId) || null,
    })),
    pagination: {
      page: safePage,
      pageSize: safePageSize,
      total: totalCount,
    },
    filteredSummary: {
      totalEntries: totalCount,
      totalAmount: roundCurrency(filteredAgg._sum.amount),
    },
  };
}

export async function getKhatabookEntry({ ownerUserId, entryId }) {
  const id = assertUuid(entryId, 'entry ID');
  const entry = await prisma.khatabookEntry.findFirst({
    where: { id, ownerUserId },
    include: {
      khatabookUser: {
        select: { id: true, name: true, mobileNumber: true, status: true },
      },
    },
  });

  if (!entry) {
    throw new KhatabookError('Khatabook entry not found', 404);
  }

  return serializeEntry(entry);
}

export async function updateKhatabookEntry({ ownerUserId, entryId, payload }) {
  const id = assertUuid(entryId, 'entry ID');
  const existing = await prisma.khatabookEntry.findFirst({
    where: { id, ownerUserId },
  });

  if (!existing) {
    throw new KhatabookError('Khatabook entry not found', 404);
  }

  const updateData = {
    lastEditedAt: new Date(),
    lastEditedBy: ownerUserId,
  };

  if (payload?.notes !== undefined) {
    updateData.notes = normalizeOptionalString(payload.notes);
  }

  if (payload?.description !== undefined) {
    const desc = String(payload.description || '').trim();
    if (!desc) {
      throw new KhatabookError('Description cannot be empty', 400);
    }
    updateData.description = desc;
  }

  // Controlled reassignment with audit tracking (never creates duplicate entry)
  if (payload?.khatabookUserId && payload.khatabookUserId !== existing.khatabookUserId) {
    const targetUserId = assertUuid(payload.khatabookUserId, 'target Khatabook user ID');
    const targetUser = await prisma.khatabookUser.findFirst({
      where: { id: targetUserId, ownerUserId, isDeleted: false },
    });
    if (!targetUser) {
      throw new KhatabookError('Target Khatabook user not found', 404);
    }
    if (targetUser.status !== 'ACTIVE') {
      throw new KhatabookError('Cannot reassign entry to an inactive Khatabook user', 400);
    }
    updateData.khatabookUserId = targetUserId;
    updateData.reassignedFromUserId = existing.khatabookUserId;
    updateData.reassignedAt = new Date();
  }

  const updated = await prisma.khatabookEntry.update({
    where: { id },
    data: updateData,
    include: {
      khatabookUser: {
        select: { id: true, name: true, mobileNumber: true, status: true },
      },
    },
  });

  return serializeEntry(updated);
}

export async function deleteKhatabookEntry({ ownerUserId, entryId }) {
  const id = assertUuid(entryId, 'entry ID');
  const existing = await prisma.khatabookEntry.findFirst({
    where: { id, ownerUserId },
  });

  if (!existing) {
    throw new KhatabookError('Khatabook entry not found', 404);
  }

  // Only deletes the KhatabookEntry; original expense remains completely untouched
  await prisma.khatabookEntry.delete({ where: { id } });
  return { success: true };
}

export async function getExpenseAssignment({ ownerUserId, expenseId }) {
  const id = assertUuid(expenseId, 'expense ID');
  const entry = await prisma.khatabookEntry.findFirst({
    where: { sourceExpenseId: id, ownerUserId },
    include: {
      khatabookUser: {
        select: { id: true, name: true, mobileNumber: true, status: true },
      },
    },
  });

  return {
    assigned: Boolean(entry),
    entry: entry ? serializeEntry(entry) : null,
  };
}

export async function getExpenseAssignmentsBatch({ ownerUserId, expenseIds }) {
  if (!Array.isArray(expenseIds) || expenseIds.length === 0) {
    return { assignments: {} };
  }

  const validIds = expenseIds
    .filter((id) => typeof id === 'string' && UUID_REGEX.test(id.trim()))
    .map((id) => id.trim());

  if (validIds.length === 0) {
    return { assignments: {} };
  }

  const entries = await prisma.khatabookEntry.findMany({
    where: {
      ownerUserId,
      sourceExpenseId: { in: validIds },
    },
    include: {
      khatabookUser: {
        select: { id: true, name: true, mobileNumber: true, status: true },
      },
    },
  });

  const assignments = {};
  for (const entry of entries) {
    assignments[entry.sourceExpenseId] = serializeEntry(entry);
  }

  return { assignments };
}

/**
 * Assign an existing expense (OfficeLedgerEntry or GeneralExpense) to an ACTIVE KhatabookUser.
 * Reads description, amount, and date strictly from the database (never trusts frontend values).
 * Runs inside a transaction and enforces one-time assignment via unique constraint on sourceExpenseId.
 */
export async function assignExpenseToKhatabook({
  ownerUserId,
  sourceExpenseId,
  sourceExpenseType,
  khatabookUserId,
  notes,
}) {
  const expenseId = assertUuid(sourceExpenseId, 'source expense ID');
  const targetUserId = assertUuid(khatabookUserId, 'Khatabook user ID');
  const cleanNotes = normalizeOptionalString(notes);

  try {
    const createdEntry = await prisma.$transaction(async (tx) => {
      // 1. Validate Khatabook user exists & is ACTIVE
      const kbUser = await tx.khatabookUser.findFirst({
        where: { id: targetUserId, ownerUserId, isDeleted: false },
      });
      if (!kbUser) {
        throw new KhatabookError('Selected Khatabook user not found', 404);
      }
      if (kbUser.status !== 'ACTIVE') {
        throw new KhatabookError('Cannot assign expense to an inactive Khatabook user', 400);
      }

      // 2. Check duplicate assignment
      const existingAssignment = await tx.khatabookEntry.findUnique({
        where: { sourceExpenseId: expenseId },
      });
      if (existingAssignment) {
        throw new KhatabookError(
          'This expense has already been assigned to a Khatabook user.',
          409
        );
      }

      // 3. Fetch original expense strictly from database (read-only)
      let resolvedType = sourceExpenseType;
      let description = '';
      let amount = null;
      let expenseDate = null;

      if (
        resolvedType !== 'GENERAL_EXPENSE' &&
        resolvedType !== 'TASK_TRANSACTION' &&
        resolvedType !== 'VERABILL_ENTRY'
      ) {
        const officeEntry = await tx.officeLedgerEntry.findFirst({
          where: { id: expenseId, userId: ownerUserId, isDeleted: false },
        });
        if (officeEntry) {
          if (officeEntry.entryType !== 'EXPENSE') {
            throw new KhatabookError('Only expense entries can be assigned to Khatabook', 400);
          }
          resolvedType = 'OFFICE_LEDGER';
          description = officeEntry.details || officeEntry.expenseType || 'Office Expense';
          amount = officeEntry.amount;
          expenseDate = officeEntry.entryDate;
        }
      }

      if (
        !expenseDate &&
        resolvedType !== 'OFFICE_LEDGER' &&
        resolvedType !== 'GENERAL_EXPENSE' &&
        resolvedType !== 'VERABILL_ENTRY'
      ) {
        const taskTx = await tx.taskTransaction.findFirst({
          where: { id: expenseId, userId: ownerUserId, isDeleted: false },
        });
        if (taskTx) {
          if (taskTx.type !== 'EXPENSE') {
            throw new KhatabookError('Only expense entries can be assigned to Khatabook', 400);
          }
          resolvedType = 'TASK_TRANSACTION';
          description = taskTx.description || 'Task Expense';
          amount = taskTx.amount;
          expenseDate = taskTx.date;
        }
      }

      if (
        !expenseDate &&
        resolvedType !== 'OFFICE_LEDGER' &&
        resolvedType !== 'TASK_TRANSACTION' &&
        resolvedType !== 'VERABILL_ENTRY'
      ) {
        const generalExpense = await tx.generalExpense.findFirst({
          where: { id: expenseId, userId: ownerUserId, isDeleted: false },
        });
        if (generalExpense) {
          resolvedType = 'GENERAL_EXPENSE';
          description = generalExpense.description || 'General Expense';
          amount = generalExpense.amount;
          expenseDate = generalExpense.date;
        }
      }

      if (
        !expenseDate &&
        resolvedType !== 'OFFICE_LEDGER' &&
        resolvedType !== 'TASK_TRANSACTION' &&
        resolvedType !== 'GENERAL_EXPENSE'
      ) {
        const verabillEntry = await tx.verabillEntry.findFirst({
          where: { id: expenseId, userId: ownerUserId, isDeleted: false },
          include: {
            fees: { select: { amount: true } },
            expenses: { select: { amount: true } },
          },
        });
        if (verabillEntry) {
          const totalFees = verabillEntry.fees.reduce((s, f) => s + Number(f.amount || 0), 0);
          const totalExpenses = verabillEntry.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
          const netProfit = Math.round((totalFees - totalExpenses) * 100) / 100;
          if (netProfit <= 0) {
            throw new KhatabookError(
              'Only Verabill entries with positive net profit can be assigned to Khatabook',
              400
            );
          }
          resolvedType = 'VERABILL_ENTRY';
          description = verabillEntry.workDescription
            ? `${verabillEntry.clientName} — ${verabillEntry.workDescription}`
            : `${verabillEntry.clientName} (${verabillEntry.workType || 'Verabill'})`;
          amount = netProfit;
          expenseDate = verabillEntry.startDate || verabillEntry.createdAt;
        }
      }

      if (!expenseDate || amount === null) {
        throw new KhatabookError('Original expense record not found', 404);
      }

      // 4. Create isolated KhatabookEntry (zero writes to any existing financial table)
      return tx.khatabookEntry.create({
        data: {
          ownerUserId,
          khatabookUserId: targetUserId,
          sourceExpenseId: expenseId,
          sourceExpenseType: resolvedType,
          description,
          amount,
          expenseDate,
          notes: cleanNotes,
        },
        include: {
          khatabookUser: {
            select: { id: true, name: true, mobileNumber: true, status: true },
          },
        },
      });
    });

    return serializeEntry(createdEntry);
  } catch (err) {
    if (err instanceof KhatabookError) throw err;
    // Handle concurrent duplicate assignment race condition at DB unique index level
    if (err?.code === 'P2002') {
      throw new KhatabookError(
        'This expense has already been assigned to a Khatabook user.',
        409
      );
    }
    throw err;
  }
}
