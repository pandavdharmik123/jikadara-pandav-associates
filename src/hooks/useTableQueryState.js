import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import useDebounce from './useDebounce';
import {
  DEFAULT_PARAM_MAP,
  buildNextSearchParams,
  computeClampedPage,
  normalizeSortOrder,
  parseTableQueryState,
  toAntdSortOrder,
} from '../utils/tableQueryHelpers';

/**
 * Centralized URL query state hook for listing pages & tables.
 * Preserves pagination (page, limit), search, filters, and sorting across
 * navigation, detail/edit trips, browser Back/Forward, and hard reloads.
 */
export default function useTableQueryState(config = {}) {
  const {
    defaultPage = 1,
    defaultPageSize = 10,
    defaultSearch = '',
    defaultSortBy = '',
    defaultSortOrder = '',
    defaultFilters = {},
    paramMap = {},
    resetPageOnFilterChange = true,
  } = config;

  const [searchParams, setSearchParams] = useSearchParams();

  // Keep latest config in a ref updated via effect so callbacks stay stable
  const configRef = useRef({
    defaultPage,
    defaultPageSize,
    defaultSearch,
    defaultSortBy,
    defaultSortOrder,
    defaultFilters,
    paramMap,
    resetPageOnFilterChange,
  });

  useEffect(() => {
    configRef.current = {
      defaultPage,
      defaultPageSize,
      defaultSearch,
      defaultSortBy,
      defaultSortOrder,
      defaultFilters,
      paramMap,
      resetPageOnFilterChange,
    };
  });

  const paramMapSig = JSON.stringify(paramMap);
  const keys = useMemo(
    () => ({ ...DEFAULT_PARAM_MAP, ...JSON.parse(paramMapSig) }),
    [paramMapSig]
  );

  const filterKeysSig = JSON.stringify(defaultFilters);

  const parsed = useMemo(
    () =>
      parseTableQueryState(searchParams, {
        defaultPage,
        defaultPageSize,
        defaultSearch,
        defaultSortBy,
        defaultSortOrder,
        defaultFilters: JSON.parse(filterKeysSig),
        paramMap: keys,
      }),
    [searchParams, defaultPage, defaultPageSize, defaultSearch, defaultSortBy, defaultSortOrder, filterKeysSig, keys]
  );

  const commitParams = useCallback(
    (updaterFn, { replace = false } = {}) => {
      setSearchParams(
        (prev) => {
          const next = updaterFn(prev);
          if (next.toString() === prev.toString()) {
            return prev;
          }
          return next;
        },
        { replace }
      );
    },
    [setSearchParams]
  );

  const setPage = useCallback(
    (nextPage, { replace = false } = {}) => {
      const { defaultPage: defP } = configRef.current;
      const safePage = Math.max(1, Number.parseInt(nextPage, 10) || defP);
      commitParams(
        (prev) =>
          buildNextSearchParams(
            prev,
            { [keys.page]: safePage },
            { [keys.page]: defP }
          ),
        { replace }
      );
    },
    [commitParams, keys.page]
  );

  const setPageSize = useCallback(
    (nextSize, { resetPage = true, replace = false } = {}) => {
      const { defaultPage: defP, defaultPageSize: defPS } = configRef.current;
      const safeSize = Math.max(1, Math.min(500, Number.parseInt(nextSize, 10) || defPS));
      commitParams((prev) => {
        const updates = { [keys.pageSize]: safeSize };
        const defaults = { [keys.pageSize]: defPS };
        if (resetPage) {
          updates[keys.page] = defP;
          defaults[keys.page] = defP;
        }
        return buildNextSearchParams(prev, updates, defaults);
      }, { replace });
    },
    [commitParams, keys.page, keys.pageSize]
  );

  const setPagination = useCallback(
    (nextPage, nextSize, { replace = false } = {}) => {
      const { defaultPage: defP, defaultPageSize: defPS } = configRef.current;
      const safeSize = Math.max(1, Math.min(500, Number.parseInt(nextSize, 10) || defPS));
      const currentSize = parseTableQueryState(
        new URLSearchParams(window.location.search),
        { defaultPageSize: defPS, paramMap: keys }
      ).pageSize;
      const sizeChanged = safeSize !== currentSize;
      const safePage = sizeChanged ? 1 : Math.max(1, Number.parseInt(nextPage, 10) || defP);

      commitParams(
        (prev) =>
          buildNextSearchParams(
            prev,
            {
              [keys.page]: safePage,
              [keys.pageSize]: safeSize,
            },
            {
              [keys.page]: defP,
              [keys.pageSize]: defPS,
            }
          ),
        { replace }
      );
    },
    [commitParams, keys]
  );

  const setSearch = useCallback(
    (nextSearch, { replace = true, resetPage } = {}) => {
      const {
        defaultPage: defP,
        defaultSearch: defS,
        resetPageOnFilterChange: defaultReset,
      } = configRef.current;
      const shouldReset = resetPage !== undefined ? resetPage : defaultReset;
      const val = nextSearch ?? '';

      commitParams((prev) => {
        const currentVal = prev.get(keys.search) ?? defS;
        if (String(val) === String(currentVal)) return prev;
        const updates = { [keys.search]: val };
        const defaults = { [keys.search]: defS };
        if (shouldReset) {
          updates[keys.page] = defP;
          defaults[keys.page] = defP;
        }
        return buildNextSearchParams(prev, updates, defaults);
      }, { replace });
    },
    [commitParams, keys.page, keys.search]
  );

  const setFilter = useCallback(
    (filterKey, nextValue, { replace = false, resetPage } = {}) => {
      const {
        defaultPage: defP,
        defaultFilters: defFilters,
        resetPageOnFilterChange: defaultReset,
      } = configRef.current;
      const shouldReset = resetPage !== undefined ? resetPage : defaultReset;
      const paramKey = keys[filterKey] || filterKey;
      const defVal = defFilters[filterKey];

      commitParams((prev) => {
        const currentVal = prev.get(paramKey) ?? defVal ?? '';
        const normalizedNext = nextValue ?? '';
        if (String(normalizedNext) === String(currentVal)) return prev;

        const updates = { [paramKey]: normalizedNext };
        const defaults = { [paramKey]: defVal };
        if (shouldReset) {
          updates[keys.page] = defP;
          defaults[keys.page] = defP;
        }
        return buildNextSearchParams(prev, updates, defaults);
      }, { replace });
    },
    [commitParams, keys]
  );

  const setFilters = useCallback(
    (patchOrUpdater, { replace = false, resetPage } = {}) => {
      const {
        defaultPage: defP,
        defaultFilters: defFilters,
        resetPageOnFilterChange: defaultReset,
      } = configRef.current;
      const shouldReset = resetPage !== undefined ? resetPage : defaultReset;

      commitParams((prev) => {
        const current = parseTableQueryState(prev, {
          defaultFilters: defFilters,
          paramMap: keys,
        }).filters;
        const patch =
          typeof patchOrUpdater === 'function' ? patchOrUpdater(current) : patchOrUpdater || {};

        const updates = {};
        const defaults = {};
        let changed = false;

        for (const [filterKey, val] of Object.entries(patch)) {
          const paramKey = keys[filterKey] || filterKey;
          const defVal = defFilters[filterKey];
          const normalizedVal = val ?? '';
          if (String(normalizedVal) !== String(current[filterKey] ?? '')) {
            changed = true;
          }
          updates[paramKey] = normalizedVal;
          defaults[paramKey] = defVal;
        }

        if (!changed) return prev;
        if (shouldReset) {
          updates[keys.page] = defP;
          defaults[keys.page] = defP;
        }
        return buildNextSearchParams(prev, updates, defaults);
      }, { replace });
    },
    [commitParams, keys]
  );

  const setSorting = useCallback(
    (nextSortBy, nextSortOrder, { resetPage = false, replace = false } = {}) => {
      const {
        defaultPage: defP,
        defaultSortBy: defSB,
        defaultSortOrder: defSO,
      } = configRef.current;

      const normalizedOrder = normalizeSortOrder(nextSortOrder);
      const effectiveSortBy = normalizedOrder ? nextSortBy || '' : '';

      commitParams((prev) => {
        const updates = {
          [keys.sortBy]: effectiveSortBy,
          [keys.sortOrder]: normalizedOrder,
        };
        const defaults = {
          [keys.sortBy]: defSB,
          [keys.sortOrder]: normalizeSortOrder(defSO),
        };
        if (resetPage) {
          updates[keys.page] = defP;
          defaults[keys.page] = defP;
        }
        return buildNextSearchParams(prev, updates, defaults);
      }, { replace });
    },
    [commitParams, keys]
  );

  const resetAll = useCallback(
    ({ replace = false } = {}) => {
      const { defaultFilters: defFilters } = configRef.current;
      commitParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete(keys.page);
        next.delete(keys.pageSize);
        next.delete(keys.search);
        next.delete(keys.sortBy);
        next.delete(keys.sortOrder);
        for (const filterKey of Object.keys(defFilters)) {
          next.delete(keys[filterKey] || filterKey);
        }
        return next;
      }, { replace });
    },
    [commitParams, keys]
  );

  /**
   * Drop-in handler for Ant Design `<Table onChange={handleAntdTableChange} />`.
   * Atomically updates page, pageSize, sortBy, and sortOrder in one URL update.
   */
  const handleAntdTableChange = useCallback(
    (pagination, _antdFilters, sorter) => {
      const {
        defaultPage: defP,
        defaultPageSize: defPS,
        defaultSortBy: defSB,
        defaultSortOrder: defSO,
      } = configRef.current;

      commitParams((prev) => {
        const current = parseTableQueryState(prev, {
          defaultPage: defP,
          defaultPageSize: defPS,
          defaultSortBy: defSB,
          defaultSortOrder: defSO,
          paramMap: keys,
        });

        const nextSize = pagination?.pageSize || current.pageSize;
        const sizeChanged = nextSize !== current.pageSize;
        const nextPage = sizeChanged ? 1 : pagination?.current || current.page;

        const updates = {
          [keys.page]: nextPage,
          [keys.pageSize]: nextSize,
        };
        const defaults = {
          [keys.page]: defP,
          [keys.pageSize]: defPS,
          [keys.sortBy]: defSB,
          [keys.sortOrder]: normalizeSortOrder(defSO),
        };

        if (sorter && typeof sorter === 'object' && !Array.isArray(sorter) && 'order' in sorter) {
          const order = normalizeSortOrder(sorter.order);
          const field = Array.isArray(sorter.field)
            ? sorter.field.join('.')
            : sorter.field || sorter.columnKey || '';
          if (order && field) {
            updates[keys.sortBy] = field;
            updates[keys.sortOrder] = order;
          } else {
            updates[keys.sortBy] = '';
            updates[keys.sortOrder] = '';
          }
        }

        return buildNextSearchParams(prev, updates, defaults);
      });
    },
    [commitParams, keys]
  );

  const getAntdSortOrder = useCallback(
    (field) => {
      if (!field || parsed.sortBy !== field) return undefined;
      return toAntdSortOrder(parsed.sortOrder);
    },
    [parsed.sortBy, parsed.sortOrder]
  );

  const getPaginationProps = useCallback(
    (overrides = {}) => {
      const { includeOnChange = true, ...rest } = overrides;
      const base = {
        current: parsed.page,
        pageSize: parsed.pageSize,
      };
      if (includeOnChange) {
        base.onChange = (nextPage, nextSize) => setPagination(nextPage, nextSize);
      }
      return { ...base, ...rest };
    },
    [parsed.page, parsed.pageSize, setPagination]
  );

  return {
    ...parsed,
    searchParams,
    setPage,
    setPageSize,
    setPagination,
    setSearch,
    setFilter,
    setFilters,
    setSorting,
    resetAll,
    handleAntdTableChange,
    getAntdSortOrder,
    getPaginationProps,
    setCustomParam: useCallback(
      (key, val, { defaultValue = '', replace = false } = {}) => {
        commitParams(
          (prev) => buildNextSearchParams(prev, { [key]: val }, { [key]: defaultValue }),
          { replace }
        );
      },
      [commitParams]
    ),
  };
}

