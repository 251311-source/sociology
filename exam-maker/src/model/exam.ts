import { docIsEmpty } from './sanitize';
import type { AppData, Exam, Item, Question } from './types';

export interface Entry {
  id: string;
  item: Item;
  /** 문항 번호(1부터). 지문은 0 */
  num: number;
  /** 지문 앞 범위 [시작, 끝] — 뒤따르는 문항이 없으면 null */
  range: [number, number] | null;
}

/** 시험지 구성 → 번호·지문 범위 계산 */
export function examEntries(exam: Exam, items: Record<string, Item>): Entry[] {
  const out: Entry[] = [];
  let n = 0;
  for (const id of exam.list) {
    const item = items[id];
    if (!item) continue;
    if (item.type === 'q') out.push({ id, item, num: ++n, range: null });
    else out.push({ id, item, num: 0, range: null });
  }
  for (let i = 0; i < out.length; i++) {
    if (out[i].item.type !== 'p') continue;
    let j = i + 1;
    while (j < out.length && out[j].item.type === 'q') j++;
    if (j > i + 1) out[i].range = [out[i + 1].num, out[j - 1].num];
  }
  return out;
}

export function rangeLabel(r: [number, number] | null): string {
  if (!r) return '';
  return r[0] === r[1] ? `[${r[0]}]` : `[${r[0]}～${r[1]}]`;
}

export function examTotals(exam: Exam, items: Record<string, Item>) {
  let count = 0;
  let pts = 0;
  for (const id of exam.list) {
    const it = items[id];
    if (it?.type === 'q') {
      count++;
      pts += it.pts;
    }
  }
  return { count, pts: Math.round(pts * 10) / 10 };
}

export type IssueKind = 'noAns' | 'emptyChoice' | 'emptyStem' | 'noPts';
export const ISSUE_LABEL: Record<IssueKind, string> = {
  noAns: '정답 미지정',
  emptyChoice: '빈 선지',
  emptyStem: '빈 발문',
  noPts: '배점 없음',
};
export interface Issue { kind: IssueKind; id: string; num: number }

export function questionIssues(q: Question): IssueKind[] {
  const out: IssueKind[] = [];
  if (q.ans < 0) out.push('noAns');
  if (q.choices.some((c) => docIsEmpty(c))) out.push('emptyChoice');
  if (docIsEmpty(q.stem)) out.push('emptyStem');
  if (!(q.pts > 0)) out.push('noPts');
  return out;
}

export function examIssues(exam: Exam, items: Record<string, Item>): Issue[] {
  const out: Issue[] = [];
  for (const e of examEntries(exam, items)) {
    if (e.item.type !== 'q') continue;
    for (const kind of questionIssues(e.item)) out.push({ kind, id: e.id, num: e.num });
  }
  return out;
}

export function currentExam(d: AppData): Exam {
  return d.exams.find((e) => e.id === d.cur) ?? d.exams[0];
}

/** 구성 목록을 지문 묶음으로 나눔: 지문 + 뒤따르는 문항들 */
export function groupList(exam: Exam, items: Record<string, Item>): string[][] {
  const groups: string[][] = [];
  for (const id of exam.list) {
    const it = items[id];
    if (!it) continue;
    const last = groups[groups.length - 1];
    if (it.type === 'q' && last && items[last[0]]?.type === 'p') last.push(id);
    else groups.push([id]);
  }
  return groups;
}

/**
 * ids(연속일 필요 없음)를 빼낸 뒤, 원래 목록 기준 위치 `before`(그 앞에 끼움, null이면 끝)에 넣는다.
 */
export function moveIds(list: string[], ids: string[], beforeId: string | null): string[] {
  const set = new Set(ids);
  const rest = list.filter((x) => !set.has(x));
  const moving = list.filter((x) => set.has(x)).concat(ids.filter((x) => !list.includes(x)));
  let at = beforeId === null ? rest.length : rest.indexOf(beforeId);
  if (at < 0) at = rest.length;
  rest.splice(at, 0, ...moving);
  return rest;
}
