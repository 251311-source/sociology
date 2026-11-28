import { test, expect, open, lastDownloadName } from './helpers';

test('키보드만으로: 문항 만들기 → 시험지에 넣기 → 내보내기', async ({ page }) => {
  await open(page);
  // 보관함의 ＋ 문항 버튼까지 Tab으로
  const add = page.getByRole('button', { name: '＋ 문항' }).first();
  for (let i = 0; i < 40 && !(await add.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(add).toBeFocused();
  await page.keyboard.press('Enter');
  // 발문 입력(포커스를 발문으로)
  const stem = page.getByRole('textbox', { name: '발문' });
  await stem.focus();
  await page.keyboard.type('다음 중 맞춤법이 옳은 것은?');
  // 선지로 이동: Tab으로 선지 1까지
  const c1 = page.getByRole('textbox', { name: '선지 1' });
  for (let i = 0; i < 40 && !(await c1.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(c1).toBeFocused();
  for (const t of ['웬일이니', '왠일이니', '웬지', '어떻해', '되요']) {
    await page.keyboard.type(t);
    await page.keyboard.press('Enter');
  }
  // 마지막에서 Enter → 새 선지(6개) → 빈 선지에서 Backspace로 지움
  await expect(page.getByRole('textbox', { name: '선지 6' })).toBeFocused();
  await page.keyboard.press('Backspace');
  await expect(page.getByRole('textbox', { name: '선지 6' })).toHaveCount(0);
  // 정답: Shift+Tab으로 ① 버튼까지 가서 Enter
  const n1 = page.getByRole('button', { name: /^1번을 정답으로/ });
  await n1.focus();
  await page.keyboard.press('Enter');
  await expect(n1).toHaveAttribute('aria-pressed', 'true');
  // 시험지에 넣기
  const put = page.getByRole('toolbar', { name: '문항 도구' }).getByRole('button', { name: '＋ 시험지에 넣기' });
  await put.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-testid=pages] .q-stem', { hasText: '맞춤법이 옳은' })).toHaveCount(1);
  // 내보내기 메뉴: Enter로 열고 ↓로 이동, Enter로 실행
  const exp = page.getByRole('button', { name: '내보내기' });
  await exp.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: /^한글로 저장/ })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: /^Word로 저장/ })).toBeFocused();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
  expect(await lastDownloadName(page)).toMatch(/\.docx$/);
});

test('? 키로 단축키 목록, Esc로 닫기', async ({ page }) => {
  await open(page);
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.press('Shift+Slash');
  const dlg = page.getByRole('dialog', { name: '단축키' });
  await expect(dlg).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
});
