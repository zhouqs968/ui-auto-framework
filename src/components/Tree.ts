import { Page } from '@playwright/test';

export class Tree {
  constructor(private readonly page: Page) {}

  async select(label: string): Promise<void> {
    await this.page.getByRole('treeitem', { name: label }).click();
  }
}
