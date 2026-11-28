import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore, useExam, actions } from '../ui/store';
import { useUI, type DocKind, type ViewMode } from '../ui/uiState';
import { useDebounced } from '../ui/hooks';
import { setPref } from '../ui/prefs';
import { currentExam, examIssues, examTotals, ISSUE_LABEL, type IssueKind } from '../model/exam';
import { MM_PX, printConfig, type PrintConfig } from '../model/print';
import { answerUnits, examUnits } from './units';
import { lineHeightPx, PageView, useLayout, type Layout } from './layout';
import { openItem } from '../ui/commands';

export interface DocPages { list: { layout: Layout; page: number; c: PrintConfig; big: boolean }[] }

/** 미리보기·인쇄가 함께 쓰는 쪽 나눔 결과 */
export function useDocs() {
  const raw = useStore((s) => s.data!);
  const data = useDebounced(raw, 150);
  const exam = currentExam(data);
  const c = useMemo(() => printConfig(exam), [exam]);
  const kc = useMemo(() => ({ ...c, cols: 1 as const }), [c]);
  const lh = lineHeightPx(c);
  const qGap = lh * c.questionGap;
  const eUnits = useMemo(() => examUnits(exam, data.items, { lineH: lh, qGap }), [exam, data.items, lh, qGap]);
  const kUnits = useMemo(() => answerUnits(exam, data.items), [exam, data.items]);
  const e = useLayout(eUnits, c, true);
  const k = useLayout(kUnits, kc, false);
  const stale = raw !== data;
  const pages = useCallback((doc: DocKind): DocPages => {
    const list: DocPages['list'] = [];
    if (doc !== 'key' && e.layout) e.layout.pages.forEach((_, i) => list.push({ layout: e.layout!, page: i, c, big: i === 0 }));
    if (doc !== 'exam' && k.layout) k.layout.pages.forEach((_, i) => list.push({ layout: k.layout!, page: i, c: kc, big: false }));
    return { list };
  }, [e.layout, k.layout, c, kc]);
  return { pages, measurers: <>{e.measurer}{k.measurer}</>, ready: !!e.layout && !!k.layout && !stale, c, examPages: e.layout?.pages.length ?? 0 };
}

const Z_MIN = 0.5;
const Z_MAX = 2;
const clampZ = (z: number) => Math.round(Math.max(Z_MIN, Math.min(Z_MAX, z)) * 100) / 100;

