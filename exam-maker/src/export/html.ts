/**
 * 복사용 HTML: 〈보기〉와 [A]는 표로 바꿔서 한글·Word에 붙여도 상자가 남게 한다.
 * 모든 글자는 이스케이프한다(외부 URL·스크립트 없음).
 */
import type { Block, Flat, Run } from './flatten';
import { plainText } from './flatten';
import type { PrintConfig } from '../model/print';

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function runsHtml(rs: Run[]): string {
  return rs.map((r) => {
    if (r.br) return '<br>';
    let h = esc(r.t);
    if (r.box) h = `<span style="border:1px solid #000;padding:0 2px">${h}</span>`;
    if (r.u) h = `<u>${h}</u>`;
    if (r.b) h = `<b>${h}</b>`;
    return h;
  }).join('');
}

const B = '1px solid #000';

function blocksHtml(bs: Block[], c: PrintConfig): string {
  const pStyle = `margin:0;line-height:${Math.round(c.lineHeight * 100)}%;font-size:${c.fontSize}pt;font-family:'${c.font}',serif`;
  return bs.map((b) => {
    if (b.k === 'gap') return `<p style="${pStyle}">&nbsp;</p>`;
    if (b.k === 'p') {
      const hang = b.hang ? `padding-left:${c.hang}em;text-indent:-${c.hang}em;` : b.indent ? 'text-indent:1em;' : '';
      const prefix = b.hang ? `${esc(b.hang)}${'&nbsp;'.repeat(b.hang.length > 1 ? 1 : 2)}` : '';
      return `<p style="${pStyle};${hang}${b.align ? `text-align:${b.align};` : ''}">${prefix}${runsHtml(b.runs) || '&nbsp;'}</p>`;
    }
    if (b.k === 'bogi') {
      return `<table style="border-collapse:collapse;width:100%;margin:4px 0" cellpadding="6"><tr><td style="border:${B};padding:6px 8px">`
        + `<p style="${pStyle};text-align:center">〈보 기〉</p>${blocksHtml(b.blocks, c)}</td></tr></table>`;
    }
    if (b.k === 'sec') {
      return `<table style="border-collapse:collapse;width:100%;margin:2px 0"><tr>`
        + `<td style="border-top:${B};border-right:${B};border-bottom:${B};border-left:none;padding:2px 6px 2px 0">${blocksHtml(b.blocks, c)}</td>`
        + `<td style="border:none;width:3em;text-align:center;vertical-align:middle;font-weight:bold">${esc(b.label)}</td></tr></table>`;
    }
    const cell = b.border ? `border:${B};` : 'border:none;';
    return `<table style="border-collapse:collapse;width:100%;margin:4px 0">${b.rows.map((r) => `<tr>${r.map((cl) => {
      const tag = cl.th ? 'th' : 'td';
      return `<${tag} colspan="${cl.colspan}" rowspan="${cl.rowspan}" style="${cell}padding:2px 6px;vertical-align:top">${blocksHtml(cl.blocks, c)}</${tag}>`;
    }).join('')}</tr>`).join('')}</table>`;
  }).join('');
}

export function examHtml(f: Flat, c: PrintConfig): string {
  const head = `<p style="margin:0;text-align:center;font-size:10.5pt">${esc(f.sub)}</p>`
    + `<p style="margin:0;text-align:center;font-size:22pt;font-weight:bold;letter-spacing:.15em">${esc(f.title)}</p>`
    + `<p style="margin:0 0 8px;text-align:right;font-size:10pt;border-bottom:3px solid #000;padding-bottom:4px">성명 ______________ 번호 ________</p>`;
  return `<div style="font-family:'${c.font}',serif;color:#000">${head}${blocksHtml(f.body, c)}</div>`;
}

export function keyHtml(f: Flat, c: PrintConfig): string {
  const th = (s: string, w: string) => `<th style="border:${B};padding:4px;width:${w}">${s}</th>`;
  const td = (s: string, left = false) => `<td style="border:${B};padding:4px;${left ? '' : 'text-align:center;'}">${s}</td>`;
  return `<div style="font-family:'${c.font}',serif"><p style="text-align:center;font-size:15pt;font-weight:bold;margin:0 0 8px">정답과 해설</p>`
    + `<table style="border-collapse:collapse;width:100%"><tr>${th('번호', '13%')}${th('정답', '15%')}${th('배점', '13%')}${th('해설', 'auto')}</tr>`
    + f.key.map((r) => `<tr>${td(String(r.num))}${td(r.missing ? '<b style="color:#c4201b">⚠ 미지정</b>' : esc(r.ans))}${td(r.pts ? `${esc(r.pts)}점` : '—')}${td(esc(r.expl), true)}</tr>`).join('')
    + '</table></div>';
}

export function examPlain(f: Flat): string {
  return [f.sub, f.title, '성명 ____ 번호 ____', '', plainText(f.body)].join('\n');
}

export async function copyToClipboard(html: string, text: string): Promise<void> {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    await navigator.clipboard.write([new ClipboardItem({
      'text/html': new Blob([html], { type: 'text/html' }),
      'text/plain': new Blob([text], { type: 'text/plain' }),
    })]);
    return;
  }
  // 예비: copy 이벤트로 두 형식 함께 기록
  await new Promise<void>((resolve, reject) => {
    const onCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      e.clipboardData?.setData('text/html', html);
      e.clipboardData?.setData('text/plain', text);
    };
    document.addEventListener('copy', onCopy, { once: true });
    const ok = document.execCommand('copy');
    document.removeEventListener('copy', onCopy);
    if (ok) resolve();
    else reject(new Error('copy'));
  });
}
