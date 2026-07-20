import { Page } from '@playwright/test';

export class SearchBar {
  constructor(private readonly page: Page) {}

  async search(keyword: string): Promise<void> {
    await this.page.getByTestId('search-input').fill(keyword);
    await this.page.getByTestId('search-button').click();
  }
}
