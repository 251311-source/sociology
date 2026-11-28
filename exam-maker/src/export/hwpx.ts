/**
 * 한글(.hwpx): OWPML(KS X 6101) 패키지를 직접 만든다(JSZip).
 * 머리말, 2단(colPr·구분선), 밑줄·굵게·글자 테두리(네모), ㉠·ⓐ 기호, 〈보기〉(1×1 표),
 * [A] 구간(위·오른쪽·아래 테두리 칸 + 라벨 칸의 2열 표), 선지 내어쓰기, 글자 크기·줄 간격.
 */
import JSZip from 'jszip';
import type { Block, Flat, Run } from './flatten';
import type { PrintConfig } from '../model/print';
import { colWidth, contentWidth } from '../model/print';

const MM = 7200 / 25.4; // mm → HWPUNIT
const hu = (mm: number) => Math.round(mm * MM);
const PT = 100; // pt → HWPUNIT

export const NS = [
  'xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app"',
  'xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph"',
  'xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph"',
  'xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section"',
  'xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core"',
  'xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head"',
  'xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history"',
  'xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page"',
  'xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"',
  'xmlns:dc="http://purl.org/dc/elements/1.1/"',
  'xmlns:opf="http://www.idpf.org/2007/opf/"',
  'xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart"',
  'xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar"',
  'xmlns:epub="http://www.idpf.org/2007/ops"',
  'xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"',
].join(' ');

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>';

export function xesc(s: string): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

/* ── 모양 등록부 ── */
interface CharKey { size: number; bold: boolean; u: boolean; box: boolean; red?: boolean }
interface ParaKey { align: 'JUSTIFY' | 'LEFT' | 'CENTER' | 'RIGHT'; intent: number; left: number; line: number; border: number; keepNext: boolean; keepLines: boolean; prev?: number; next?: number }

/* borderFill id: 1 쪽 테두리(없음) · 2 없음 · 3 네 변 · 4 위·오른쪽·아래 · 5 아래 굵게 · 6 아래 가늘게 */
const BF_NONE = 2;
const BF_ALL = 3;
const BF_SEC = 4;
const BF_THICK = 5;
const BF_THIN = 6;

class Reg<K> {
  list: K[] = [];
  map = new Map<string, number>();
  id(k: K): number {
    const s = JSON.stringify(k);
    let v = this.map.get(s);
    if (v === undefined) {
      v = this.list.length;
      this.list.push(k);
      this.map.set(s, v);
    }
    return v;
  }
}

function borderFill(id: number, l: string, r: string, t: string, b: string, w = '0.12 mm') {
  const side = (name: string, type: string) => `<hh:${name} type="${type}" width="${type === 'NONE' ? '0.1 mm' : w}" color="#000000"/>`;
  return `<hh:borderFill id="${id}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0">`
    + '<hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>'
    + side('leftBorder', l) + side('rightBorder', r) + side('topBorder', t) + side('bottomBorder', b)
    + '<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/></hh:borderFill>';
}

const LANGS = ['HANGUL', 'LATIN', 'HANJA', 'JAPANESE', 'OTHER', 'SYMBOL', 'USER'];
const LANG_ATTR = ['hangul', 'latin', 'hanja', 'japanese', 'other', 'symbol', 'user'];
const all = (v: string | number) => LANG_ATTR.map((a) => `${a}="${v}"`).join(' ');

function charPrXml(id: number, k: CharKey) {
  return `<hh:charPr id="${id}" height="${Math.round(k.size * PT)}" textColor="${k.red ? '#C4201B' : '#000000'}" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="${k.box ? BF_ALL : BF_NONE}">`
    + `<hh:fontRef ${all(0)}/><hh:ratio ${all(100)}/><hh:spacing ${all(0)}/><hh:relSz ${all(100)}/><hh:offset ${all(0)}/>`
    + (k.bold ? '<hh:bold/>' : '')
    + `<hh:underline type="${k.u ? 'BOTTOM' : 'NONE'}" shape="SOLID" color="#000000"/>`
    + '<hh:strikeout shape="NONE" color="#000000"/><hh:outline type="NONE"/><hh:shadow type="NONE" color="#B2B2B2" offsetX="10" offsetY="10"/>'
    + '</hh:charPr>';
}

