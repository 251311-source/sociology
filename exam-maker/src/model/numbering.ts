import type { Doc, PMNode } from './sanitize';
import type { Item } from './types';

const HAN = '㉠㉡㉢㉣㉤㉥㉦㉧㉨㉩㉪㉫㉬㉭'.split('');
const LAT = 'ⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ'.split('');
export const CIRCLED = '①②③④⑤⑥⑦'.split('');

export function symbolLabel(kind: 'han' | 'lat', n: number): string {
  const list = kind === 'han' ? HAN : LAT;
  return list[n] ?? `(${n + 1})`;
}

export function sectionLabel(n: number): string {
  return `[${n < 26 ? String.fromCharCode(65 + n) : n + 1}]`;
}

/** 한 항목 안에서 문서 순서대로 번호를 매기는 카운터 */
export class Counter {
  han = 0;
  lat = 0;
  sec = 0;
  sym(kind: 'han' | 'lat'): string {
    return kind === 'han' ? symbolLabel('han', this.han++) : symbolLabel('lat', this.lat++);
  }
  section(): string {
    return sectionLabel(this.sec++);
  }
}

/** 항목의 문서들을 화면·출력과 같은 순서로 */
export function itemDocs(it: Item): Doc[] {
  if (it.type === 'p') return [it.body];
  const docs: Doc[] = [it.stem];
  for (const k of it.order) {
    const d = it[k];
    if (d) docs.push(d);
  }
  return [...docs, ...it.choices];
}

/** 항목 안 기호·구간의 번호 목록(문서 순서) — 테스트·검사용 */
export function labelsInItem(it: Item): string[] {
  const c = new Counter();
  const out: string[] = [];
  const walk = (nodes?: PMNode[]) => {
    for (const n of nodes ?? []) {
      if (n.type === 'symbolMark') out.push(c.sym(n.attrs?.kind === 'lat' ? 'lat' : 'han'));
      else if (n.type === 'bracketSection') {
        out.push(c.section());
        walk(n.content);
      } else walk(n.content);
    }
  };
  for (const d of itemDocs(it)) walk(d.content);
  return out;
}
