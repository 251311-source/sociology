/**
 * 허용 목록 방식 정리. 아래에 적힌 노드·마크·속성만 통과한다.
 * 그 밖의 모든 것(script, style, iframe, img, 링크, 이벤트 속성, URL…)은 버려진다.
 */
export interface PMMark { type: 'bold' | 'underline' | 'box' }
export interface PMNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PMNode[];
  marks?: PMMark[];
  text?: string;
}
export interface Doc { type: 'doc'; content: PMNode[] }

const MARKS = new Set(['bold', 'underline', 'box']);
const MAX_TEXT = 20000;
const MAX_DEPTH = 8;

// eslint-disable-next-line no-control-regex
const CTRL = /[\u0000-\u0008\u000B-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/g;

export function emptyDoc(text = ''): Doc {
  return { type: 'doc', content: [para(text)] };
}

export function para(text = ''): PMNode {
  return text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' };
}

/** 줄 단위 텍스트를 문단으로 */
export function docFromText(text: string): Doc {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  return { type: 'doc', content: lines.map((l) => para(l.replace(CTRL, ''))) };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function cleanMarks(v: unknown): PMMark[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: PMMark[] = [];
  for (const m of v) {
    if (isObj(m) && typeof m.type === 'string' && MARKS.has(m.type) && !out.some((x) => x.type === m.type)) {
      out.push({ type: m.type as PMMark['type'] });
    }
  }
  return out.length ? out : undefined;
}

function cleanInline(v: unknown): PMNode[] {
  if (!Array.isArray(v)) return [];
  const out: PMNode[] = [];
  for (const n of v) {
    if (!isObj(n)) continue;
    if (n.type === 'text' && typeof n.text === 'string') {
      const text = n.text.replace(CTRL, '').slice(0, MAX_TEXT);
      if (!text) continue;
      const marks = cleanMarks(n.marks);
      out.push(marks ? { type: 'text', text, marks } : { type: 'text', text });
    } else if (n.type === 'hardBreak') {
      out.push({ type: 'hardBreak' });
    } else if (n.type === 'symbolMark') {
      const kind = isObj(n.attrs) && n.attrs.kind === 'lat' ? 'lat' : 'han';
      out.push({ type: 'symbolMark', attrs: { kind } });
    }
  }
  return out;
}

function cleanPara(n: Record<string, unknown>): PMNode {
  const content = cleanInline(n.content);
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
}

function cleanCellBlocks(v: unknown, depth: number): PMNode[] {
  const blocks = cleanBlocks(v, depth + 1, false).filter((b) => b.type === 'paragraph' || b.type === 'table');
  return blocks.length ? blocks : [{ type: 'paragraph' }];
}

function intAttr(v: unknown, min: number, max: number, dflt: number): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : dflt;
}

function cleanTable(n: Record<string, unknown>, depth: number): PMNode | null {
  if (!Array.isArray(n.content)) return null;
  const rows: PMNode[] = [];
  for (const r of n.content.slice(0, 50)) {
    if (!isObj(r) || r.type !== 'tableRow' || !Array.isArray(r.content)) continue;
    const cells: PMNode[] = [];
    for (const c of r.content.slice(0, 20)) {
      if (!isObj(c) || (c.type !== 'tableCell' && c.type !== 'tableHeader')) continue;
      const a = isObj(c.attrs) ? c.attrs : {};
      cells.push({
        type: c.type,
        attrs: { colspan: intAttr(a.colspan, 1, 20, 1), rowspan: intAttr(a.rowspan, 1, 50, 1) },
        content: cleanCellBlocks(c.content, depth),
      });
    }
    if (cells.length) rows.push({ type: 'tableRow', content: cells });
  }
  if (!rows.length) return null;
  const border = !(isObj(n.attrs) && n.attrs.border === false);
  return { type: 'table', attrs: { border }, content: rows };
}

function cleanBlocks(v: unknown, depth: number, allowSection: boolean): PMNode[] {
  if (!Array.isArray(v) || depth > MAX_DEPTH) return [];
  const out: PMNode[] = [];
  for (const n of v.slice(0, 2000)) {
    if (!isObj(n)) continue;
    if (n.type === 'paragraph') out.push(cleanPara(n));
    else if (n.type === 'table') {
      const t = cleanTable(n, depth);
      if (t) out.push(t);
    } else if (n.type === 'bracketSection' && allowSection) {
      const inner = cleanBlocks(n.content, depth + 1, false).filter((b) => b.type === 'paragraph');
      if (inner.length) out.push({ type: 'bracketSection', content: inner });
    } else if (n.type === 'bracketSection') {
      // 중첩된 구간은 풀어서 문단만 살린다
      out.push(...cleanBlocks(n.content, depth + 1, false).filter((b) => b.type === 'paragraph'));
    }
    // 그 밖의 노드(heading, image, iframe, codeBlock, 알 수 없는 것)는 모두 버림
  }
  return out;
}

export function sanitizeDoc(v: unknown): Doc {
  if (!isObj(v) || v.type !== 'doc') return emptyDoc();
  const content = cleanBlocks(v.content, 0, true);
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}

/** 문서의 순수 텍스트(검색·제목용) */
export function docText(doc: Doc | null | undefined, sep = '\n'): string {
  if (!doc) return '';
  const parts: string[] = [];
  const walk = (nodes: PMNode[] | undefined, out: string[]) => {
    for (const n of nodes ?? []) {
      if (n.type === 'text') out.push(n.text ?? '');
      else if (n.type === 'hardBreak') out.push(' ');
      else if (n.type === 'paragraph') {
        const o: string[] = [];
        walk(n.content, o);
        parts.push(o.join(''));
      } else walk(n.content, out);
    }
  };
  walk(doc.content, parts);
  return parts.join(sep);
}

export function docIsEmpty(doc: Doc | null | undefined): boolean {
  if (!doc) return true;
  const hasContent = (nodes?: PMNode[]): boolean =>
    (nodes ?? []).some((n) => (n.type === 'text' && (n.text ?? '').trim() !== '') || n.type === 'symbolMark' || n.type === 'table' || hasContent(n.content));
  return !hasContent(doc.content);
}
