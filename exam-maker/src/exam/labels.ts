import { Counter, itemDocs } from '../model/numbering';
import type { Item, PMNode } from '../model/types';

/** 항목 안 기호·구간 노드 → 번호. 노드 객체를 키로 쓴다(렌더링을 순수하게 유지). */
const cache = new WeakMap<Item, Map<PMNode, string>>();
export function labelMap(it: Item): Map<PMNode, string> {
  let m = cache.get(it);
  if (m) return m;
  m = new Map();
  const c = new Counter();
  const walk = (nodes?: PMNode[]) => {
    for (const n of nodes ?? []) {
      if (n.type === 'symbolMark') m!.set(n, c.sym(n.attrs?.kind === 'lat' ? 'lat' : 'han'));
      else if (n.type === 'bracketSection') {
        m!.set(n, c.section());
        walk(n.content);
      } else walk(n.content);
    }
  };
  for (const d of itemDocs(it)) walk(d.content);
  cache.set(it, m);
  return m;
}

/** 객체마다 고유 번호(측정 캐시 키) */
const ids = new WeakMap<object, number>();
let seq = 0;
export function objId(o: object): number {
  let v = ids.get(o);
  if (v === undefined) ids.set(o, (v = ++seq));
  return v;
}
