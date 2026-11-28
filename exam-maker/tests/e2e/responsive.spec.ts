import AxeBuilder from '@axe-core/playwright';
import { test, expect, open, dragSelect } from './helpers';

const noHScroll = async (page: import('@playwright/test').Page) => {
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(sw).toBeLessThanOrEqual(cw);
};

test('360px: 하단 탭 전환 · 가로 스크롤 없음 · 드래그 서식', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await open(page);
  const tabs = page.getByRole('tablist', { name: '화면' });
  await expect(tabs).toBeVisible();
  await noHScroll(page);
  await expect(page).toHaveScreenshot('360-lib.png', { mask: [page.getByTestId('save-status')] });
  await page.getByTestId('card-sample-q2').click();
  await expect(tabs.getByRole('tab', { name: /제작/ })).toHaveAttribute('aria-selected', 'true');
  await noHScroll(page);
  await dragSelect(page, '[data-ekey="sample-q2:bogi"] .pm', 0, 2);
  await page.getByTestId('format-toolbar').getByRole('button', { name: 'ⓐ 기호 + 밑줄' }).click();
  await expect(page.locator('[data-ekey="sample-q2:bogi"] .sym-lat')).toHaveCount(1);
  await noHScroll(page);
  await tabs.getByRole('tab', { name: /시험지/ }).click();
  await expect(page.getByTestId('pages')).toBeVisible();
  await noHScroll(page);
  await expect(page).toHaveScreenshot('360-exam.png', { mask: [page.getByTestId('save-status')] });
  const b = await tabs.getByRole('tab', { name: /보관함/ }).boundingBox();
  expect(b!.height).toBeGreaterThanOrEqual(44);
});

test('768px: 탭과 가로 스크롤', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1000 });
  await open(page);
  await noHScroll(page);
  for (const t of ['제작', '시험지', '보관함']) {
    await page.getByRole('tab', { name: new RegExp(t) }).click();
    await noHScroll(page);
  }
  await expect(page).toHaveScreenshot('768-lib.png', { mask: [page.getByTestId('save-status')] });
});

test('1440px: 세 칸 · 크기 조절 · 가로 스크롤 없음', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await noHScroll(page);
  await expect(page.getByRole('region', { name: '문항 보관함' })).toBeVisible();
  await expect(page.getByRole('region', { name: '문항 제작' })).toBeVisible();
  await expect(page.getByRole('region', { name: '시험지', exact: true })).toBeVisible();
  const sep = page.getByRole('separator', { name: '제작 칸 너비' });
  const before = Number(await sep.getAttribute('aria-valuenow'));
  await sep.focus();
  await page.keyboard.press('ArrowRight');
  expect(Number(await sep.getAttribute('aria-valuenow'))).toBe(before + 24);
  await expect(page).toHaveScreenshot('1440.png', { mask: [page.getByTestId('save-status')] });
});

test('1200px: 보관함 서랍', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 860 });
  await open(page);
  await noHScroll(page);
  await page.getByRole('button', { name: /보관함/ }).first().click();
  await expect(page.getByRole('region', { name: '문항 보관함' })).toBeVisible();
  await page.getByTestId('card-sample-q1').click();
  await expect(page.getByRole('region', { name: '문항 보관함' })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: '발문' })).toContainText('일치하지');
});

for (const w of [1440, 360]) {
  test(`접근성(axe) ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await open(page);
    if (w === 1440) await page.getByTestId('card-sample-q2').click();
    const r = await new AxeBuilder({ page }).exclude('.measure').exclude('.thumbs').analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.length} ${v.nodes[0]?.target}`)).toEqual([]);
  });
}
