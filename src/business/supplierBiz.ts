import { Page } from '@playwright/test';
import { SupplierEditPage } from '../pages/supplier/SupplierEditPage';
import { SupplierListPage } from '../pages/supplier/SupplierListPage';

export class SupplierBiz {
  readonly listPage: SupplierListPage;
  readonly editPage: SupplierEditPage;

  constructor(page: Page) {
    this.listPage = new SupplierListPage(page);
    this.editPage = new SupplierEditPage(page);
  }

  async createSupplier(name: string): Promise<void> {
    await this.listPage.open();
    await this.listPage.clickAdd();
    await this.editPage.fillAndSubmit(name);
  }
}
