import type { Exam } from './types';

/**
 * 미리보기·PDF·.hwpx·.docx가 함께 쓰는 단 하나의 인쇄 설정.
 * 길이 단위는 mm, 글자 크기는 pt.
 */
export interface PrintConfig {
  pageW: number;
  pageH: number;
  margin: { top: number; bottom: number; left: number; right: number };
  cols: 1 | 2;
  colGap: number;
  fontSize: number;
  lineHeight: number;
  font: string;
  /** 문항 사이 간격(줄 수) */
  questionGap: number;
  /** 선지 내어쓰기 폭(em) */
  hang: number;
  title: string;
  sub: string;
}

export const PAPER_FONT = 'Noto Serif KR';

export function printConfig(exam: Exam): PrintConfig {
  return {
    pageW: 210,
    pageH: 297,
    margin: { ...exam.margins },
    cols: exam.cols ? 2 : 1,
    colGap: 8,
    fontSize: exam.fontSize,
    lineHeight: exam.lineHeight,
    font: PAPER_FONT,
    questionGap: 1.2,
    hang: 1.6,
    title: exam.title,
    sub: exam.sub,
  };
}

export const MM_PX = 96 / 25.4;
export const PT_PX = 96 / 72;

export function contentWidth(c: PrintConfig): number {
  return c.pageW - c.margin.left - c.margin.right;
}
export function colWidth(c: PrintConfig): number {
  return c.cols === 2 ? (contentWidth(c) - c.colGap) / 2 : contentWidth(c);
}
export function contentHeight(c: PrintConfig): number {
  return c.pageH - c.margin.top - c.margin.bottom;
}
export function configKey(c: PrintConfig): string {
  return JSON.stringify(c);
}

/** 파일 이름에 쓸 수 없는 문자 제거 */
export function safeFileName(s: string): string {
  // eslint-disable-next-line no-control-regex
  const out = s.replace(/[\\/:*?"<>|\u0000-\u001F]/g, '').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 120);
  return out || '시험지';
}

export function examFileBase(exam: Exam): string {
  return safeFileName([exam.sub, exam.title].filter((s) => s.trim()).join(' '));
}
