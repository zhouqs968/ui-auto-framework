import { test, expect } from '../../src/fixtures/data-fixture';

test.describe('回归用例', { tag: ['@regression'] }, () => {
  test('数据驱动登录', async ({ loginBiz, loginData }) => {
    await loginBiz.loginPage.open();
    await loginBiz.loginPage.login(loginData.valid.username, loginData.valid.password);
    await expect(loginBiz.loginPage.message).toHaveText('登录成功');
  });
});
