import { memo, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useDraggable } from '@dnd-kit/core';
import { useStore, actions, useExam } from '../ui/store';
import { useUI } from '../ui/uiState';
import { itemPreview, itemSearchText, itemTitle } from '../model/items';
import type { Item } from '../model/types';
import { toast } from '../ui/toast';
import { textDialog } from '../ui/dialogs';
import { deleteWithUndo, openItem, removeFromExamWithUndo } from '../ui/commands';

type Kind = 'all' | 'p' | 'q';
type Sort = 'recent' | 'title' | 'kind';

export function Library({ dragEnabled, onCollapse }: { dragEnabled: boolean; onCollapse?: () => void }) {
  const items = useStore((s) => s.data!.items);
  const order = useStore((s) => s.data!.order);
  const editingId = useStore((s) => s.editingId);
  const exam = useExam();
  const selected = useUI((s) => s.selected);
  const selectMode = useUI((s) => s.selectMode);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [tags, setTags] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>('recent');
  const anchor = useRef<string | null>(null);

  const allTags = useMemo(() => {
    const m = new Map<string, number>();
    for (const id of order) for (const t of items[id]?.tags ?? []) m.set(t, (m.get(t) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).map(([t]) => t);
  }, [items, order]);

  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    let out = order.map((id) => items[id]).filter((it): it is Item => !!it)
      .filter((it) => kind === 'all' || it.type === kind)
      .filter((it) => tags.every((t) => it.tags.includes(t)))
      .filter((it) => !words.length || words.every((w) => itemSearchText(it).includes(w)));
    if (sort === 'recent') out = [...out].sort((a, b) => b.mtime - a.mtime);
    else if (sort === 'title') out = [...out].sort((a, b) => itemTitle(a).localeCompare(itemTitle(b), 'ko'));
    else out = [...out].sort((a, b) => (a.type === b.type ? 0 : a.type === 'p' ? -1 : 1));
    return out;
  }, [items, order, q, kind, tags, sort]);

  const inExam = useMemo(() => new Set(exam.list), [exam.list]);
  const scroller = useRef<HTMLDivElement>(null);
  const v = useVirtualizer({ count: list.length, getScrollElement: () => scroller.current, estimateSize: () => 118, overscan: 6, getItemKey: (i) => list[i].id });

  const setSel = (ids: string[]) => useUI.setState({ selected: ids, selectMode: ids.length ? useUI.getState().selectMode : false });
  const onCard = (it: Item, e: React.MouseEvent | React.KeyboardEvent) => {
    const multi = e.ctrlKey || e.metaKey;
    if (e.shiftKey && anchor.current) {
      const a = list.findIndex((x) => x.id === anchor.current);
      const b = list.findIndex((x) => x.id === it.id);
      if (a >= 0 && b >= 0) {
        const [s, t] = a < b ? [a, b] : [b, a];
        setSel([...new Set([...selected, ...list.slice(s, t + 1).map((x) => x.id)])]);
        return;
      }
    }
    if (multi || selectMode) {
      anchor.current = it.id;
      setSel(selected.includes(it.id) ? selected.filter((x) => x !== it.id) : [...selected, it.id]);
      return;
    }
    anchor.current = it.id;
    if (selected.length) setSel([]);
    openItem(it.id);
  };

  const toggleExam = (it: Item) => {
    if (inExam.has(it.id)) removeFromExamWithUndo([it.id]);
    else actions.addToExam([it.id]);
  };

  const onLongPress = (it: Item) => {
    useUI.setState({ selectMode: true, selected: [...new Set([...selected, it.id])] });
  };

  const bulkAdd = () => {
    actions.addToExam(selected);
    toast(`${selected.length}개를 시험지에 넣었어요`);
    setSel([]);
  };
  const bulkTag = async () => {
    const t = await textDialog('태그 붙이기', '붙일 태그', '', '붙이기');
    if (t) {
      actions.addTags(selected, t);
      toast(`${selected.length}개에 ‘${t.trim()}’ 태그를 붙였어요`);
    }
  };
  const bulkDel = () => {
    deleteWithUndo(selected);
    setSel([]);
  };

  const add = (k: 'p' | 'q') => {
    actions.addItem(k);
    openItem(useStore.getState().editingId!);
  };

  return (
    <section className="panel p-lib" aria-label="문항 보관함">
      <div className="panel-h">
        <h2><span className="step" aria-hidden>1</span>보관함</h2>
        <span style={{ flex: 1 }} />
        <button className="btn sm" type="button" onClick={() => add('p')} title="새 지문 만들기">＋ 지문</button>
        <button className="btn sm primary" type="button" onClick={() => add('q')} title="새 문항 만들기">＋ 문항</button>
        {onCollapse && <button className="btn sm icon ghost" type="button" title="보관함 접기" aria-label="보관함 접기" onClick={onCollapse}>◂</button>}
      </div>
      <div className="lib-tools">
        <input type="search" placeholder="제목·태그·본문·선지 검색" aria-label="보관함 검색" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="lib-row">
          <div className="seg" role="group" aria-label="종류">
            {([['all', '전체'], ['p', '지문'], ['q', '문항']] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>
            ))}
          </div>
          <select aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="recent">최근 수정</option>
            <option value="title">제목</option>
            <option value="kind">종류</option>
          </select>
        </div>
        {allTags.length > 0 && (
          <div className="chips" role="group" aria-label="태그 필터">
            {allTags.slice(0, 24).map((t) => (
              <button key={t} type="button" className="chip" aria-pressed={tags.includes(t)}
                onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}>#{t}</button>
            ))}
          </div>
        )}
      </div>
      {selected.length > 0 && (
        <div className="selbar" role="region" aria-label="선택한 항목">
          <b>{selected.length}개 선택</b>
          <button className="btn sm" type="button" onClick={bulkAdd}>시험지에 넣기</button>
          <button className="btn sm" type="button" onClick={bulkTag}>태그 붙이기</button>
          <button className="btn sm danger" type="button" onClick={bulkDel}>삭제</button>
          <button className="btn sm ghost" type="button" onClick={() => setSel([])}>선택 해제</button>
        </div>
      )}
      <div ref={scroller} className="lib-list" data-testid="lib-list">
        {order.length === 0 ? (
          <div className="empty">
            <p>＋ 문항으로 첫 문항을 만들어 보세요</p>
            <button className="btn primary" type="button" onClick={() => add('q')}>＋ 문항</button>
          </div>
        ) : list.length === 0 ? (
          <div className="empty"><p>찾는 항목이 없어요. 검색어나 필터를 바꿔 보세요.</p></div>
        ) : (
          <div role="list" aria-label="보관함 항목" style={{ height: v.getTotalSize(), position: 'relative' }}>
            {v.getVirtualItems().map((vi) => {
              const it = list[vi.index];
              return (
                <div key={vi.key} data-index={vi.index} ref={v.measureElement} role="listitem"
                  style={{ position: 'absolute', top: 0, left: 0, right: 0, transform: `translateY(${vi.start}px)` }}>
                  <Card it={it} open={editingId === it.id} sel={selected.includes(it.id)} inExam={inExam.has(it.id)}
                    dragIds={selected.includes(it.id) ? selected : [it.id]} dragEnabled={dragEnabled}
                    onClick={onCard} onToggle={toggleExam} onLongPress={onLongPress} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

interface CardProps {
  it: Item; open: boolean; sel: boolean; inExam: boolean; dragIds: string[]; dragEnabled: boolean;
  onClick: (it: Item, e: React.MouseEvent | React.KeyboardEvent) => void;
  onToggle: (it: Item) => void;
  onLongPress: (it: Item) => void;
}

const Card = memo(function Card({ it, open, sel, inExam, dragIds, dragEnabled, onClick, onToggle, onLongPress }: CardProps) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `lib:${it.id}`, data: { type: 'lib', ids: dragIds }, disabled: !dragEnabled });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const long = useRef(false);
  const title = itemTitle(it);
  const startPress = (e: React.PointerEvent) => {
    if (e.pointerType !== 'touch' || dragEnabled) return;
    long.current = false;
    timer.current = setTimeout(() => {
      long.current = true;
      onLongPress(it);
    }, 500);
  };
  const endPress = () => timer.current && clearTimeout(timer.current);
  return (
    <div ref={setNodeRef} {...(dragEnabled ? listeners : {})}
      className={`card ${open ? 'open' : ''} ${sel ? 'sel' : ''} ${isDragging ? 'dragging' : ''}`}
      onPointerDownCapture={startPress} onPointerUp={endPress} onPointerCancel={endPress} onPointerMove={(e) => e.pointerType === 'touch' && Math.abs(e.movementY) > 4 && endPress()}
      onClick={(e) => { if (long.current) { long.current = false; return; } onClick(it, e); }}
      data-testid={`card-${it.id}`}>
      <div className="card-h">
        <span className={`badge ${it.type}`}>{it.type === 'p' ? '지문' : '문항'}</span>
        <button type="button" className="card-t" aria-pressed={sel} aria-current={open ? 'true' : undefined}
          title={`${title} — 눌러서 고치기 (Ctrl·Shift: 여러 개 선택)`}>{title}</button>
      </div>
      <p className="card-p">{itemPreview(it) || '내용 없음'}</p>
      <div className="card-m">
        {it.type === 'q' && (
          <>
            <span className={`dot ${it.ans >= 0 ? 'ok' : 'no'}`} title={it.ans >= 0 ? '정답 지정됨' : '정답 미지정'}>{it.ans >= 0 ? '정답' : '정답 없음'}</span>
            <span>{it.pts > 0 ? `${it.pts}점` : '배점 없음'}</span>
          </>
        )}
        {it.tags.slice(0, 3).map((t) => <span key={t} className="tag">#{t}</span>)}
        <button type="button" className={`btn sm card-add ${inExam ? 'in-exam' : ''}`}
          title={inExam ? '시험지에 들어 있어요 (누르면 빼기)' : '시험지 끝에 넣기'}
          aria-label={inExam ? `✓ 시험지 — 누르면 빼기 · ${title}` : `＋ 시험지 — 넣기 · ${title}`}
          onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); onToggle(it); }}>
          {inExam ? '✓ 시험지' : '＋ 시험지'}
        </button>
      </div>
    </div>
  );
});