function paraPrXml(id: number, k: ParaKey) {
  const m = `<hh:margin><hc:intent value="${k.intent}" unit="HWPUNIT"/><hc:left value="${k.left}" unit="HWPUNIT"/><hc:right value="0" unit="HWPUNIT"/><hc:prev value="${k.prev ?? 0}" unit="HWPUNIT"/><hc:next value="${k.next ?? 0}" unit="HWPUNIT"/></hh:margin>`
    + `<hh:lineSpacing type="PERCENT" value="${k.line}" unit="HWPUNIT"/>`;
  return `<hh:paraPr id="${id}" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0">`
    + `<hh:align horizontal="${k.align}" vertical="BASELINE"/><hh:heading type="NONE" idRef="0" level="0"/>`
    + `<hh:breakSetting breakLatinWord="KEEP_WORD" breakNonLatinWord="KEEP_WORD" widowOrphan="1" keepWithNext="${k.keepNext ? 1 : 0}" keepLines="${k.keepLines ? 1 : 0}" pageBreakBefore="0" lineWrap="BREAK"/>`
    + '<hh:autoSpacing eAsianEng="0" eAsianNum="0"/>'
    + `<hp:switch><hp:case hp:required-namespace="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar">${m}</hp:case><hp:default>${m}</hp:default></hp:switch>`
    + `<hh:border borderFillIDRef="${k.border}" offsetLeft="0" offsetRight="0" offsetTop="0" offsetBottom="${k.border === BF_THICK || k.border === BF_THIN ? 283 : 0}" connect="0" ignoreMargin="0"/>`
    + '</hh:paraPr>';
}

function numberingXml() {
  const fmt = ['^1.', '^2.', '^3)', '^4)', '(^5)', '(^6)', '^7'];
  const nf = ['DIGIT', 'HANGUL_SYLLABLE', 'DIGIT', 'HANGUL_SYLLABLE', 'DIGIT', 'HANGUL_SYLLABLE', 'CIRCLED_DIGIT'];
  return '<hh:numberings itemCnt="1"><hh:numbering id="1" start="0">'
    + fmt.map((f, i) => `<hh:paraHead start="1" level="${i + 1}" align="LEFT" useInstWidth="1" autoIndent="1" widthAdjust="0" textOffsetType="PERCENT" textOffset="50" numFormat="${nf[i]}" charPrIDRef="4294967295" checkable="0">${xesc(f)}</hh:paraHead>`).join('')
    + '</hh:numbering></hh:numberings>';
}

