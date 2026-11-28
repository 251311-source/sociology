import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import type { PrintConfig } from '../model/print';
import { MM_PX, PT_PX, colWidth, configKey, contentHeight, contentWidth } from '../model/print';
import { paginate, type Frag, type PageLayout } from './paginate';
import type { Unit } from './units';

export function lineHeightPx(c: PrintConfig) {
  return Math.round(c.fontSize * PT_PX * c.lineHeight * 64) / 64;
}

export function paperVars(c: PrintConfig): CSSProperties {
  return {
    ['--fs' as string]: `${c.fontSize}pt`,
    ['--lh' as string]: `${lineHeightPx(c)}px`,
    ['--hang' as string]: `${c.hang}em`,
    ['--qgap' as string]: `${c.questionGap}em`,
  };
}

export function BigHeader({ c }: { c: PrintConfig }) {
  return (
    <div className="hdr1">
      {c.sub && <div className="hdr-sub">{c.sub}</div>}
      <div className="hdr-title">{c.title || ' '}</div>
      <div className="hdr-name">성명 <span className="blank" /> 번호 <span className="blank sm" /></div>
    </div>
  );
}
export function SmallHeader({ c }: { c: PrintConfig }) {
  return <div className="hdr2">{[c.sub, c.title].filter(Boolean).join(' · ') || ' '}</div>;
}

export interface Layout {
  pages: PageLayout[];
  units: Map<string, Unit>;
  firstHeader: boolean;
  colH: [number, number];
}

/**
 * 실제 높이를 측정해 쪽을 나눈다. 바뀐 단위만 다시 재고,
 * 측정은 requestAnimationFrame으로 나눠 화면이 멈추지 않게 한다.
 */