export function Preview({ docs, full = false }: { docs: ReturnType<typeof useDocs>; full?: boolean }) {
  const doc = useUI((s) => s.doc);
  const view = useUI((s) => s.view);
  const zoomRaw = useUI((s) => s.zoom);
  const thumbs = useUI((s) => s.thumbs);
  const page = useUI((s) => s.page);
  const compOpen = useUI((s) => s.compOpen);
  const scrollReq = useUI((s) => s.scrollReq);
  const editingId = useStore((s) => s.editingId);
  const drop = useUI((s) => (s.drop?.zone === 'pv' ? s.drop : null));
  const { list } = docs.pages(doc);
  const total = list.length;
  const scroller = useRef<HTMLDivElement>(null);
  const pageW = docs.c.pageW * MM_PX;
  const pageH = docs.c.pageH * MM_PX;

  const fit = useCallback((kind: 'page' | 'width') => {
    const el = scroller.current;
    if (!el) return 1;
    const w = el.clientWidth - 40;
    const h = el.clientHeight - 40;
    const n = view === 'spread' ? 2 : 1;
    const zw = (w - (n - 1) * 20) / (pageW * n);
    return clampZ(kind === 'width' ? zw : Math.min(zw, h / pageH));
  }, [view, pageW, pageH]);

  const setZoom = useCallback((z: number) => {
    const el = scroller.current;
    const nz = clampZ(z);
    const cur = useUI.getState().zoom || 1;
    if (el) {
      // 화면 가운데를 기준으로 확대/축소
      const cx = (el.scrollLeft + el.clientWidth / 2) / cur;
      const cy = (el.scrollTop + el.clientHeight / 2) / cur;
      requestAnimationFrame(() => {
        el.scrollLeft = cx * nz - el.clientWidth / 2;
        el.scrollTop = cy * nz - el.clientHeight / 2;
      });
    }
    useUI.setState({ zoom: nz });
    setPref('zoom', nz);
  }, []);

  useLayoutEffect(() => {
    if (!zoomRaw) useUI.setState({ zoom: fit('width') });
  }, [zoomRaw, fit]);
  const zoom = zoomRaw || 1;

  // Ctrl+휠 확대
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom((useUI.getState().zoom || 1) * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [setZoom]);

  // 두 손가락 확대
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: useUI.getState().zoom || 1 };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      useUI.setState({ zoom: clampZ(pinch.current.z * (d / pinch.current.d)) });
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2 && pinch.current) {
      pinch.current = null;
      setPref('zoom', useUI.getState().zoom);
    }
  };

  // 현재 쪽 추적(연속·펼침)
  const onScroll = () => {
    if (view === 'single') return;
    const el = scroller.current!;
    const wraps = el.querySelectorAll<HTMLElement>(':scope > .pv-pages > .pg-wrap');
    const mid = el.scrollTop + el.clientHeight / 3;
    let cur = 0;
    wraps.forEach((w, i) => { if (w.offsetTop <= mid) cur = i; });
    if (cur !== useUI.getState().page) useUI.setState({ page: cur });
  };

  const goPage = (i: number) => {
    const p = Math.max(0, Math.min(total - 1, i));
    useUI.setState({ page: p });
    if (view !== 'single') {
      const w = scroller.current?.querySelectorAll<HTMLElement>(':scope > .pv-pages > .pg-wrap')[p];
      w?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  };

  // 편집 중인 문항 위치로 자동 스크롤
  const lastReq = useRef(0);
  useEffect(() => {
    if (!scrollReq || scrollReq.n === lastReq.current || !list.length) return;
    const idx = list.findIndex((p) => p.layout.pages[p.page].cols.some((col) => col.some((f) => p.layout.units.get(f.key)?.itemId === scrollReq.id)));
    if (idx < 0) return;
    lastReq.current = scrollReq.n;
    if (view === 'single') {
      useUI.setState({ page: idx });
      return;
    }
    requestAnimationFrame(() => {
      const el = scroller.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(scrollReq.id)}"]`);
      const box = scroller.current;
      if (!el || !box) return;
      const r = el.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      if (r.top < b.top || r.bottom > b.bottom) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  }, [scrollReq, list, view]);

  useEffect(() => {
    if (page >= total && total > 0) useUI.setState({ page: total - 1 });
  }, [page, total]);

  const shown = view === 'single' ? list.slice(page, page + 1).map((p) => ({ p, i: page })) : list.map((p, i) => ({ p, i }));
  const setView = (v: ViewMode) => {
    useUI.setState({ view: v });
    setPref('view', v);
  };

  const onClick = (e: React.MouseEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-item]');
    if (el?.dataset.item) openItem(el.dataset.item);
  };

  return (
    <div className="pv">
      <div className="pv-bar" role="toolbar" aria-label="미리보기">
        {!full && <h2 className="pv-h"><span className="step" aria-hidden>3</span>시험지</h2>}
        {!full && (
          <button type="button" className="btn sm" aria-pressed={compOpen} title="구성 목록·설정 열고 닫기"
            onClick={() => { const v = !compOpen; useUI.setState({ compOpen: v }); setPref('compOpen', v); }}>☰ 구성</button>
        )}
        <div className="seg" role="group" aria-label="볼 문서">
          {([['exam', '문제지'], ['key', '정답지'], ['both', '문제지+정답지']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={doc === k} onClick={() => useUI.setState({ doc: k, page: 0 })}>{l}</button>
          ))}
        </div>
        <div className="seg wide-only" role="group" aria-label="보기 방식">
          {([['single', '한 쪽씩'], ['spread', '두 쪽 펼침'], ['scroll', '연속']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>
          ))}
        </div>
        <span className="sp" />
        <div className="zoom" role="group" aria-label="확대/축소">
          <button type="button" className="btn sm icon" aria-label="축소" title="축소 (Ctrl+휠)" onClick={() => setZoom(zoom - 0.1)}>−</button>
          <output aria-live="polite" aria-label="확대 비율">{Math.round(zoom * 100)}%</output>
          <button type="button" className="btn sm icon" aria-label="확대" title="확대 (Ctrl+휠)" onClick={() => setZoom(zoom + 0.1)}>＋</button>
          <button type="button" className="btn sm" title="한 쪽이 다 보이게" onClick={() => setZoom(fit('page'))}>쪽 맞춤</button>
          <button type="button" className="btn sm wide-only" title="폭에 맞추기" onClick={() => setZoom(fit('width'))}>폭 맞춤</button>
        </div>
        <button type="button" className="btn sm wide-only" aria-pressed={thumbs} title="쪽 썸네일 보이기/숨기기"
          onClick={() => { useUI.setState({ thumbs: !thumbs }); setPref('thumbs', !thumbs); }}>썸네일</button>
        <button type="button" className="btn sm" aria-label={full ? '닫기 (Esc)' : '전체 화면'} title={full ? '전체 화면 닫기 (Esc)' : '전체 화면 미리보기'}
          onClick={() => useUI.setState({ full: !full })}>{full ? '닫기 (Esc)' : '⛶'}<span className="wide-only">{full ? '' : ' 전체 화면'}</span></button>
      </div>
      <CheckBar pages={docs.examPages} />
      <div ref={scroller} className="pv-scroll" data-testid="pv-scroll" tabIndex={0} role="region" aria-label="시험지 미리보기 (화살표로 스크롤)" onScroll={onScroll} onClick={onClick}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        {!docs.ready && <span className="pv-busy" aria-live="polite">쪽 나누는 중…</span>}
        <div className={`pv-pages ${view}`} style={view === 'spread' ? { gridTemplateColumns: `repeat(2, ${pageW * zoom}px)` } : undefined} data-testid="pages" data-pages={total}>
          {total === 0 && <p style={{ color: '#fff' }}>쪽을 나누고 있어요…</p>}
          {shown.map(({ p, i }) => (
            <ScaledPage key={`${p.layout === list[0]?.layout ? 'e' : 'k'}${p.page}`} z={zoom} w={pageW} h={pageH} current={!full && view !== 'single' && i === page && total > 1 && false}>
              <PageView page={p.layout.pages[p.page]} index={i} total={total} c={p.c} layout={p.layout} bigHeader={p.big}
                editingId={editingId} drop={drop && drop.id ? { id: drop.id, before: drop.before } : null} interactive colH={p.layout.colH[p.page === 0 ? 0 : 1]} />
            </ScaledPage>
          ))}
        </div>
      </div>
      {view === 'single' && total > 0 && (
        <div className="pv-nav">
          <button type="button" className="btn sm" disabled={page <= 0} onClick={() => goPage(page - 1)} aria-label="이전 쪽">◀ 이전</button>
          <span aria-live="polite">{page + 1} / {total}쪽</span>
          <button type="button" className="btn sm" disabled={page >= total - 1} onClick={() => goPage(page + 1)} aria-label="다음 쪽">다음 ▶</button>
        </div>
      )}
      {thumbs && total > 0 && (
        <nav className="thumbs wide-only" aria-label="쪽 썸네일">
          {list.map((p, i) => (
            <button key={i} type="button" className="thumb" aria-current={i === page} aria-label={`${i + 1}쪽으로`} onClick={() => goPage(i)}>
              <ScaledPage z={0.14} w={pageW} h={pageH}>
                <PageView page={p.layout.pages[p.page]} index={i} total={total} c={p.c} layout={p.layout} bigHeader={p.big} colH={p.layout.colH[p.page === 0 ? 0 : 1]} />
              </ScaledPage>
              <span>{i + 1}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

function ScaledPage({ z, w, h, children, current }: { z: number; w: number; h: number; children: React.ReactNode; current?: boolean }) {
  return (
    <div className={`pg-wrap ${current ? 'cur' : ''}`} style={{ width: w * z, height: h * z }}>
      <div style={{ transform: `scale(${z})`, transformOrigin: '0 0', width: w, height: h }}>{children}</div>
    </div>
  );
}

/** 점검 표시줄 */
const CheckBar = memo(function CheckBar({ pages }: { pages: number }) {
  const exam = useExam();
  const items = useStore((s) => s.data!.items);
  const issues = useMemo(() => examIssues(exam, items), [exam, items]);
  const { count, pts } = examTotals(exam, items);
  const [cursor, setCursor] = useState<Record<string, number>>({});
  const byKind = new Map<IssueKind, string[]>();
  for (const i of issues) byKind.set(i.kind, [...(byKind.get(i.kind) ?? []), i.id]);
  const go = (k: IssueKind) => {
    const ids = byKind.get(k)!;
    const n = (cursor[k] ?? 0) % ids.length;
    setCursor({ ...cursor, [k]: n + 1 });
    openItem(ids[n]);
  };
  const diff = exam.target != null ? Math.round((pts - exam.target) * 10) / 10 : null;
  return (
    <div className="check" role="status" aria-label="내보내기 전 점검" data-testid="checkbar">
      <span className="stat"><b>{pages}</b>쪽 · <b>{count}</b>문항 · 총 <b>{pts}</b>점</span>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--muted)' }}>목표
        <input className="tgt" type="number" min={0} max={1000} step={1} value={exam.target ?? ''} placeholder="—" aria-label="목표 총점"
          onChange={(e) => actions.setExam({ target: e.target.value === '' ? null : Math.max(0, Math.min(1000, Number(e.target.value))) }, 'target')} />점
      </label>
      {diff !== null && diff !== 0 && <span className="diff">{diff > 0 ? `${diff}점 많음` : `${-diff}점 모자람`}</span>}
      {diff === 0 && <span className="ok">목표와 같음 ✓</span>}
      <span style={{ flex: 1 }} />
      {issues.length === 0 ? <span className="ok">점검 이상 없음 ✓</span> : (
        [...byKind.entries()].map(([k, ids], i) => (
          <span key={k}>{i > 0 && <span aria-hidden> · </span>}
            <button type="button" className="iss" title={`눌러서 ${ISSUE_LABEL[k]} 문항으로 이동`} onClick={() => go(k)}>{ISSUE_LABEL[k]} {ids.length}</button>
          </span>
        ))
      )}
    </div>
  );
});

/** 인쇄(PDF)용: 보이는 쪽과 똑같은 쪽을 그대로 찍는다 */
export function PrintRoot({ docs }: { docs: ReturnType<typeof useDocs> }) {
  const printing = useUI((s) => s.printing);
  if (!printing) return null;
  const { list } = docs.pages(printing);
  return createPortal(
    <div className="print-root" data-testid="print-root" data-pages={list.length}>
      {list.map((p, i) => (
        <PageView key={i} page={p.layout.pages[p.page]} index={i} total={list.length} c={p.c} layout={p.layout} bigHeader={p.big} colH={p.layout.colH[p.page === 0 ? 0 : 1]} />
      ))}
    </div>,
    document.body,
  );
}

