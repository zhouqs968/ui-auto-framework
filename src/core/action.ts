import path from 'node:path';
import { Download, Locator, Page } from '@playwright/test';
import { Waiter } from './waiter';

export class Action {
  private readonly waiter: Waiter;

  constructor(private readonly page: Page) {
    this.waiter = new Waiter(page);
  }

  async click(locator: Locator): Promise<void> {
    await this.waiter.visible(locator);
    await locator.scrollIntoViewIfNeeded();
    await locator.click();
  }

  async fill(locator: Locator, value: string): Promise<void> {
    await this.waiter.visible(locator);
    await locator.fill(value);
  }

  async select(locator: Locator, value: string): Promise<void> {
    await locator.selectOption(value);
  }

  async upload(locator: Locator, filePath: string): Promise<void> {
    await locator.setInputFiles(path.resolve(filePath));
  }

  async download(trigger: Locator): Promise<Download> {
    const [download] = await Promise.all([
      this.page.waitForEvent('download'),
      this.click(trigger),
    ]);
    return download;
  }
}
