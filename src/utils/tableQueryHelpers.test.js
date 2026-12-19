import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDetailUrl,
  buildNextSearchParams,
  computeClampedPage,
  getNavigationState,
  parseTableQueryState,
  resolveBackUrl,
  toAntdSortOrder,
} from './tableQueryHelpers.js';

test('parseTableQueryState reads page, limit, search, sort, and filters with safe defaults', () => {
  const state = parseTableQueryState('?page=3&limit=20&search=dharmik&status=ACTIVE&sortBy=name&sortOrder=asc', {
    defaultPageSize: 10,
    defaultFilters: { status: '', clientId: '' },
  });

  assert.equal(state.page, 3);
  assert.equal(state.pageSize, 20);
  assert.equal(state.search, 'dharmik');
  assert.equal(state.sortBy, 'name');
  assert.equal(state.sortOrder, 'asc');
  assert.deepEqual(state.filters, { status: 'ACTIVE', clientId: '' });
});

test('parseTableQueryState sanitizes invalid page and limit values back to defaults', () => {
  const state = parseTableQueryState('?page=-2&limit=abc&sortOrder=invalid', {
    defaultPage: 1,
    defaultPageSize: 15,
    defaultSortOrder: 'desc',
  });

  assert.equal(state.page, 1);
  assert.equal(state.pageSize, 15);
  assert.equal(state.sortOrder, 'desc');
  assert.equal(toAntdSortOrder(state.sortOrder), 'descend');
});

test('buildNextSearchParams preserves unrelated params and removes defaults cleanly', () => {
  const prev = new URLSearchParams('page=2&limit=20&search=raj&foo=bar');
  const next = buildNextSearchParams(
    prev,
    { page: 1, limit: 10, status: 'DONE' },
    { page: 1, limit: 10, status: '' }
  );

  assert.equal(next.get('page'), null);
  assert.equal(next.get('limit'), null);
  assert.equal(next.get('search'), 'raj');
  assert.equal(next.get('status'), 'DONE');
  assert.equal(next.get('foo'), 'bar');
});

test('computeClampedPage clamps out-of-range page when items shrink after deletion', () => {
  assert.equal(computeClampedPage(3, 10, 20), 2);
  assert.equal(computeClampedPage(3, 10, 0), 1);
  assert.equal(computeClampedPage(2, 10, 25), 2);
});

test('buildDetailUrl and resolveBackUrl preserve listing URL through refresh and cross-route nav', () => {
  const detailUrl = buildDetailUrl('/app/clients/123', '?page=2&limit=10&search=dharmik');
  assert.equal(detailUrl, '/app/clients/123?page=2&limit=10&search=dharmik');

  // After refresh (location.state is lost), resolveBackUrl uses location.search
  assert.equal(
    resolveBackUrl({ pathname: '/app/clients/123', search: '?page=2&limit=10&search=dharmik', state: null }, '/app/clients'),
    '/app/clients?page=2&limit=10&search=dharmik'
  );

  // Cross-route navigation (TaskList -> ClientDetail) restores TaskList URL from state
  const navState = getNavigationState({ pathname: '/app/tasks', search: '?page=3&status=ACTIVE' });
  assert.equal(
    resolveBackUrl({ pathname: '/app/clients/123', search: '', state: navState }, '/app/clients'),
    '/app/tasks?page=3&status=ACTIVE'
  );

  // Detail page with own table (KhatabookUserDetailPage) encodes parent search into `from`
  const kbDetailUrl = buildDetailUrl('/app/khatabook/u1', { pathname: '/app/khatabook', search: '?search=amit&reportType=YEARLY&year=2025' }, { preserveMode: 'fromParam' });
  assert.ok(kbDetailUrl.startsWith('/app/khatabook/u1?from='));
  const parsedKb = new URL(kbDetailUrl, 'http://localhost');
  assert.equal(
    resolveBackUrl({ pathname: parsedKb.pathname, search: `${parsedKb.search}&page=4&sortBy=amount`, state: null }, '/app/khatabook', { backParam: 'from' }),
    '/app/khatabook?search=amit&reportType=YEARLY&year=2025'
  );
});