function headerXml(c: PrintConfig, chars: Reg<CharKey>, paras: Reg<ParaKey>) {
  const font = (id: number, face: string, subst?: string) => `<hh:font id="${id}" face="${xesc(face)}" type="TTF" isEmbedded="0">`
    + (subst ? `<hh:substFont face="${xesc(subst)}" type="TTF" isEmbedded="0" binaryItemIDRef=""/>` : '')
    + '<hh:typeInfo familyType="FCAT_MYUNGJO" weight="6" proportion="4" contrast="0" strokeVariation="1" armStyle="1" letterform="1" midline="1" xHeight="1"/></hh:font>';
  const faces = LANGS.map((l) => `<hh:fontface lang="${l}" fontCnt="2">${font(0, c.font, '함초롬바탕')}${font(1, '함초롬바탕')}</hh:fontface>`).join('');
  const bfs = [
    borderFill(1, 'NONE', 'NONE', 'NONE', 'NONE'),
    borderFill(2, 'NONE', 'NONE', 'NONE', 'NONE'),
    borderFill(3, 'SOLID', 'SOLID', 'SOLID', 'SOLID'),
    borderFill(4, 'NONE', 'SOLID', 'SOLID', 'SOLID'),
    borderFill(5, 'NONE', 'NONE', 'NONE', 'SOLID', '0.7 mm'),
    borderFill(6, 'NONE', 'NONE', 'NONE', 'SOLID', '0.12 mm'),
  ];
  return `${XML}<hh:head ${NS} version="1.4" secCnt="1">`
    + '<hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/>'
    + '<hh:refList>'
    + `<hh:fontfaces itemCnt="${LANGS.length}">${faces}</hh:fontfaces>`
    + `<hh:borderFills itemCnt="${bfs.length}">${bfs.join('')}</hh:borderFills>`
    + `<hh:charProperties itemCnt="${chars.list.length}">${chars.list.map((k, i) => charPrXml(i, k)).join('')}</hh:charProperties>`
    + '<hh:tabProperties itemCnt="1"><hh:tabPr id="0" autoTabLeft="0" autoTabRight="0"/></hh:tabProperties>'
    + numberingXml()
    + `<hh:paraProperties itemCnt="${paras.list.length}">${paras.list.map((k, i) => paraPrXml(i, k)).join('')}</hh:paraProperties>`
    + '<hh:styles itemCnt="1"><hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/></hh:styles>'
    + '</hh:refList>'
    + '<hh:compatibleDocument targetProgram="HWP201X"><hh:layoutCompatibility/></hh:compatibleDocument>'
    + '<hh:docOption><hh:linkinfo path="" pageInherit="0" footnoteInherit="0"/></hh:docOption>'
    + '<hh:trackchageConfig flags="56"/>'
    + '</hh:head>';
}

/* ── 본문 ── */
class Writer {
  chars = new Reg<CharKey>();
  paras = new Reg<ParaKey>();
  tblId = 1000;
  constructor(public c: PrintConfig) {
    // 0번은 기본 모양
    this.chars.id({ size: c.fontSize, bold: false, u: false, box: false });
    this.paras.id(this.pk({}));
  }
  pk(o: Partial<ParaKey>): ParaKey {
    return { align: 'JUSTIFY', intent: 0, left: 0, line: Math.round(this.c.lineHeight * 100), border: BF_NONE, keepNext: false, keepLines: false, ...o };
  }
  ch(r: Partial<CharKey>) {
    return this.chars.id({ size: this.c.fontSize, bold: false, u: false, box: false, ...r });
  }

  runs(rs: Run[], size = this.c.fontSize): string {
    // 같은 모양끼리 묶고, 줄바꿈은 <hp:lineBreak/>
    let out = '';
    let cur = -1;
    let buf = '';
    const flush = () => {
      if (cur >= 0) out += `<hp:run charPrIDRef="${cur}"><hp:t>${buf}</hp:t></hp:run>`;
      buf = '';
    };
    for (const r of rs) {
      const id = this.ch({ size, bold: !!r.b, u: !!r.u, box: !!r.box });
      if (r.br) {
        if (cur < 0) cur = id;
        buf += '<hp:lineBreak/>';
        continue;
      }
      if (id !== cur) {
        flush();
        cur = id;
      }
      buf += xesc(r.t);
    }
    flush();
    return out || `<hp:run charPrIDRef="${this.ch({ size })}"><hp:t/></hp:run>`;
  }

  p(paraPr: number, inner: string, opt: { pageBreak?: boolean } = {}) {
    return `<hp:p id="0" paraPrIDRef="${paraPr}" styleIDRef="0" pageBreak="${opt.pageBreak ? 1 : 0}" columnBreak="0" merged="0">${inner}</hp:p>`;
  }

