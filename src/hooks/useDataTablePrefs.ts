import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';

export interface DataTableColumnSpec {
  key: string;
  label: string;
  locked?: boolean;
  filterable?: boolean;
  defaultVisible?: boolean;
  defaultFilterVisible?: boolean;
  defaultWidth?: number;
  minWidth?: number;
}

export interface DataTablePrefsState {
  visible: Record<string, boolean>;
  filters: Record<string, boolean>;
  widths: Record<string, number>;
}

const STORAGE_PREFIX = 'tajirpro_table_prefs_v1_';

function readStoredPrefs(tableId: string): DataTablePrefsState {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${tableId}`);
    if (!raw) return { visible: {}, filters: {}, widths: {} };
    const parsed = JSON.parse(raw) as Partial<DataTablePrefsState>;
    return {
      visible: parsed.visible && typeof parsed.visible === 'object' ? parsed.visible : {},
      filters: parsed.filters && typeof parsed.filters === 'object' ? parsed.filters : {},
      widths: parsed.widths && typeof parsed.widths === 'object' ? parsed.widths : {},
    };
  } catch {
    return { visible: {}, filters: {}, widths: {} };
  }
}

export function clampColumnWidth(px: number, minWidth = 56, maxWidth = 680): number {
  if (!Number.isFinite(px)) return minWidth;
  return Math.max(minWidth, Math.min(maxWidth, Math.round(px)));
}

export function useDataTablePrefs(tableId: string, specs: DataTableColumnSpec[]) {
  const [prefs, setPrefs] = useState<DataTablePrefsState>(() => readStoredPrefs(tableId));

  useEffect(() => {
    setPrefs(readStoredPrefs(tableId));
  }, [tableId]);

  const persist = useCallback(
    (updater: (prev: DataTablePrefsState) => DataTablePrefsState) => {
      setPrefs((prev) => {
        const next = updater(prev);
        try {
          window.localStorage.setItem(`${STORAGE_PREFIX}${tableId}`, JSON.stringify(next));
        } catch {
          // Ignore storage quota / restricted context errors
        }
        return next;
      });
    },
    [tableId]
  );

  const specMap = useMemo(() => new Map(specs.map((s) => [s.key, s])), [specs]);

  const isVisible = useCallback(
    (key: string): boolean => {
      const spec = specMap.get(key);
      if (spec?.locked) return true;
      if (Object.prototype.hasOwnProperty.call(prefs.visible, key)) {
        return prefs.visible[key] !== false;
      }
      return spec?.defaultVisible !== false;
    },
    [prefs.visible, specMap]
  );

  const isFilterShown = useCallback(
    (key: string): boolean => {
      const spec = specMap.get(key);
      if (!spec?.filterable) return false;
      if (Object.prototype.hasOwnProperty.call(prefs.filters, key)) {
        return prefs.filters[key] !== false;
      }
      return spec.defaultFilterVisible !== false;
    },
    [prefs.filters, specMap]
  );

  const getWidth = useCallback(
    (key: string): number | undefined => {
      const custom = prefs.widths[key];
      if (typeof custom === 'number' && Number.isFinite(custom) && custom > 0) {
        return custom;
      }
      return specMap.get(key)?.defaultWidth;
    },
    [prefs.widths, specMap]
  );

  const getThStyle = useCallback(
    (key: string): CSSProperties | undefined => {
      const spec = specMap.get(key);
      const width = getWidth(key);
      const minW = spec?.minWidth;
      if (!width && !minW) return undefined;
      return {
        ...(width ? { width: `${width}px`, maxWidth: `${width}px` } : {}),
        ...(minW || width ? { minWidth: `${width ? Math.max(minW || 56, width) : minW}px` } : {}),
      };
    },
    [getWidth, specMap]
  );

  const toggleVisible = useCallback(
    (key: string) => {
      const spec = specMap.get(key);
      if (!spec || spec.locked) return;
      persist((prev) => {
        const currentlyVisible = Object.prototype.hasOwnProperty.call(prev.visible, key)
          ? prev.visible[key] !== false
          : spec.defaultVisible !== false;
        return {
          ...prev,
          visible: { ...prev.visible, [key]: !currentlyVisible },
        };
      });
    },
    [persist, specMap]
  );

  const toggleFilter = useCallback(
    (key: string) => {
      const spec = specMap.get(key);
      if (!spec?.filterable) return;
      persist((prev) => {
        const currentlyShown = Object.prototype.hasOwnProperty.call(prev.filters, key)
          ? prev.filters[key] !== false
          : spec.defaultFilterVisible !== false;
        return {
          ...prev,
          filters: { ...prev.filters, [key]: !currentlyShown },
        };
      });
    },
    [persist, specMap]
  );

  const setWidth = useCallback(
    (key: string, px: number | undefined) => {
      const spec = specMap.get(key);
      const minW = spec?.minWidth ?? 56;
      persist((prev) => {
        const nextWidths = { ...prev.widths };
        if (px === undefined || !Number.isFinite(px)) {
          delete nextWidths[key];
        } else {
          nextWidths[key] = clampColumnWidth(px, minW, 680);
        }
        return { ...prev, widths: nextWidths };
      });
    },
    [persist, specMap]
  );

  const showAllColumns = useCallback(() => {
    persist((prev) => {
      const nextVisible = { ...prev.visible };
      for (const spec of specs) {
        nextVisible[spec.key] = true;
      }
      return { ...prev, visible: nextVisible };
    });
  }, [persist, specs]);

  const showAllFilters = useCallback(() => {
    persist((prev) => {
      const nextFilters = { ...prev.filters };
      for (const spec of specs) {
        if (spec.filterable) nextFilters[spec.key] = true;
      }
      return { ...prev, filters: nextFilters };
    });
  }, [persist, specs]);

  const hideAllFilters = useCallback(() => {
    persist((prev) => {
      const nextFilters = { ...prev.filters };
      for (const spec of specs) {
        if (spec.filterable) nextFilters[spec.key] = false;
      }
      return { ...prev, filters: nextFilters };
    });
  }, [persist, specs]);

  const resetPrefs = useCallback(() => {
    const empty: DataTablePrefsState = { visible: {}, filters: {}, widths: {} };
    setPrefs(empty);
    try {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${tableId}`);
    } catch {
      // Ignore storage errors
    }
  }, [tableId]);

  const stats = useMemo(() => {
    let visibleColumnsCount = 0;
    let hiddenColumnsCount = 0;
    let filterableCount = 0;
    let visibleFiltersCount = 0;
    let customWidthsCount = 0;

    for (const spec of specs) {
      if (isVisible(spec.key)) visibleColumnsCount += 1;
      else hiddenColumnsCount += 1;

      if (spec.filterable) {
        filterableCount += 1;
        if (isFilterShown(spec.key)) visibleFiltersCount += 1;
      }
      if (typeof prefs.widths[spec.key] === 'number') {
        customWidthsCount += 1;
      }
    }

    const hiddenFiltersCount = Math.max(0, filterableCount - visibleFiltersCount);
    return {
      totalColumns: specs.length,
      visibleColumnsCount,
      hiddenColumnsCount,
      filterableCount,
      visibleFiltersCount,
      hiddenFiltersCount,
      customWidthsCount,
      hasCustomizations: hiddenColumnsCount > 0 || hiddenFiltersCount > 0 || customWidthsCount > 0,
    };
  }, [specs, isVisible, isFilterShown, prefs.widths]);

  return {
    specs,
    prefs,
    isVisible,
    isFilterShown,
    getWidth,
    getThStyle,
    toggleVisible,
    toggleFilter,
    setWidth,
    showAllColumns,
    showAllFilters,
    hideAllFilters,
    resetPrefs,
    ...stats,
  };
}

export type DataTablePrefsController = ReturnType<typeof useDataTablePrefs>;
