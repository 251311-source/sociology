/**
 * 내보내기용 중간 표현. HTML(복사)·.docx·.hwpx가 모두 이것 하나로 만든다.
 * 번호(㉠·ⓐ·[A]·문항 번호·지문 범위)는 여기서 확정된다.
 */
import type { Doc, Exam, Item, PMNode, Question } from '../model/types';
import { examEntries, rangeLabel } from '../model/exam';
import { CIRCLED } from '../model/numbering';
import { labelMap } from '../exam/labels';

export interface Run { t: string; b?: boolean; u?: boolean; box?: boolean; br?: boolean }
export type Block =
  | { k: 'p'; runs: Run[]; indent?: boolean; hang?: string; align?: 'center' | 'right'; keepNext?: boolean }
  | { k: 'bogi'; blocks: Block[] }
  | { k: 'sec'; label: string; blocks: Block[] }
  | { k: 'table'; border: boolean; rows: { blocks: Block[]; colspan: number; rowspan: number; th: boolean }[][] }
  | { k: 'gap' };

export interface Flat {
  sub: string;
  title: string;
  body: Block[];
  key: KeyRow[];
}
export interface KeyRow { num: number; ans: string; pts: string; expl: string; missing: boolean }

type L = Map<PMNode, string>;

function runs(nodes: PMNode[] | undefined, l: L): Run[] {
  const out: Run[] = [];
  for (const n of nodes ?? []) {
    if (n.type === 'hardBreak') out.push({ t: '', br: true });
    else if (n.type === 'symbolMark') out.push({ t: l.get(n) ?? '㉠' });
    else if (n.type === 'text' && n.text) {
      const m = new Set((n.marks ?? []).map((x) => x.type));
      out.push({ t: n.text, b: m.has('bold') || undefined, u: m.has('underline') || undefined, box: m.has('box') || undefined });
    }
  }
  return out;
}

function blocks(nodes: PMNode[] | undefined, l: L, indent: boolean): Block[] {
  const out: Block[] = [];
  for (const n of nodes ?? []) {
    if (n.type === 'paragraph') out.push({ k: 'p', runs: runs(n.content, l), indent });
    else if (n.type === 'bracketSection') out.push({ k: 'sec', label: l.get(n) ?? '[A]', blocks: blocks(n.content, l, indent) });
    else if (n.type === 'table') {
      out.push({
        k: 'table', border: n.attrs?.border !== false,
        rows: (n.content ?? []).map((r) => (r.content ?? []).map((c) => ({
          blocks: blocks(c.content, l, false), colspan: Number(c.attrs?.colspan) || 1, rowspan: Number(c.attrs?.rowspan) || 1, th: c.type === 'tableHeader',
        }))),
      });
    }
  }
  return out;
}

/** 여러 문단을 줄바꿈으로 이은 한 덩어리 */
function inlineDoc(d: Doc, l: L): Run[] {
  const out: Run[] = [];
  d.content.forEach((p, i) => {
    if (i > 0) out.push({ t: '', br: true });
    out.push(...runs(p.content, l));
  });
  return out;
}

export function questionBlocks(q: Question, num: number): Block[] {
  const l = labelMap(q);
  const stem = inlineDoc(q.stem, l);
  if (q.pts > 0) stem.push({ t: ` [${q.pts}점]` });
  const out: Block[] = [{ k: 'p', runs: stem, hang: `${num}.`, keepNext: true }];
  for (const k of q.order) {
    const d = q[k];
    if (!d) continue;
    if (k === 'bogi') out.push({ k: 'bogi', blocks: blocks(d.content, l, false) });
    else out.push(...blocks(d.content, l, true));
  }
  q.choices.forEach((c, i) => out.push({ k: 'p', runs: inlineDoc(c, l), hang: CIRCLED[i], keepNext: i < q.choices.length - 1 }));
  return out;
}

export function flatten(exam: Exam, items: Record<string, Item>): Flat {
  const body: Block[] = [];
  const key: KeyRow[] = [];
  const ents = examEntries(exam, items);
  ents.forEach((e, i) => {
    if (e.item.type === 'p') {
      const r = rangeLabel(e.range);
      body.push({ k: 'p', runs: [...(r ? [{ t: r, b: true }, { t: ' ' }] : []), { t: e.item.inst }], keepNext: true });
      body.push(...blocks(e.item.body.content, labelMap(e.item), true));
    } else {
      body.push(...questionBlocks(e.item, e.num));
      key.push({ num: e.num, ans: e.item.ans >= 0 ? CIRCLED[e.item.ans] : '미지정', pts: e.item.pts > 0 ? `${e.item.pts}` : '', expl: e.item.expl, missing: e.item.ans < 0 });
    }
    if (i < ents.length - 1) body.push({ k: 'gap' });
  });
  return { sub: exam.sub, title: exam.title, body, key };
}

export function plainText(blocks: Block[]): string {
  const out: string[] = [];
  const walk = (bs: Block[], prefix = '') => {
    for (const b of bs) {
      if (b.k === 'p') out.push(prefix + (b.hang ? `${b.hang} ` : '') + b.runs.map((r) => (r.br ? '\n' : r.t)).join(''));
      else if (b.k === 'bogi') { out.push(`${prefix}〈보 기〉`); walk(b.blocks, prefix + '  '); }
      else if (b.k === 'sec') { walk(b.blocks, prefix); out.push(`${prefix}${b.label}`); }
      else if (b.k === 'table') for (const r of b.rows) out.push(prefix + r.map((c) => plainText(c.blocks).replace(/\n/g, ' ')).join('\t'));
      else out.push('');
    }
  };
  walk(blocks);
  return out.join('\n');
}
