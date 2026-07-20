import { test, expect } from '../../src/fixtures/base-fixture';

test.describe('冒烟用例', { tag: ['@smoke'] }, () => {
  test('首页可访问', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '登录' })).toBeVisible();
  });
});
