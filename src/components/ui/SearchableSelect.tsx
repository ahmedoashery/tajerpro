import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';

export interface SearchableSelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  className?: string;
  batchSize?: number;
  usePortal?: boolean;
  wrapSublabel?: boolean;
  hideTriggerSublabel?: boolean;
}

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = 'اختر من القائمة...',
  searchPlaceholder = 'ابحث داخل القائمة...',
  disabled = false,
  className = '',
  batchSize = 20,
  usePortal = false,
  wrapSublabel = false,
  hideTriggerSublabel = false,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 200);
  const [visibleCount, setVisibleCount] = useState(batchSize);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = useId();
  const optionRefs = useRef(new Map<number, HTMLButtonElement>());
  const [portalRect, setPortalRect] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  }>({ top: 0, left: 0, width: 280, openUpward: false });

  const rootRef = useRef<HTMLDivElement>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q)) ||
        o.value.toLowerCase().includes(q)
    );
  }, [options, debouncedQuery]);

  useEffect(() => {
    setVisibleCount(batchSize);
  }, [debouncedQuery, batchSize, open]);

  useEffect(() => {
    if (!open) {
      setActiveIndex(-1);
      return;
    }
    const selectedIndex = filteredOptions.findIndex((option) => option.value === value);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : filteredOptions.length > 0 ? 0 : -1);
  }, [open, filteredOptions, value]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inRoot = rootRef.current?.contains(target);
      const inPortal = portalRef.current?.contains(target);
      if (!inRoot && !inPortal) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  useEffect(() => {
    if (!open || !usePortal) return;
    const syncPos = () => {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const width = Math.min(Math.max(rect.width, wrapSublabel ? 360 : 280), window.innerWidth - 16);
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < 290 && rect.top > 300;
      const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
      setPortalRect({
        top: openUpward ? rect.top - 6 : rect.bottom + 6,
        left,
        width,
        openUpward,
      });
    };
    syncPos();
    window.addEventListener('resize', syncPos);
    window.addEventListener('scroll', syncPos, true);
    return () => {
      window.removeEventListener('resize', syncPos);
      window.removeEventListener('scroll', syncPos, true);
    };
  }, [open, usePortal, wrapSublabel]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 28) {
      setVisibleCount((prev) => Math.min(filteredOptions.length, prev + batchSize));
    }
  };

  const visibleSlice = filteredOptions.slice(0, visibleCount);
  const hasMore = visibleCount < filteredOptions.length;

  useEffect(() => {
    if (!open || activeIndex < 0 || activeIndex >= visibleCount) return;
    optionRefs.current.get(activeIndex)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open, visibleCount]);

  const handleSearchKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredOptions.length === 0) return;
      const direction = e.key === 'ArrowDown' ? 1 : -1;
      const nextIndex = activeIndex < 0
        ? (direction > 0 ? 0 : Math.min(visibleCount, filteredOptions.length) - 1)
        : Math.max(0, Math.min(filteredOptions.length - 1, activeIndex + direction));
      setActiveIndex(nextIndex);
      if (nextIndex >= visibleCount) {
        setVisibleCount((current) => Math.min(filteredOptions.length, Math.max(current, nextIndex + 1)));
      }
      return;
    }

    if (e.key === 'Home' || e.key === 'End') {
      if (filteredOptions.length === 0) return;
      e.preventDefault();
      const nextIndex = e.key === 'Home' ? 0 : Math.min(visibleCount, filteredOptions.length) - 1;
      setActiveIndex(nextIndex);
      return;
    }

    if (e.key === 'Enter' && activeIndex >= 0 && activeIndex < filteredOptions.length) {
      e.preventDefault();
      const option = filteredOptions[activeIndex];
      if (option) {
        onChange(option.value);
        setOpen(false);
      }
    }
  };

  const dropdownContent = (
    <div
      ref={portalRef}
      style={
        usePortal
          ? {
              position: 'fixed',
              top: portalRect.openUpward ? undefined : portalRect.top,
              bottom: portalRect.openUpward ? window.innerHeight - portalRect.top : undefined,
              left: portalRect.left,
              width: portalRect.width,
              zIndex: 70,
            }
          : undefined
      }
      className={
        usePortal
          ? 'rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:shadow-2xl dark:shadow-black/50'
          : 'absolute right-0 left-0 top-full z-50 mt-1.5 min-w-[240px] rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:shadow-2xl dark:shadow-black/50'
      }
    >
      {/* Debounced Search Input */}
      <div className="border-b border-slate-100 p-2 dark:border-slate-800">
        <div className="relative">
          <Search className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            role="combobox"
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-expanded={open}
            aria-activedescendant={activeIndex >= 0 && activeIndex < visibleCount ? `${listboxId}-option-${activeIndex}` : undefined}
            placeholder={searchPlaceholder}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-950"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="مسح البحث"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Infinite Scroll Options List */}
      <div
        ref={listRef}
        id={listboxId}
        role="listbox"
        onScroll={handleScroll}
        className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70"
      >
        {visibleSlice.length === 0 ? (
          <div className="px-3 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
            لا توجد نتائج مطابقة للبحث
          </div>
        ) : (
          visibleSlice.map((opt, index) => {
            const isSelected = opt.value === value;
            const isActive = index === activeIndex;
            return (
              <button
                key={opt.value}
                ref={(el) => {
                  if (el) optionRefs.current.set(index, el);
                  else optionRefs.current.delete(index);
                }}
                id={`${listboxId}-option-${index}`}
                role="option"
                aria-selected={isSelected}
                type="button"
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-right text-xs transition-colors ${
                  isActive
                    ? 'bg-emerald-100 font-semibold text-emerald-900 ring-1 ring-inset ring-emerald-500/50 dark:bg-emerald-500/25 dark:text-emerald-100 dark:ring-emerald-400/50'
                    : isSelected
                      ? 'bg-emerald-50 font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/80'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className={wrapSublabel ? 'font-semibold leading-snug break-words' : 'truncate'}>
                    {opt.label}
                  </div>
                  {opt.sublabel && (
                    <div
                      className={
                        wrapSublabel
                          ? 'text-[11px] font-mono-num leading-relaxed text-slate-500 dark:text-slate-400 whitespace-normal break-words'
                          : 'truncate text-[11px] text-slate-500 dark:text-slate-400'
                      }
                    >
                      {opt.sublabel}
                    </div>
                  )}
                </div>
                {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />}
              </button>
            );
          })
        )}

        {hasMore && (
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(filteredOptions.length, prev + batchSize))}
            className="w-full py-2 text-center text-[11px] font-semibold text-emerald-600 hover:bg-slate-50 dark:text-emerald-400 dark:hover:bg-slate-800"
          >
            عرض المزيد ({visibleCount} / {filteredOptions.length})
          </button>
        )}
      </div>

      <div className="border-t border-slate-100 px-3 py-1.5 text-[10px] text-slate-400 dark:text-slate-500 font-mono-num flex justify-between dark:border-slate-800">
        <span>المتاح: {filteredOptions.length}</span>
        <span>معروض: {visibleSlice.length}</span>
      </div>
    </div>
  );

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-right text-sm text-slate-900 transition-colors hover:border-slate-300 focus:border-emerald-600 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600 dark:focus:bg-slate-900"
      >
        <span className="min-w-0 flex-1 truncate">
          {selectedOption ? (
            <>
              <span className="font-semibold">{selectedOption.label}</span>
              {!hideTriggerSublabel && selectedOption.sublabel && (
                <span className="mr-1.5 text-xs text-slate-500 dark:text-slate-400">
                  ({selectedOption.sublabel})
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (usePortal && typeof document !== 'undefined' ? createPortal(dropdownContent, document.body) : dropdownContent)}
    </div>
  );
}
