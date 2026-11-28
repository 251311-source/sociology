import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { useActive } from './active';
import { prefs, setPref } from '../ui/prefs';

type Fmt = 'underline' | 'han' | 'lat' | 'section' | 'bold' | 'box' | 'clear';
const DEF: Record<Fmt, { icon: string; text: string; tip: string; keys?: string; run: (e: Editor) => void }> = {
  underline: { icon: 'U', text: '밑줄', tip: '밑줄', keys: 'Ctrl+U', run: (e) => e.chain().focus().toggleUnderline().run() },
  han: { icon: '㉠', text: '밑줄', tip: '㉠ 기호 + 밑줄', run: (e) => e.chain().focus().symbolUnderline('han').run() },
  lat: { icon: 'ⓐ', text: '밑줄', tip: 'ⓐ 기호 + 밑줄', run: (e) => e.chain().focus().symbolUnderline('lat').run() },
  section: { icon: '[A]', text: '구간', tip: '[A] 구간 (선택한 문단 오른쪽 괄호)', run: (e) => e.chain().focus().toggleSection().run() },
  bold: { icon: 'B', text: '굵게', tip: '굵게', keys: 'Ctrl+B', run: (e) => e.chain().focus().toggleBold().run() },
  box: { icon: '▢', text: '네모', tip: '네모(글자 테두리)', run: (e) => e.chain().focus().toggleBox().run() },
  clear: { icon: '⌫', text: '지우기', tip: '서식·기호 지우기 ([A] 구간 해제)', run: (e) => e.chain().focus().clearExamFormat().run() },
};
const DEFAULT_ORDER: Fmt[] = ['underline', 'han', 'lat', 'section', 'bold', 'box', 'clear'];

function loadOrder(): Fmt[] {
  const o = prefs().fmtOrder as Fmt[] | undefined;
  return Array.isArray(o) && o.length === DEFAULT_ORDER.length && DEFAULT_ORDER.every((f) => o.includes(f)) ? o : DEFAULT_ORDER;
}

const coarse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

export function FormatToolbar() {
  const { editor, tick } = useActive();
  const [order, setOrder] = useState<Fmt[]>(loadOrder);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const sel = editor && !editor.isDestroyed ? editor.state.selection : null;
  const hasText = !!sel && !sel.empty && editor!.isFocused;
  const inTable = !!sel && editor!.isFocused && editor!.isActive('table');
  const mode: 'fmt' | 'table' | null = hasText ? 'fmt' : inTable ? 'table' : null;
  const canSection = !!editor?.schema.nodes.bracketSection;

  useLayoutEffect(() => {
    if (!mode || !editor) return setPos(null);
    let raf = 0;
    const place = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (editor.isDestroyed) return;
        const { from, to } = editor.state.selection;
        let a, b;
        try {
          a = editor.view.coordsAtPos(from);
          b = editor.view.coordsAtPos(to);
        } catch {
          return;
        }
        const el = ref.current;
        const w = el?.offsetWidth ?? 320;
        const h = el?.offsetHeight ?? 48;
        const vw = document.documentElement.clientWidth;
        const vh = window.innerHeight;
        const top = Math.min(a.top, b.top);
        const bottom = Math.max(a.bottom, b.bottom);
        const below = coarse() || top - h - 10 < 8;
        let y = below ? bottom + 10 : top - h - 10;
        if (y + h > vh - 8) y = Math.max(8, top - h - 10);
        const cx = a.top === b.top ? (a.left + b.right) / 2 : a.left;
        const x = Math.max(8, Math.min(vw - w - 8, cx - w / 2));
        setPos({ x, y });
      });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [mode, editor, tick]);

  useEffect(() => setOrder(loadOrder()), []);

  if (!mode || !editor) return null;

  const use = (f: Fmt) => {
    DEF[f].run(editor);
    if (f !== 'clear') {
      const next = [f, ...order.filter((x) => x !== f)];
      setOrder(next);
      setPref('fmtOrder', next);
    }
  };
  const keep = (e: React.MouseEvent | React.PointerEvent) => e.preventDefault();
  const style = pos ? { left: pos.x, top: pos.y } : { left: -9999, top: -9999 };

  if (mode === 'table') {
    const c = editor.chain().focus();
    const border = editor.getAttributes('table').border !== false;
    const btns: [string, string, () => void][] = [
      ['＋행', '아래에 행 넣기', () => c.addRowAfter().run()],
      ['－행', '이 행 지우기', () => c.deleteRow().run()],
      ['＋열', '오른쪽에 열 넣기', () => c.addColumnAfter().run()],
      ['－열', '이 열 지우기', () => c.deleteColumn().run()],
      [border ? '테두리 끄기' : '테두리 켜기', '표 테두리', () => c.updateAttributes('table', { border: !border }).run()],
      ['표 지우기', '표 전체 지우기', () => c.deleteTable().run()],
    ];
    return (
      <div ref={ref} className="ftb" role="toolbar" aria-label="표 편집" style={style} onMouseDown={keep}>
        {btns.map(([t, tip, run]) => (
          <button key={t} type="button" className="ftb-b" title={tip} onMouseDown={keep} onClick={run}>{t}</button>
        ))}
      </div>
    );
  }

  return (
    <div ref={ref} className="ftb" role="toolbar" aria-label="서식" style={style} onMouseDown={keep} data-testid="format-toolbar">
      {order.filter((f) => f !== 'section' || canSection).map((f) => {
        const d = DEF[f];
        const active = f === 'underline' ? editor.isActive('underline') : f === 'bold' ? editor.isActive('bold') : f === 'box' ? editor.isActive('box') : f === 'section' ? editor.isActive('bracketSection') : false;
        return (
          <button key={f} type="button" className={`ftb-b f-${f} ${active ? 'on' : ''}`} title={d.keys ? `${d.tip} (${d.keys})` : d.tip}
            aria-label={d.tip} aria-pressed={active} aria-keyshortcuts={d.keys?.replace('Ctrl', 'Control')}
            onMouseDown={keep} onClick={() => use(f)}>
            <span className="ftb-i" aria-hidden>{d.icon}</span><span className="ftb-t">{d.text}</span>
            {d.keys && <kbd aria-hidden>{d.keys.replace('Ctrl+', '⌃')}</kbd>}
          </button>
        );
      })}
    </div>
  );
}
