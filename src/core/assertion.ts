import { expect, Locator, Page } from '@playwright/test';

export class Assertion {
  constructor(private readonly page: Page) {}

  async text(locator: Locator, expected: string | RegExp): Promise<void> {
    await expect.soft(locator).toContainText(expected);
  }

  async visible(locator: Locator): Promise<void> {
    await expect.soft(locator).toBeVisible();
  }

  async disabled(locator: Locator): Promise<void> {
    await expect.soft(locator).toBeDisabled();
  }

  async url(expected: string | RegExp): Promise<void> {
    await expect.soft(this.page).toHaveURL(expected);
  }
}
