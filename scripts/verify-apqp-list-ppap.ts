/**
 * APQP 项目列表：高级搜索、列设置；新增页双维度 PPAP 配置字段探查
 * 环境：ith-test / 采购 18256563133
 */
import { chromium, type Page } from '@playwright/test';
import { skillRegistry } from '../src/skills/registry';

const SSO = 'http://sso.ith-test.srmcloud.com/';
const PUR = 'http://purchase.ith-test.srmcloud.com/purchaseview';
const BUYER = { username: '18256563133', password: 'a111111' };
const LIST = `${PUR}/worstSupplier/purchase/advancedProduct`;
const ADD = `${PUR}/worstSupplier/purchase/advancedProduct/add`;

async function run(page: Page, skillId: string, args: Record<string, unknown> = {}) {
  const skill = skillRegistry.get(skillId);
  if (!skill) throw new Error(`未注册: ${skillId}`);
  console.log(`>> ${skillId}`, JSON.stringify(args));
  const r = await skill.handler({ page }, args);
  if (r.status === 'error') throw new Error(`${skillId}: ${r.message || r.errorCode}`);
  return r;
}

async function dismiss(page: Page) {
  await run(page, 'ui.shell.dismissOverlay', {}).catch(() => undefined);
  await page.keyboard.press('Escape').catch(() => undefined);
}

