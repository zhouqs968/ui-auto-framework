import { chromium } from '@playwright/test';
import { skillRegistry } from '../src/skills/registry';

const SSO = 'http://sso.ith-test.srmcloud.com/';
const PUR = 'http://purchase.ith-test.srmcloud.com/purchaseview';
const BUYER = { username: '18256563133', password: 'a111111' };

async function run(page: import('@playwright/test').Page, skillId: string, args: Record<string, unknown> = {}) {
  const skill = skillRegistry.get(skillId);
  if (!skill) throw new Error(`未注册: ${skillId}`);
  console.log(`>> ${skillId}`, JSON.stringify(args));
  const r = await skill.handler({ page }, args);
  if (r.status === 'error') throw new Error(`${skillId}: ${r.message || r.errorCode}`);
  return r;
}

async function dismiss(page: import('@playwright/test').Page) {
  await run(page, 'ui.shell.dismissOverlay', {}).catch(() => undefined);
}

async function main() {
  const browser = await chromium.launch({ headless: process.env.HEADLESS !== 'false' });
  const page = await browser.newPage();
  try {
    await run(page, 'ui.sso.login.password', { baseUrl: SSO, ...BUYER });
    await page.waitForTimeout(1500);
    await dismiss(page);

    await run(page, 'ui.nav.goto', { url: `${PUR}/workbench/message/examine?examineTab=listexetasks` });
    await page.waitForTimeout(3000);
    await dismiss(page);
    await run(page, 'ui.wait.loading', {}).catch(() => undefined);
    await page.locator('.el-tabs__item').filter({ hasText: /待处理/ }).first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(3000);

    let rows: string[] = [];
    for (let i = 0; i < 10; i++) {
      rows = await page.locator('.el-table__body tr').allTextContents();
      if (rows.length && !rows.every((t) => /暂无数据|empty/i.test(t))) break;
      await page.waitForTimeout(1500);
    }
    const bodySnippet = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 600);
    console.log('page-snippet', bodySnippet);
    console.log('approval-rows', rows.slice(0, 3).map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 120)));
    if (!rows.length || rows.every((t) => /暂无数据/.test(t))) {
      throw new Error('我的审批无待处理数据');
    }

    await dismiss(page);
    await page.keyboard.press('Escape').catch(() => undefined);
    await page.locator('.el-drawer__close-btn, .el-dialog__headerbtn').first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(500);

    const firstRow = page.locator('.el-table__body tr').first();
    const rowText = (await firstRow.innerText()).replace(/\s+/g, ' ').trim().slice(0, 150);

    const clicked = await page.evaluate(() => {
      const tr = document.querySelector('.el-table__body tr');
      if (!tr) return false;
      const btn = [...tr.querySelectorAll('button, .el-button, a, span')].find((b) => (b.textContent || '').trim() === '审批');
      if (!btn) return false;
      (btn as HTMLElement).click();
      return true;
    });
    if (!clicked) {
      throw new Error(`首行无审批按钮: ${rowText}`);
    }
    await page.waitForTimeout(2000);

    const opened = await page.evaluate(() => {
      const all = document.querySelectorAll('*');
      for (let i = 0; i < all.length; i++) {
        let vue = (all[i] as any).__vue__;
        let g = 0;
        while (vue && g++ < 30) {
          if (vue.$refs && vue.$refs.DialogBpmApprove && typeof vue.$refs.DialogBpmApprove.show === 'function') {
            return vue.$refs.DialogBpmApprove.dialogVisble === true;
          }
          vue = vue.$parent;
        }
      }
      return document.body.innerText.includes('审批结果');
    });
    console.log('dialog-opened', opened);

    await page.locator('text=审批结果').first().waitFor({ state: 'visible', timeout: 15_000 });
    await page.locator('.el-radio, label.el-radio').filter({ hasText: '同意' }).first().click({ force: true });
    const submitInDialog = page.locator('.el-dialog:visible, .th-dialog:visible, [role="dialog"]').filter({ hasText: '审批结果' }).locator('button, .el-button').filter({ hasText: /^提交$/ }).first();
    if (await submitInDialog.count()) {
      await submitInDialog.click({ force: true });
    } else {
      await page.evaluate(() => {
        const all = document.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
          let vue = (all[i] as any).__vue__;
          let g = 0;
          while (vue && g++ < 30) {
            if (vue.$refs && vue.$refs.DialogBpmApprove && typeof vue.$refs.DialogBpmApprove.onSubmit === 'function') {
              vue.$refs.DialogBpmApprove.onSubmit();
              return true;
            }
            vue = vue.$parent;
          }
        }
        return false;
      });
    }
    await page.waitForTimeout(2500);

    const toast = await page.locator('.el-message').allTextContents();
    console.log('approve-toast', toast);
    if (toast.some((t) => /失败|错误/.test(t))) {
      throw new Error(`审批失败: ${toast.join('|')}`);
    }

    console.log(JSON.stringify({ ok: true, row: rowText, toast, url: page.url() }, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
