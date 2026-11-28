/** Word(.docx): npm 'docx'로 만든다. 2단은 섹션 columns, 머리글·쪽 번호 포함. */
import {
  AlignmentType, BorderStyle, Document, Footer, Header, LineRuleType, Packer, PageNumber, Paragraph, SectionType,
  Table, TableCell, TableRow, TextRun, UnderlineType, VerticalAlign, WidthType, TableLayoutType,
  type IBorderOptions, type ParagraphChild,
} from 'docx';
import type { Block, Flat, Run } from './flatten';
import type { PrintConfig } from '../model/print';
import { colWidth, contentWidth } from '../model/print';

const TW = 1440 / 25.4; // mm → twip
const tw = (mm: number) => Math.round(mm * TW);
const LINE: IBorderOptions = { style: BorderStyle.SINGLE, size: 6, color: '000000', space: 0 };
const NONE: IBorderOptions = { style: BorderStyle.NIL, size: 0, color: 'auto', space: 0 };

interface Ctx { c: PrintConfig; widthTw: number }

function textRuns(rs: Run[], c: PrintConfig, extra: { bold?: boolean } = {}): ParagraphChild[] {
  return rs.map((r) => r.br
    ? new TextRun({ break: 1 })
    : new TextRun({
      text: r.t, bold: r.b || extra.bold, font: c.font, size: c.fontSize * 2,
      underline: r.u ? { type: UnderlineType.SINGLE, color: '000000' } : undefined,
      border: r.box ? { style: BorderStyle.SINGLE, size: 4, color: '000000', space: 0 } : undefined,
    }));
}

function spacing(c: PrintConfig) {
  return { line: Math.round(c.fontSize * c.lineHeight * 20), lineRule: LineRuleType.EXACT, before: 0, after: 0 };
}

function para(b: Extract<Block, { k: 'p' }>, x: Ctx): Paragraph {
  const hangTw = Math.round(x.c.hang * x.c.fontSize * 20);
  const children: ParagraphChild[] = [];
  if (b.hang) children.push(new TextRun({ text: `${b.hang}\t`, font: x.c.font, size: x.c.fontSize * 2, bold: /\d/.test(b.hang) }));
  children.push(...textRuns(b.runs, x.c));
  return new Paragraph({
    children,
    spacing: spacing(x.c),
    alignment: b.align === 'center' ? AlignmentType.CENTER : b.align === 'right' ? AlignmentType.RIGHT : b.hang ? AlignmentType.LEFT : AlignmentType.BOTH,
    indent: b.hang ? { left: hangTw, hanging: hangTw } : b.indent ? { firstLine: Math.round(x.c.fontSize * 20) } : undefined,
    keepNext: b.keepNext,
    keepLines: !!b.hang,
  });
}

function cellBorders(top: IBorderOptions, right: IBorderOptions, bottom: IBorderOptions, left: IBorderOptions) {
  return { top, right, bottom, left };
}

function blocks(bs: Block[], x: Ctx): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  for (const b of bs) {
    if (b.k === 'gap') out.push(new Paragraph({ children: [], spacing: spacing(x.c) }));
    else if (b.k === 'p') out.push(para(b, x));
    else if (b.k === 'bogi') {
      const inner = { ...x, widthTw: x.widthTw - 240 };
      out.push(new Table({
        width: { size: x.widthTw, type: WidthType.DXA }, columnWidths: [x.widthTw], layout: TableLayoutType.FIXED,
        rows: [new TableRow({
          cantSplit: true,
          children: [new TableCell({
            borders: cellBorders(LINE, LINE, LINE, LINE),
            margins: { top: 60, bottom: 60, left: 120, right: 120 },
            width: { size: x.widthTw, type: WidthType.DXA },
            children: [
              new Paragraph({ children: [new TextRun({ text: '〈보 기〉', font: x.c.font, size: x.c.fontSize * 2 })], alignment: AlignmentType.CENTER, spacing: spacing(x.c) }),
              ...blocks(b.blocks, inner),
            ],
          })],
        })],
      }));
      out.push(new Paragraph({ children: [], spacing: { line: 120, lineRule: LineRuleType.EXACT } }));
    } else if (b.k === 'sec') {
      const labelW = Math.round(x.c.fontSize * 20 * 3);
      const w1 = x.widthTw - labelW;
      out.push(new Table({
        width: { size: x.widthTw, type: WidthType.DXA }, columnWidths: [w1, labelW], layout: TableLayoutType.FIXED,
        borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE },
        rows: [new TableRow({
          children: [
            new TableCell({ borders: cellBorders(LINE, LINE, LINE, NONE), margins: { left: 0, right: 100, top: 20, bottom: 20 }, width: { size: w1, type: WidthType.DXA }, children: blocks(b.blocks, { ...x, widthTw: w1 - 100 }) }),
            new TableCell({ borders: cellBorders(NONE, NONE, NONE, NONE), verticalAlign: VerticalAlign.CENTER, width: { size: labelW, type: WidthType.DXA },
              children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: b.label, bold: true, font: x.c.font, size: x.c.fontSize * 2 })] })] }),
          ],
        })],
      }));
    } else if (b.k === 'table') {
      const cols = Math.max(1, ...b.rows.map((r) => r.reduce((n, c) => n + c.colspan, 0)));
      const cw = Math.floor(x.widthTw / cols);
      const bd = b.border ? LINE : NONE;
      out.push(new Table({
        width: { size: cw * cols, type: WidthType.DXA }, columnWidths: Array(cols).fill(cw), layout: TableLayoutType.FIXED,
        rows: b.rows.map((r) => new TableRow({
          children: r.map((cl) => new TableCell({
            columnSpan: cl.colspan, rowSpan: cl.rowspan, borders: cellBorders(bd, bd, bd, bd),
            margins: { left: 80, right: 80, top: 20, bottom: 20 }, width: { size: cw * cl.colspan, type: WidthType.DXA },
            children: blocks(cl.blocks.map((bb) => (bb.k === 'p' && cl.th ? { ...bb, runs: bb.runs.map((rr) => ({ ...rr, b: true })) } : bb)), { ...x, widthTw: cw * cl.colspan - 160 }),
          })),
        })),
      }));
    }
  }
  return out;
}