async function probePage(page: Page) {
  return page.evaluate(() => {
    const text = document.body.innerText.replace(/\s+/g, ' ').slice(0, 2500);
    const buttons = [...document.querySelectorAll('button, .el-button')]
      .map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .filter((t, i, a) => a.indexOf(t) === i)
      .slice(0, 40);
    const headers = [...document.querySelectorAll('.el-table__header th')]
      .map((th) => (th.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .slice(0, 30);
    const labels = [...document.querySelectorAll('.el-form-item__label, .th-desc-item__label, [class*="desc-item"]')]
      .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .filter((t, i, a) => a.indexOf(t) === i)
      .slice(0, 40);
    const tabs = [...document.querySelectorAll('.el-tabs__item, .el-radio__label, .el-radio-button__inner')]
      .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .filter((t, i, a) => a.indexOf(t) === i)
      .slice(0, 30);
    return { url: location.href, text, buttons, headers, labels, tabs };
  });
}

async function testListSearchAndColumns(page: Page) {
  const result: Record<string, unknown> = { ok: false };
  await run(page, 'ui.nav.goto', { url: LIST });
  await dismiss(page);
  await page.waitForTimeout(3000);
  await run(page, 'ui.wait.loading', {}).catch(() => undefined);

  let probe = await probePage(page);
  result.listUrl = probe.url;
  result.listButtons = probe.buttons;
  result.listHeaders = probe.headers;
  result.listSnippet = probe.text.slice(0, 400);

  if (/没有操作权限|错误页面|404/.test(probe.text)) {
    result.error = '列表页无权限或404';
    return result;
  }

  // 高级搜索：展开后检查关键字段
  const advancedBtn = page.locator('button, .el-button').filter({ hasText: /^高级$/ }).first();
  result.advancedVisible = await advancedBtn.isVisible().catch(() => false);
  if (result.advancedVisible) {
    await advancedBtn.click({ force: true });
    await page.waitForTimeout(800);
    result.advancedFields = await page.evaluate(() => {
      const pop = document.querySelector('.el-popover') || document.body;
      return [...pop.querySelectorAll('.el-form-item__label, .th-desc-item__label, label')]
        .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .filter((t, i, a) => a.indexOf(t) === i)
        .slice(0, 25);
    });
    // 确认查询关闭高级
    await page.getByRole('button', { name: /确认查询|确定/ }).first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(500);
  }

  await run(page, 'ui.search.fillField', { label: 'APQP名称', value: '螺' }).catch(async () => {
    await page.locator('input[placeholder*="APQP名称"], input[placeholder*="名称"]').first().fill('螺', { force: true }).catch(() => undefined);
  });
  await run(page, 'ui.search.click', {}).catch(async () => {
    await page.getByRole('button', { name: '查询' }).first().click({ force: true });
  });
  await page.waitForTimeout(2000);
  const rows = await page.locator('.el-table__body-wrapper tbody tr.el-table__row').allTextContents();
  result.afterSearchRowCount = rows.length;
  result.afterSearchSample = rows.slice(0, 2).map((t) => t.replace(/\s+/g, ' ').slice(0, 120));
  result.searchMatched = rows.some((t) => t.includes('螺')) || rows.length === 0;

  await run(page, 'ui.search.reset', {}).catch(async () => {
    await page.getByRole('button', { name: '重置' }).first().click({ force: true });
  });
  await page.waitForTimeout(1500);

  // 列设置：点击 th-column-select 组件内可见触发器
  const colOpened = await page.evaluate(() => {
    const root = document.querySelector('.th-column-select, [class*="ThColumnSelect"], .column-select');
    if (!root) {
      // 搜索区右侧图标：找含 checkbox 列表的下拉入口
      const candidates = [...document.querySelectorAll('.th-search-desc-plan [class*="right"] i, .th-search-desc-plan .el-dropdown')];
      for (const c of candidates) {
        (c as HTMLElement).click();
      }
      return !!document.querySelector('.el-popover .el-checkbox, .el-dropdown-menu .el-checkbox');
    }
    const btn = root.querySelector('i, button, .el-dropdown-link, span') as HTMLElement | null;
    btn?.click();
    return true;
  });
  await page.waitForTimeout(1000);
  result.colTriggerClicked = colOpened;

  // 若未打开，尝试 Vue 打开
  if (!(await page.locator('.el-checkbox').filter({ hasText: 'APQP编号' }).first().isVisible().catch(() => false))) {
    await page.evaluate(() => {
      const all = document.querySelectorAll('*');
      for (let i = 0; i < all.length; i++) {
        let vue = (all[i] as any).__vue__;
        let g = 0;
        while (vue && g++ < 30) {
          if (vue.colData && Array.isArray(vue.colData) && vue.$options?.name?.includes?.('Column')) {
            if (typeof vue.show === 'function') vue.show();
            return true;
          }
          if (vue.colData && Array.isArray(vue.colData) && typeof vue.saveHeaderCache === 'function') {
            // 列表页自身：找子组件
            const ref = vue.$refs;
            for (const k in ref || {}) {
              const c = ref[k];
              if (c && c.colData) {
                c.visible = true;
                c.showPopover = true;
              }
            }
          }
          vue = vue.$parent;
        }
      }
      return false;
    });
    await page.waitForTimeout(500);
  }

  const colPanel = await page.evaluate(() => {
    const checks = [...document.querySelectorAll('.el-popover .el-checkbox, .el-dropdown-menu .el-checkbox, .el-checkbox')]
      .filter((c) => {
        const t = (c.textContent || '').trim();
        return /APQP|供应商|创建|状态|配置维度|采购组织|等级/.test(t);
      })
      .map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim());
    return { visible: checks.length > 0, checks: [...new Set(checks)].slice(0, 20) };
  });
  result.columnPanel = colPanel;

  if (colPanel.checks.some((t) => /创建部门/.test(t))) {
    await page.locator('.el-checkbox').filter({ hasText: '创建部门' }).first().click({ force: true });
    await page.waitForTimeout(1000);
    const headers = await page.locator('.el-table__header-wrapper th').allTextContents();
    result.headersAfterToggle = [...new Set(headers.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean))];
    result.deptColumnHidden = !(result.headersAfterToggle as string[]).some((h) => h.includes('创建部门'));
    await page.locator('.el-checkbox').filter({ hasText: '创建部门' }).first().click({ force: true }).catch(() => undefined);
  }
  await page.keyboard.press('Escape').catch(() => undefined);
  result.ok = true;
  result.hasConfigDimensionCol = (result.listHeaders as string[] || []).some((h) => h.includes('配置维度'));
  return result;
}

