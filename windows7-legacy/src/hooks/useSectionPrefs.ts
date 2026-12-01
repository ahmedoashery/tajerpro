import { useCallback, useState } from 'react';

export interface SectionDefinition {
  id: string;
  label: string;
  defaultVisible?: boolean;
}

export function useSectionPrefs(viewKey: string, sections: SectionDefinition[]) {
  const storageKey = `tajirpro_section_prefs_${viewKey}`;

  const buildDefaults = (): Record<string, boolean> => {
    const out: Record<string, boolean> = {};
    for (const s of sections) {
      out[s.id] = s.defaultVisible !== false;
    }
    return out;
  };

  const [prefs, setPrefs] = useState<Record<string, boolean>>(() => {
    const defaults = buildDefaults();
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const s of sections) {
        if (typeof parsed[s.id] === 'boolean') {
          defaults[s.id] = Boolean(parsed[s.id]);
        }
      }
      return defaults;
    } catch {
      return defaults;
    }
  });

  const persist = useCallback(
    (next: Record<string, boolean>) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    },
    [storageKey]
  );

  const toggleSection = useCallback(
    (id: string) => {
      setPrefs((prev) => {
        const next = { ...prev, [id]: !prev[id] };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const showAll = useCallback(() => {
    const allTrue: Record<string, boolean> = {};
    for (const s of sections) allTrue[s.id] = true;
    setPrefs(allTrue);
    persist(allTrue);
  }, [sections, persist]);

  const resetSections = useCallback(() => {
    const defs = buildDefaults();
    setPrefs(defs);
    persist(defs);
  }, [sections, persist]);

  const isVisible = useCallback(
    (id: string) => (prefs[id] === undefined ? true : Boolean(prefs[id])),
    [prefs]
  );

  return {
    prefs,
    isVisible,
    toggleSection,
    showAll,
    resetSections,
  };
}
