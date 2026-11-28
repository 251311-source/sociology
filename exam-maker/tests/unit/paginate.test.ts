import { describe, it, expect } from 'vitest';
import { paginate, type MUnit } from '../../src/exam/paginate';

const o = { cols: 2, firstH: 100, restH: 120, lineH: 10 };
const q = (key: string, h: number): MUnit => ({ key, h, gap: 5 });

describe('쪽 나눔', () => {
  it('문항은 자르지 않고 다음 단으로', () => {
    const pages = paginate([q('a', 60), q('b', 60), q('c', 60)], o);
    expect(pages.length).toBe(2);
    expect(pages[0].cols.map((c) => c.map((f) => f.key))).toEqual([['a'], ['b']]);
    expect(pages[1].cols[0][0].key).toBe('c');
  });
  it('지문 문단은 줄 단위로 넘김', () => {
    const pages = paginate([q('a', 50), { key: 'p', h: 100, gap: 0, split: true }], o);
    const f = pages[0].cols[0];
    expect(f[1]).toMatchObject({ key: 'p', off: 0, h: 40, last: false });
    expect(pages[0].cols[1][0]).toMatchObject({ key: 'p', off: 40, h: 60, first: false, last: true });
  });
  it('발문만 단 끝에 남지 않음', () => {
    const pages = paginate([q('a', 82), { key: 'head', h: 10, gap: 0, keepNext: true }, { key: 'p', h: 50, gap: 0, split: true }], o);
    expect(pages[0].cols[0].map((f) => f.key)).toEqual(['a']);
    expect(pages[0].cols[1][0].key).toBe('head');
  });
  it('빈 단보다 긴 문항은 예외적으로 잘림', () => {
    const pages = paginate([q('big', 250)], { ...o, cols: 1 });
    expect(pages.length).toBe(3);
    expect(pages[0].cols[0][0].h).toBe(100);
  });
  it('1단', () => {
    const pages = paginate([q('a', 60), q('b', 60)], { ...o, cols: 1 });
    expect(pages.length).toBe(2);
  });
});
