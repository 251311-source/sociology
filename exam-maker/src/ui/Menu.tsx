import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface MenuItem { label: string; hint?: string; run: () => void; disabled?: boolean; sep?: boolean }

/** 버튼 + 메뉴: ↑↓로 이동, Enter로 실행, Esc로 닫기 */
export function MenuButton({ label, title, items, className, children }: { label: string; title?: string; items: MenuItem[]; className?: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !btn.current || !menu.current) return;
    const r = btn.current.getBoundingClientRect();
    const w = menu.current.offsetWidth;
    const h = menu.current.offsetHeight;
    const vw = document.documentElement.clientWidth;
    let y = r.bottom + 4;
    if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - h - 4);
    setPos({ x: Math.max(8, Math.min(vw - w - 8, r.right - w)), y });
    menu.current.querySelector<HTMLElement>('[role=menuitem]:not([disabled])')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', off);
    return () => document.removeEventListener('pointerdown', off);
  }, [open]);

  const onKey = (e: React.KeyboardEvent) => {
    const els = [...(menu.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])') ?? [])];
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); els[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); els[els.length - 1]?.focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); setOpen(false); btn.current?.focus(); }
  };

  return (
    <>
      <button ref={btn} type="button" className={className ?? 'btn'} title={title ?? label} aria-label={label} aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((o) => !o)}>
        {children ?? label}
      </button>
      {open && createPortal(
        <div ref={menu} className="menu" role="menu" aria-label={label} style={{ left: pos.x, top: pos.y }} onKeyDown={onKey}>
          {items.map((it, i) => it.sep ? <hr key={i} /> : (
            <button key={i} type="button" role="menuitem" disabled={it.disabled}
              onClick={() => { setOpen(false); btn.current?.focus(); it.run(); }}>
              <span>{it.label}</span>{it.hint && <span className="hint">{it.hint}</span>}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
