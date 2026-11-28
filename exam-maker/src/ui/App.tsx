import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  DndContext, DragOverlay, PointerSensor, TouchSensor, useSensor, useSensors, pointerWithin,
  type CollisionDetection, type DragEndEvent, type DragMoveEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { useStore, actions } from './store';
import { useUI, type Tab } from './uiState';
import { useSize, type Size } from './hooks';
import { prefs, setPref } from './prefs';
import { TopBar } from './TopBar';
import { Library } from '../library/Library';
import { ItemEditor } from '../editor/ItemEditor';
import { FormatToolbar } from '../editor/FormatToolbar';
import { Composition, Settings } from '../exam/Composition';
import { Preview, PrintRoot, useDocs } from '../exam/Preview';
import { DialogHost } from './dialogs';
import { ToastHost, toast } from './toast';
import { Tour, maybeStartTour } from './Tour';
import { LockScreen } from './LockScreen';
import { openShortcuts } from './settings';
import { loadStored, scheduleSave, isLockEnabled, lockNow, flushSave } from '../storage/persist';
import type { Envelope } from '../storage/crypto';
import { sampleData } from '../model/sample';
import { currentExam } from '../model/exam';
import { itemTitle } from '../model/items';
import type { AppData } from '../model/types';
import { applyTheme } from './theme';

type Boot = { kind: 'loading' } | { kind: 'locked'; env: Envelope } | { kind: 'ready' };

