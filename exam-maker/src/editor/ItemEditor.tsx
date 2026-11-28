import { useEffect, useState, type ReactNode } from 'react';
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import type { Editor } from '@tiptap/core';
import { RichEditor } from './RichEditor';
import { actions, useStore, useExam } from '../ui/store';
import type { BlockKindT, Doc, Passage, Question } from '../model/types';
import { CIRCLED } from '../model/numbering';
import { insertChoice, removeChoice } from '../model/items';
import { docFromText, docIsEmpty, emptyDoc } from '../model/sanitize';
import { focusEditor, lastRich, registry } from './active';
import { appendTable } from './tables';
import { deleteWithUndo, removeFromExamWithUndo } from '../ui/commands';
import { requestScroll } from '../ui/uiState';

export function ItemEditor() {
  const id = useStore((s) => s.editingId);
  const item = useStore((s) => (s.editingId ? s.data!.items[s.editingId] : undefined));
  if (!id || !item) {
    return (
      <section className="panel p-edit" aria-label="문항 제작">
        <div className="panel-h"><h2><span className="step" aria-hidden>2</span>제작</h2></div>
        <div className="empty">
          <p>보관함에서 카드를 누르면 여기서 고칠 수 있어요.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" type="button" onClick={() => actions.addItem('p')}>＋ 지문</button>
            <button className="btn primary" type="button" onClick={() => actions.addItem('q')}>＋ 문항</button>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="panel p-edit" aria-label="문항 제작">
      {item.type === 'q' ? <QuestionEditor key={id} q={item} /> : <PassageEditor key={id} p={item} />}
    </section>
  );
}

function Meta({ id, title, tags, kind }: { id: string; title: string; tags: string[]; kind: 'p' | 'q' }) {
  const [t, setT] = useState(tags.join(', '));
  useEffect(() => setT(tags.join(', ')), [tags]);
  const commit = () => {
    const next = [...new Set(t.split(/[,，#]/).map((x) => x.trim()).filter(Boolean))].slice(0, 30);
    if (next.join('\u0000') !== tags.join('\u0000')) actions.updateItem(id, (it) => ({ ...it, tags: next }));
  };
  return (
    <div className="meta">
      <label className="field">제목(보관함에만 보임)
        <input type="text" value={title} placeholder={kind === 'p' ? '예: 망각의 쓸모' : '예: 망각 — 내용 일치'} maxLength={200}
          onChange={(e) => actions.updateItem(id, (it) => ({ ...it, title: e.target.value }), `title:${id}`)} />
      </label>
      <label className="field">태그(쉼표로 구분)
        <input type="text" value={t} placeholder="예: 독서, 내용 일치" onChange={(e) => setT(e.target.value)} onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), commit())} />
      </label>
    </div>
  );
}

function Tools({ id, children }: { id: string; children?: ReactNode }) {
  const exam = useExam();
  const inExam = exam.list.includes(id);
  return (
    <div className="edit-tools" role="toolbar" aria-label="문항 도구">
      {children}
      <span className="sp" />
      <button className="btn sm" type="button" title={inExam ? '시험지에서 빼기' : '시험지 끝에 넣기'}
        onClick={() => (inExam ? removeFromExamWithUndo([id]) : (actions.addToExam([id]), requestScroll(id)))}>
        {inExam ? '✓ 시험지' : '＋ 시험지에 넣기'}
      </button>
      <button className="btn sm" type="button" title="변형 문항용으로 복제" onClick={() => actions.duplicate(id)}>복제</button>
      <button className="btn sm danger" type="button" title="보관함과 모든 시험지에서 삭제" onClick={() => deleteWithUndo([id])}>삭제</button>
    </div>
  );
}

function insertTableInto(id: string, fallback: () => void) {
  const lr = lastRich;
  if (lr && lr.key.startsWith(`${id}:`) && !lr.editor.isDestroyed && registry.get(lr.key) === lr.editor) {
    lr.editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: false }).run();
  } else fallback();
}

