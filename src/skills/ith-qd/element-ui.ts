import { Locator, Page } from '@playwright/test';

export function visibleDialog(page: Page): Locator {
  return page.locator('.el-dialog:visible').last();
}

export function visibleDrawer(page: Page): Locator {
  return page.locator('.el-drawer:visible').last();
}

export function visibleMessageBox(page: Page): Locator {
  return page.locator('.el-message-box:visible').last();
}

export function formItemByLabel(scope: Locator | Page, label: string): Locator {
  return scope.locator('.el-form-item').filter({ hasText: label }).first();
}

export async function waitLoadingGone(page: Page, timeout = 30_000): Promise<void> {
  const mask = page.locator('.el-loading-mask:visible');
  await mask.first().waitFor({ state: 'hidden', timeout }).catch(async () => {
    await page.waitForFunction(
      () => document.querySelectorAll('.el-loading-mask').length === 0
        || [...document.querySelectorAll('.el-loading-mask')].every((el) => getComputedStyle(el).display === 'none'),
      { timeout },
    ).catch(() => undefined);
  });
  const count = await page.locator('.el-loading-mask:visible').count();
  if (count > 0) {
    await page.locator('.el-loading-mask:visible').first().waitFor({ state: 'detached', timeout }).catch(() => undefined);
  }
}

export async function clickButton(scope: Locator | Page, name: string | RegExp): Promise<void> {
  await scope.getByRole('button', { name }).first().click({ force: true });
}

export async function fillByLabel(scope: Locator | Page, label: string, value: string): Promise<void> {
  const item = scope
    .locator('.el-form-item, .th-desc-item, [class*="desc-item"]')
    .filter({ hasText: label })
    .first();
  await item.scrollIntoViewIfNeeded().catch(() => undefined);
  const rich = item.locator('[contenteditable="true"], .ql-editor, .w-e-text, .tox-edit-area').first();
  if (await rich.count()) {
    await rich.click({ force: true });
    await rich.fill(value).catch(async () => {
      await rich.evaluate((el, v) => {
        el.innerHTML = `<p>${v}</p>`;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('blur', { bubbles: true }));
      }, value);
    });
    return;
  }
  const input = item.locator('input.el-input__inner, textarea:not([disabled]), input:not([type="hidden"]):not([type="radio"]):not([disabled])').first();
  await input.fill(value, { force: true });
}

export async function radioByLabel(scope: Locator | Page, label: string, option: string): Promise<void> {
  const item = scope
    .locator('.el-form-item, .th-desc-item, [class*="desc-item"]')
    .filter({ hasText: label })
    .first();
  await item.scrollIntoViewIfNeeded().catch(() => undefined);
  const radio = item.locator('.el-radio, label.el-radio').filter({ hasText: option }).first();
  await radio.click({ force: true });
}

export async function selectByLabel(page: Page, scope: Locator | Page, label: string, option: string): Promise<void> {
  const item = scope.locator('.el-form-item, .th-desc-item, [class*="desc-item"]').filter({ hasText: label }).first();
  await item.scrollIntoViewIfNeeded();
  const input = item.locator('input').first();
  await input.click({ force: true });
  await page.waitForTimeout(300);
  const opened = await page.locator('.el-select-dropdown:visible').count();
  if (!opened) {
    await input.fill(option, { force: true });
    await page.waitForTimeout(300);
  }
  const clicked = await page.evaluate((opt) => {
    const items = [...document.querySelectorAll('.el-select-dropdown__item, [role="option"], [role="listitem"]')];
    const target = items.find((n) => (n.textContent || '').replace(/\s+/g, '').includes(opt.replace(/\s+/g, '')));
    if (!target) return false;
    (target as HTMLElement).click();
    return true;
  }, option);
  if (!clicked) {
    await page.locator('.el-select-dropdown__item, [role="listitem"]').filter({ hasText: option }).first().click({ force: true });
  }
}

export function tableRows(page: Page): Locator {
  return page.locator('.el-table:visible').last().locator('.el-table__body-wrapper tbody tr, tbody tr.el-table__row');
}

export function tableRowByText(page: Page, rowText: string): Locator {
  return tableRows(page).filter({ hasText: rowText }).first();
}
