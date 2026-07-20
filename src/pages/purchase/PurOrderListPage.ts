import { Locator, Page } from '@playwright/test';

export class PurOrderListPage {
  readonly title: Locator;

  constructor(private readonly page: Page) {
    this.title = page.getByTestId('purchase-order-title');
  }

  async open(): Promise<void> {
    await this.page.goto('/purchase/order/list');
  }
}