/* ───────── 지문 ───────── */
function PassageEditor({ p }: { p: Passage }) {
  const id = p.id;
  return (
    <>
      <div className="panel-h"><h2><span className="step" aria-hidden>2</span>제작 · <span className="badge p">지문</span></h2></div>
      <Tools id={id}>
        <button className="btn sm" type="button" title="지문 안에 표 넣기(문법 문제용)"
          onClick={() => insertTableInto(id, () => actions.updatePassage(id, (x) => ({ ...x, body: appendTable(x.body) })))}>표 넣기</button>
      </Tools>
      <div className="panel-b edit-b">
        <Meta id={id} title={p.title} tags={p.tags} kind="p" />
        <div className="sheet">
          <div className="blk">
            <div className="blk-side"><span className="blk-name">발문</span></div>
            <div className="blk-main">
              <input type="text" aria-label="지문 발문" className="inst" value={p.inst} maxLength={500}
                onChange={(e) => actions.updatePassage(id, (x) => ({ ...x, inst: e.target.value }), `inst:${id}`)}
                style={{ fontFamily: 'var(--serif)', background: '#fff', color: '#111', borderColor: '#ddd' }} />
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#666' }}>시험지에서는 앞에 [1～3]처럼 문항 범위가 자동으로 붙어요.</p>
            </div>
          </div>
          <div className="blk">
            <div className="blk-side"><span className="blk-name">지문</span></div>
            <div className="blk-main">
              <RichEditor ekey={`${id}:body`} kind="rich" className="body" label="지문 본문" placeholder="지문을 쓰거나 붙여 넣으세요. 글자를 끌어 선택하면 서식 메뉴가 나와요."
                value={p.body} onChange={(d) => actions.updatePassage(id, (x) => ({ ...x, body: d }), `body:${id}`)} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* ───────── 문항 ───────── */
const NAME: Record<BlockKindT, string> = { pass: '지문', bogi: '〈보기〉' };

function QuestionEditor({ q }: { q: Question }) {
  const id = q.id;
  const phrases = useStore((s) => s.data!.phrases);
  const upd = (fn: (x: Question) => Question, key?: string) => actions.updateQuestion(id, fn, key);
  const blocks = q.order.filter((k) => q[k]);

  const addBlock = (k: BlockKindT, at?: number) => {
    upd((x) => {
      if (x[k]) return x;
      const others = x.order.filter((o) => o !== k && x[o]);
      const pos = at ?? others.length;
      const order = [...others];
      order.splice(pos, 0, k);
      for (const o of x.order) if (!order.includes(o)) order.push(o);
      return { ...x, [k]: emptyDoc(), order: order as BlockKindT[] };
    });
    focusEditor(`${id}:${k}`);
  };
  const addTable = (near?: BlockKindT) => {
    const target = near && q[near] ? near : q.bogi ? 'bogi' : q.pass ? 'pass' : 'bogi';
    const ed = registry.get(`${id}:${target}`);
    if (ed && !ed.isDestroyed) ed.chain().focus('end').insertTable({ rows: 3, cols: 3, withHeaderRow: false }).run();
    else upd((x) => ({ ...x, [target]: appendTable(x[target]), order: x.order.includes(target) ? x.order : [...x.order, target] }));
  };
  const addChoice = (at = q.choices.length) => {
    if (q.choices.length >= 7) return;
    upd((x) => insertChoice(x, at));
    focusEditor(`${id}:c:${at}`, 'start');
  };
  const delChoice = (i: number) => upd((x) => removeChoice(x, i));
  const setAns = (i: number) => upd((x) => ({ ...x, ans: x.ans === i ? -1 : i }));

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }));
  const onDragEnd = (e: DragEndEvent) => {
    const from = e.active.data.current?.k as BlockKindT | undefined;
    const to = e.over?.data.current?.k as BlockKindT | undefined;
    if (from && to && from !== to) swap();
  };
  const swap = () => upd((x) => ({ ...x, order: [x.order[1], x.order[0]] }));

  const choiceKeys = (i: number) => (e: KeyboardEvent, ed: Editor): boolean => {
    const { from, to, empty } = ed.state.selection;
    const size = ed.state.doc.content.size;
    if (e.isComposing) return false;
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (i < q.choices.length - 1) focusEditor(`${id}:c:${i + 1}`, 'start');
      else addChoice();
      return true;
    }
    if (e.key === 'Backspace' && empty && from <= 1 && docIsEmpty(ed.getJSON() as Doc) && q.choices.length > 2) {
      e.preventDefault();
      delChoice(i);
      focusEditor(`${id}:c:${Math.max(0, i - 1)}`, 'end');
      return true;
    }
    if (e.key === 'ArrowUp' && empty && from <= 1 && i > 0) {
      e.preventDefault();
      focusEditor(`${id}:c:${i - 1}`, 'end');
      return true;
    }
    if (e.key === 'ArrowDown' && empty && to >= size - 1 && i < q.choices.length - 1) {
      e.preventDefault();
      focusEditor(`${id}:c:${i + 1}`, 'start');
      return true;
    }
    return false;
  };

  const plus = (pos: number, opts: { choiceAt?: number; near?: BlockKindT }) => (
    <Plus>
      {!q.pass && <button type="button" onClick={() => addBlock('pass', pos)}>＋ 지문</button>}
      {!q.bogi && <button type="button" onClick={() => addBlock('bogi', pos)}>＋ 〈보기〉</button>}
      {q.choices.length < 7 && <button type="button" onClick={() => addChoice(opts.choiceAt)}>＋ 선지</button>}
      <button type="button" onClick={() => addTable(opts.near)}>＋ 표</button>
    </Plus>
  );

  return (
    <>
      <div className="panel-h"><h2><span className="step" aria-hidden>2</span>제작 · <span className="badge">문항</span></h2></div>
      <Tools id={id}>
        <button className="btn sm" type="button" disabled={!!q.pass} title="문항 전용 지문 넣기" onClick={() => addBlock('pass')}>지문 넣기</button>
        <button className="btn sm" type="button" disabled={!!q.bogi} title="〈보기〉 상자 넣기" onClick={() => addBlock('bogi')}>〈보기〉 넣기</button>
        <button className="btn sm" type="button" disabled={q.choices.length >= 7} title="선지 넣기(최대 7개)" onClick={() => addChoice()}>선지 넣기</button>
        <button className="btn sm" type="button" title="지문·〈보기〉 안에 표 넣기"
          onClick={() => insertTableInto(id, () => addTable())}>표 넣기</button>
      </Tools>
      <div className="panel-b edit-b">
        <Meta id={id} title={q.title} tags={q.tags} kind="q" />
        <div className="sheet" data-testid="sheet">
          <div className="blk">
            <div className="blk-side"><span className="blk-name">발문</span></div>
            <div className="blk-main">
              <RichEditor ekey={`${id}:stem`} className="stem" label="발문" placeholder="발문을 쓰세요. 예: 윗글의 내용과 일치하지 않는 것은?"
                value={q.stem} onChange={(d) => upd((x) => ({ ...x, stem: d }), `stem:${id}`)} />
              {docIsEmpty(q.stem) && phrases.length > 0 && (
                <div className="phrases" role="group" aria-label="자주 쓰는 발문">
                  {phrases.map((ph) => (
                    <button key={ph} type="button" onClick={() => { upd((x) => ({ ...x, stem: docFromText(ph) })); focusEditor(`${id}:stem`); }}>{ph}</button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <DndContext sensors={sensors} onDragEnd={onDragEnd}>
            {plus(0, { near: blocks[0] })}
            {blocks.map((k, i) => (
              <div key={k}>
                <MovableBlock k={k} canMove={blocks.length > 1} onSwap={swap}
                  onDelete={() => upd((x) => ({ ...x, [k]: null }))}>
                  <RichEditor ekey={`${id}:${k}`} kind="rich" className={k === 'bogi' ? 'bogi-ed' : 'body'} label={NAME[k]}
                    placeholder={k === 'bogi' ? '〈보기〉 내용을 쓰세요.' : '이 문항에만 쓰는 지문을 쓰세요.'}
                    value={q[k]!} onChange={(d) => upd((x) => ({ ...x, [k]: d }), `${k}:${id}`)} />
                </MovableBlock>
                {plus(i + 1, { near: k })}
              </div>
            ))}
          </DndContext>
          <div className="blk">
            <div className="blk-side"><span className="blk-name">선지</span><span style={{ fontSize: 12, color: '#555', marginTop: 4, textAlign: 'center' }}>번호를 눌러 정답</span></div>
            <div className="blk-main">
              <div role="list" aria-label="선지">
              {q.choices.map((c, i) => (
                <div key={i} role="listitem">
                  <div className="choice">
                    <button type="button" className={`num ${q.ans === i ? 'ans' : ''}`} aria-pressed={q.ans === i}
                      aria-label={`${i + 1}번을 정답으로${q.ans === i ? ' (정답, 누르면 해제)' : ''}`} title={q.ans === i ? '정답 (누르면 해제)' : '정답으로 지정'}
                      onClick={() => setAns(i)}>{CIRCLED[i]}</button>
                    <RichEditor ekey={`${id}:c:${i}`} label={`선지 ${i + 1}`} placeholder={i === 0 ? 'Enter: 다음 선지 · 빈 선지에서 Backspace: 지우기' : ''}
                      value={c} onChange={(d) => upd((x) => ({ ...x, choices: x.choices.map((cc, j) => (j === i ? d : cc)) }), `c:${id}:${i}`)}
                      onKeyDown={choiceKeys(i)} />
                    <button type="button" className="x" aria-label={`선지 ${i + 1} 지우기`} title="선지 지우기 (최소 2개)" disabled={q.choices.length <= 2}
                      onClick={() => delChoice(i)}>✕</button>
                  </div>
                </div>
              ))}
              </div>
              {q.choices.length < 7 && (
                <button type="button" className="btn sm ghost" style={{ marginLeft: 52, color: '#444' }} onClick={() => addChoice()}>＋ 선지</button>
              )}
            </div>
          </div>
        </div>
        <div className="foot">
          <label className="field">배점(0.5 단위)
            <input type="number" min={0} max={100} step={0.5} value={q.pts}
              onChange={(e) => {
                const n = Math.round(Math.max(0, Math.min(100, Number(e.target.value) || 0)) * 2) / 2;
                upd((x) => ({ ...x, pts: n }), `pts:${id}`);
              }} />
          </label>
          <label className="field">해설(정답지에만 나옴)
            <textarea rows={3} value={q.expl} maxLength={5000} onChange={(e) => upd((x) => ({ ...x, expl: e.target.value }), `expl:${id}`)} />
          </label>
        </div>
      </div>
    </>
  );
}

function Plus({ children }: { children: ReactNode }) {
  return <div className="plus" role="group" aria-label="이 자리에 넣기"><div className="plus-in">{children}</div></div>;
}

function MovableBlock({ k, canMove, onSwap, onDelete, children }: { k: BlockKindT; canMove: boolean; onSwap: () => void; onDelete: () => void; children: ReactNode }) {
  const drag = useDraggable({ id: `blk:${k}`, data: { k }, disabled: !canMove });
  const drop = useDroppable({ id: `blkd:${k}`, data: { k } });
  return (
    <div ref={drop.setNodeRef} className={`blk ${drop.isOver && !drag.isDragging ? 'drop-over' : ''}`} style={drag.isDragging ? { opacity: 0.5 } : undefined}>
      <div className="blk-side">
        <span className="blk-name">{NAME[k]}</span>
        {canMove && (
          <button ref={drag.setNodeRef} {...drag.listeners} {...drag.attributes} type="button" className="handle"
            aria-label={`${NAME[k]} 순서 바꾸기 (↑↓)`} title="끌어서 순서 바꾸기 (↑↓ 키도 됨)"
            onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); onSwap(); } }}>⠿</button>
        )}
      </div>
      <div className="blk-main">{children}</div>
      <button type="button" className="x blk-del" aria-label={`${NAME[k]} 지우기`} title={`${NAME[k]} 지우기`} onClick={onDelete}>✕</button>
    </div>
  );
}
