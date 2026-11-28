import type { AppData, Passage, Question } from './types';
import type { Doc, PMNode } from './sanitize';
import { newExam } from './items';

const T = (text: string, ...marks: ('bold' | 'underline' | 'box')[]): PMNode =>
  marks.length ? { type: 'text', text, marks: marks.map((type) => ({ type })) } : { type: 'text', text };
const S = (kind: 'han' | 'lat'): PMNode => ({ type: 'symbolMark', attrs: { kind } });
const P = (...content: PMNode[]): PMNode => ({ type: 'paragraph', content });
const D = (...content: PMNode[]): Doc => ({ type: 'doc', content });
const line = (s: string) => D(P(T(s)));

/** 예시 글은 이 프로그램을 위해 직접 지은 글이다. */
export function sampleData(): AppData {
  const now = Date.now();
  const passage: Passage = {
    id: 'sample-p1', type: 'p', title: '망각의 쓸모', tags: ['예시', '독서'],
    inst: '다음 글을 읽고 물음에 답하시오.', mtime: now,
    body: D(
      P(T('사람들은 흔히 망각을 기억의 실패로 여긴다. 그러나 최근에는 '), S('han'), T('망각이 뇌가 정보를 정리하는 적극적인 과정', 'underline'),
        T('이라는 견해가 힘을 얻고 있다. 뇌는 하루에도 수많은 자극을 '), S('lat'), T('받아들이는데', 'underline'),
        T(', 이를 모두 붙들어 둔다면 정작 필요한 정보를 꺼내 쓰기가 어려워진다.')),
      {
        type: 'bracketSection', content: [
          P(T('망각이 일어나는 방식은 크게 둘로 나뉜다. 하나는 시간이 흐르면서 기억의 흔적이 옅어지는 '), T('소멸', 'box'),
            T('이고, 다른 하나는 다른 정보가 끼어들어 기억을 가리는 '), T('간섭', 'box'),
            T('이다. 간섭은 다시 먼저 익힌 내용이 나중의 학습을 방해하는 순행 간섭과, 나중에 익힌 내용이 먼저의 기억을 흐리게 하는 역행 간섭으로 나뉜다.')),
        ],
      },
      P(T('이러한 관점에서 보면 '), S('han'), T('잘 잊는 능력', 'underline'),
        T('은 잘 기억하는 능력만큼이나 중요하다. 쓸모가 다한 정보를 덜어 낸 자리에 새로운 정보가 들어설 수 있기 때문이다. 결국 우리의 기억은 무엇을 남기고 무엇을 비울지 끊임없이 고르는 일이라 할 수 있다.')),
    ),
  };
  const q1: Question = {
    id: 'sample-q1', type: 'q', title: '망각 — 내용 일치', tags: ['예시', '내용 일치'],
    stem: line('윗글의 내용과 일치하지 않는 것은?'), pass: null, bogi: null, order: ['pass', 'bogi'],
    choices: [
      line('망각을 기억의 실패로만 보지 않는 견해가 있다.'),
      line('소멸은 시간이 흐르면서 기억의 흔적이 옅어지는 것이다.'),
      line('간섭은 다른 정보가 끼어들어 기억을 가리는 것이다.'),
      line('역행 간섭은 먼저 익힌 내용이 나중의 학습을 방해하는 것이다.'),
      line('뇌가 모든 자극을 붙들어 두면 필요한 정보를 꺼내 쓰기 어려워진다.'),
    ],
    ans: 3, pts: 2, expl: '먼저 익힌 내용이 나중의 학습을 방해하는 것은 순행 간섭이다.', mtime: now,
  };
  const q2: Question = {
    id: 'sample-q2', type: 'q', title: '망각 — 〈보기〉 적용', tags: ['예시', '보기 적용'],
    stem: D(P(T('[A]를 바탕으로 〈보기〉를 이해한 내용으로 적절하지 '), T('않은', 'bold', 'underline'), T(' 것은?'))),
    pass: null,
    bogi: D(P(T('민수는 영어 단어를 외운 뒤 곧바로 독일어 단어를 외웠다. 다음 날 영어 단어 시험에서 독일어 단어가 자꾸 떠올라 답을 쓰기 어려웠다. 한편 지수는 지난해 외워 두었던 시를 오랜만에 떠올리려 했으나 대부분 기억나지 않았다.'))),
    order: ['pass', 'bogi'],
    choices: [
      line('민수가 영어 단어를 떠올리기 어려웠던 것은 간섭 때문이겠군.'),
      line('민수의 경우는 나중에 익힌 내용이 먼저의 기억을 흐리게 한 것이겠군.'),
      line('민수의 경우는 순행 간섭에 해당하겠군.'),
      line('지수가 시를 기억하지 못한 것은 소멸로 설명할 수 있겠군.'),
      line('지수의 경우는 시간의 흐름이 기억의 흔적을 옅게 한 것이겠군.'),
    ],
    ans: 2, pts: 3, expl: '나중에 외운 독일어 단어가 먼저 외운 영어 단어의 기억을 흐리게 했으므로 역행 간섭이다.', mtime: now,
  };
  const q3: Question = {
    id: 'sample-q3', type: 'q', title: '망각 — 어휘', tags: ['예시', '어휘'],
    stem: line('문맥상 ⓐ와 바꿔 쓰기에 가장 적절한 것은?'), pass: null, bogi: null, order: ['pass', 'bogi'],
    choices: [line('수용하는데'), line('수납하는데'), line('수리하는데'), line('수확하는데'), line('수여하는데')],
    ans: 0, pts: 2, expl: '‘받아들이다’는 ‘수용하다’와 바꿔 쓸 수 있다.', mtime: now,
  };
  const exam = { ...newExam('국어 영역', '1학기 중간고사'), list: [passage.id, q1.id, q2.id] };
  return {
    v: 1,
    items: { [passage.id]: passage, [q1.id]: q1, [q2.id]: q2, [q3.id]: q3 },
    order: [passage.id, q1.id, q2.id, q3.id],
    exams: [exam],
    cur: exam.id,
    phrases: [
      '윗글의 내용과 일치하지 않는 것은?',
      '윗글의 내용과 일치하는 것은?',
      '〈보기〉를 참고하여 윗글을 이해한 내용으로 적절하지 않은 것은?',
      '윗글을 바탕으로 〈보기〉를 이해한 내용으로 적절하지 않은 것은?',
      '문맥상 ⓐ와 바꿔 쓰기에 가장 적절한 것은?',
      '㉠과 ㉡에 대한 설명으로 가장 적절한 것은?',
    ],
  };
}
