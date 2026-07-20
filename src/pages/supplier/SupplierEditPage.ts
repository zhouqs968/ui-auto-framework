import { Locator, Page } from '@playwright/test';
import { Action } from '../../core/action';

export class SupplierEditPage {
  readonly name: Locator;
  readonly submit: Locator;
  private readonly action: Action;

  constructor(private readonly page: Page) {
    this.name = page.getByTestId('supplier-name');
    this.submit = page.getByTestId('supplier-submit');
    this.action = new Action(page);
  }

  async fillAndSubmit(name: string): Promise<void> {
    await this.action.fill(this.name, name);
    await this.action.click(this.submit);
  }
}
