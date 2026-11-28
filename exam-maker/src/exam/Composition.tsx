import { memo, useMemo } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { actions, useExam, useStore } from '../ui/store';
import { useUI } from '../ui/uiState';
import { examEntries, examTotals, groupList } from '../model/exam';
import { itemTitle } from '../model/items';
import type { Item } from '../model/types';
import { openItem, removeFromExamWithUndo } from '../ui/commands';

export function Settings() {
  const exam = useExam();
  const set = actions.setExam;
  return (
    <details className="set" open>
      <summary>시험지 설정</summary>
      <div className="comp-set">
        <div className="row">
          <label className="field">시험명<input type="text" value={exam.sub} placeholder="예: 1학기 중간고사" maxLength={100} onChange={(e) => set({ sub: e.target.value }, 'sub')} /></label>
          <label className="field">영역명<input type="text" value={exam.title} placeholder="예: 국어 영역" maxLength={100} onChange={(e) => set({ title: e.target.value }, 'title')} /></label>
        </div>
        <div className="range">
          <span>글자</span>
          <input type="range" min={11} max={20} step={0.5} value={exam.fontSize} aria-label="글자 크기" onChange={(e) => set({ fontSize: Number(e.target.value) }, 'fs')} />
          <output>{exam.fontSize}pt</output>
          <span>줄 간격</span>
          <input type="range" min={1.2} max={2.4} step={0.1} value={exam.lineHeight} aria-label="줄 간격" onChange={(e) => set({ lineHeight: Math.round(Number(e.target.value) * 10) / 10 }, 'lh')} />
          <output>{Math.round(exam.lineHeight * 100)}%</output>
        </div>
        <div className="row">
          <label className="check"><input type="checkbox" checked={exam.cols} onChange={(e) => set({ cols: e.target.checked })} />2단</label>
          <label className="check"><input type="checkbox" checked={exam.showKey} onChange={(e) => set({ showKey: e.target.checked })} />정답·해설 붙이기</label>
        </div>
        <details className="set">
          <summary>여백(mm)</summary>
          <div className="row">
            {(['top', 'bottom', 'left', 'right'] as const).map((k) => (
              <label key={k} className="field" style={{ minWidth: 56 }}>{{ top: '위', bottom: '아래', left: '왼쪽', right: '오른쪽' }[k]}
                <input type="number" min={5} max={40} step={1} value={exam.margins[k]}
                  onChange={(e) => {
                    const n = Math.max(5, Math.min(40, Math.round(Number(e.target.value) || 15)));
                    set({ margins: { ...exam.margins, [k]: n } }, `m-${k}`);
                  }} />
              </label>
            ))}
          </div>
        </details>
      </div>
    </details>
  );
}

export function Composition() {
  const exam = useExam();
  const items = useStore((s) => s.data!.items);
  const editingId = useStore((s) => s.editingId);
  const drop = useUI((s) => (s.drop?.zone === 'comp' ? s.drop : null));
  const ents = useMemo(() => examEntries(exam, items), [exam, items]);
  const nums = useMemo(() => new Map(ents.map((e) => [e.id, e.num])), [ents]);
  const groups = useMemo(() => groupList(exam, items), [exam, items]);
  const { count, pts } = examTotals(exam, items);
  const end = useDroppable({ id: 'comp:end', data: { zone: 'comp', id: null } });

  return (
    <div className="comp-list" data-testid="comp-list" aria-label="시험지 구성">
      <p style={{ margin: '4px 4px 6px', fontSize: 14, color: 'var(--ink-2)' }}>
        <b>구성</b> · {count}문항 · 총 {pts}점
      </p>
      {groups.length === 0 && (
        <div ref={end.setNodeRef} className={`comp-empty ${end.isOver ? 'over' : ''}`}>보관함 카드를 여기로 끌어 오거나 [＋ 시험지]를 누르세요.</div>
      )}
      {groups.map((g) => {
        const head = items[g[0]];
        return (
          <div key={g[0]} className={`grp ${head?.type === 'p' ? '' : 'solo'}`}>
            {g.map((id) => (
              <Row key={id} it={items[id]} num={nums.get(id) ?? 0} group={id === g[0] && head?.type === 'p' ? g : [id]}
                editing={editingId === id} mark={drop && drop.id === id ? (drop.before ? 'before' : 'after') : null}
                first={exam.list[0] === id} last={exam.list[exam.list.length - 1] === id} />
            ))}
          </div>
        );
      })}
      {groups.length > 0 && <div ref={end.setNodeRef} style={{ height: 48 }} className={drop && drop.id === null ? 'drop-line before' : ''} />}
    </div>
  );
}

const Row = memo(function Row({ it, num, group, editing, mark, first, last }: { it: Item; num: number; group: string[]; editing: boolean; mark: 'before' | 'after' | null; first: boolean; last: boolean }) {
  const drag = useDraggable({ id: `comp:${it.id}`, data: { type: 'comp', ids: group } });
  const drop = useDroppable({ id: `compd:${it.id}`, data: { zone: 'comp', id: it.id } });
  const title = itemTitle(it);
  return (
    <div ref={drop.setNodeRef} className={`row-i ${it.type} ${editing ? 'editing' : ''} ${mark ? `drop-line ${mark}` : ''}`}
      style={drag.isDragging ? { opacity: 0.4 } : undefined} data-testid={`row-${it.id}`}>
      <button ref={drag.setNodeRef} {...drag.listeners} {...drag.attributes} type="button" className="hd"
        aria-label={`${title} ${group.length > 1 ? '묶음 ' : ''}끌어서 옮기기`} title={group.length > 1 ? '묶음째 끌어서 옮기기' : '끌어서 옮기기'}>⠿</button>
      <span className="no">{it.type === 'q' ? `${num}.` : <span className="badge p">지문</span>}</span>
      <button type="button" className="tt" title={`${title} — 눌러서 고치기`} onClick={() => openItem(it.id)}>{title}</button>
      <span className="acts">
        {it.type === 'q' && (
          <input className="pts" type="number" min={0} max={100} step={0.5} value={it.pts} aria-label={`${num}번 배점`} title="배점"
            onChange={(e) => {
              const n = Math.round(Math.max(0, Math.min(100, Number(e.target.value) || 0)) * 2) / 2;
              actions.updateQuestion(it.id, (q) => ({ ...q, pts: n }), `pts:${it.id}`);
            }} />
        )}
        <button type="button" aria-label={`${title} 위로`} title="위로" disabled={first} onClick={() => actions.moveInExam(it.id, -1)}>↑</button>
        <button type="button" aria-label={`${title} 아래로`} title="아래로" disabled={last} onClick={() => actions.moveInExam(it.id, 1)}>↓</button>
        <button type="button" aria-label={`${title} 시험지에서 빼기`} title="시험지에서 빼기" onClick={() => removeFromExamWithUndo([it.id])}>✕</button>
      </span>
    </div>
  );
});
