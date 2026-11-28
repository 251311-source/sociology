import { test as base, expect, type Page } from '@playwright/test';

/** 처음 안내를 건너뛰고, 외부 요청이 하나라도 나가면 실패시키는 페이지 */
export const test = base.extend<{ external: string[] }>({
  external: [async ({ page }, use) => {
    const ext: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (!['localhost', '127.0.0.1'].includes(u.hostname) && !['blob:', 'data:'].includes(u.protocol)) ext.push(r.url());
    });
    await page.addInitScript(() => {
      // 헤드리스 Chromium은 한글 download 이름을 'download'로 바꾸므로 붙인 이름을 따로 기록
      const orig = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
        if (this.download) ((window as unknown as { __names: string[] }).__names ??= []).push(this.download);
        return orig.call(this);
      };
      if (!localStorage.getItem('exam-maker:prefs')) localStorage.setItem('exam-maker:prefs', JSON.stringify({ toured: true }));
    });
    await use(ext);
    expect(ext, '외부 요청이 없어야 함').toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('banner')).toBeVisible();
  if ((page.viewportSize()?.width ?? 1600) >= 1000) await expect(page.getByTestId('pages')).toHaveAttribute('data-pages', /[1-9]/);
}

/** 미리보기 쪽 수 */
export async function pageCount(page: Page) {
  return Number(await page.getByTestId('pages').getAttribute('data-pages'));
}

/** 편집기에서 글자 범위를 마우스로 끌어 선택 */
export async function dragSelect(page: Page, sel: string, fromChar: number, toChar: number) {
  const box = await page.evaluate(({ sel, fromChar, toChar }) => {
    const root = document.querySelector(sel)!;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n = 0;
    let a: { x: number; y: number } | null = null;
    let b: { x: number; y: number } | null = null;
    for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
      const len = t.data.length;
      const pos = (c: number) => {
        const r = document.createRange();
        r.setStart(t!, c);
        r.setEnd(t!, Math.min(c + 1, len));
        const rect = r.getBoundingClientRect();
        return { x: rect.left + 1, y: rect.top + rect.height / 2 };
      };
      if (!a && fromChar < n + len) a = pos(fromChar - n);
      if (!b && toChar <= n + len) {
        const r = document.createRange();
        r.setStart(t, toChar - n);
        r.setEnd(t, toChar - n);
        const rect = r.getBoundingClientRect();
        b = { x: rect.left, y: rect.top + rect.height / 2 };
      }
      n += len;
    }
    return { a, b };
  }, { sel, fromChar, toChar });
  await page.mouse.move(box.a!.x, box.a!.y);
  await page.mouse.down();
  await page.mouse.move(box.b!.x, box.b!.y, { steps: 8 });
  await page.mouse.up();
}

export async function openComp(page: Page) {
  const btn = page.getByRole('button', { name: '☰ 구성' });
  if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
  await expect(page.getByTestId('comp-list')).toBeVisible();
}

export async function lastDownloadName(page: Page) {
  return page.evaluate(() => { const n = (window as unknown as { __names?: string[] }).__names ?? []; return n[n.length - 1]; });
}