function headerBlock(f: Flat, c: PrintConfig): Paragraph[] {
  const r = (text: string, size: number, bold = false) => new TextRun({ text, size: size * 2, bold, font: c.font });
  return [
    ...(f.sub ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [r(f.sub, 10.5)] })] : []),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [r(f.title, 22, true)], spacing: { after: 40 } }),
    new Paragraph({
      alignment: AlignmentType.RIGHT, children: [r('성명 ______________   번호 ________', 10)],
      border: { bottom: { style: BorderStyle.THICK, size: 24, color: '000000', space: 4 } }, spacing: { after: 200 },
    }),
  ];
}

function keyTable(f: Flat, c: PrintConfig, widthTw: number): Table {
  const ws = [0.13, 0.15, 0.13, 0.59].map((p) => Math.round(widthTw * p));
  const cell = (s: string, i: number, opts: { bold?: boolean; left?: boolean; red?: boolean } = {}) => new TableCell({
    borders: cellBorders(LINE, LINE, LINE, LINE), width: { size: ws[i], type: WidthType.DXA }, margins: { left: 80, right: 80, top: 40, bottom: 40 },
    children: [new Paragraph({ alignment: opts.left ? AlignmentType.LEFT : AlignmentType.CENTER, children: [new TextRun({ text: s, bold: opts.bold, color: opts.red ? 'C4201B' : undefined, font: c.font, size: c.fontSize * 2 })] })],
  });
  return new Table({
    width: { size: widthTw, type: WidthType.DXA }, columnWidths: ws, layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({ tableHeader: true, children: ['번호', '정답', '배점', '해설'].map((s, i) => cell(s, i, { bold: true })) }),
      ...f.key.map((k) => new TableRow({ cantSplit: true, children: [
        cell(String(k.num), 0), cell(k.missing ? '⚠ 미지정' : k.ans, 1, { red: k.missing, bold: k.missing }), cell(k.pts ? `${k.pts}점` : '—', 2), cell(k.expl, 3, { left: true }),
      ] })),
    ],
  });
}

export async function buildDocx(f: Flat, c: PrintConfig, what: 'exam' | 'key' | 'both'): Promise<Blob> {
  const page = {
    size: { width: tw(c.pageW), height: tw(c.pageH) },
    margin: { top: tw(c.margin.top), bottom: tw(c.margin.bottom), left: tw(c.margin.left), right: tw(c.margin.right), header: tw(Math.max(5, c.margin.top / 2)), footer: tw(Math.max(4, c.margin.bottom / 2)), gutter: 0 },
  };
  const small = new Header({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: [f.sub, f.title].filter(Boolean).join(' · '), size: 18, font: c.font })], border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000', space: 2 } } })] });
  const footer = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES], size: 18, font: c.font })] })] });
  const empty = new Header({ children: [new Paragraph({ children: [] })] });
  const fullW = tw(contentWidth(c));
  const sections = [];
  if (what !== 'key') {
    sections.push({ properties: { page, titlePage: true }, headers: { default: small, first: empty }, footers: { default: footer, first: footer }, children: headerBlock(f, c) });
    sections.push({
      properties: { page, type: SectionType.CONTINUOUS, column: c.cols === 2 ? { count: 2, space: tw(c.colGap), separate: true, equalWidth: true } : { count: 1 } },
      headers: { default: small }, footers: { default: footer },
      children: blocks(f.body, { c, widthTw: tw(colWidth(c)) }),
    });
  }
  if (what !== 'exam') {
    sections.push({
      properties: { page, type: what === 'both' ? SectionType.NEXT_PAGE : undefined, column: { count: 1 } },
      headers: { default: small }, footers: { default: footer },
      children: [
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: '정답과 해설', bold: true, size: 30, font: c.font })] }),
        keyTable(f, c, fullW),
      ],
    });
  }
  const doc = new Document({
    creator: '국어 시험지 만들기', title: [f.sub, f.title].filter(Boolean).join(' '),
    styles: { default: { document: { run: { font: c.font, size: c.fontSize * 2 }, paragraph: { spacing: spacing(c) } } } },
    sections,
  });
  return Packer.toBlob(doc);
}