  para(b: Extract<Block, { k: 'p' }>): string {
    const fs = this.c.fontSize * PT;
    if (b.hang) {
      const hang = Math.round(this.c.hang * fs);
      const pp = this.paras.id(this.pk({ align: 'LEFT', intent: -hang, left: 0, keepNext: !!b.keepNext, keepLines: true }));
      const isNum = /\d/.test(b.hang);
      const lead: Run[] = [{ t: `${b.hang} `, b: isNum }];
      return this.p(pp, this.runs([...lead, ...b.runs]));
    }
    const pp = this.paras.id(this.pk({ align: b.align === 'center' ? 'CENTER' : b.align === 'right' ? 'RIGHT' : 'JUSTIFY', intent: b.indent ? fs : 0, keepNext: !!b.keepNext }));
    return this.p(pp, this.runs(b.runs));
  }

  cell(o: { col: number; row: number; colspan?: number; rowspan?: number; w: number; bf: number; body: string; vAlign?: 'TOP' | 'CENTER'; margin?: [number, number, number, number] }) {
    const [l, r, t, b] = o.margin ?? [510, 510, 141, 141];
    return `<hp:tc name="" header="0" hasMargin="${o.margin ? 1 : 0}" protect="0" editable="0" dirty="0" borderFillIDRef="${o.bf}">`
      + `<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="${o.vAlign ?? 'TOP'}" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${o.body}</hp:subList>`
      + `<hp:cellAddr colAddr="${o.col}" rowAddr="${o.row}"/><hp:cellSpan colSpan="${o.colspan ?? 1}" rowSpan="${o.rowspan ?? 1}"/>`
      + `<hp:cellSz width="${o.w}" height="1000"/><hp:cellMargin left="${l}" right="${r}" top="${t}" bottom="${b}"/></hp:tc>`;
  }

  table(rows: string[], o: { rowCnt: number; colCnt: number; w: number; bf: number; pageBreak?: 'CELL' | 'NONE' | 'TABLE'; repeatHeader?: boolean }) {
    const id = this.tblId++;
    const tbl = `<hp:tbl id="${id}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="${o.pageBreak ?? 'CELL'}" repeatHeader="${o.repeatHeader ? 1 : 0}" rowCnt="${o.rowCnt}" colCnt="${o.colCnt}" cellSpacing="0" borderFillIDRef="${o.bf}" noAdjust="0">`
      + `<hp:sz width="${o.w}" widthRelTo="ABSOLUTE" height="${1000 * o.rowCnt}" heightRelTo="ABSOLUTE" protect="0"/>`
      + '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>'
      + '<hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="510" right="510" top="141" bottom="141"/>'
      + rows.map((r) => `<hp:tr>${r}</hp:tr>`).join('')
      + '</hp:tbl>';
    const pp = this.paras.id(this.pk({ align: 'LEFT', next: 200 }));
    return this.p(pp, `<hp:run charPrIDRef="0">${tbl}<hp:t/></hp:run>`);
  }

