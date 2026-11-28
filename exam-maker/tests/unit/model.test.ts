import { describe, it, expect } from 'vitest';
import { labelsInItem, symbolLabel, sectionLabel } from '../../src/model/numbering';
import { examEntries, rangeLabel, examIssues, moveIds, groupList } from '../../src/model/exam';
import { adjustAnsOnRemove, adjustAnsOnMove, removeChoice, insertChoice, newQuestion } from '../../src/model/items';
import { sampleData } from '../../src/model/sample';
import { parseData, type Question } from '../../src/model/types';
import { safeFileName } from '../../src/model/print';

describe('자동 번호', () => {
  it('문서 순서대로 ㉠ⓐ㉡[A]', () => {
    const d = sampleData();
    expect(labelsInItem(d.items['sample-p1'])).toEqual(['㉠', 'ⓐ', '[A]', '㉡']);
  });
  it('중간 것을 지우면 다시 매겨짐', () => {
    const p = structuredClone(sampleData().items['sample-p1']);
    if (p.type !== 'p') throw new Error();
    // 첫 문단의 ㉠ 기호 제거
    const first = p.body.content[0].content!;
    p.body.content[0].content = first.filter((n, i) => !(n.type === 'symbolMark' && i === 1));
    expect(labelsInItem(p)).toEqual(['ⓐ', '[A]', '㉠']);
    // 순서 바꾸기: 마지막 문단을 맨 앞으로
    const last = p.body.content.pop()!;
    p.body.content.unshift(last);
    expect(labelsInItem(p)).toEqual(['㉠', 'ⓐ', '[A]']);
  });
  it('기호 목록', () => {
    expect(symbolLabel('han', 2)).toBe('㉢');
    expect(symbolLabel('lat', 25)).toBe('ⓩ');
    expect(symbolLabel('han', 14)).toBe('(15)');
    expect(sectionLabel(1)).toBe('[B]');
  });
});

describe('지문 범위', () => {
  it('뒤따르는 문항 범위', () => {
    const d = sampleData();
    const e = d.exams[0];
    const ents = examEntries(e, d.items);
    expect(rangeLabel(ents[0].range)).toBe('[1～2]');
    expect(ents.map((x) => x.num)).toEqual([0, 1, 2]);
  });
  it('문항 하나면 [n], 없으면 없음', () => {
    const d = sampleData();
    const e = { ...d.exams[0], list: ['sample-q3', 'sample-p1', 'sample-q1'] };
    expect(rangeLabel(examEntries(e, d.items)[1].range)).toBe('[2]');
    const e2 = { ...d.exams[0], list: ['sample-p1'] };
    expect(examEntries(e2, d.items)[0].range).toBeNull();
  });
  it('묶음', () => {
    const d = sampleData();
    const e = { ...d.exams[0], list: ['sample-q3', 'sample-p1', 'sample-q1', 'sample-q2'] };
    expect(groupList(e, d.items)).toEqual([['sample-q3'], ['sample-p1', 'sample-q1', 'sample-q2']]);
  });
  it('묶음 옮기기', () => {
    expect(moveIds(['a', 'b', 'c', 'd'], ['b', 'c'], null)).toEqual(['a', 'd', 'b', 'c']);
    expect(moveIds(['a', 'b', 'c', 'd'], ['c', 'd'], 'a')).toEqual(['c', 'd', 'a', 'b']);
    expect(moveIds(['a', 'b'], ['x'], 'b')).toEqual(['a', 'x', 'b']);
  });
});

describe('정답 인덱스 보정', () => {
  it('삭제', () => {
    expect(adjustAnsOnRemove(2, 2)).toBe(-1);
    expect(adjustAnsOnRemove(3, 1)).toBe(2);
    expect(adjustAnsOnRemove(1, 3)).toBe(1);
    expect(adjustAnsOnRemove(-1, 0)).toBe(-1);
  });
  it('이동', () => {
    expect(adjustAnsOnMove(1, 1, 3)).toBe(3);
    expect(adjustAnsOnMove(2, 0, 4)).toBe(1);
    expect(adjustAnsOnMove(2, 4, 0)).toBe(3);
  });
  it('선지 최소 2개, 최대 7개', () => {
    let q: Question = { ...newQuestion(), ans: 4 };
    q = removeChoice(q, 0);
    expect(q.ans).toBe(3);
    q = removeChoice(removeChoice(removeChoice(q, 0), 0), 0);
    expect(q.choices.length).toBe(2);
    expect(removeChoice(q, 0).choices.length).toBe(2);
    for (let i = 0; i < 10; i++) q = insertChoice(q, 0);
    expect(q.choices.length).toBe(7);
  });
  it('불러올 때 범위 밖 정답은 미지정', () => {
    const d = sampleData();
    (d.items['sample-q1'] as Question).ans = 6;
    expect((parseData(d).items['sample-q1'] as Question).ans).toBe(-1);
  });
});

describe('검사', () => {
  it('정답·선지·발문·배점', () => {
    const d = sampleData();
    const q = newQuestion();
    d.items[q.id] = { ...q, pts: 0 };
    d.exams[0].list.push(q.id);
    const kinds = examIssues(d.exams[0], d.items).map((i) => i.kind).sort();
    expect(kinds).toEqual(['emptyChoice', 'emptyStem', 'noAns', 'noPts']);
  });
  it('파일 이름', () => {
    expect(safeFileName('1학기: 중간/고사* "국어"')).toBe('1학기 중간고사 국어');
    expect(safeFileName('...')).toBe('시험지');
  });
});
