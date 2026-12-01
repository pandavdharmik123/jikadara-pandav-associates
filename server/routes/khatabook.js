import { Router } from 'express';
import requireAuth from '../middleware/requireAuth.js';
import {
  KhatabookError,
  assignExpenseToKhatabook,
  createKhatabookPayment,
  createKhatabookUser,
  deleteKhatabookEntry,
  deleteKhatabookPayment,
  deleteKhatabookUser,
  getExpenseAssignment,
  getExpenseAssignmentsBatch,
  getKhatabookEntry,
  getKhatabookUser,
  listKhatabookUserEntries,
  listKhatabookUserPayments,
  listKhatabookUsers,
  updateKhatabookEntry,
  updateKhatabookPayment,
  updateKhatabookUser,
  updateKhatabookUserStatus,
} from '../services/khatabook.js';

const router = Router();

function hasKhatabookOrExpenseAccess(user, allowExpenseOnly = false) {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  const allowed = Array.isArray(user.allowedPages) ? user.allowedPages : [];
  if (allowed.length === 0) return true;
  if (allowed.includes('/app/khatabook')) return true;
  if (
    allowExpenseOnly &&
    (allowed.includes('/app/office-expenses') ||
      allowed.includes('/app/reports') ||
      allowed.includes('/app/tasks'))
  ) {
    return true;
  }
  return false;
}

function requireKhatabookAccess(allowExpenseOnly = false) {
  return (req, res, next) => {
    if (!hasKhatabookOrExpenseAccess(req.user, allowExpenseOnly)) {
      return res.status(403).json({ error: 'You do not have permission to access Khatabook' });
    }
    return next();
  };
}

function handleError(res, err, fallbackMessage) {
  if (err instanceof KhatabookError) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  console.error(`${fallbackMessage}:`, err);
  return res.status(500).json({ error: fallbackMessage });
}

// ─── Khatabook Users ──────────────────────────────────────────────────────────

router.get('/users', requireAuth, requireKhatabookAccess(true), async (req, res) => {
  try {
    const result = await listKhatabookUsers({
      ownerUserId: req.user.id,
      status: req.query.status,
      search: req.query.search,
      month: req.query.month,
      year: req.query.year,
    });
    res.json(result);
  } catch (err) {
    handleError(res, err, 'Failed to fetch Khatabook users');
  }
});

router.post('/users', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const user = await createKhatabookUser({
      ownerUserId: req.user.id,
      payload: req.body,
    });
    res.status(201).json({ user });
  } catch (err) {
    handleError(res, err, 'Failed to create Khatabook user');
  }
});

router.get('/users/:id', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const user = await getKhatabookUser({
      ownerUserId: req.user.id,
      id: req.params.id,
    });
    res.json({ user });
  } catch (err) {
    handleError(res, err, 'Failed to fetch Khatabook user');
  }
});

router.put('/users/:id', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const user = await updateKhatabookUser({
      ownerUserId: req.user.id,
      id: req.params.id,
      payload: req.body,
    });
    res.json({ user });
  } catch (err) {
    handleError(res, err, 'Failed to update Khatabook user');
  }
});

router.patch('/users/:id/status', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const user = await updateKhatabookUserStatus({
      ownerUserId: req.user.id,
      id: req.params.id,
      status: req.body?.status,
    });
    res.json({ user });
  } catch (err) {
    handleError(res, err, 'Failed to update Khatabook user status');
  }
});

router.delete('/users/:id', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const result = await deleteKhatabookUser({
      ownerUserId: req.user.id,
      id: req.params.id,
    });
    res.json(result);
  } catch (err) {
    handleError(res, err, 'Failed to delete Khatabook user');
  }
});

// ─── Khatabook Entries ────────────────────────────────────────────────────────

router.get('/users/:id/entries', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const result = await listKhatabookUserEntries({
      ownerUserId: req.user.id,
      khatabookUserId: req.params.id,
      search: req.query.search,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      month: req.query.month,
      year: req.query.year,
      sortBy: req.query.sortBy,
      sortOrder: req.query.sortOrder,
      page: req.query.page,
      pageSize: req.query.pageSize,
    });
    res.json(result);
  } catch (err) {
    handleError(res, err, 'Failed to fetch Khatabook user entries');
  }
});

