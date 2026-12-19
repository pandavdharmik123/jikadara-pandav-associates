/**
 * Pure URL query parameter helpers for table pagination, search, filters, sorting,
 * and cross-route detail/back navigation.
 */

export const DEFAULT_PARAM_MAP = {
  page: 'page',
  pageSize: 'limit',
  search: 'search',
  sortBy: 'sortBy',
  sortOrder: 'sortOrder',
};

export function parsePositiveInt(rawValue, fallback, { min = 1, max = 500 } = {}) {
  if (rawValue === null || rawValue === undefined || rawValue === '') return fallback;
  const parsed = Number.parseInt(String(rawValue), 10);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  return Math.min(parsed, max);
}

export function normalizeSortOrder(order) {
  if (!order) return '';
  const lower = String(order).toLowerCase();
  if (lower === 'ascend' || lower === 'asc') return 'asc';
  if (lower === 'descend' || lower === 'desc') return 'desc';
  return '';
}

export function toAntdSortOrder(order) {
  const normalized = normalizeSortOrder(order);
  if (normalized === 'asc') return 'ascend';
  if (normalized === 'desc') return 'descend';
  return undefined;
}

/**
 * Parse table state (page, pageSize, search, sortBy, sortOrder, filters)
 * cleanly from a URLSearchParams instance, applying safe defaults.
 */
export function parseTableQueryState(searchParams, config = {}) {
  const {
    defaultPage = 1,
    defaultPageSize = 10,
    defaultSearch = '',
    defaultSortBy = '',
    defaultSortOrder = '',
    defaultFilters = {},
    paramMap = {},
  } = config;

  const keys = { ...DEFAULT_PARAM_MAP, ...paramMap };
  const params =
    searchParams instanceof URLSearchParams
      ? searchParams
      : new URLSearchParams(searchParams || '');

  const page = parsePositiveInt(params.get(keys.page), defaultPage, { min: 1, max: 100000 });
  const pageSize = parsePositiveInt(params.get(keys.pageSize), defaultPageSize, { min: 1, max: 500 });

  const rawSearch = params.get(keys.search);
  const search = rawSearch !== null ? rawSearch : defaultSearch;

  const rawSortBy = params.get(keys.sortBy);
  const sortBy = rawSortBy !== null && rawSortBy !== '' ? rawSortBy : defaultSortBy;

  const rawSortOrder = params.get(keys.sortOrder);
  const parsedSortOrder = normalizeSortOrder(rawSortOrder);
  const sortOrder = parsedSortOrder || normalizeSortOrder(defaultSortOrder);

  const filters = {};
  for (const [filterKey, defVal] of Object.entries(defaultFilters)) {
    const paramKey = keys[filterKey] || filterKey;
    const rawVal = params.get(paramKey);
    filters[filterKey] = rawVal !== null ? rawVal : defVal;
  }

  return {
    page,
    pageSize,
    limit: pageSize,
    search,
    sortBy,
    sortOrder,
    filters,
  };
}

/**
 * Return a cloned URLSearchParams with a map of { key: value } patches applied.
 * Passing null, undefined, '', or defaultValue removes the parameter unless keepDefault is true.
 */
export function buildNextSearchParams(prevParams, updates = {}, defaults = {}) {
  const next = new URLSearchParams(prevParams || '');

  for (const [key, value] of Object.entries(updates)) {
    const defVal = defaults[key];
    const shouldDelete =
      value === null ||
      value === undefined ||
      value === '' ||
      (defVal !== undefined && String(value) === String(defVal));

    if (shouldDelete) {
      next.delete(key);
    } else {
      next.set(key, String(value));
    }
  }

  return next;
}

/**
 * Compute valid max page for totalItems & pageSize.
 */
export function computeClampedPage(page, pageSize, totalItems) {
  const safeSize = Math.max(1, Number(pageSize) || 10);
  const safeTotal = Math.max(0, Number(totalItems) || 0);
  const maxPage = Math.max(1, Math.ceil(safeTotal / safeSize));
  return page > maxPage ? maxPage : Math.max(1, page);
}

/**
 * Build a detail route URL that preserves the current listing query string.
 *
 * preserveMode:
 * - 'merge' (default): keeps all listing query params on the detail URL
 *   e.g. /app/clients?page=2&limit=10 -> /app/clients/123?page=2&limit=10
 * - 'fromParam': encodes the full listing URL into `?from=...` for detail pages
 *   that have their own independent paginated table (e.g. /app/khatabook/:id).
 */
export function buildDetailUrl(
  targetPathname,
  listingLocationOrSearch = '',
  { preserveMode = 'merge', backParam = 'from', listingPathname = '', stripParams = [] } = {}
) {
  const rawSearch =
    typeof listingLocationOrSearch === 'string'
      ? listingLocationOrSearch
      : listingLocationOrSearch?.search || '';

  const resolvedPathname =
    listingPathname ||
    (typeof listingLocationOrSearch === 'object' ? listingLocationOrSearch?.pathname || '' : '');

  const cleaned = new URLSearchParams(rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch);
  for (const key of stripParams) {
    cleaned.delete(key);
  }
  const cleanSearchStr = cleaned.toString();

  if (preserveMode === 'fromParam') {
    if (!resolvedPathname && !cleanSearchStr) return targetPathname;
    const fromFullUrl = `${resolvedPathname}${cleanSearchStr ? `?${cleanSearchStr}` : ''}`;
    const detailParams = new URLSearchParams();
    detailParams.set(backParam, fromFullUrl);
    return `${targetPathname}?${detailParams.toString()}`;
  }

  return `${targetPathname}${cleanSearchStr ? `?${cleanSearchStr}` : ''}`;
}

/**
 * Build React Router location state capturing the full current URL.
 */
export function getNavigationState(location, extraState = {}) {
  if (!location) return extraState;
  return {
    from: `${location.pathname || ''}${location.search || ''}`,
    ...extraState,
  };
}

/**
 * Resolve where a detail page's Back button should navigate.
 *
 * Priority:
 * 1. Explicit `backParam` query parameter (e.g. ?from=/app/khatabook?...)
 * 2. React Router `location.state.from` (in-app navigation history)
 * 3. `fallbackBasePath` combined with current `location.search` (works after hard refresh / shared URL)
 */
export function resolveBackUrl(
  location,
  fallbackBasePath,
  { backParam = 'from', stripParams = ['from'] } = {}
) {
  const params = new URLSearchParams(location?.search || '');
  const explicitFrom = params.get(backParam);
  if (explicitFrom && explicitFrom.startsWith('/')) {
    return explicitFrom;
  }

  if (location?.state?.from && typeof location.state.from === 'string' && location.state.from.startsWith('/')) {
    return location.state.from;
  }

  for (const key of stripParams) {
    params.delete(key);
  }
  const restSearch = params.toString();
  return `${fallbackBasePath}${restSearch ? `?${restSearch}` : ''}`;
}