/**
 * Syncs an instant search `<Input>` value with URL-persisted debounced search
 * without causing mount/Back-navigation page=1 resets.
 */
export function useDebouncedSearchParam(urlSearch, setUrlSearch, delay = 400) {
  const [searchInput, setSearchInput] = useState(urlSearch || '');
  const debouncedInput = useDebounce(searchInput, delay);
  const lastExternalRef = useRef(urlSearch || '');

  // Keep input synced when URL changes externally (Browser Back/Forward, Reset button)
  useEffect(() => {
    const normalizedUrl = urlSearch || '';
    if (normalizedUrl !== lastExternalRef.current) {
      lastExternalRef.current = normalizedUrl;
      setSearchInput(normalizedUrl);
    }
  }, [urlSearch]);

  // Push debounced keystrokes to URL (replace history entry & reset page to 1)
  useEffect(() => {
    if (debouncedInput !== lastExternalRef.current) {
      lastExternalRef.current = debouncedInput;
      setUrlSearch(debouncedInput, { replace: true });
    }
  }, [debouncedInput, setUrlSearch]);

  const clearSearchImmediately = useCallback(() => {
    lastExternalRef.current = '';
    setSearchInput('');
    setUrlSearch('', { replace: true });
  }, [setUrlSearch]);

  return [searchInput, setSearchInput, debouncedInput, clearSearchImmediately];
}

