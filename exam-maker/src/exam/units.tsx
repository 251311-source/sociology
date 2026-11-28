import type { ReactElement } from 'react';
import type { AppData, Exam, Item, PMNode } from '../model/types';
import { examEntries, rangeLabel } from '../model/exam';
import { CIRCLED } from '../model/numbering';
import { Block, PassageHead, QuestionView } from './render';
import { labelMap, objId } from './labels';

export interface Unit {
  key: string;
  itemId?: string;
  el: ReactElement;
  split?: boolean;
  keepNext?: boolean;
  /** 단위 뒤 간격(px) */
  gap: number;
}

export interface UnitOpts {
  lineH: number;
  qGap: number;
}

/** 같은 키면 같은 요소 객체를 돌려줘서 React가 다시 그리지 않게 한다 */
const elCache = new Map<string, ReactElement>();
function cached(key: string, make: () => ReactElement): ReactElement {
  let el = elCache.get(key);
  if (!el) {
    el = make();
    elCache.set(key, el);
    if (elCache.size > 5000) elCache.delete(elCache.keys().next().value!);
  }
  return el;
}

export function examUnits(exam: Exam, items: Record<string, Item>, o: UnitOpts): Unit[] {
  const out: Unit[] = [];
  const ents = examEntries(exam, items);
  ents.forEach((e, ei) => {
    const v = objId(e.item);
    const nextIsQ = ents[ei + 1]?.item.type === 'q';
    if (e.item.type === 'p') {
      const p = e.item;
      const r = rangeLabel(e.range);
      const hk = `ph:${e.id}:${v}:${r}`;
      out.push({ key: hk, itemId: e.id, el: cached(hk, () => <PassageHead p={p} range={r} />), keepNext: true, gap: 0 });
      const l = labelMap(p);
      p.body.content.forEach((n: PMNode, i: number) => {
        const k = `pb:${e.id}:${v}:${i}`;
        const last = i === p.body.content.length - 1;
        out.push({
          key: k, itemId: e.id, el: cached(k, () => <Block n={n} l={l} indent />),
          split: n.type === 'paragraph' || n.type === 'bracketSection',
          gap: last ? o.qGap : 0,
        });
      });
    } else {
      const q = e.item;
      const k = `q:${e.id}:${v}:${e.num}`;
      out.push({ key: k, itemId: e.id, el: cached(k, () => <QuestionView q={q} num={e.num} />), gap: nextIsQ || !ents[ei + 1] ? o.qGap : o.qGap * 1.5 });
    }
  });
  return out;
}

export function AnswerHead() {
  return (
    <table className="akey akey-h"><colgroup><col className="c1" /><col className="c2" /><col className="c3" /><col /></colgroup>
      <tbody><tr><th>번호</th><th>정답</th><th>배점</th><th>해설</th></tr></tbody>
    </table>
  );
}

export function answerUnits(exam: Exam, items: Record<string, Item>): Unit[] {
  const out: Unit[] = [];
  out.push({ key: 'ak-title', el: cached('ak-title', () => <p className="ak-title">정답과 해설</p>), gap: 6 });
  out.push({ key: 'ak-head', el: cached('ak-head', () => <AnswerHead />), gap: 0 });
  for (const e of examEntries(exam, items)) {
    if (e.item.type !== 'q') continue;
    const q = e.item;
    const k = `ak:${e.id}:${objId(q)}:${e.num}`;
    out.push({
      key: k, itemId: e.id, gap: 0,
      el: cached(k, () => (
        <table className="akey"><colgroup><col className="c1" /><col className="c2" /><col className="c3" /><col /></colgroup>
          <tbody><tr>
            <td>{e.num}</td>
            <td className={q.ans < 0 ? 'warn' : ''}>{q.ans < 0 ? '⚠ 미지정' : CIRCLED[q.ans]}</td>
            <td>{q.pts > 0 ? `${q.pts}점` : '—'}</td>
            <td className="ak-ex">{q.expl}</td>
          </tr></tbody>
        </table>
      )),
    });
  }
  return out;
}

export type DocKind = 'exam' | 'key' | 'both';

export function headerKey(d: AppData, exam: Exam) {
  void d;
  return `${exam.sub}\u0000${exam.title}`;
}
