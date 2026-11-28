import { test, expect, open } from './helpers';

test('외부 요청 0개 · CSP · 인라인 스크립트 없음', async ({ page, external }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  const violations: string[] = [];
  page.on('console', (m) => { if (/Content Security Policy|Refused to/.test(m.text())) violations.push(m.text()); });
  await open(page);
  // 문항 하나 열고 내보내기 메뉴까지 열어 본다(지연 로딩 파일 포함)
  await page.getByTestId('card-sample-q2').click();
  await page.getByRole('button', { name: '내보내기' }).click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  expect(requests.every((u) => u.startsWith('http://localhost:4173/'))).toBe(true);
  expect(external).toEqual([]);
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  for (const d of ["default-src 'self'", "connect-src 'none'", "object-src 'none'", "frame-src 'none'", "base-uri 'none'"]) expect(csp).toContain(d);
  expect(csp).not.toContain('unsafe-inline');
  expect(await page.locator('script:not([src])').count()).toBe(0);
  expect(violations).toEqual([]);
  // fetch가 막혀 있는지
  const blocked = await page.evaluate(async () => {
    try { await fetch('https://example.com'); return false; } catch { return true; }
  });
  expect(blocked).toBe(true);
});

test('오프라인에서도 열리고 동작한다(PWA)', async ({ page, context }) => {
  await open(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(async () => (await caches.keys()).length > 0 && !!navigator.serviceWorker.controller, null, { timeout: 30_000 }).catch(async () => {
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  });
  await page.waitForTimeout(1500);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('region', { name: '문항 보관함' })).toBeVisible();
  await expect(page.getByTestId('pages')).toHaveAttribute('data-pages', /[1-9]/);
  await page.getByRole('button', { name: '＋ 문항' }).first().click();
  await expect(page.getByRole('textbox', { name: '발문' })).toBeVisible();
  const font = await page.evaluate(() => document.fonts.check('16px "Noto Serif KR"', '가'));
  expect(font).toBe(true);
  await context.setOffline(false);
});

test('붙여넣기는 서식 없는 텍스트로', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '＋ 지문' }).first().click();
  const ed = page.getByRole('textbox', { name: '지문 본문' });
  await ed.click();
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/html', '<p style="color:red">첫 줄<img src=x onerror="window.__x=1"><script>window.__y=1</script></p><iframe src="https://evil.example"></iframe>');
    dt.setData('text/plain', '첫 줄\n둘째 줄');
    document.querySelector('[data-ekey$=":body"] .pm')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(ed.locator('p')).toHaveCount(2);
  await expect(ed).toContainText('둘째 줄');
  expect(await ed.locator('img, iframe, script, [style]').count()).toBe(0);
  expect(await page.evaluate(() => (window as unknown as { __x?: number; __y?: number }).__x ?? (window as unknown as { __y?: number }).__y)).toBeUndefined();
});
