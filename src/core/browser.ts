import fs from 'node:fs';
import path from 'node:path';
import { Browser, BrowserContext, BrowserType } from '@playwright/test';
import { settings } from '../config/setting';

export class BrowserManager {
  private browser?: Browser;
  private context?: BrowserContext;

  async open(browserType: BrowserType): Promise<BrowserContext> {
    this.browser = await browserType.launch({ headless: settings.headless });
    const statePath = path.resolve(settings.storageState);
    this.context = await this.browser.newContext({
      storageState: fs.existsSync(statePath) ? statePath : undefined,
    });
    return this.context;
  }

  async saveState(): Promise<void> {
    if (!this.context) return;
    fs.mkdirSync(path.dirname(settings.storageState), { recursive: true });
    await this.context.storageState({ path: settings.storageState });
  }

  async close(): Promise<void> {
    await this.context?.close();
    await this.browser?.close();
  }
}
