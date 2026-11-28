import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect, open, pageCount } from './helpers';
import { BIG } from './fixtures/big';

test('문항 300개 · 시험지 40문항: 입력 지연 없음, 화면 멈춤 없음', async ({ page }, info) => {
  test.setTimeout(90_000);
  await open(page);
  // 한글이 든 경로는 파일 선택에서 문제가 될 수 있어 임시 폴더에 쓴다
  const file = join(mkdtempSync(join(tmpdir(), 'exam-')), 'big.json');
  writeFileSync(file, JSON.stringify(BIG));
  await page.getByRole('button', { name: '더보기' }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('menuitem', { name: /불러오기/ }).click()]);
  await chooser.setFiles(file);
  await page.getByRole('dialog', { name: '불러오기' }).getByRole('button', { name: '전체 바꾸기' }).click();
  await expect(page.getByTestId('checkbar')).toContainText('40문항');
  await expect.poll(() => pageCount(page), { timeout: 30_000 }).toBeGreaterThan(5);
  // 보관함은 가상 스크롤: 300개 중 일부만 DOM에
  expect(await page.locator('[data-testid^=card-]').count()).toBeLessThan(40);

  await page.locator('[data-testid=pages] .frag[data-item="q20"]').first().click();
  const stem = page.getByRole('textbox', { name: '발문' });
  await stem.click();
  await page.keyboard.press('End');
  // 긴 작업(50ms 넘게 메인 스레드를 막는 것)과, 실제 키 입력 → 다음 그리기까지의 시간을 페이지 안에서 잰다
  await page.evaluate(() => {
    const w = window as unknown as { __long: number[]; __lat: number[] };
    w.__long = [];
    w.__lat = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__long.push(e.duration))).observe({ type: 'longtask', buffered: false });
    window.addEventListener('keydown', (e) => {
      const t0 = e.timeStamp;
      requestAnimationFrame(() => requestAnimationFrame(() => w.__lat.push(performance.now() - t0)));
    }, true);
  });
  await page.keyboard.type('abcdefghijklmnopqrst', { delay: 40 });
  await page.waitForTimeout(800); // 미리보기 갱신(150ms 디바운스 + 측정)
  await expect(page.locator('[data-testid=pages] .frag[data-item="q20"] .q-stem')).toContainText('abcdefghijklmnopqrst');
  const { long, lat } = await page.evaluate(() => {
    const w = window as unknown as { __long: number[]; __lat: number[] };
    return { long: w.__long, lat: w.__lat };
  });
  lat.sort((a, b) => a - b);
  const p90 = lat[Math.floor(lat.length * 0.9)];
  info.annotations.push({ type: 'perf', description: `입력→그리기 p90 ${p90.toFixed(1)}ms, 긴 작업 ${long.length}개 최대 ${Math.max(0, ...long).toFixed(0)}ms` });
  expect(p90).toBeLessThan(50);
  expect(Math.max(0, ...long)).toBeLessThan(200);
});