/**
 * Automatically clamps an out-of-range page number (e.g. after deleting the
 * last item on page 3) once data has finished loading.
 */
export function useClampTablePage({ page, pageSize, total, isLoading = false, setPage }) {
  useEffect(() => {
    if (isLoading || total === null || total === undefined) return;
    const clamped = computeClampedPage(page, pageSize, total);
    if (clamped !== page) {
      setPage(clamped, { replace: true });
    }
  }, [page, pageSize, total, isLoading, setPage]);
}

export function useBuilderUrlActions() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlView = searchParams.get('view') || '';
  const urlDocId = searchParams.get('doc') || '';

  const enterBuilderInUrl = useCallback(
    (docId = '', { replace = false } = {}) => {
      setSearchParams(
        (prev) =>
          buildNextSearchParams(
            prev,
            { view: 'builder', doc: docId || '' },
            { view: '', doc: '' }
          ),
        { replace }
      );
    },
    [setSearchParams]
  );

  const exitBuilderInUrl = useCallback(
    ({ replace = false } = {}) => {
      setSearchParams(
        (prev) => buildNextSearchParams(prev, { view: '', doc: '' }, { view: '', doc: '' }),
        { replace }
      );
    },
    [setSearchParams]
  );

  return {
    urlView,
    urlDocId,
    enterBuilderInUrl,
    exitBuilderInUrl,
  };
}

