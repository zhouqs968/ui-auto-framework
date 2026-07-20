import { Page } from '@playwright/test';
import { accounts } from '../config/accounts';
import { LoginPage } from '../pages/login/LoginPage';

export class LoginBiz {
  readonly loginPage: LoginPage;

  constructor(page: Page) {
    this.loginPage = new LoginPage(page);
  }

  async loginAsDefaultUser(): Promise<void> {
    await this.loginPage.open();
    await this.loginPage.login(accounts.default.username, accounts.default.password);
  }
}
