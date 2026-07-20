import { Locator, Page, expect } from '@playwright/test';

export class BaseTable {
  private readonly table: Locator;

  constructor(page: Page, testId = 'table') {
    this.table = page.getByTestId(testId);
  }

  getRowByText(text: string): Locator {
    return this.table.locator('tbody tr').filter({ hasText: text });
  }

  async checkRowByIndex(index: number): Promise<void> {
    await this.table.locator('tbody tr').nth(index).getByRole('checkbox').check();
  }

  async getTableTotal(): Promise<number> {
    return this.table.locator('tbody tr').count();
  }

  async clickEditByText(text: string): Promise<void> {
    const row = this.getRowByText(text);
    await expect(row).toHaveCount(1);
    await row.getByRole('button', { name: '编辑' }).click();
  }
}
