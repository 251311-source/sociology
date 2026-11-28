import { z } from 'zod';
import { sanitizeDoc } from './sanitize';

export type { Doc, PMNode, PMMark } from './sanitize';

/** 리치 텍스트: 들어오는 즉시 허용 목록으로 정리된다. */
export const DocSchema = z.unknown().transform((v) => sanitizeDoc(v));

const Str = (max: number) => z.string().max(max).transform(cleanText);
const Tags = z.array(z.string().max(40).transform(cleanText)).max(30).default([])
  .transform((t) => [...new Set(t.map((s) => s.trim()).filter(Boolean))]);
const Id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);

export function cleanText(s: string): string {
  // 제어 문자 제거(줄바꿈·탭은 유지)
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/g, '');
}

export const PassageSchema = z.object({
  id: Id,
  type: z.literal('p'),
  title: Str(200).default(''),
  tags: Tags,
  inst: Str(500).default('다음 글을 읽고 물음에 답하시오.'),
  body: DocSchema,
  mtime: z.number().finite().nonnegative().default(0),
});

export const BlockKind = z.enum(['pass', 'bogi']);

export const QuestionSchema = z.object({
  id: Id,
  type: z.literal('q'),
  title: Str(200).default(''),
  tags: Tags,
  stem: DocSchema,
  pass: DocSchema.nullable().default(null),
  bogi: DocSchema.nullable().default(null),
  order: z.array(BlockKind).max(2).default(['pass', 'bogi'])
    .transform((o) => (o.length === 2 && o[0] !== o[1] ? o : (['pass', 'bogi'] as ('pass' | 'bogi')[]))),
  choices: z.array(DocSchema).min(2).max(7),
  ans: z.number().int().min(-1).max(6).default(-1),
  pts: z.number().finite().min(0).max(100).default(0).transform((n) => Math.round(n * 2) / 2),
  expl: Str(5000).default(''),
  mtime: z.number().finite().nonnegative().default(0),
}).transform((q) => ({ ...q, ans: q.ans >= q.choices.length ? -1 : q.ans }));

export const ItemSchema = z.union([PassageSchema, QuestionSchema]);

export const MarginsSchema = z.object({
  top: z.number().min(5).max(40).default(15),
  bottom: z.number().min(5).max(40).default(15),
  left: z.number().min(5).max(40).default(15),
  right: z.number().min(5).max(40).default(15),
});

export const ExamSchema = z.object({
  id: Id,
  title: Str(100).default('국어 영역'),
  sub: Str(100).default(''),
  cols: z.boolean().default(true),
  fontSize: z.number().min(11).max(20).default(11).transform((n) => Math.round(n * 2) / 2),
  lineHeight: z.number().min(1.2).max(2.4).default(1.6),
  showKey: z.boolean().default(false),
  list: z.array(Id).max(500).default([]).transform((l) => [...new Set(l)]),
  margins: MarginsSchema.default({ top: 15, bottom: 15, left: 15, right: 15 }),
  target: z.number().min(0).max(1000).nullable().default(null),
});

export const DataSchema = z.object({
  v: z.literal(1),
  items: z.record(Id, ItemSchema),
  order: z.array(Id).default([]),
  exams: z.array(ExamSchema).min(1).max(100),
  cur: Id,
  phrases: z.array(Str(300)).max(100).default([]),
}).transform((d) => {
  // 참조 무결성: 없는 id는 지우고, 보관함 순서에 빠진 항목은 끝에 붙인다.
  const ids = new Set(Object.keys(d.items));
  for (const [k, it] of Object.entries(d.items)) if (it.id !== k) (it as { id: string }).id = k;
  const order = [...new Set(d.order.filter((i) => ids.has(i)))];
  for (const i of ids) if (!order.includes(i)) order.push(i);
  const exams = d.exams.map((e) => ({ ...e, list: e.list.filter((i) => ids.has(i)) }));
  const cur = exams.some((e) => e.id === d.cur) ? d.cur : exams[0].id;
  return { ...d, order, exams, cur };
});

export type Passage = z.output<typeof PassageSchema>;
export type Question = z.output<typeof QuestionSchema>;
export type Item = Passage | Question;
export type Exam = z.output<typeof ExamSchema>;
export type Margins = z.output<typeof MarginsSchema>;
export type AppData = z.output<typeof DataSchema>;
export type BlockKindT = z.output<typeof BlockKind>;

export function parseData(raw: unknown): AppData {
  return DataSchema.parse(raw);
}
