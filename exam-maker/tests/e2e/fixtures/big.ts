// eslint-disable
// @ts-nocheck
// 300항목(지문 30 + 문항 270), 시험지 40문항짜리 백업 파일 생성

const T = (t, ...m) => (m.length ? { type: 'text', text: t, marks: m.map((type) => ({ type })) } : { type: 'text', text: t });
const P = (...c) => ({ type: 'paragraph', content: c });
const D = (...c) => ({ type: 'doc', content: c });
const sent = '사람들은 흔히 망각을 기억의 실패로 여기지만 최근에는 망각이 뇌가 정보를 정리하는 적극적인 과정이라는 견해가 힘을 얻고 있다. ';
const items = {}; const order = [];
for (let i = 0; i < 30; i++) {
  const id = `p${i}`;
  items[id] = { id, type: 'p', title: `지문 ${i}`, tags: ['성능', `단원${i % 5}`], inst: '다음 글을 읽고 물음에 답하시오.', mtime: i,
    body: D(P(T(sent.repeat(3)), { type: 'symbolMark', attrs: { kind: 'han' } }, T('밑줄 친 부분', 'underline'), T(sent.repeat(2))), { type: 'bracketSection', content: [P(T(sent.repeat(3)))] }, P(T(sent.repeat(4)))) };
  order.push(id);
}
for (let i = 0; i < 270; i++) {
  const id = `q${i}`;
  items[id] = { id, type: 'q', title: `문항 ${i}`, tags: ['성능'], stem: D(P(T(`윗글의 내용과 일치하지 않는 것은? (${i})`))), pass: null,
    bogi: i % 3 === 0 ? D(P(T(sent.repeat(2)))) : null, order: ['pass', 'bogi'],
    choices: Array.from({ length: 5 }, (_, k) => D(P(T(`선지 ${k + 1}: ${sent.slice(0, 30 + k * 5)}`)))), ans: i % 5, pts: 2.5, expl: '해설', mtime: 100 + i };
  order.push(id);
}
const list = [];
for (let g = 0; g < 10; g++) { list.push(`p${g}`); for (let k = 0; k < 4; k++) list.push(`q${g * 4 + k}`); }
const exam = { id: 'big', title: '국어 영역', sub: '성능 시험', cols: true, fontSize: 11, lineHeight: 1.6, showKey: false, list, margins: { top: 15, bottom: 15, left: 15, right: 15 }, target: 100 };
export const BIG = { format: 'exam-maker', v: 1, data: { v: 1, items, order, exams: [exam], cur: 'big', phrases: [] } };
