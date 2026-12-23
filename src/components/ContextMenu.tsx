import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { QUICK_REACTIONS } from '../types';

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  dividerBefore?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  showReactions?: boolean;
  onSelectReaction?: (emoji: string) => void;
  selectedReaction?: string;
}

export function ContextMenu({
  x,
  y,
  items,
  onClose,
  showReactions = false,
  onSelectReaction,
  selectedReaction,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const maxLeft = Math.max(pad, window.innerWidth - rect.width - pad);
    const maxTop = Math.max(pad, window.innerHeight - rect.height - pad);
    setPos({
      left: Math.min(Math.max(pad, x), maxLeft),
      top: Math.min(Math.max(pad, y), maxTop),
    });
  }, [x, y, items.length, showReactions]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onScroll = () => onClose();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onClose);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={menuRef}
        style={{ left: pos.left, top: pos.top }}
        className="fixed min-w-[208px] max-w-[260px] select-none"
        onMouseDown={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.preventDefault()}
        role="menu"
      >
        {showReactions && onSelectReaction && (
          <div className="vc-reaction-bar-in mb-1.5 flex items-center justify-between gap-0.5 rounded-full bg-white dark:bg-[#233138] px-2.5 py-1.5 shadow-[0_2px_8px_rgba(11,20,26,0.22)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.45)] border border-[#E9EDEF]/80 dark:border-[#2A3942]">
            {QUICK_REACTIONS.map((emoji, idx) => {
              const active = selectedReaction === emoji;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onSelectReaction(emoji);
                    onClose();
                  }}
                  style={{ animationDelay: `${idx * 32}ms` }}
                  className={`vc-emoji-stagger vc-press flex h-8 w-8 items-center justify-center rounded-full text-[19px] hover:scale-125 ${
                    active ? 'bg-[#F0F2F5] dark:bg-[#111B21] scale-110' : ''
                  }`}
                  title={`React with ${emoji}`}
                >
                  {emoji}
                </button>
              );
            })}
          </div>
        )}

        <div className="vc-menu-in overflow-hidden rounded-[12px] bg-white dark:bg-[#233138] py-1.5 shadow-[0_2px_5px_rgba(11,20,26,0.26),0_2px_12px_rgba(11,20,26,0.16)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.5)] border border-[#E9EDEF]/70 dark:border-[#2A3942]">
          {items.map((item) => (
            <div key={item.id}>
              {item.dividerBefore && (
                <div className="my-1 border-t border-[#E9EDEF] dark:border-[#313D45]" />
              )}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  onClose();
                  item.onClick();
                }}
                className={`flex w-full items-center gap-3 px-4 py-2 text-left text-[13.5px] leading-5 transition-colors disabled:opacity-45 ${
                  item.danger
                    ? 'text-[#EA0038] dark:text-[#F15C6D] hover:bg-[#F5F6F6] dark:hover:bg-[#182229]'
                    : 'text-[#3B4A54] dark:text-[#D1D7DB] hover:bg-[#F5F6F6] dark:hover:bg-[#182229]'
                }`}
              >
                {item.icon && (
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center ${
                      item.danger ? 'text-[#EA0038] dark:text-[#F15C6D]' : 'text-[#54656F] dark:text-[#8696A0]'
                    }`}
                  >
                    {item.icon}
                  </span>
                )}
                <span className="truncate font-normal">{item.label}</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
