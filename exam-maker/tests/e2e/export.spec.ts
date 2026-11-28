import JSZip from 'jszip';
import { readFileSync } from 'node:fs';
import { test, expect, open, pageCount, lastDownloadName } from './helpers';

async function download(page: import('@playwright/test').Page, item: RegExp) {
  await page.getByRole('button', { name: '내보내기' }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: item }).click()]);
  return dl;
}

test('.hwpx 생성: 밑줄·표·다단', async ({ page }) => {
  await open(page);
  const dl = await download(page, /^한글로 저장/);
  expect(await lastDownloadName(page)).toBe('1학기 중간고사 국어 영역.hwpx');
  const zip = await JSZip.loadAsync(readFileSync(await dl.path()));
  expect(await zip.file('mimetype')!.async('string')).toBe('application/hwp+zip');
  const sec = await zip.file('Contents/section0.xml')!.async('string');
  const head = await zip.file('Contents/header.xml')!.async('string');
  expect(head).toContain('<hh:underline type="BOTTOM"');
  expect(sec).toContain('<hp:tbl ');
  expect(sec).toContain('colCount="2"');
  expect(sec).toContain('㉠');
  const key = await download(page, /^정답지 한글로/);
  expect(await lastDownloadName(page)).toBe('1학기 중간고사 국어 영역_정답.hwpx');
});

test('.docx 생성: 밑줄·표·2단', async ({ page }) => {
  await open(page);
  const dl = await download(page, /^Word로 저장/);
  expect(await lastDownloadName(page)).toBe('1학기 중간고사 국어 영역.docx');
  const zip = await JSZip.loadAsync(readFileSync(await dl.path()));
  const doc = await zip.file('word/document.xml')!.async('string');
  expect(doc).toContain('<w:u w:val="single"');
  expect(doc).toContain('<w:tbl>');
  expect(doc).toMatch(/<w:cols [^>]*w:num="2"/);
});

test('내보내기 전 점검: 정답 없는 문항을 알려 줌', async ({ page }) => {
  await open(page);
  await page.getByTestId('card-sample-q1').click();
  await page.getByRole('button', { name: /4번을 정답으로/ }).click();
  await page.getByRole('button', { name: '내보내기' }).click();
  await page.getByRole('menuitem', { name: /^Word로 저장/ }).click();
  const dlg = page.getByRole('dialog', { name: '내보내기 전에 확인해 주세요' });
  await expect(dlg).toContainText('1번 — 정답 미지정');
  const [dl] = await Promise.all([page.waitForEvent('download'), dlg.getByRole('button', { name: '그래도 내보내기' }).click()]);
  expect(await lastDownloadName(page)).toMatch(/\.docx$/);
});

test('미리보기 쪽 수 = PDF 쪽 수', async ({ page }) => {
  await open(page);
  // 쪽이 여러 장이 되도록: 글자를 키우고 문항을 더 넣는다
  await page.getByTestId('card-sample-q3').getByRole('button', { name: /＋ 시험지 — 넣기/ }).click();
  const fs = page.getByLabel('글자 크기');
  if (!(await fs.isVisible())) await page.getByRole('button', { name: '☰ 구성' }).click();
  await fs.fill('20');
  await page.waitForTimeout(800);
  const n = await pageCount(page);
  expect(n).toBeGreaterThan(1);
  await page.evaluate(() => { window.print = () => { (window as unknown as { __printed: boolean }).__printed = true; }; });
  await page.getByRole('button', { name: '내보내기' }).click();
  await page.getByRole('menuitem', { name: /^PDF로 저장/ }).click();
  await page.waitForFunction(() => (window as unknown as { __printed?: boolean }).__printed === true);
  await expect(page.getByTestId('print-root')).toHaveAttribute('data-pages', String(n));
  await page.emulateMedia({ media: 'print' });
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  expect(pages).toBe(n);
});