router.get('/entries/:entryId', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const entry = await getKhatabookEntry({
      ownerUserId: req.user.id,
      entryId: req.params.entryId,
    });
    res.json({ entry });
  } catch (err) {
    handleError(res, err, 'Failed to fetch Khatabook entry');
  }
});

router.put('/entries/:entryId', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const entry = await updateKhatabookEntry({
      ownerUserId: req.user.id,
      entryId: req.params.entryId,
      payload: req.body,
    });
    res.json({ entry });
  } catch (err) {
    handleError(res, err, 'Failed to update Khatabook entry');
  }
});

router.delete('/entries/:entryId', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const result = await deleteKhatabookEntry({
      ownerUserId: req.user.id,
      entryId: req.params.entryId,
    });
    res.json(result);
  } catch (err) {
    handleError(res, err, 'Failed to delete Khatabook entry');
  }
});

// ─── Khatabook Payments (Paid / Pending Tracking) ─────────────────────────────

router.get('/users/:id/payments', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const result = await listKhatabookUserPayments({
      ownerUserId: req.user.id,
      khatabookUserId: req.params.id,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      month: req.query.month,
      year: req.query.year,
      page: req.query.page,
      pageSize: req.query.pageSize,
    });
    res.json(result);
  } catch (err) {
    handleError(res, err, 'Failed to fetch Khatabook payments');
  }
});

router.post('/users/:id/payments', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const payment = await createKhatabookPayment({
      ownerUserId: req.user.id,
      khatabookUserId: req.params.id,
      payload: req.body,
    });
    res.status(201).json({ payment });
  } catch (err) {
    handleError(res, err, 'Failed to record Khatabook payment');
  }
});

router.put('/payments/:paymentId', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const payment = await updateKhatabookPayment({
      ownerUserId: req.user.id,
      paymentId: req.params.paymentId,
      payload: req.body,
    });
    res.json({ payment });
  } catch (err) {
    handleError(res, err, 'Failed to update Khatabook payment');
  }
});

router.delete('/payments/:paymentId', requireAuth, requireKhatabookAccess(false), async (req, res) => {
  try {
    const result = await deleteKhatabookPayment({
      ownerUserId: req.user.id,
      paymentId: req.params.paymentId,
    });
    res.json(result);
  } catch (err) {
    handleError(res, err, 'Failed to delete Khatabook payment');
  }
});

// ─── Expense Assignment ───────────────────────────────────────────────────────

router.post('/assign-expense', requireAuth, requireKhatabookAccess(true), async (req, res) => {
  try {
    const entry = await assignExpenseToKhatabook({
      ownerUserId: req.user.id,
      sourceExpenseId: req.body?.sourceExpenseId,
      sourceExpenseType: req.body?.sourceExpenseType,
      khatabookUserId: req.body?.khatabookUserId,
      notes: req.body?.notes,
    });
    res.status(201).json({ entry });
  } catch (err) {
    handleError(res, err, 'Failed to assign expense to Khatabook');
  }
});

router.get('/expense/:expenseId/assignment', requireAuth, requireKhatabookAccess(true), async (req, res) => {
  try {
    const result = await getExpenseAssignment({
      ownerUserId: req.user.id,
      expenseId: req.params.expenseId,
    });
    res.json(result);
  } catch (err) {
    handleError(res, err, 'Failed to check expense assignment');
  }
});

router.post('/assignments-by-expenses', requireAuth, requireKhatabookAccess(true), async (req, res) => {
  try {
    const result = await getExpenseAssignmentsBatch({
      ownerUserId: req.user.id,
      expenseIds: req.body?.expenseIds,
    });
    res.json(result);
  } catch (err) {
    handleError(res, err, 'Failed to fetch expense assignments');
  }
});

export default router;
