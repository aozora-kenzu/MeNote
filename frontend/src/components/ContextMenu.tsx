import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  dividerAfter?: boolean;
  children?: ContextMenuItem[];
  onClick?: () => void;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, items, onClose }) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [openSubId, setOpenSubId] = useState<string | null>(null);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
    setPos({
      left: Math.min(x, maxLeft),
      top: Math.min(y, maxTop),
    });
  }, [x, y, items]);

  useEffect(() => {
    const handleDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handleDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      style={{
        left: pos.left,
        top: pos.top,
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-lg)',
      }}
      className="fixed z-50 min-w-[215px] rounded-xl border p-1.5 text-xs select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item) => {
        const hasChildren = Boolean(item.children && item.children.length > 0);
        return (
          <React.Fragment key={item.id}>
            <div
              className="relative"
              onMouseEnter={() => setOpenSubId(hasChildren ? item.id : null)}
            >
              <button
                type="button"
                disabled={item.disabled}
                onClick={() => {
                  if (item.disabled || hasChildren) return;
                  item.onClick?.();
                  onClose();
                }}
                className="w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg text-left cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed hover:bg-black/5 dark:hover:bg-white/10"
                style={{
                  color: item.danger ? '#ef4444' : 'var(--text-primary)',
                }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {item.icon && <span className="shrink-0 opacity-85">{item.icon}</span>}
                  <span className="truncate font-medium">{item.label}</span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  {item.shortcut && (
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {item.shortcut}
                    </span>
                  )}
                  {hasChildren && <ChevronRight size={13} style={{ color: 'var(--text-muted)' }} />}
                </span>
              </button>

              {hasChildren && openSubId === item.id && (
                <div
                  className="absolute left-full top-0 ml-1 min-w-[180px] max-h-64 overflow-y-auto rounded-xl border p-1.5 z-50"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    boxShadow: 'var(--shadow-lg)',
                  }}
                >
                  {item.children!.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      disabled={sub.disabled}
                      onClick={() => {
                        if (sub.disabled) return;
                        sub.onClick?.();
                        onClose();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {sub.icon}
                      <span className="truncate">{sub.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {item.dividerAfter && (
              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
