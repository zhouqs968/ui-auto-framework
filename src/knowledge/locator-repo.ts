import { Locator, Page } from '@playwright/test';
import { KnowledgeBase } from '../knowledge/loader';
import type { LocatorStrategy } from '../knowledge/loader';

export class LocatorRepo {
  constructor(
    private readonly page: Page,
    private readonly kb = new KnowledgeBase(),
  ) {}

  async resolve(elementId: string): Promise<Locator> {
    const record = this.kb.getLocator(elementId);
    if (!record) throw new Error(`元素未入库：${elementId}`);

    for (const strategy of record.strategies) {
      const locator = this.toLocator(strategy);
      if ((await locator.count()) > 0) return locator.first();
    }

    throw new Error(`元素定位失败：${elementId}`);
  }

  private toLocator(strategy: LocatorStrategy): Locator {
    switch (strategy.type) {
      case 'testid':
        return this.page.getByTestId(strategy.value);
      case 'role':
        return this.page.getByRole(strategy.role as 'button', { name: strategy.value });
      case 'css':
        return this.page.locator(strategy.value);
      case 'xpath':
        return this.page.locator(`xpath=${strategy.value}`);
      case 'text':
        return this.page.getByPlaceholder(strategy.value).or(this.page.getByText(strategy.value));
      default:
        throw new Error(`不支持的定位类型：${strategy.type}`);
    }
  }
}