export function App() {
  const [boot, setBoot] = useState<Boot>({ kind: 'loading' });
  const load = useStore((s) => s.load);

  const start = (d: AppData, first = false) => {
    load(d);
    setBoot({ kind: 'ready' });
    if (first) maybeStartTour();
  };

  useEffect(() => {
    applyTheme();
    loadStored().then((r) => {
      if (r.kind === 'plain') start(r.data);
      else if (r.kind === 'locked') setBoot({ kind: 'locked', env: r.env });
      else {
        start(sampleData(), true);
        if (r.kind === 'broken') toast('저장본을 읽지 못해 예시로 시작했어요. 백업 파일이 있으면 불러오기 하세요.');
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 자동 저장(0.4초 디바운스)
  useEffect(() => useStore.subscribe((s, prev) => {
    if (s.data && s.data !== prev.data) scheduleSave(s.data, prefs().autosave !== false);
  }), []);

  // 자동 잠금
  useEffect(() => {
    if (boot.kind !== 'ready') return;
    let last = Date.now();
    const touch = () => { last = Date.now(); };
    const evs = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    const t = setInterval(async () => {
      if (!isLockEnabled()) return;
      if (Date.now() - last > (prefs().idleMin ?? 10) * 60_000) {
        await lockNow();
        useStore.getState().load(null);
        const r = await loadStored();
        if (r.kind === 'locked') setBoot({ kind: 'locked', env: r.env });
      }
    }, 15_000);
    const onHide = () => { flushSave(); };
    window.addEventListener('pagehide', onHide);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
      clearInterval(t);
      window.removeEventListener('pagehide', onHide);
    };
  }, [boot.kind]);

  if (boot.kind === 'loading') return <div className="lock"><p>불러오는 중…</p></div>;
  if (boot.kind === 'locked') {
    return (
      <>
        <LockScreen env={boot.env} onUnlock={(d) => start(d)} onReset={() => start(sampleData(), true)} />
        <DialogHost />
      </>
    );
  }
  return <Workspace />;
}

function Workspace() {
  const size = useSize();
  const tab = useUI((s) => s.tab);
  const full = useUI((s) => s.full);
  const docs = useDocs();
  const [overlay, setOverlay] = useState<string | null>(null);

  useGlobalKeys(size);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );
  const startPt = useRef({ x: 0, y: 0 });

  const onStart = (e: DragStartEvent) => {
    const ev = e.activatorEvent as PointerEvent & TouchEvent;
    const t = ev.touches?.[0] ?? ev;
    startPt.current = { x: t.clientX, y: t.clientY };
    const ids = (e.active.data.current?.ids as string[] | undefined) ?? [];
    const d = useStore.getState().data!;
    setOverlay(ids.length > 1 ? `${itemTitle(d.items[ids[0]])} 외 ${ids.length - 1}개` : ids[0] && d.items[ids[0]] ? itemTitle(d.items[ids[0]]) : null);
    if (useUI.getState().drawer && e.active.data.current?.type === 'lib') useUI.setState({ drawer: false });
  };
  const onMove = (e: DragMoveEvent | DragOverEvent) => {
    const over = e.over;
    if (!over || !over.data.current?.zone) return useUI.getState().drop && useUI.setState({ drop: null });
    const y = startPt.current.y + e.delta.y;
    const id = (over.data.current.id as string | null) ?? null;
    const before = id === null ? true : y < over.rect.top + over.rect.height / 2;
    const cur = useUI.getState().drop;
    if (!cur || cur.id !== id || cur.before !== before || cur.zone !== over.data.current.zone) useUI.setState({ drop: { id, before, zone: over.data.current.zone } });
  };
  const onEnd = (e: DragEndEvent) => {
    setOverlay(null);
    onMove(e);
    const drop = useUI.getState().drop;
    useUI.setState({ drop: null });
    const type = e.active.data.current?.type as string | undefined;
    const ids = (e.active.data.current?.ids as string[] | undefined) ?? [];
    if (!type || !ids.length || !drop || !e.over?.data.current?.zone) return;
    if (type !== 'lib' && type !== 'comp' && type !== 'pv') return;
    const d = useStore.getState().data!;
    const exam = currentExam(d);
    actions.placeInExam(ids, beforeIdFor(exam.list, ids, drop.id, drop.before, d));
    if (type === 'lib') toast(ids.length > 1 ? `${ids.length}개를 시험지에 넣었어요` : '시험지에 넣었어요');
  };

  return (
    <DndContext sensors={sensors} collisionDetection={collide} onDragStart={onStart} onDragMove={onMove} onDragOver={onMove} onDragEnd={onEnd}
      onDragCancel={() => { setOverlay(null); useUI.setState({ drop: null }); }}
      autoScroll={{ threshold: { x: 0.1, y: 0.15 }, acceleration: 12 }}
      accessibility={{ screenReaderInstructions: { draggable: '스페이스나 길게 눌러 끌고, 놓을 자리에서 놓으세요.' } }}>
      <div className={`app ${size}`} style={{ height: '100%' }}>
        <TopBar />
        <Panels size={size} tab={tab} docs={docs} />
        {size === 'narrow' && <BottomTabs tab={tab} />}
      </div>
      <FormatToolbar />
      <ToastHost />
      <DialogHost />
      <Tour />
      {docs.measurers}
      <PrintRoot docs={docs} />
      {full && <FullPreview docs={docs} />}
      <DragOverlay dropAnimation={null}>{overlay ? <div className="dragchip">{overlay}</div> : null}</DragOverlay>
    </DndContext>
  );
}

/** 포인터 아래의 놓을 자리 중 가장 작은(가장 구체적인) 것 */
const collide: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.sort((a, b) => {
    const ra = args.droppableRects.get(a.id);
    const rb = args.droppableRects.get(b.id);
    return (ra ? ra.width * ra.height : 0) - (rb ? rb.width * rb.height : 0);
  });
};

/** 놓을 자리 → 그 앞에 끼울 id. 지문 묶음을 끌 때는 다른 묶음을 쪼개지 않는다 */
export function beforeIdFor(list: string[], ids: string[], target: string | null, before: boolean, d: AppData): string | null {
  if (target === null) return null;
  const moving = new Set(ids);
  const isGroup = ids.length > 1 && d.items[ids[0]]?.type === 'p';
  let i = list.indexOf(target);
  if (i < 0) return null;
  if (isGroup) {
    // 대상이 속한 묶음(지문 + 뒤따르는 문항)의 처음·끝으로 맞춤
    const type = (k: number) => d.items[list[k]]?.type;
    let s = i;
    while (s > 0 && type(s) === 'q') s--;
    if (type(s) !== 'p') s = i;
    let e = s;
    if (type(s) === 'p') while (e + 1 < list.length && type(e + 1) === 'q') e++;
    i = before ? s : e;
  }
  if (before) {
    let j = i;
    while (j < list.length && moving.has(list[j])) j++;
    return list[j] ?? null;
  }
  let j = i + 1;
  while (j < list.length && moving.has(list[j])) j++;
  return list[j] ?? null;
}

function useGlobalKeys(size: Size) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const inDialog = !!document.querySelector('dialog[open]');
      if (mod && !e.altKey && (k === 'z' || k === 'y')) {
        const t = e.target as HTMLElement;
        if (inDialog && t.closest('dialog')) return;
        e.preventDefault();
        e.stopPropagation();
        if (k === 'y' || e.shiftKey) useStore.getState().redo();
        else useStore.getState().undo();
        return;
      }
      if (inDialog) return;
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
      if (e.key === 'Escape' && useUI.getState().full) {
        useUI.setState({ full: false });
        return;
      }
      if (!typing && e.key === '?') {
        e.preventDefault();
        openShortcuts();
        return;
      }
      if (e.altKey && !mod && ['1', '2', '3'].includes(e.key)) {
        e.preventDefault();
        const tab = (['lib', 'edit', 'exam'] as Tab[])[Number(e.key) - 1];
        if (size === 'narrow') useUI.setState({ tab });
        if (size === 'mid' && tab === 'lib') useUI.setState({ drawer: true });
        requestAnimationFrame(() => {
          const sel = { lib: '[aria-label="문항 보관함"] input[type=search]', edit: '[aria-label="문항 제작"] .pm, [aria-label="문항 제작"] button', exam: '[aria-label="시험지"] button' }[tab];
          document.querySelector<HTMLElement>(sel)?.focus();
        });
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [size]);
}

function Resizer({ cssVar, min, max, initial, prefKey, label }: { cssVar: string; min: number; max: number; initial: number; prefKey: 'libW' | 'editW'; label: string }) {
  const [w, setW] = useState(() => Math.max(min, Math.min(max, prefs()[prefKey] ?? initial)));
  const [drag, setDrag] = useState(false);
  useEffect(() => {
    document.documentElement.style.setProperty(cssVar, `${w}px`);
  }, [w, cssVar]);
  const onDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = w;
    setDrag(true);
    const move = (ev: PointerEvent) => setW(Math.max(min, Math.min(max, w0 + ev.clientX - x0)));
    const up = (ev: PointerEvent) => {
      setDrag(false);
      const nw = Math.max(min, Math.min(max, w0 + ev.clientX - x0));
      setPref(prefKey, nw);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' ? -24 : e.key === 'ArrowRight' ? 24 : 0;
    if (!d) return;
    e.preventDefault();
    const nw = Math.max(min, Math.min(max, w + d));
    setW(nw);
    setPref(prefKey, nw);
  };
  return (
    <div role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={w} aria-valuemin={min} aria-valuemax={max} tabIndex={0}
      title={`${label} (끌거나 ← → 키)`} className={`resizer ${drag ? 'drag' : ''}`} onPointerDown={onDown} onKeyDown={onKey} />
  );
}

function Panels({ size, tab, docs }: { size: Size; tab: Tab; docs: ReturnType<typeof useDocs> }) {
  const drawer = useUI((s) => s.drawer);
  const [collapsed, setCollapsed] = useState(!!prefs().libCollapsed);
  const exam = <ExamPanel docs={docs} narrow={size === 'narrow'} />;
  if (size === 'narrow') {
    return (
      <main className="main narrow" id="main">
        {tab === 'lib' && <Library dragEnabled={false} />}
        {tab === 'edit' && <ItemEditor />}
        {tab === 'exam' && exam}
      </main>
    );
  }
  const toggleLib = (v: boolean) => {
    setCollapsed(v);
    setPref('libCollapsed', v);
  };
  if (size === 'mid') {
    return (
      <main className="main" id="main">
        <div className="rail"><button className="btn sm" type="button" aria-expanded={drawer} title="보관함 열기 (Alt+1)" onClick={() => useUI.setState({ drawer: true })}>📚 보관함</button></div>
        {drawer && (
          <>
            <div className="drawer-bg" onClick={() => useUI.setState({ drawer: false })} aria-hidden />
            <div className="drawer" onKeyDown={(e) => e.key === 'Escape' && useUI.setState({ drawer: false })}>
              <Library dragEnabled />
            </div>
          </>
        )}
        <ItemEditor />
        <Resizer cssVar="--editW" min={380} max={900} initial={460} prefKey="editW" label="제작 칸 너비" />
        {exam}
      </main>
    );
  }
  return (
    <main className="main" id="main">
      {collapsed ? (
        <div className="rail"><button className="btn sm" type="button" aria-expanded={false} title="보관함 펴기" onClick={() => toggleLib(false)}>📚 보관함 ▸</button></div>
      ) : (
        <>
          <Library dragEnabled onCollapse={() => toggleLib(true)} />
          <Resizer cssVar="--libW" min={240} max={520} initial={280} prefKey="libW" label="보관함 너비" />
        </>
      )}
      <ItemEditor />
      <Resizer cssVar="--editW" min={380} max={900} initial={480} prefKey="editW" label="제작 칸 너비" />
      {exam}
    </main>
  );
}

function ExamPanel({ docs, narrow }: { docs: ReturnType<typeof useDocs>; narrow: boolean }) {
  const compOpen = useUI((s) => s.compOpen);
  const [narrowOpen, setNarrowOpen] = useState(false);
  const open = narrow ? narrowOpen : compOpen;
  useEffect(() => {
    if (!narrow) return;
    return useUI.subscribe((s, p) => { if (s.compOpen !== p.compOpen) setNarrowOpen((v) => !v); });
  }, [narrow]);
  return (
    <section className="panel p-exam" aria-label="시험지">
      <div className="exam-wrap" style={{ position: 'relative' }}>
        {open && <aside className="comp" aria-label="시험지 구성과 설정">
          <div className="panel-h" style={{ minHeight: 48 }}>
            <h2>구성과 설정</h2>
            <button className="btn sm ghost" type="button" style={{ marginLeft: 'auto' }} title="구성 닫기"
              onClick={() => (narrow ? setNarrowOpen(false) : (useUI.setState({ compOpen: false }), setPref('compOpen', false)))}>닫기</button>
          </div>
          <div style={{ overflow: 'auto', flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <Settings />
            <Composition />
          </div>
        </aside>}
        <Preview docs={docs} />
      </div>
    </section>
  );
}

function FullPreview({ docs }: { docs: ReturnType<typeof useDocs> }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button')?.focus();
  }, []);
  return <div ref={ref} className="full" role="dialog" aria-modal="true" aria-label="전체 화면 미리보기"><Preview docs={docs} full /></div>;
}

function BottomTabs({ tab }: { tab: Tab }) {
  const editing = useStore((s) => s.editingId);
  const tabs: [Tab, string, string, ReactNode?][] = [['lib', '📚', '보관함'], ['edit', '✎', '제작', editing ? null : null], ['exam', '📄', '시험지']];
  return (
    <nav className="tabs" aria-label="화면 전환">
      <div role="tablist" aria-label="화면" className="tabs-in">
        {tabs.map(([k, i, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => useUI.setState({ tab: k })}>
            <span className="ti" aria-hidden>{i}</span>{l}
          </button>
        ))}
      </div>
    </nav>
  );
}