  blocks(bs: Block[], width: number): string {
    let out = '';
    for (const b of bs) {
      if (b.k === 'gap') out += this.p(0, this.runs([]));
      else if (b.k === 'p') out += this.para(b);
      else if (b.k === 'bogi') {
        const inner = width - 1020;
        const title = this.p(this.paras.id(this.pk({ align: 'CENTER' })), this.runs([{ t: '〈보 기〉' }]));
        out += this.table([this.cell({ col: 0, row: 0, w: width, bf: BF_ALL, body: title + this.blocks(b.blocks, inner) })], { rowCnt: 1, colCnt: 1, w: width, bf: BF_ALL, pageBreak: 'CELL' });
      } else if (b.k === 'sec') {
        const labelW = Math.round(this.c.fontSize * PT * 3);
        const w1 = width - labelW;
        const label = this.p(this.paras.id(this.pk({ align: 'CENTER' })), this.runs([{ t: b.label, b: true }]));
        out += this.table([
          this.cell({ col: 0, row: 0, w: w1, bf: BF_SEC, body: this.blocks(b.blocks, w1 - 400), margin: [0, 400, 100, 100] })
          + this.cell({ col: 1, row: 0, w: labelW, bf: BF_NONE, body: label, vAlign: 'CENTER' }),
        ], { rowCnt: 1, colCnt: 2, w: width, bf: BF_NONE });
      } else if (b.k === 'table') {
        const cols = Math.max(1, ...b.rows.map((r) => r.reduce((n, c) => n + c.colspan, 0)));
        const cw = Math.floor(width / cols);
        const taken = new Set<string>();
        const rows = b.rows.map((r, ri) => {
          let ci = 0;
          return r.map((cl) => {
            while (taken.has(`${ri}:${ci}`)) ci++;
            for (let dr = 0; dr < cl.rowspan; dr++) for (let dc = 0; dc < cl.colspan; dc++) taken.add(`${ri + dr}:${ci + dc}`);
            const body = this.blocks(cl.blocks.map((bb) => (bb.k === 'p' && cl.th ? { ...bb, runs: bb.runs.map((x) => ({ ...x, b: true })) } : bb)), cw * cl.colspan - 1020);
            const x = this.cell({ col: ci, row: ri, colspan: cl.colspan, rowspan: cl.rowspan, w: cw * cl.colspan, bf: b.border ? BF_ALL : BF_NONE, body });
            ci += cl.colspan;
            return x;
          }).join('');
        });
        out += this.table(rows, { rowCnt: b.rows.length, colCnt: cols, w: cw * cols, bf: b.border ? BF_ALL : BF_NONE });
      }
    }
    return out;
  }

  keyTable(f: Flat, width: number): string {
    const ws = [0.13, 0.15, 0.13, 0.59].map((p) => Math.round(width * p));
    const center = this.paras.id(this.pk({ align: 'CENTER' }));
    const left = this.paras.id(this.pk({ align: 'LEFT' }));
    const cell = (ci: number, ri: number, runs: Run[], l = false, red = false) => this.cell({
      col: ci, row: ri, w: ws[ci], bf: BF_ALL,
      body: this.p(l ? left : center, red ? `<hp:run charPrIDRef="${this.chars.id({ size: this.c.fontSize, bold: true, u: false, box: false, red: true })}"><hp:t>${xesc(runs.map((r) => r.t).join(''))}</hp:t></hp:run>` : this.runs(runs)),
    });
    const rows = [['번호', '정답', '배점', '해설'].map((s, i) => cell(i, 0, [{ t: s, b: true }])).join('')];
    f.key.forEach((k, i) => rows.push(
      cell(0, i + 1, [{ t: String(k.num) }]) + cell(1, i + 1, [{ t: k.missing ? '⚠ 미지정' : k.ans }], false, k.missing)
      + cell(2, i + 1, [{ t: k.pts ? `${k.pts}점` : '—' }]) + cell(3, i + 1, [{ t: k.expl }], true),
    ));
    return this.table(rows, { rowCnt: rows.length, colCnt: 4, w: ws.reduce((a, b) => a + b, 0), bf: BF_ALL, repeatHeader: true });
  }
}

