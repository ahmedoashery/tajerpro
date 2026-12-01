import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
}

export interface RowContextMenuState<T = unknown> {
  x: number;
  y: number;
  data: T;
}

interface RowContextMenuProps {
  x: number;
  y: number;
  title?: string;
  subtitle?: string;
  items: ContextMenuItem[];
  onClose: () => void;
}

export function RowContextMenu({
  x,
  y,
  title,
  subtitle,
  items,
  onClose,
}: RowContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onScroll = () => onClose();

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [onClose]);

  const menuWidth = 236;
  const estHeight = Math.min(380, items.length * 38 + (title ? 46 : 16));
  const clampedLeft =
    typeof window !== 'undefined'
      ? Math.max(8, Math.min(x - menuWidth + 16, window.innerWidth - menuWidth - 8))
      : x;
  const clampedTop =
    typeof window !== 'undefined'
      ? Math.max(8, Math.min(y, window.innerHeight - estHeight - 8))
      : y;

  const content = (
    <div
      ref={menuRef}
      dir="rtl"
      onContextMenu={(e) => e.preventDefault()}
      style={{ top: clampedTop, left: clampedLeft, width: menuWidth }}
      className="fixed z-[130] overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
    >
      {title && (
        <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800">
          <div className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
            {title}
          </div>
          {subtitle && (
            <div className="mt-0.5 truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {subtitle}
            </div>
          )}
        </div>
      )}

      <div className="max-h-80 overflow-y-auto py-1">
        {items.map((item) => (
          <div key={item.id}>
            {item.dividerBefore && (
              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
            )}
            <button
              type="button"
              disabled={item.disabled}
              onClick={() => {
                if (item.disabled) return;
                onClose();
                item.onClick();
              }}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-right text-xs font-bold transition ${
                item.disabled
                  ? 'cursor-not-allowed text-slate-400 opacity-50 dark:text-slate-600'
                  : item.danger
                    ? 'text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon && <span className="shrink-0 opacity-85">{item.icon}</span>}
              <span className="truncate">{item.label}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
}
