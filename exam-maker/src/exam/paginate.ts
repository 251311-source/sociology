/**
 * 쪽 나눔 엔진(순수 함수). 측정한 높이(px)로 단·쪽을 채운다.
 * - 신문식: 왼쪽 단을 다 채우고 오른쪽 단으로.
 * - split 단위(지문 문단·[A] 구간)는 줄 단위로 끊어 다음 단으로 넘길 수 있다.
 * - 나머지(문항)는 단·쪽 사이에서 잘리지 않는다(단 하나보다 길 때만 예외).
 * - keepNext(지문 발문)는 다음 단위의 첫 두 줄과 함께 있어야 한다.
 */
export interface MUnit {
  key: string;
  h: number;
  gap: number;
  split?: boolean;
  keepNext?: boolean;
}
export interface Frag { key: string; off: number; h: number; first: boolean; last: boolean }
export interface PageLayout { cols: Frag[][] }
export interface PaginateOpts {
  cols: number;
  firstH: number;
  restH: number;
  lineH: number;
}

const EPS = 0.5;

export function paginate(units: MUnit[], o: PaginateOpts): PageLayout[] {
  const pages: PageLayout[] = [];
  let page: PageLayout = { cols: [[]] };
  pages.push(page);
  let col = 0;
  let used = 0;
  const colH = () => (pages.length === 1 ? o.firstH : o.restH);
  const nextCol = () => {
    col++;
    if (col >= o.cols) {
      page = { cols: [[]] };
      pages.push(page);
      col = 0;
    } else page.cols.push([]);
    used = 0;
  };
  const lines = (h: number) => Math.floor((h + EPS) / o.lineH);

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    let off = 0;
    let guard = 0;
    while (guard++ < 10000) {
      const left = u.h - off;
      const rem = colH() - used;
      let need = left;
      if (u.keepNext && off === 0) {
        const nx = units[i + 1];
        if (nx) need = left + (nx.split ? Math.min(nx.h, 2 * o.lineH) : nx.h);
      }
      if (need <= rem + EPS || (used === 0 && !u.split && left <= rem + EPS)) {
        page.cols[col].push({ key: u.key, off, h: left, first: off === 0, last: true });
        used += left + u.gap;
        break;
      }
      const fresh = used === 0;
      if (u.split) {
        const fit = lines(rem) * o.lineH;
        const totalLines = lines(left);
        // 단 끝에 적어도 두 줄, 다음 단에 적어도 한 줄
        if (lines(rem) >= 2 && totalLines - lines(rem) >= 1) {
          page.cols[col].push({ key: u.key, off, h: fit, first: off === 0, last: false });
          off += fit;
          nextCol();
          continue;
        }
        if (fresh) {
          // 한 줄짜리 등 더 쪼갤 수 없으면 잘라서라도 넣는다
          const cut = Math.max(o.lineH, fit);
          if (cut >= left - EPS) {
            page.cols[col].push({ key: u.key, off, h: left, first: off === 0, last: true });
            used += left + u.gap;
            break;
          }
          page.cols[col].push({ key: u.key, off, h: cut, first: off === 0, last: false });
          off += cut;
          nextCol();
          continue;
        }
        nextCol();
        continue;
      }
      if (fresh) {
        // 빈 단보다 긴 문항: 줄 단위로 잘라 넘긴다(예외)
        const cut = Math.max(o.lineH, lines(rem) * o.lineH);
        page.cols[col].push({ key: u.key, off, h: cut, first: off === 0, last: false });
        off += cut;
        nextCol();
        continue;
      }
      nextCol();
    }
  }
  // 끝에 빈 단 정리
  const lastPage = pages[pages.length - 1];
  while (lastPage.cols.length > 1 && lastPage.cols[lastPage.cols.length - 1].length === 0) lastPage.cols.pop();
  if (pages.length > 1 && lastPage.cols.every((c) => c.length === 0)) pages.pop();
  return pages;
}
