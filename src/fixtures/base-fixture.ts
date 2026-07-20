import { test as base } from '@playwright/test';
import { LoginBiz } from '../business/loginBiz';
import { captureFailure } from '../core/exception';

type Fixtures = {
  loginBiz: LoginBiz;
};

export const test = base.extend<Fixtures>({
  loginBiz: async ({ page }, use) => {
    await use(new LoginBiz(page));
  },
});

test.afterEach(async ({ page }, testInfo) => {
  await captureFailure(page, testInfo);
});

export { expect } from '@playwright/test';
