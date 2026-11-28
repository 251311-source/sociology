import type { Doc, PMNode } from '../model/types';
export function tableNode(rows = 3, cols = 3): PMNode {
  return {
    type: 'table', attrs: { border: true },
    content: Array.from({ length: rows }, () => ({
      type: 'tableRow',
      content: Array.from({ length: cols }, () => ({ type: 'tableCell', attrs: { colspan: 1, rowspan: 1 }, content: [{ type: 'paragraph' }] })),
    })),
  };
}
export function appendTable(d: Doc | null): Doc {
  const base = d?.content ?? [];
  const isEmpty = base.length === 1 && base[0].type === 'paragraph' && !base[0].content?.length;
  return { type: 'doc', content: [...(isEmpty ? [] : base), tableNode(), { type: 'paragraph' }] };
}