function secPr(c: PrintConfig, hideFirstHeader: boolean) {
  const headerH = hu(Math.max(5, c.margin.top / 2));
  const footerH = hu(Math.max(4, c.margin.bottom / 2));
  return '<hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">'
    + '<hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>'
    + '<hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>'
    + `<hp:visibility hideFirstHeader="${hideFirstHeader ? 1 : 0}" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>`
    + '<hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/>'
    + `<hp:pagePr landscape="WIDELY" width="${hu(c.pageW)}" height="${hu(c.pageH)}" gutterType="LEFT_ONLY">`
    + `<hp:margin header="${headerH}" footer="${footerH}" gutter="0" left="${hu(c.margin.left)}" right="${hu(c.margin.right)}" top="${Math.max(0, hu(c.margin.top) - headerH)}" bottom="${Math.max(0, hu(c.margin.bottom) - footerH)}"/>`
    + '</hp:pagePr>'
    + '<hp:footNotePr><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/><hp:noteLine length="-1" type="SOLID" width="0.12 mm" color="#000000"/><hp:noteSpacing betweenNotes="283" belowLine="567" aboveLine="850"/><hp:numbering type="CONTINUOUS" newNum="1"/><hp:placement place="EACH_COLUMN" beneathText="0"/></hp:footNotePr>'
    + '<hp:endNotePr><hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/><hp:noteLine length="14692344" type="SOLID" width="0.12 mm" color="#000000"/><hp:noteSpacing betweenNotes="0" belowLine="567" aboveLine="850"/><hp:numbering type="CONTINUOUS" newNum="1"/><hp:placement place="END_OF_DOCUMENT" beneathText="0"/></hp:endNotePr>'
    + ['BOTH', 'EVEN', 'ODD'].map((t) => `<hp:pageBorderFill type="${t}" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER"><hp:offset left="1417" right="1417" top="1417" bottom="1417"/></hp:pageBorderFill>`).join('')
    + '</hp:secPr>';
}

export function colPr(cols: number, gapMm: number) {
  return `<hp:ctrl><hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="${cols}" sameSz="1" sameGap="${cols > 1 ? hu(gapMm) : 0}">`
    + (cols > 1 ? '<hp:colLine type="SOLID" width="0.12 mm" color="#000000"/>' : '') + '</hp:colPr></hp:ctrl>';
}

export function buildSectionXml(f: Flat, c: PrintConfig, what: 'exam' | 'key' | 'both', w = new Writer(c)): { xml: string; w: Writer } {
  const fullW = hu(contentWidth(c));
  const colW = hu(colWidth(c));
  const small = [f.sub, f.title].filter(Boolean).join(' · ');
  const hdrPara = w.p(w.paras.id(w.pk({ align: 'CENTER', border: BF_THIN })), w.runs([{ t: small }], 9));
  const headerCtrl = `<hp:run charPrIDRef="0"><hp:ctrl><hp:header id="1" applyPageType="BOTH"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="BOTTOM" linkListIDRef="0" linkListNextIDRef="0" textWidth="${fullW}" textHeight="${hu(Math.max(5, c.margin.top / 2))}" hasTextRef="0" hasNumRef="0">${hdrPara}</hp:subList></hp:header></hp:ctrl></hp:run>`;
  const pageNum = '<hp:run charPrIDRef="0"><hp:ctrl><hp:pageNum pos="BOTTOM_CENTER" formatType="DIGIT" sideChar=""/></hp:ctrl></hp:run>';
  const hasExam = what !== 'key';
  let body = '';
  // 첫 문단: 구역 정의 + 1단 + 머리글 + 쪽 번호
  const first = `<hp:run charPrIDRef="0">${secPr(c, hasExam)}${colPr(1, c.colGap)}</hp:run>${headerCtrl}${pageNum}`;
  if (hasExam) {
    const center = w.paras.id(w.pk({ align: 'CENTER' }));
    body += w.p(center, first + (f.sub ? w.runs([{ t: f.sub }], 10.5) : ''));
    body += w.p(w.paras.id(w.pk({ align: 'CENTER', line: 130 })), w.runs([{ t: f.title, b: true }], 22));
    body += w.p(w.paras.id(w.pk({ align: 'RIGHT', border: BF_THICK, next: 400 })), w.runs([{ t: '성명 ______________   번호 ________' }], 10));
    // 여기부터 2단(신문식, 가운데 구분선)
    const startCols = `<hp:run charPrIDRef="0">${colPr(c.cols, c.colGap)}</hp:run>`;
    const bodyXml = w.blocks(f.body, colW);
    body += bodyXml.replace(/^<hp:p ([^>]*)>/, (_m, attrs) => `<hp:p ${attrs}>${startCols}`) || w.p(0, startCols);
  }
  if (what !== 'exam') {
    const title = w.runs([{ t: '정답과 해설', b: true }], 15);
    const cp = colPr(1, c.colGap);
    if (hasExam) body += w.p(w.paras.id(w.pk({ align: 'CENTER', next: 300 })), `<hp:run charPrIDRef="0">${cp}</hp:run>${title}`, { pageBreak: true });
    else body += w.p(w.paras.id(w.pk({ align: 'CENTER', next: 300 })), first + title);
    body += w.keyTable(f, fullW);
  }
  return { xml: `${XML}<hs:sec ${NS}>${body}</hs:sec>`, w };
}

