import { Locator, Page, expect } from '@playwright/test';

export class Modal {
  readonly root: Locator;

  constructor(page: Page) {
    this.root = page.getByRole('dialog');
  }

  async confirm(): Promise<void> {
    await this.root.getByRole('button', { name: '确定' }).click();
  }

  async cancel(): Promise<void> {
    await this.root.getByRole('button', { name: '取消' }).click();
  }

  async expectVisible(): Promise<void> {
    await expect(this.root).toBeVisible();
  }
}
