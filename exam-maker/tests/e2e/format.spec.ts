import { test, expect, open, dragSelect } from './helpers';

test('드래그 선택 → ㉠ 밑줄, 자동 번호, 미리보기 반영', async ({ page }) => {
  await open(page);
  await page.getByTestId('card-sample-q2').click();
  const sel = '[data-ekey="sample-q2:bogi"] .pm';
  await dragSelect(page, sel, 0, 2); // "민수"
  const bar = page.getByTestId('format-toolbar');
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: '㉠ 기호 + 밑줄' }).click();
  await expect(page.locator(`${sel} .sym-han`)).toHaveCount(1);
  await expect(page.locator(`${sel} u`)).toHaveText('민수');
  // 미리보기(150ms 디바운스) 반영
  const q = page.locator('[data-testid=pages] .frag[data-item="sample-q2"]').first();
  await expect(q.locator('.bogi .sym-t')).toHaveText('㉠');
  await expect(q.locator('.bogi u').first()).toHaveText('민수');
  // 앞쪽에 하나 더 붙이면 다시 매겨짐: 발문 앞에 ㉠ → 보기는 ㉡
  await dragSelect(page, '[data-ekey="sample-q2:stem"] .pm', 4, 8);
  await page.getByTestId('format-toolbar').getByRole('button', { name: '㉠ 기호 + 밑줄' }).click();
  await expect(q.locator('.q-stem .sym-t')).toHaveText('㉠');
  await expect(q.locator('.bogi .sym-t')).toHaveText('㉡');
  // 되돌리기 → 다시 ㉠
  await page.keyboard.press('Control+z');
  await expect(q.locator('.bogi .sym-t')).toHaveText('㉠');
  // Ctrl+B 굵게
  await dragSelect(page, sel, 1, 3);
  await page.keyboard.press('Control+b');
  await expect(page.locator(`${sel} strong`)).toHaveCount(1);
});

test('[A] 구간과 지우기', async ({ page }) => {
  await open(page);
  await page.getByTestId('card-sample-p1').click();
  const sel = '[data-ekey="sample-p1:body"] .pm';
  await dragSelect(page, sel, 5, 12);
  await page.getByTestId('format-toolbar').getByRole('button', { name: '[A] 구간 (선택한 문단 오른쪽 괄호)' }).click();
  await expect(page.locator(`${sel} .bsec`)).toHaveCount(2);
  await expect(page.locator('[data-testid=pages] .bs-l')).toHaveText(['[A]', '[B]']);
  // 구간 안에서 지우기 → 구간 해제
  await page.locator(`${sel} .bsec`).first().click({ clickCount: 3 });
  await page.getByTestId('format-toolbar').getByRole('button', { name: '서식·기호 지우기 ([A] 구간 해제)' }).click();
  await expect(page.locator(`${sel} .bsec`)).toHaveCount(1);
  await expect(page.locator('[data-testid=pages] .bs-l')).toHaveText(['[A]']);
});
