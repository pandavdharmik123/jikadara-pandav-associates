import 'dotenv/config';
import assert from 'node:assert/strict';
import prisma from '../lib/prisma.js';
import {
  KhatabookError,
  assignExpenseToKhatabook,
  createKhatabookPayment,
  createKhatabookUser,
  deleteKhatabookEntry,
  deleteKhatabookPayment,
  deleteKhatabookUser,
  getExpenseAssignment,
  getKhatabookUser,
  listKhatabookUserEntries,
  listKhatabookUserPayments,
  listKhatabookUsers,
  updateKhatabookEntry,
  updateKhatabookPayment,
  updateKhatabookUser,
  updateKhatabookUserStatus,
} from '../services/khatabook.js';

async function run() {
  const anyUser = await prisma.user.findFirst({ select: { id: true } });
  assert.ok(anyUser, 'Need at least one User in database to run integration test');
  const ownerUserId = anyUser.id;

  // Create two temporary OfficeLedgerEntry expense records for testing
  const exp1 = await prisma.officeLedgerEntry.create({
    data: {
      userId: ownerUserId,
      entryType: 'EXPENSE',
      entryDate: new Date(),
      expenseType: 'OFFICE',
      details: '__KHATABOOK_TEST_EXPENSE_1__',
      amount: 1250.5,
    },
  });
  const exp2 = await prisma.officeLedgerEntry.create({
    data: {
      userId: ownerUserId,
      entryType: 'EXPENSE',
      entryDate: new Date(),
      expenseType: 'OFFICE',
      details: '__KHATABOOK_TEST_EXPENSE_2__',
      amount: 500,
    },
  });

  const createdUserIds = [];
  const createdEntryIds = [];

  try {
    // 1. User Management Tests
    const u1 = await createKhatabookUser({
      ownerUserId,
      payload: {
        name: '__KB_TEST_USER_A__',
        mobileNumber: '9999900001',
        address: 'Surat',
        description: 'Test KB user',
        status: 'ACTIVE',
      },
    });
    createdUserIds.push(u1.id);
    assert.equal(u1.status, 'ACTIVE');

    // Duplicate check
    await assert.rejects(
      () =>
        createKhatabookUser({
          ownerUserId,
          payload: { name: '__KB_TEST_USER_A__', mobileNumber: '9999900001' },
        }),
      (err) => err instanceof KhatabookError && err.statusCode === 409
    );

    // Edit user
    const u1Updated = await updateKhatabookUser({
      ownerUserId,
      id: u1.id,
      payload: { address: 'Navsari' },
    });
    assert.equal(u1Updated.address, 'Navsari');

    // Deactivate & reactivate
    const u1Inactive = await updateKhatabookUserStatus({
      ownerUserId,
      id: u1.id,
      status: 'INACTIVE',
    });
    assert.equal(u1Inactive.status, 'INACTIVE');

    // Assign to inactive user must fail
    await assert.rejects(
      () =>
        assignExpenseToKhatabook({
          ownerUserId,
          sourceExpenseId: exp1.id,
          sourceExpenseType: 'OFFICE_LEDGER',
          khatabookUserId: u1.id,
        }),
      (err) => err instanceof KhatabookError && err.statusCode === 400
    );

    // Reactivate
    await updateKhatabookUserStatus({ ownerUserId, id: u1.id, status: 'ACTIVE' });

    // Nonexistent expense must fail
    await assert.rejects(
      () =>
        assignExpenseToKhatabook({
          ownerUserId,
          sourceExpenseId: '00000000-0000-0000-0000-000000000000',
          sourceExpenseType: 'OFFICE_LEDGER',
          khatabookUserId: u1.id,
        }),
      (err) => err instanceof KhatabookError && err.statusCode === 404
    );

    // Snapshot financial tables BEFORE assignment
    const beforeCounts = {
      users: await prisma.user.count(),
      officeLedger: await prisma.officeLedgerEntry.count(),
      generalExpense: await prisma.generalExpense.count(),
      transactions: await prisma.taskTransaction.count(),
      exp1Snapshot: await prisma.officeLedgerEntry.findUnique({ where: { id: exp1.id } }),
    };

    // 2. Assign exp1 to u1
    const entry1 = await assignExpenseToKhatabook({
      ownerUserId,
      sourceExpenseId: exp1.id,
      sourceExpenseType: 'OFFICE_LEDGER',
      khatabookUserId: u1.id,
      notes: 'Initial note',
    });
    createdEntryIds.push(entry1.id);
    assert.equal(entry1.description, '__KHATABOOK_TEST_EXPENSE_1__');
    assert.equal(entry1.amount, 1250.5);
    assert.equal(entry1.sourceExpenseId, exp1.id);

    // Duplicate assignment must fail
    await assert.rejects(
      () =>
        assignExpenseToKhatabook({
          ownerUserId,
          sourceExpenseId: exp1.id,
          sourceExpenseType: 'OFFICE_LEDGER',
          khatabookUserId: u1.id,
        }),
      (err) => err instanceof KhatabookError && err.statusCode === 409
    );

    // 3. Simultaneous concurrent assignment requests for exp2
    const concurrent = await Promise.allSettled([
      assignExpenseToKhatabook({
        ownerUserId,
        sourceExpenseId: exp2.id,
        sourceExpenseType: 'OFFICE_LEDGER',
        khatabookUserId: u1.id,
      }),
      assignExpenseToKhatabook({
        ownerUserId,
        sourceExpenseId: exp2.id,
        sourceExpenseType: 'OFFICE_LEDGER',
        khatabookUserId: u1.id,
      }),
    ]);
    const fulfilled = concurrent.filter((r) => r.status === 'fulfilled');
    const rejected = concurrent.filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1, 'Exactly 1 concurrent assignment must succeed');
    assert.equal(rejected.length, 1, 'Exactly 1 concurrent assignment must be rejected');
    assert.equal(rejected[0].reason.statusCode, 409);
    createdEntryIds.push(fulfilled[0].value.id);

    // 4. Data Isolation Check AFTER assignments
    const afterCounts = {
      users: await prisma.user.count(),
      officeLedger: await prisma.officeLedgerEntry.count(),
      generalExpense: await prisma.generalExpense.count(),
      transactions: await prisma.taskTransaction.count(),
      exp1Snapshot: await prisma.officeLedgerEntry.findUnique({ where: { id: exp1.id } }),
    };
    assert.deepEqual(afterCounts, beforeCounts, 'Existing financial tables must remain completely untouched');

    // 5. Delete user with entries must fail
    await assert.rejects(
      () => deleteKhatabookUser({ ownerUserId, id: u1.id }),
      (err) => err instanceof KhatabookError && err.statusCode === 409
    );

    // 6. Edit entry notes & check assignment lookup
    const updatedEntry = await updateKhatabookEntry({
      ownerUserId,
      entryId: entry1.id,
      payload: { notes: 'Updated note' },
    });
    assert.equal(updatedEntry.notes, 'Updated note');

    const checkAssign = await getExpenseAssignment({ ownerUserId, expenseId: exp1.id });
    assert.equal(checkAssign.assigned, true);

    const listRes = await listKhatabookUserEntries({ ownerUserId, khatabookUserId: u1.id });
    assert.equal(listRes.filteredSummary.totalEntries, 2);
    assert.equal(listRes.filteredSummary.totalAmount, 1750.5);

    const usersSummary = await listKhatabookUsers({ ownerUserId });
    assert.ok(usersSummary.summary.totalUsers >= 1);

    // 7. Payment (Paid / Pending) Tests
    const payment1 = await createKhatabookPayment({
      ownerUserId,
      khatabookUserId: u1.id,
      payload: {
        amount: 1000,
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMode: 'UPI',
        reference: 'UTR123',
      },
    });
    assert.equal(payment1.amount, 1000);

    const userAfterPay = await getKhatabookUser({ ownerUserId, id: u1.id });
    assert.equal(userAfterPay.totalAmount, 1750.5);
    assert.equal(userAfterPay.totalPaid, 1000);
    assert.equal(userAfterPay.pendingAmount, 750.5);

    const updatedPayment = await updateKhatabookPayment({
      ownerUserId,
      paymentId: payment1.id,
      payload: { amount: 1200 },
    });
    assert.equal(updatedPayment.amount, 1200);

    const payList = await listKhatabookUserPayments({ ownerUserId, khatabookUserId: u1.id });
    assert.equal(payList.filteredSummary.totalPaid, 1200);
    assert.equal(payList.user.pendingAmount, 550.5);

    await deleteKhatabookPayment({ ownerUserId, paymentId: payment1.id });

    console.log('✅ All Khatabook user, assignment, payment, concurrency, and data-isolation tests passed!');
  } finally {
    // Clean up test data
    for (const eid of createdEntryIds) {
      await deleteKhatabookEntry({ ownerUserId, entryId: eid }).catch(() => {});
    }
    for (const uid of createdUserIds) {
      await deleteKhatabookUser({ ownerUserId, id: uid }).catch(() => {});
    }
    await prisma.officeLedgerEntry.deleteMany({
      where: { id: { in: [exp1.id, exp2.id] } },
    });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('❌ Khatabook test failed:', err);
  process.exit(1);
});
