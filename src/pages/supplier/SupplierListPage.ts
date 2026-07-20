import { Locator, Page } from '@playwright/test';
import { Action } from '../../core/action';

export class SupplierListPage {
  readonly addButton: Locator;
  private readonly action: Action;

  constructor(private readonly page: Page) {
    this.addButton = page.getByTestId('supplier-add');
    this.action = new Action(page);
  }

  async open(): Promise<void> {
    await this.page.goto('/supplier/list');
  }

  async clickAdd(): Promise<void> {
    await this.action.click(this.addButton);
  }
}
