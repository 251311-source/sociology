import { test, expect, open } from './helpers';

test('자동 저장 → 새로 고쳐도 남음, 되돌리기 100단계 이상', async ({ page }) => {
  await open(page);
  await page.getByTestId('card-sample-q1').click();
  const title = page.getByLabel('제목(보관함에만 보임)');
  await title.fill('바뀐 제목');
  await expect(page.getByTestId('save-status')).toContainText('저장됨');
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByTestId('card-sample-q1')).toContainText('바뀐 제목');
  // 정답 지정을 120번 바꿔 본다(각각 되돌리기 한 단계)
  await page.getByTestId('card-sample-q1').click();
  for (let i = 0; i < 120; i++) await page.getByRole('button', { name: /^1번을 정답으로/ }).click();
  for (let i = 0; i < 120; i++) await page.keyboard.press('Control+z');
  await expect(page.getByRole('button', { name: /^4번을 정답으로/ })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Control+Shift+z');
  await expect(page.getByRole('button', { name: /^1번을 정답으로/ })).toHaveAttribute('aria-pressed', 'true');
});

test('앱 잠금: 암호화 저장 → 다시 열 때 비밀번호', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '더보기' }).click();
  await page.getByRole('menuitem', { name: '설정' }).click();
  await page.getByRole('button', { name: '잠금 켜기' }).click();
  const d = page.getByRole('dialog', { name: '앱 잠금 켜기' });
  await d.getByLabel('새 비밀번호(8자 이상 권장)').fill('pass1234');
  await d.getByLabel('한 번 더 입력').fill('pass1234');
  await d.getByRole('button', { name: '잠금 켜기' }).click();
  await expect(page.getByRole('button', { name: '잠금 끄기' })).toBeVisible();
  await page.waitForTimeout(600);
  const stored = await page.evaluate(() => new Promise<string>((res) => {
    const r = indexedDB.open('exam-maker');
    r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('data'); g.onsuccess = () => res(JSON.stringify(g.result)); };
  }));
  expect(stored).toContain('AES-256-GCM');
  expect(stored).not.toContain('망각');
  await page.reload();
  await page.getByLabel('비밀번호').fill('wrong');
  await page.getByRole('button', { name: '열기' }).click();
  await expect(page.getByRole('alert')).toContainText('비밀번호가 맞지 않아요');
  await page.getByLabel('비밀번호').fill('pass1234');
  await page.getByRole('button', { name: '열기' }).click();
  await expect(page.getByTestId('card-sample-p1')).toBeVisible();
});
