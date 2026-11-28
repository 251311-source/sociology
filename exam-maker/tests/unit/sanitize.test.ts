import { describe, it, expect } from 'vitest';
import { sanitizeDoc, docFromText } from '../../src/model/sanitize';
import { parseData } from '../../src/model/types';
import { sampleData } from '../../src/model/sample';

describe('sanitize', () => {
  it('허용 목록 밖은 모두 제거', () => {
    const dirty = {
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: { onclick: 'alert(1)', style: 'x' }, content: [
          { type: 'text', text: '안녕', marks: [{ type: 'link', attrs: { href: 'https://evil.example' } }, { type: 'bold' }, { type: 'bold' }] },
          { type: 'image', attrs: { src: 'https://evil.example/x.png' } },
          { type: 'symbolMark', attrs: { kind: '<script>' } },
          { type: 'text', text: '‮x\u0000' },
        ] },
        { type: 'script', content: [{ type: 'text', text: 'alert(1)' }] },
        { type: 'iframe', attrs: { src: 'https://evil.example' } },
        { type: 'heading', content: [{ type: 'text', text: '제목' }] },
        { type: 'bracketSection', attrs: { label: '<img onerror=1>' }, content: [
          { type: 'paragraph', content: [{ type: 'text', text: '구간' }] },
          { type: 'bracketSection', content: [{ type: 'paragraph' }] },
        ] },
        { type: 'table', attrs: { border: false, style: 'x' }, content: [
          { type: 'tableRow', content: [{ type: 'tableCell', attrs: { colspan: 999, onclick: 'x' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '칸' }] }] }] },
        ] },
      ],
    };
    const clean = sanitizeDoc(dirty);
    expect(clean).toEqual({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [
          { type: 'text', text: '안녕', marks: [{ type: 'bold' }] },
          { type: 'symbolMark', attrs: { kind: 'han' } },
          { type: 'text', text: 'x' },
        ] },
        { type: 'bracketSection', content: [{ type: 'paragraph', content: [{ type: 'text', text: '구간' }] }, { type: 'paragraph' }] },
        { type: 'table', attrs: { border: false }, content: [
          { type: 'tableRow', content: [{ type: 'tableCell', attrs: { colspan: 1, rowspan: 1 }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '칸' }] }] }] },
        ] },
      ],
    });
    const s = JSON.stringify(clean);
    for (const bad of ['script', 'iframe', 'img', 'http', 'onclick', 'style', 'alert']) expect(s).not.toContain(bad);
  });
  it('문서가 아니면 빈 문서', () => {
    expect(sanitizeDoc('<p>x</p>')).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
    expect(sanitizeDoc(null)).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
  });
  it('붙여넣은 텍스트: 줄바꿈은 문단으로', () => {
    expect(docFromText('가\r\n나\n\n다').content.length).toBe(4);
  });
  it('불러온 데이터 전체가 정리됨', () => {
    const d = sampleData() as unknown as Record<string, any>;
    d.items['sample-q1'].stem = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'script' }] }] }] };
    d.items['sample-q1'].evil = '<script>';
    d.exams[0].list.push('missing-id');
    const out = parseData(d);
    expect(JSON.stringify(out.items['sample-q1'])).not.toContain('script');
    expect(out.exams[0].list).not.toContain('missing-id');
  });
  it('잘못된 id·형식은 거부', () => {
    const d = sampleData() as unknown as Record<string, any>;
    d.exams[0].id = '../../x';
    expect(() => parseData(d)).toThrow();
  });
});
