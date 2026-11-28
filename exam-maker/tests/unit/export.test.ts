import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { writeFileSync } from 'node:fs';
import { sampleData } from '../../src/model/sample';
import { flatten } from '../../src/export/flatten';
import { buildHwpx } from '../../src/export/hwpx';
import { buildDocx } from '../../src/export/docx';
import { examHtml } from '../../src/export/html';
import { printConfig } from '../../src/model/print';
import type { Question } from '../../src/model/types';

function data() {
  const d = sampleData();
  // 표 하나와 위험한 문자열도 넣어 본다
  const q = d.items['sample-q3'] as Question;
  q.bogi = { type: 'doc', content: [{ type: 'table', attrs: { border: true }, content: [
    { type: 'tableRow', content: [
      { type: 'tableCell', attrs: { colspan: 2, rowspan: 1 }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '<script>&"' }] }] },
    ] },
    { type: 'tableRow', content: [
      { type: 'tableCell', attrs: { colspan: 1, rowspan: 1 }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '가' }] }] },
      { type: 'tableCell', attrs: { colspan: 1, rowspan: 1 }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '나' }] }] },
    ] },
  ] }] };
  d.exams[0].list.push('sample-q3');
  return d;
}

const out = process.env.EXPORT_OUT;

describe('내보내기', () => {
  it('flatten: 번호·범위·배점', () => {
    const d = data();
    const f = flatten(d.exams[0], d.items);
    const first = f.body[0];
    expect(first.k === 'p' && first.runs.map((r) => r.t).join('')).toBe('[1～3] 다음 글을 읽고 물음에 답하시오.');
    const text = JSON.stringify(f.body);
    expect(text).toContain('㉠');
    expect(text).toContain('ⓐ');
    expect(text).toContain('㉡');
    expect(text).toContain('"label":"[A]"');
    expect(text).toContain(' [3점]');
    expect(f.key.map((k) => k.ans)).toEqual(['④', '③', '①']);
  });

  it('.hwpx: 밑줄·표·다단·글자 테두리·내어쓰기', async () => {
    const d = data();
    const c = printConfig(d.exams[0]);
    const blob = await buildHwpx(flatten(d.exams[0], d.items), c, 'both');
    const buf = Buffer.from(await blob.arrayBuffer());
    if (out) writeFileSync(`${out}/test.hwpx`, buf);
    const zip = await JSZip.loadAsync(buf);
    expect(Object.keys(zip.files)[0]).toBe('mimetype');
    expect(await zip.file('mimetype')!.async('string')).toBe('application/hwp+zip');
    const sec = await zip.file('Contents/section0.xml')!.async('string');
    const head = await zip.file('Contents/header.xml')!.async('string');
    expect(head).toContain('<hh:underline type="BOTTOM"');
    expect(head).toContain('<hh:bold/>');
    expect(head).toMatch(/borderFillIDRef="3"><hh:fontRef/); // 네모(글자 테두리)
    expect(head).toMatch(/<hc:intent value="-\d+"/); // 선지 내어쓰기
    expect(head).toContain('height="1100"');
    expect(sec).toContain('colCount="2"');
    expect(sec).toContain('<hp:colLine type="SOLID"');
    expect(sec).toContain('<hp:tbl ');
    expect(sec).toContain('rowCnt="1" colCnt="2"'); // [A] 구간
    expect(sec).toContain('〈보 기〉');
    expect(sec).toContain('㉠');
    expect(sec).toContain('&lt;script&gt;&amp;&quot;');
    expect(sec).not.toContain('<script>');
    expect(sec).toContain('<hp:header ');
    expect(sec).toContain('정답과 해설');
  });

  it('.docx: 밑줄·표·2단', async () => {
    const d = data();
    const c = printConfig(d.exams[0]);
    const blob = await buildDocx(flatten(d.exams[0], d.items), c, 'both');
    const buf = Buffer.from(await blob.arrayBuffer());
    if (out) writeFileSync(`${out}/test.docx`, buf);
    const zip = await JSZip.loadAsync(buf);
    const doc = await zip.file('word/document.xml')!.async('string');
    expect(doc).toContain('<w:u w:val="single"');
    expect(doc).toContain('<w:tbl>');
    expect(doc).toMatch(/<w:cols [^>]*w:num="2"/);
    expect(doc).toMatch(/<w:cols [^>]*w:sep="(1|true)"/);
    expect(doc).toContain('<w:bdr ');
    expect(doc).toMatch(/<w:ind [^>]*w:hanging="\d+"/);
    expect(doc).not.toContain('<script>');
  });

  it('복사 HTML은 이스케이프되고 표로 상자를 만든다', () => {
    const d = data();
    const html = examHtml(flatten(d.exams[0], d.items), printConfig(d.exams[0]));
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toMatch(/<script|<img|<iframe|https?:/);
    expect((html.match(/<table/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});