export async function buildHwpx(f: Flat, c: PrintConfig, what: 'exam' | 'key' | 'both'): Promise<Blob> {
  const { xml, w } = buildSectionXml(f, c, what);
  const zip = new JSZip();
  zip.file('mimetype', 'application/hwp+zip', { compression: 'STORE' });
  zip.file('version.xml', `${XML}<hv:HCFVersion xmlns:hv="http://www.hancom.co.kr/hwpml/2011/version" tagetApplication="WORDPROCESSOR" major="5" minor="1" micro="0" buildNumber="1" os="1" xmlVersion="1.4" application="Hancom Office Hangul" appVersion="11, 0, 0, 0"/>`);
  zip.file('settings.xml', `${XML}<ha:HWPApplicationSetting xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0"><ha:CaretPosition listIDRef="0" paraIDRef="0" pos="0"/></ha:HWPApplicationSetting>`);
  zip.file('META-INF/container.xml', `${XML}<ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/><ocf:rootfile full-path="Preview/PrvText.txt" media-type="text/plain"/></ocf:rootfiles></ocf:container>`);
  zip.file('META-INF/manifest.xml', `${XML}<odf:manifest xmlns:odf="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"/>`);
  zip.file('META-INF/container.rdf', `${XML}<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">`
    + '<rdf:Description rdf:about=""><ns0:hasPart xmlns:ns0="http://www.hancom.co.kr/hwpml/2016/meta/pkg#" rdf:resource="Contents/header.xml"/></rdf:Description>'
    + '<rdf:Description rdf:about="Contents/header.xml"><rdf:type rdf:resource="http://www.hancom.co.kr/hwpml/2016/meta/pkg#HeaderFile"/></rdf:Description>'
    + '<rdf:Description rdf:about=""><ns0:hasPart xmlns:ns0="http://www.hancom.co.kr/hwpml/2016/meta/pkg#" rdf:resource="Contents/section0.xml"/></rdf:Description>'
    + '<rdf:Description rdf:about="Contents/section0.xml"><rdf:type rdf:resource="http://www.hancom.co.kr/hwpml/2016/meta/pkg#SectionFile"/></rdf:Description>'
    + '<rdf:Description rdf:about=""><rdf:type rdf:resource="http://www.hancom.co.kr/hwpml/2016/meta/pkg#Document"/></rdf:Description></rdf:RDF>');
  const title = xesc([f.sub, f.title].filter(Boolean).join(' '));
  zip.file('Contents/content.hpf', `${XML}<opf:package ${NS} version="" unique-identifier="" id="">`
    + `<opf:metadata><opf:title>${title}</opf:title><opf:language>ko</opf:language><opf:meta name="creator" content="text">국어 시험지 만들기</opf:meta></opf:metadata>`
    + '<opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/><opf:item id="settings" href="settings.xml" media-type="application/xml"/></opf:manifest>'
    + '<opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>');
  zip.file('Contents/header.xml', headerXml(c, w.chars, w.paras));
  zip.file('Contents/section0.xml', xml);
  zip.file('Preview/PrvText.txt', [f.sub, f.title].filter(Boolean).join(' ').slice(0, 1000));
  return zip.generateAsync({ type: 'blob', mimeType: 'application/hwp+zip', compression: 'DEFLATE' });
}