export function useLayout(units: Unit[], c: PrintConfig, firstHeader: boolean): { layout: Layout | null; measurer: ReactElement } {
  const ck = configKey(c);
  const cache = useRef<{ ck: string; m: Map<string, number> }>({ ck, m: new Map() });
  if (cache.current.ck !== ck) cache.current = { ck, m: new Map() };
  const els = useRef(new Map<string, HTMLElement>());
  const hdr = useRef<{ big: HTMLElement | null; small: HTMLElement | null }>({ big: null, small: null });
  const [ver, setVer] = useState(0);
  const [hdrH, setHdrH] = useState<[number, number]>([0, 0]);
  const [fontTick, setFontTick] = useState(0);

  useEffect(() => {
    const f = document.fonts;
    if (!f) return;
    let t: ReturnType<typeof setTimeout>;
    const again = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        cache.current = { ck: cache.current.ck, m: new Map() };
        setFontTick((x) => x + 1);
      }, 60);
    };
    f.ready.then(again);
    f.addEventListener('loadingdone', again);
    return () => {
      clearTimeout(t);
      f.removeEventListener('loadingdone', again);
    };
  }, []);

  useLayoutEffect(() => {
    const m = cache.current.m;
    const b = hdr.current.big?.getBoundingClientRect().height ?? 0;
    const s = hdr.current.small?.getBoundingClientRect().height ?? 0;
    if (b !== hdrH[0] || s !== hdrH[1]) setHdrH([b, s]);
    const missing = units.filter((u) => !m.has(u.key));
    if (!missing.length) {
      setVer((v) => v + 1);
      return;
    }
    let i = 0;
    let raf = 0;
    let cancelled = false;
    const step = () => {
      if (cancelled) return;
      const t0 = performance.now();
      while (i < missing.length && performance.now() - t0 < 8) {
        const u = missing[i++];
        const el = els.current.get(u.key);
        if (el) m.set(u.key, el.getBoundingClientRect().height);
      }
      if (i < missing.length) raf = requestAnimationFrame(step);
      else setVer((v) => v + 1);
    };
    // 처음 몇 개는 바로 재서(작은 변경은 한 프레임 안에) 반영
    step();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [units, ck, fontTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const layout = useMemo<Layout | null>(() => {
    const m = cache.current.m;
    if (!units.every((u) => m.has(u.key))) return null;
    const base = contentHeight(c) * MM_PX;
    const firstH = base - (firstHeader ? hdrH[0] : hdrH[1]);
    const restH = base - hdrH[1];
    const pages = paginate(units.map((u) => ({ key: u.key, h: m.get(u.key)!, gap: u.gap, split: u.split, keepNext: u.keepNext })), {
      cols: c.cols, firstH, restH, lineH: lineHeightPx(c),
    });
    return { pages, units: new Map(units.map((u) => [u.key, u])), firstHeader, colH: [firstH, restH] };
  }, [ver, hdrH, firstHeader]); // eslint-disable-line react-hooks/exhaustive-deps

  // 직전 결과를 들고 있다가 새 결과가 나오면 바꾼다(깜빡임 방지)
  const lastRef = useRef<Layout | null>(null);
  if (layout) lastRef.current = layout;

  const setRef = (k: string) => (el: HTMLElement | null) => {
    if (el) els.current.set(k, el);
    else els.current.delete(k);
  };

  const measurer = createPortal(
    <div className="paper paper-flow measure" aria-hidden style={paperVars(c)}>
      <div style={{ width: `${contentWidth(c)}mm` }}>
        <div ref={(el) => { hdr.current.big = el; }} className="flow-root"><BigHeader c={c} /></div>
        <div ref={(el) => { hdr.current.small = el; }} className="flow-root"><SmallHeader c={c} /></div>
      </div>
      <div style={{ width: `${colWidth(c)}mm` }}>
        {units.map((u) => <MeasureBox key={u.key} k={u.key} el={u.el} setRef={setRef} />)}
      </div>
    </div>,
    document.body,
  );
  return { layout: lastRef.current, measurer };
}

const MeasureBox = memo(function MeasureBox({ k, el, setRef }: { k: string; el: ReactElement; setRef: (k: string) => (e: HTMLElement | null) => void }) {
  return <div ref={setRef(k)} className="flow-root">{el}</div>;
}, (a, b) => a.k === b.k && a.el === b.el);

export interface FragProps {
  f: Frag;
  u: Unit;
  editing: boolean;
  dropMark: 'before' | 'after' | null;
  interactive: boolean;
}

export const FragView = memo(function FragView(p: FragProps) {
  return p.interactive ? <InteractiveFrag {...p} /> : <FragBody {...p} />;
});

function fragStyle(f: Frag, u: Unit): CSSProperties {
  const partial = !(f.first && f.last);
  return { height: partial ? f.h : undefined, marginBottom: f.last ? u.gap : 0 };
}
function fragClass({ f, editing, dropMark }: FragProps) {
  return `frag ${!(f.first && f.last) ? 'cut' : ''} ${editing ? 'editing' : ''} ${dropMark ? `drop-${dropMark}` : ''}`;
}
function FragInner({ f, u }: { f: Frag; u: Unit }) {
  return <div className="frag-in flow-root" style={f.off ? { transform: `translateY(${-f.off}px)` } : undefined}>{u.el}</div>;
}

function FragBody(p: FragProps) {
  return <div className={fragClass(p)} style={fragStyle(p.f, p.u)}><FragInner f={p.f} u={p.u} /></div>;
}

/** 미리보기 조각: 누르면 제작 칸에서 열고, 끌면 순서를 바꾼다 */
function InteractiveFrag(p: FragProps) {
  const { f, u } = p;
  const id = u.itemId;
  const drag = useDraggable({ id: `pv:${f.key}@${f.off}`, data: { type: 'pv', ids: id ? [id] : [] }, disabled: !id });
  const drop = useDroppable({ id: `pvd:${f.key}@${f.off}`, data: { zone: 'pv', id: id ?? null, first: f.first, last: f.last }, disabled: !id });
  const ref = (el: HTMLElement | null) => {
    drag.setNodeRef(el);
    drop.setNodeRef(el);
  };
  return (
    <div ref={ref} {...(id ? drag.listeners : {})} className={fragClass(p)} style={{ ...fragStyle(f, u), opacity: drag.isDragging ? 0.4 : undefined }}
      data-item={id} data-first={f.first ? '1' : undefined} title={id ? '눌러서 고치기 · 끌어서 순서 바꾸기' : undefined}>
      <FragInner f={f} u={u} />
    </div>
  );
}

export interface PageProps {
  page: PageLayout;
  index: number;
  total: number;
  c: PrintConfig;
  layout: Layout;
  bigHeader: boolean;
  editingId?: string | null;
  drop?: { id: string; before: boolean } | null;
  interactive?: boolean;
  colH: number;
}

export const PageView = memo(function PageView({ page, index, total, c, layout, bigHeader, editingId, drop, interactive = false, colH }: PageProps) {
  return (
    <div className="page" style={{ width: `${c.pageW}mm`, height: `${c.pageH}mm` }} data-page={index + 1}>
      <div className="page-in paper-flow" style={{
        ...paperVars(c),
        paddingTop: `${c.margin.top}mm`, paddingLeft: `${c.margin.left}mm`, paddingRight: `${c.margin.right}mm`,
      }}>
        {bigHeader ? <BigHeader c={c} /> : <SmallHeader c={c} />}
        <div className={`cols cols-${c.cols}`} style={{ height: colH, columnGap: `${c.colGap}mm` }}>
          {Array.from({ length: c.cols }, (_, ci) => (
            <div className="col" key={ci}>
              {(page.cols[ci] ?? []).map((f) => {
                const u = layout.units.get(f.key);
                if (!u) return null;
                const dm = drop && u.itemId === drop.id && (drop.before ? f.first : f.last) ? (drop.before ? 'before' : 'after') : null;
                return <FragView key={`${f.key}@${f.off}`} f={f} u={u} editing={!!editingId && u.itemId === editingId} dropMark={dm} interactive={interactive} />;
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="pno" style={{ bottom: `${Math.max(4, c.margin.bottom / 2 - 2)}mm` }}>{index + 1} / {total}</div>
    </div>
  );
});
