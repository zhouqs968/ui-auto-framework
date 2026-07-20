import { Page } from '@playwright/test';
import { PurOrderListPage } from '../pages/purchase/PurOrderListPage';

export class PurchaseOrderBiz {
  readonly listPage: PurOrderListPage;

  constructor(page: Page) {
    this.listPage = new PurOrderListPage(page);
  }

  async openList(): Promise<void> {
    await this.listPage.open();
  }
}