/**
 * Coordinates list <-> builder view transitions in URL query params (?view=builder&doc=...)
 * while preserving list pagination, search, and filters so both app Back and Browser
 * Back/Forward return users to the exact list page they left.
 */
export function useBuilderViewSync({
  mode,
  listModeValue = 'list',
  onReturnToList,
  onOpenFromUrl,
  canOpenFromUrl = true,
}) {
  const { urlView, urlDocId, enterBuilderInUrl, exitBuilderInUrl } = useBuilderUrlActions();
  const restoredDocRef = useRef('');
  const prevUrlViewRef = useRef(urlView);
  const prevUrlDocIdRef = useRef(urlDocId);
  const prevModeRef = useRef(mode);
  const pendingUrlRestoreRef = useRef(urlView === 'builder');
  const callbacksRef = useRef({ onReturnToList, onOpenFromUrl });

  useEffect(() => {
    callbacksRef.current = { onReturnToList, onOpenFromUrl };
  });

  useEffect(() => {
    const prevUrlView = prevUrlViewRef.current;
    const prevUrlDocId = prevUrlDocIdRef.current;
    const prevMode = prevModeRef.current;

    prevUrlViewRef.current = urlView;
    prevUrlDocIdRef.current = urlDocId;
    prevModeRef.current = mode;

    const urlChanged = prevUrlView !== urlView || prevUrlDocId !== urlDocId;
    if (urlChanged) {
      pendingUrlRestoreRef.current = urlView === 'builder' && mode === listModeValue;
    }

    // Ignore URL restoration when user explicitly exited builder locally
    // before React Router commits the transition from exitBuilderInUrl().
    if (prevMode !== listModeValue && mode === listModeValue) {
      pendingUrlRestoreRef.current = false;
    }

    // Only exit builder when URL itself transitioned away from ?view=builder
    // (e.g., browser Back button). Never fire when `mode` just entered builder
    // locally before React Router commits `enterBuilderInUrl()`.
    if (prevUrlView === 'builder' && urlView !== 'builder') {
      restoredDocRef.current = '';
      pendingUrlRestoreRef.current = false;
      if (mode !== listModeValue) {
        callbacksRef.current.onReturnToList?.();
      }
      return;
    }

    if (urlView !== 'builder') {
      restoredDocRef.current = '';
      pendingUrlRestoreRef.current = false;
      return;
    }

    if (mode !== listModeValue) {
      pendingUrlRestoreRef.current = false;
      return;
    }

    if (!pendingUrlRestoreRef.current) return;

    if (!urlDocId) {
      pendingUrlRestoreRef.current = false;
      exitBuilderInUrl({ replace: true });
      return;
    }

    if (canOpenFromUrl && restoredDocRef.current !== urlDocId) {
      restoredDocRef.current = urlDocId;
      pendingUrlRestoreRef.current = false;
      callbacksRef.current.onOpenFromUrl?.(urlDocId);
    }
  }, [mode, listModeValue, urlView, urlDocId, canOpenFromUrl, exitBuilderInUrl]);

  return {
    urlView,
    urlDocId,
    enterBuilderInUrl,
    exitBuilderInUrl,
  };
}
