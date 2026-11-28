import { newId } from './ids';
import { emptyDoc, docText, docIsEmpty, type Doc } from './sanitize';
import type { Item, Passage, Question, Exam } from './types';

export const DEFAULT_INST = '다음 글을 읽고 물음에 답하시오.';

export function newPassage(): Passage {
  return { id: newId(), type: 'p', title: '', tags: [], inst: DEFAULT_INST, body: emptyDoc(), mtime: Date.now() };
}

export function newQuestion(): Question {
  return {
    id: newId(), type: 'q', title: '', tags: [], stem: emptyDoc(), pass: null, bogi: null,
    order: ['pass', 'bogi'], choices: Array.from({ length: 5 }, () => emptyDoc()),
    ans: -1, pts: 2, expl: '', mtime: Date.now(),
  };
}

export function newExam(title = '국어 영역', sub = ''): Exam {
  return {
    id: newId(), title, sub, cols: true, fontSize: 11, lineHeight: 1.6, showKey: false, list: [],
    margins: { top: 15, bottom: 15, left: 15, right: 15 }, target: null,
  };
}

/** 선지를 지울 때 정답 인덱스 보정 */
export function adjustAnsOnRemove(ans: number, removed: number): number {
  if (ans === removed) return -1;
  if (ans > removed) return ans - 1;
  return ans;
}

/** 선지를 옮길 때 정답 인덱스 보정 */
export function adjustAnsOnMove(ans: number, from: number, to: number): number {
  if (ans < 0) return ans;
  if (ans === from) return to;
  if (from < ans && to >= ans) return ans - 1;
  if (from > ans && to <= ans) return ans + 1;
  return ans;
}

export function removeChoice(q: Question, idx: number): Question {
  if (q.choices.length <= 2 || idx < 0 || idx >= q.choices.length) return q;
  return { ...q, choices: q.choices.filter((_, i) => i !== idx), ans: adjustAnsOnRemove(q.ans, idx) };
}

export function insertChoice(q: Question, at = q.choices.length): Question {
  if (q.choices.length >= 7) return q;
  const choices = [...q.choices];
  choices.splice(at, 0, emptyDoc());
  return { ...q, choices, ans: q.ans >= at ? q.ans + 1 : q.ans };
}

export function itemTitle(it: Item): string {
  if (it.title.trim()) return it.title.trim();
  const text = (it.type === 'p' ? docText(it.body, ' ') : docText(it.stem, ' ')).replace(/\s+/g, ' ').trim();
  return text.slice(0, 40) || (it.type === 'p' ? '(빈 지문)' : '(빈 문항)');
}

export function itemPreview(it: Item): string {
  const d: Doc | null = it.type === 'p' ? it.body : (it.pass ?? it.bogi ?? null);
  const parts = it.type === 'q' ? [docText(it.stem, ' '), d ? docText(d, ' ') : ''] : [docText(d, ' ')];
  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 160);
}

const textCache = new WeakMap<Item, string>();
export function itemSearchText(it: Item): string {
  let t = textCache.get(it);
  if (t === undefined) {
    const parts = [it.title, it.tags.join(' ')];
    if (it.type === 'p') parts.push(it.inst, docText(it.body));
    else {
      parts.push(docText(it.stem), docText(it.pass), docText(it.bogi), ...it.choices.map((c) => docText(c)), it.expl);
    }
    t = parts.join('\n').toLowerCase();
    textCache.set(it, t);
  }
  return t;
}

export function cloneItem(it: Item): Item {
  const copy = structuredClone(it) as Item;
  copy.id = newId();
  copy.title = `${it.title.trim() || itemTitle(it)} (복제)`;
  copy.mtime = Date.now();
  return copy;
}

export { docIsEmpty };
