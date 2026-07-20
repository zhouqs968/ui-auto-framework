import { Locator, Page } from '@playwright/test';

export class PurOrderDetailPage {
  readonly status: Locator;

  constructor(page: Page) {
    this.status = page.getByTestId('purchase-order-status');
  }
}