async function testAddPpapDimensions(page: Page) {
  const result: Record<string, unknown> = { ok: false };
  await run(page, 'ui.nav.goto', { url: ADD });
  await dismiss(page);
  await page.waitForTimeout(4000);
  await run(page, 'ui.wait.loading', {}).catch(() => undefined);

  const probe = await probePage(page);
  result.addUrl = probe.url;
  result.addButtons = probe.buttons;
  result.addLabels = probe.labels;
  result.addTabs = probe.tabs;
  result.addSnippet = probe.text.slice(0, 800);

  const hasSupplierDim = /按供应商维度|供应商维度/.test(probe.text);
  const hasMaterialDim = /按物料维度|物料维度/.test(probe.text);
  const hasPpap = /PPAP/.test(probe.text);
  result.hasSupplierDim = hasSupplierDim;
  result.hasMaterialDim = hasMaterialDim;
  result.hasPpap = hasPpap;
  result.hasDualDim = hasSupplierDim && hasMaterialDim;

  // 切换维度并对比业务字段
  async function dimSnapshot(dimLabel: string) {
    await page.locator('.el-radio, label.el-radio, .el-radio-button').filter({ hasText: dimLabel }).first().click({ force: true });
    await page.waitForTimeout(1500);
    return page.evaluate((dim) => {
      const body = document.body.innerText;
      const tables = [...document.querySelectorAll('.el-table')].map((tb, idx) => ({
        idx,
        headers: [...tb.querySelectorAll('.el-table__header th')].map((th) => (th.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean),
        rowCount: tb.querySelectorAll('.el-table__body tr.el-table__row').length,
      }));
      return {
        dim,
        hasMaterialSelect: /选择物料|添加物料|物料编码|物料名称/.test(body),
        hasSupplierSelect: /选择供应商|供应商/.test(body),
        hasPpapSection: /PPAP附件|PPAP/.test(body),
        tables,
        labels: [...document.querySelectorAll('.th-desc-item')]
          .map((el) => ((el.querySelector('[class*=label]') as HTMLElement)?.innerText || el.textContent || '').split('：')[0].replace(/\s+/g, '').trim())
          .filter(Boolean)
          .slice(0, 20),
      };
    }, dimLabel);
  }

  result.supplierDim = await dimSnapshot('按供应商维度');
  result.materialDim = await dimSnapshot('按物料维度');
  result.dimDiff = {
    materialOnlyFields: (result.materialDim as any).hasMaterialSelect && !(result.supplierDim as any).hasMaterialSelect,
    bothHavePpap: (result.supplierDim as any).hasPpapSection && (result.materialDim as any).hasPpapSection,
    supplierHeaders: ((result.supplierDim as any).tables || []).flatMap((t: any) => t.headers),
    materialHeaders: ((result.materialDim as any).tables || []).flatMap((t: any) => t.headers),
  };

  result.ok = !/没有操作权限|错误页面/.test(probe.text) && hasSupplierDim && hasMaterialDim;
  return result;
}

async function main() {
  const browser = await chromium.launch({ headless: process.env.HEADLESS !== 'false' });
  const page = await browser.newPage();
  const report: Record<string, unknown> = {};
  try {
    await run(page, 'ui.sso.login.password', { baseUrl: SSO, ...BUYER });
    await page.waitForTimeout(2000);
    await dismiss(page);
    report.loginUrl = page.url();

    // 若直达失败，菜单搜索
    report.list = await testListSearchAndColumns(page);
    if ((report.list as any).error) {
      await run(page, 'ui.nav.menu.search', { query: 'APQP' }).catch(async () => {
        await run(page, 'ui.nav.menu.search', { query: '先期产品质量' }).catch(() => undefined);
      });
      await page.waitForTimeout(3000);
      report.listRetry = await testListSearchAndColumns(page);
    }

    report.add = await testAddPpapDimensions(page);

    const pass =
      !!(report.list as any).ok &&
      !!(report.add as any).ok &&
      !!(report.add as any).hasDualDim;
    console.log(JSON.stringify({ ok: pass, report }, null, 2));
    if (!pass) process.exit(2);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
