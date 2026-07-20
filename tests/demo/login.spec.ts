import { test, expect } from '../../src/fixtures/base-fixture';

test.describe('登录演示', { tag: ['@smoke', '@regression'] }, () => {
  test('正确账号登录成功', async ({ loginBiz }) => {
    await loginBiz.loginAsDefaultUser();
    await expect(loginBiz.loginPage.message).toHaveText('登录成功');
  });

  test('错误密码登录失败', async ({ loginBiz }) => {
    await loginBiz.loginPage.open();
    await loginBiz.loginPage.login('admin', 'wrong-password');
    await expect(loginBiz.loginPage.message).toHaveText('账号或密码错误');
  });
});
