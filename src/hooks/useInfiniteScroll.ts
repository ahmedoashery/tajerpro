import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

interface UseInfiniteScrollOptions {
  batchSize?: number;
  resetKey?: string | number;
  rootRef?: RefObject<HTMLElement | null>;
}

export function useInfiniteScroll<T>(items: T[], options?: UseInfiniteScrollOptions) {
  const batchSize = options?.batchSize ?? 20;
  const resetKey = options?.resetKey;
  const rootRef = options?.rootRef;

  const [visibleCount, setVisibleCount] = useState(batchSize);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(batchSize);
  }, [batchSize, resetKey, items.length]);

  const hasMore = visibleCount < items.length;
  const visibleItems = items.slice(0, visibleCount);

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(items.length, prev + batchSize));
  }, [items.length, batchSize]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;

    const rootEl = rootRef?.current ?? null;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { root: rootEl, rootMargin: '160px' }
    );
    observer.observe(el);

    const onScrollCheck = () => {
      if (rootEl) {
        if (rootEl.scrollTop + rootEl.clientHeight >= rootEl.scrollHeight - 160) {
          loadMore();
        }
      } else if (
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 180
      ) {
        loadMore();
      }
    };

    const scrollTarget: HTMLElement | Window = rootEl || window;
    scrollTarget.addEventListener('scroll', onScrollCheck, { passive: true });

    return () => {
      observer.disconnect();
      scrollTarget.removeEventListener('scroll', onScrollCheck);
    };
  }, [hasMore, loadMore, rootRef, visibleCount]);

  return {
    visibleItems,
    visibleCount: Math.min(visibleCount, items.length),
    totalCount: items.length,
    hasMore,
    loadMore,
    sentinelRef,
  };
}
