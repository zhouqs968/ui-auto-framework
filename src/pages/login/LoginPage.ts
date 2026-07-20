import { Locator, Page } from '@playwright/test';
import { Action } from '../../core/action';

export class LoginPage {
  readonly username: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  readonly message: Locator;
  private readonly action: Action;

  constructor(private readonly page: Page) {
    this.username = page.getByTestId('username');
    this.password = page.getByTestId('password');
    this.submit = page.getByTestId('login-button');
    this.message = page.getByTestId('message');
    this.action = new Action(page);
  }

  async open(): Promise<void> {
    await this.page.goto('/');
  }

  async login(username: string, password: string): Promise<void> {
    await this.action.fill(this.username, username);
    await this.action.fill(this.password, password);
    await this.action.click(this.submit);
  }
}
