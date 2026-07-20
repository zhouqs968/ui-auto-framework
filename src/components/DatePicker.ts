import { Locator } from '@playwright/test';

export class DatePicker {
  constructor(private readonly input: Locator) {}

  async select(date: string): Promise<void> {
    await this.input.fill(date);
    await this.input.press('Enter');
  }
}
