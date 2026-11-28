import { test, expect, open, openComp } from './helpers';

test('보관함 카드 → 시험지 구성으로 드래그(놓은 자리에 삽입)', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  await openComp(page);
  const card = page.getByTestId('card-sample-q3');
  const target = page.getByTestId('row-sample-q1');
  const a = (await card.boundingBox())!;
  const b = (await target.boundingBox())!;
  await page.mouse.move(a.x + 40, a.y + 20);
  await page.mouse.down();
  await page.mouse.move(a.x + 60, a.y + 30, { steps: 4 });
  await page.mouse.move(b.x + 60, b.y + 8, { steps: 12 });
  await expect(page.locator('.row-i.drop-line.before')).toHaveCount(1);
  await page.mouse.up();
  const rows = page.locator('[data-testid^=row-]');
  await expect(rows).toHaveCount(4);
  expect(await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))).toEqual(['row-sample-p1', 'row-sample-q3', 'row-sample-q1', 'row-sample-q2']);
  await expect(page.getByTestId('card-sample-q3').getByRole('button', { name: /✓ 시험지 — 누르면 빼기/ })).toBeVisible();
  // 범위가 [1～3]으로
  await expect(page.locator('[data-testid=pages] .ph').first()).toContainText('[1～3]');
});

test('미리보기에서 문항 클릭 → 제작 칸에서 열리고, 편집이 바로 반영', async ({ page }) => {
  await open(page);
  await page.locator('[data-testid=pages] .frag[data-item="sample-q1"]').first().click();
  await expect(page.getByRole('textbox', { name: '발문' })).toContainText('윗글의 내용과 일치하지 않는 것은?');
  await expect(page.locator('[data-testid=pages] .frag.editing[data-item="sample-q1"]')).toHaveCount(1);
  const stem = page.getByRole('textbox', { name: '발문' });
  await stem.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' (수정됨)');
  await expect(page.locator('[data-testid=pages] .frag[data-item="sample-q1"] .q-stem')).toContainText('(수정됨)');
  // 배점 고치기 → [3점] 표시와 총점
  await page.getByLabel('배점(0.5 단위)').fill('3');
  await expect(page.locator('[data-testid=pages] .frag[data-item="sample-q1"] .q-pts')).toHaveText(' [3점]');
  await expect(page.getByTestId('checkbar')).toContainText('총 6점');
});

test('미리보기 안에서 끌어 순서 바꾸기', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '쪽 맞춤' }).click();
  await page.waitForTimeout(300);
  const q2 = page.locator('[data-testid=pages] .frag[data-item="sample-q2"]').first();
  const q1 = page.locator('[data-testid=pages] .frag[data-item="sample-q1"]').first();
  const a = (await q2.boundingBox())!;
  const b = (await q1.boundingBox())!;
  await page.mouse.move(a.x + 30, a.y + 10);
  await page.mouse.down();
  await page.mouse.move(a.x + 40, a.y + 20, { steps: 3 });
  await page.mouse.move(b.x + 30, b.y + 4, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator('[data-testid=pages] .frag[data-item="sample-q2"] .q-n')).toHaveText('1.');
});

test('점검 표시줄: 정답 미지정 → 누르면 그 문항으로', async ({ page }) => {
  await open(page);
  await page.getByTestId('card-sample-q1').click();
  await page.getByRole('button', { name: /4번을 정답으로/ }).click(); // 정답 해제
  const bar = page.getByTestId('checkbar');
  await expect(bar.getByRole('button', { name: /정답 미지정 1/ })).toBeVisible();
  await page.getByTestId('card-sample-q2').click();
  await bar.getByRole('button', { name: /정답 미지정 1/ }).click();
  await expect(page.getByRole('textbox', { name: '발문' })).toContainText('윗글의 내용과 일치하지');
  await bar.getByLabel('목표 총점').fill('100');
  await expect(bar).toContainText('95점 모자람');
});

test('삭제는 알림에서 되돌리기', async ({ page }) => {
  await open(page);
  await page.getByTestId('card-sample-q2').click();
  await page.getByRole('toolbar', { name: '문항 도구' }).getByRole('button', { name: '삭제' }).click();
  await expect(page.getByTestId('card-sample-q2')).toHaveCount(0);
  await page.getByRole('status').getByRole('button', { name: '되돌리기' }).click();
  await expect(page.getByTestId('card-sample-q2')).toHaveCount(1);
  await expect(page.locator('[data-testid=pages] .frag[data-item="sample-q2"]')).not.toHaveCount(0);
});
