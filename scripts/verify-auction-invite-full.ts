/**
 * 邀请模式竞价全流程 → 结束授标
 * 采购: 18256563133 / 供应商: 19710002017 邀请「供应商10024」
 */
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { skillRegistry } from '../src/skills/registry';

const SSO = 'http://sso.ith-test.srmcloud.com/';
const PUR = 'http://purchase.ith-test.srmcloud.com/purchaseview';
const BUYER = { username: '18256563133', password: 'a111111' };
const SUPPLIER = { username: '19710002017', password: 'a111111', name: '供应商10024' };

function pad(n: number) {
  return String(n).padStart(2, '0');
}
function fmtDate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function fmtDT(d: Date) {
  return `${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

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
}

async function login(page: Page, user: { username: string; password: string }) {
  await run(page, 'ui.sso.login.password', { baseUrl: SSO, ...user });
  await page.waitForTimeout(1500);
  await dismiss(page);
}

async function fillMini(page: Page) {
  await page.evaluate(() => {
    const flex = [...document.querySelectorAll('div.dis-flex, div[class*="flex"]')].find((d) => {
      const t = d.textContent || '';
      return t.includes('基数差价') && t.includes('百分比价差');
    });
    let input = flex?.querySelector('input.el-input__inner') as HTMLInputElement | null;
    let vue: any = input && ((input as any).__vue__ || (input.parentElement as any)?.__vue__);
    let g = 0;
    while (vue && g++ < 30) {
      if (vue.formData && 'miniLimitValue1' in vue.formData) {
        vue.$set ? vue.$set(vue.formData, 'miniLimitValue1', '1') : (vue.formData.miniLimitValue1 = '1');
        return;
      }
      vue = vue.$parent;
    }
    if (input) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, '1');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
}

async function confirmMsg(page: Page) {
  const box = page.locator('.el-message-box:visible, .el-dialog:visible').last();
  if (await box.count()) {
    await box.getByRole('button', { name: /确定|确认|是|提交/ }).first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(800);
  }
}

async function publishInvite(page: Page, title: string, materialCode: string, demand: Date) {
  await run(page, 'ui.nav.goto', { url: `${PUR}/auction/purchaser/project/manage/add` });
  await dismiss(page);
  await run(page, 'ui.wait.loading', {});
  await run(page, 'ui.form.fillByLabel', { label: '竞价名称', value: title });
  await run(page, 'ui.radio.select', { label: '项目类型', option: '物资' }).catch(() => undefined);
  await run(page, 'ui.radio.select', { label: '参与方式', option: '邀请' });
  await run(page, 'ui.radio.select', { label: '是否价格审批', option: '否' }).catch(() => undefined);
  await run(page, 'ui.radio.select', { label: '供应商确认', option: '否' }).catch(() => undefined);
  await dismiss(page);

  await run(page, 'ui.button.click', { name: '添加标的', wait: 'drawer' });
  await run(page, 'ui.form.fillByLabel', { label: '物料编码', value: materialCode });
  await run(page, 'ui.form.fillByLabel', { label: '物料名称', value: '竞价标的物料' });
  await run(page, 'ui.form.fillByLabel', { label: '规格属性', value: '规格A' });
  await run(page, 'ui.cascader.select', { label: '物料分类', option: '测试分类' });
  await run(page, 'ui.select.option', { label: '单位', option: '克/升' });
  await page.waitForTimeout(1200);
  await run(page, 'ui.form.fillByLabel', { label: '单位转换率', value: '1' }).catch(() => undefined);
  // 计价单位：下拉任意首项
  const weightVisible = await page.locator('.el-drawer:visible, .el-dialog:visible').locator('.el-form-item').filter({ hasText: '计价单位' }).count();
  if (weightVisible) {
    await page.locator('.el-drawer:visible, .el-dialog:visible').locator('.el-form-item').filter({ hasText: '计价单位' }).locator('input').first().click({ force: true });
    await page.waitForTimeout(400);
    await page.locator('.el-select-dropdown:visible .el-select-dropdown__item').first().click({ force: true }).catch(() => undefined);
  }
  await run(page, 'ui.form.fillByLabel', { label: '采购数量', value: '10' });
  await page.locator('.el-drawer:visible, .el-dialog:visible').locator('.el-form-item').filter({ hasText: '税率' }).locator('input').first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(300);
  await page.locator('.el-select-dropdown:visible .el-select-dropdown__item').filter({ hasText: /13/ }).first().click({ force: true }).catch(async () => {
    await page.locator('.el-select-dropdown:visible .el-select-dropdown__item').first().click({ force: true }).catch(() => undefined);
  });
  await run(page, 'ui.datepicker.set', { label: '需求日期', value: fmtDate(demand) });
  // 强制补齐 Vue 必填，避免下拉偶发未绑定
  await page.evaluate((demandDate) => {
    const root = [...document.querySelectorAll('.el-drawer, .el-dialog')].find((el) => (el.textContent || '').includes('添加标的'));
    let vue: any = root && ((root as any).__vue__ || (root.querySelector('*') as any)?.__vue__);
    let g = 0;
    while (vue && g++ < 40) {
      if (vue.formData && 'materialCoding' in vue.formData) {
        const fd = vue.formData;
        const set = (k: string, v: unknown) => (vue.$set ? vue.$set(fd, k, v) : ((fd as any)[k] = v));
        if (!fd.purchasingUnit && vue.unitList?.length) {
          set('purchasingUnit', vue.unitList[0].value);
          set('purchasingUnitValue', vue.unitList[0].label);
        }
        if (!fd.weightUnit && vue.weightUnitList?.length) {
          set('weightUnit', vue.weightUnitList[0].value);
        }
        if (!fd.taxRate || fd.taxRate === 0) {
          const t = (vue.taxRateList || []).find((i: any) => String(i.text || i.label || '').includes('13')) || (vue.taxRateList || [])[0];
          if (t) set('taxRate', Number(t.id ?? t.value));
        }
        if (!fd.materialClassification && vue.materialClassifyList?.length) {
          const walk = (nodes: any[]): any => {
            for (const n of nodes || []) {
              if (String(n.name || '').includes('测试分类')) return n;
              const c = walk(n.children || []);
              if (c) return c;
            }
            return null;
          };
          const n = walk(vue.materialClassifyList) || vue.materialClassifyList[0];
          if (n) set('materialClassification', n.id);
        }
        if (!fd.demandDate) set('demandDate', demandDate);
        if (!fd.purchasingQuantity) set('purchasingQuantity', '10');
        if (!fd.convertUnit) set('convertUnit', 1);
        return true;
      }
      vue = vue.$parent;
    }
    return false;
  }, fmtDate(demand));
  const drawerScope = page.locator('.el-drawer:visible, .el-dialog:visible, .el-dialog__wrapper:visible').filter({ hasText: '添加标的' }).last();
  await drawerScope.getByRole('button', { name: '保存' }).click({ force: true });
  await page.waitForTimeout(1200);
  // 等抽屉关闭（保存成功）
  for (let i = 0; i < 10; i++) {
    const still = await drawerScope.isVisible().catch(() => false);
    if (!still) break;
    const errs = await page.locator('.el-drawer:visible .el-form-item__error, .el-dialog:visible .el-form-item__error').allTextContents();
    if (errs.some((e) => e.trim())) {
      console.log('drawer-fail', JSON.stringify(errs));
      throw new Error(`抽屉校验失败：${errs.filter((e) => e.trim()).join('; ')}`);
    }
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(500);
  let goodsOk = await page.evaluate((code) => {
    return [...document.querySelectorAll('.el-table__body tr')].some((tr) => (tr.textContent || '').includes(code));
  }, materialCode);
  if (!goodsOk) {
    // 再点一次保存（若抽屉仍开）
    const open = await drawerScope.isVisible().catch(() => false);
    if (open) {
      await drawerScope.getByRole('button', { name: '保存' }).click({ force: true });
      await page.waitForTimeout(1500);
    }
    goodsOk = await page.evaluate((code) => {
      return [...document.querySelectorAll('.el-table__body tr')].some((tr) => (tr.textContent || '').includes(code));
    }, materialCode);
  }
  if (!goodsOk) {
    const dump = await page.evaluate(() => ({
      toast: [...document.querySelectorAll('.el-message')].map((e) => (e as HTMLElement).innerText.trim()),
      rows: [...document.querySelectorAll('.el-table__body tr')].map((tr) => (tr as HTMLElement).innerText.replace(/\s+/g, ' ').trim().slice(0, 80)),
      drawer: !!document.querySelector('.el-drawer:visible, .el-dialog:visible'),
    }));
    console.log('goods-dump', JSON.stringify(dump));
  }
  console.log('goods-added', goodsOk);
  if (!goodsOk) throw new Error('标的未加入主表，无法提交');
  await page.keyboard.press('Escape').catch(() => undefined);
  await page.waitForTimeout(300);
  // 邀请供应商（勾选偶发不触发 selection-change，直接 Vue 写入 invitedList）
  await dismiss(page);
  await page.getByRole('button', { name: '邀请供应商' }).first().click({ force: true });
  await page.locator('.el-dialog:visible').last().waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForTimeout(1200);
  const dialog = page.locator('.el-dialog:visible').filter({ hasText: '邀请供应商' }).last();
  const nameField = dialog.locator('.el-form-item, .th-desc-item, [class*="search"]').filter({ hasText: /企业名称|供应商|名称/ }).locator('input').first();
  if (await nameField.count()) {
    await nameField.fill(SUPPLIER.name, { force: true });
  } else {
    await dialog.locator('input.el-input__inner').first().fill(SUPPLIER.name, { force: true });
  }
  await dialog.getByRole('button', { name: /查询|搜索/ }).first().click({ force: true }).catch(async () => {
    await page.keyboard.press('Enter');
  });
  await page.waitForTimeout(2000);

  const picked = await page.evaluate(({ supplierName }) => {
    const dialogs = Array.from(document.querySelectorAll('.el-dialog'));
    let dlg = null;
    for (let di = 0; di < dialogs.length; di++) {
      const d = dialogs[di];
      const s = window.getComputedStyle(d);
      if ((d.textContent || '').indexOf('邀请供应商') >= 0 && s.display !== 'none' && (d).offsetParent !== null) {
        dlg = d;
        break;
      }
    }
    if (!dlg) return { ok: false, reason: 'no-dialog' };

    let addVue = null;
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length && !addVue; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && Array.isArray(v.formData.invitedList) && Array.isArray(v.formData.goodsList)) {
          addVue = v;
          break;
        }
        v = v.$parent;
      }
    }
    if (!addVue) return { ok: false, reason: 'no-add-vue' };

    let dlgVue = null;
    const nodes = [dlg].concat(Array.from(dlg.querySelectorAll('*')));
    for (let i = 0; i < nodes.length && !dlgVue; i++) {
      let v = nodes[i].__vue__;
      let g = 0;
      while (v && g++ < 50) {
        if (Array.isArray(v.dataSource) && typeof v.submitBtn === 'function') {
          dlgVue = v;
          break;
        }
        v = v.$parent;
      }
    }

    let row = null;
    if (dlgVue && dlgVue.dataSource && dlgVue.dataSource.length) {
      for (let i = 0; i < dlgVue.dataSource.length; i++) {
        const r = dlgVue.dataSource[i];
        const n = String(r.custName || '');
        if (n.indexOf(supplierName) >= 0 || n.indexOf('莫莫') >= 0) {
          row = r;
          break;
        }
      }
      if (!row) row = dlgVue.dataSource[0];
      if (dlgVue.$refs && dlgVue.$refs.dicTable) {
        dlgVue.$refs.dicTable.clearSelection();
        dlgVue.$refs.dicTable.toggleRowSelection(row, true);
      }
      dlgVue.selectData = [row];
      dlgVue.tagList = [row];
      dlgVue.submitBtn();
    } else {
      const trs = Array.from(dlg.querySelectorAll('.el-table__body tr'));
      let tr = null;
      for (let i = 0; i < trs.length; i++) {
        const t = trs[i].textContent || '';
        if (t.indexOf(supplierName) >= 0 || t.indexOf('莫莫') >= 0) {
          tr = trs[i];
          break;
        }
      }
      if (!tr) return { ok: false, reason: 'no-tr' };
      const els = [tr].concat(Array.from(tr.querySelectorAll('td')));
      for (let i = 0; i < els.length && !row; i++) {
        let v = els[i].__vue__;
        let g = 0;
        while (v && g++ < 20) {
          if (v.row && v.row.custId) {
            row = v.row;
            break;
          }
          if (v.scope && v.scope.row && v.scope.row.custId) {
            row = v.scope.row;
            break;
          }
          v = v.$parent;
        }
      }
      if (!row) return { ok: false, reason: 'no-row-obj' };
    }

    if (!addVue.formData.invitedList.some((i) => i.custId === row.custId || i.custName === row.custName)) {
      addVue.formData.invitedList.push(row);
    }
    const closeBtn = dlg.querySelector('.el-dialog__headerbtn, .el-dialog__close');
    if (closeBtn) closeBtn.click();
    return {
      ok: addVue.formData.invitedList.length > 0,
      count: addVue.formData.invitedList.length,
      names: addVue.formData.invitedList.map((i) => i.custName),
      custId: row.custId,
    };
  }, { supplierName: SUPPLIER.name });
  console.log('invite-pick', JSON.stringify(picked));
  if (!picked.ok) {
    throw new Error(`邀请供应商失败: ${JSON.stringify(picked)}`);
  }
  await page.waitForTimeout(800);
  // 关闭残留弹窗
  await page.keyboard.press('Escape').catch(() => undefined);
  await page.waitForTimeout(300);
  const invited = await page.evaluate(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let vue = all[i].__vue__;
      let g = 0;
      while (vue && g++ < 50) {
        if (vue.formData && Array.isArray(vue.formData.invitedList) && Array.isArray(vue.formData.goodsList)) {
          return vue.formData.invitedList.map((x) => x.custName);
        }
        vue = vue.$parent;
      }
    }
    return [];
  });
  console.log('invited-rows', invited);
  if (!invited.length) throw new Error('formData.invitedList 仍为空');

  // 时间按提交前重算，避免过期
  const t0 = Date.now();
  const release2 = new Date(t0 + 5_000);
  const start2 = new Date(t0 + 70_000);
  const end2 = new Date(t0 + 300_000);
  await run(page, 'ui.datepicker.set', { label: '发布时间', value: fmtDT(release2) });
  await run(page, 'ui.datepicker.set', { label: '开始时间', value: fmtDT(start2) });
  await run(page, 'ui.datepicker.set', { label: '报价截止时间', value: fmtDT(end2) });
  await fillMini(page);
  await run(page, 'ui.form.fillByLabel', { label: '竞价描述', value: '邀请竞价全流程验证' });
  await fillMini(page);
  // 提交前校验 toast 是否失败
  const toastBefore = await page.locator('.el-message').allTextContents();
  if (toastBefore.some((t) => t.includes('请选择标的') || t.includes('请邀请'))) {
    throw new Error(`提交前已有错误 toast: ${toastBefore.join('|')}`);
  }
  const submitRes = await skillRegistry.get('ui.form.submit')!.handler({ page }, { btnName: '提交' });
  console.log('submit-res', JSON.stringify(submitRes));
  await page.waitForTimeout(1500);
  const toastAfter = await page.locator('.el-message').allTextContents();
  if (toastAfter.some((t) => /请选择标的|请邀请|失败|错误/.test(t))) {
    throw new Error(`提交失败 toast: ${toastAfter.join('|')}`);
  }
  await page.waitForURL(/\/auction\/purchaser\/project\/manage\/list/, { timeout: 30_000 }).catch(() => undefined);
  if (!page.url().includes('/manage/list')) {
    const dbg = await page.evaluate(() => ({
      url: location.href,
      toast: [...document.querySelectorAll('.el-message')].map((e) => (e as HTMLElement).innerText.trim()),
      errors: [...document.querySelectorAll('.el-form-item__error')].map((e) => (e as HTMLElement).innerText.trim()).filter(Boolean),
    }));
    throw new Error(`未跳转列表: ${JSON.stringify(dbg)}`);
  }
  console.log('publish-ok', page.url());
  return { start: start2, end: end2 };
}

async function supplierAcceptAndQuote(page: Page, title: string, start: Date) {
  // 等首页就绪后再进邀请页（直达偶发空白）
  await page.waitForURL(/purchase\./, { timeout: 60_000 }).catch(() => undefined);
  await page.waitForTimeout(2000);
  await dismiss(page);
  await run(page, 'ui.nav.goto', { url: `${PUR}/workbench/home` }).catch(() => undefined);
  await page.waitForTimeout(1500);
  await dismiss(page);

  // 菜单进入竞价邀请
  const clicked = await page.evaluate(() => {
    const root = [...document.querySelectorAll('.el-submenu, .sidebar-container li, .el-menu-item')].find((e) => (e.textContent || '').includes('竞价管理'));
    (root?.querySelector('.el-submenu__title') as HTMLElement | null)?.click();
    return !!root;
  });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const el = [...document.querySelectorAll('a, span, div')].find((e) => (e.textContent || '').trim() === '竞价邀请');
    (el as HTMLElement | undefined)?.click();
  });
  await page.waitForTimeout(2000);
  await run(page, 'ui.nav.goto', { url: `${PUR}/auction/supplier/invited` });
  await page.waitForTimeout(2500);
  await page.evaluate(() => {
    try {
      Object.keys(localStorage).forEach((k) => {
        if (/SCHEME_|SEARCH|listSearch/i.test(k)) localStorage.removeItem(k);
      });
    } catch { /* ignore */ }
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await dismiss(page);
  await page.locator('text=竞价名称').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => undefined);
  await page.waitForTimeout(2000);
  // 方案缓存可能导致空结果：点查询刷新
  await page.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(2000);

  // 按竞价名称查询
  const nameInput = page.locator('.el-form-item, .th-desc-item, .el-form').filter({ hasText: '竞价名称' }).locator('input').first();
  if (await nameInput.count()) {
    await nameInput.fill(title, { force: true });
    await page.getByRole('button', { name: '查询' }).first().click({ force: true });
    await page.waitForTimeout(2000);
  }

  let pageText = await page.locator('body').innerText();
  console.log('invite-page-snippet', pageText.slice(0, 500).replace(/\s+/g, ' '));
  if (pageText.includes('暂无数据') || !pageText.includes(title)) {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);
    await page.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(2000);
    if (await nameInput.count()) {
      await nameInput.fill(title, { force: true });
      await page.getByRole('button', { name: '查询' }).first().click({ force: true });
      await page.waitForTimeout(2000);
    }
    pageText = await page.locator('body').innerText();
    console.log('invite-page-retry', pageText.slice(0, 500).replace(/\s+/g, ' '));
  }

  const rowsDump = await page.locator('.el-table__body tr').allTextContents();
  console.log('invite-rows', rowsDump.slice(0, 5).map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 100)));

  const titleRow = page.locator('.el-table__body tr').filter({ hasText: title }).first();
  const auctionNumFromInvite = await page.evaluate((t) => {
    const tr = [...document.querySelectorAll('.el-table__body tr')].find((r) => (r.textContent || '').includes(t));
    if (!tr) return '';
    const m = (tr.textContent || '').match(/B-\d+/);
    if (m) return m[0];
    const els = [tr, ...Array.from(tr.querySelectorAll('td'))];
    for (let i = 0; i < els.length; i++) {
      let vue = (els[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 25) {
        const row = vue.row || (vue.scope && vue.scope.row);
        if (row && row.auctionNum) return String(row.auctionNum);
        if (row && row.auctionId) return '';
        vue = vue.$parent;
      }
    }
    return '';
  }, title);
  console.log('invite-auctionNum', auctionNumFromInvite);

  if (await titleRow.count()) {
    await titleRow.locator('button, .el-button').filter({ hasText: '同意邀请' }).first().click({ force: true });
  } else {
    const agreeBtn = page.locator('button, .el-button').filter({ hasText: '同意邀请' }).first();
    if (!(await agreeBtn.count())) {
      throw new Error(`未找到同意邀请按钮，url=${page.url()} rows=${JSON.stringify(rowsDump.slice(0, 3))}`);
    }
    await agreeBtn.click({ force: true });
  }
  await confirmMsg(page);
  await page.waitForTimeout(1500);
  console.log('supplier accepted invite');

  const waitMs = start.getTime() - Date.now() + 5000;
  if (waitMs > 0) {
    console.log(`wait start ${Math.ceil(waitMs / 1000)}s`);
    await page.waitForTimeout(waitMs);
  }

  // 竞价列表 → 参与报价（方案缓存/筛选可能导致新单不出现，重置+按名称/编号重试）
  let listRow = page.locator('.el-table__body tr').filter({ hasText: title }).first();
  for (let attempt = 0; attempt < 5 && !(await listRow.count()); attempt++) {
    await run(page, 'ui.nav.goto', { url: `${PUR}/auction/supplier/manage/list` });
    await page.waitForTimeout(2000);
    await dismiss(page);
    await page.evaluate(() => {
      try {
        Object.keys(localStorage).forEach((k) => {
          if (/SCHEME_|SEARCH|listSearch|COLUMN/i.test(k)) localStorage.removeItem(k);
        });
      } catch { /* ignore */ }
    });
    if (attempt > 0) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2500);
    }
    await page.getByRole('button', { name: /重置/ }).first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(800);
    const listName = page.locator('.el-form-item, .th-desc-item').filter({ hasText: '竞价名称' }).locator('input').first();
    const listNum = page.locator('.el-form-item, .th-desc-item').filter({ hasText: /竞价编号/ }).locator('input').first();
    if (await listName.count()) await listName.fill(title, { force: true });
    if (auctionNumFromInvite && (await listNum.count())) await listNum.fill(auctionNumFromInvite, { force: true });
    await page.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(2000);
    listRow = page.locator('.el-table__body tr').filter({ hasText: title }).first();
    if (!(await listRow.count()) && auctionNumFromInvite) {
      listRow = page.locator('.el-table__body tr').filter({ hasText: auctionNumFromInvite }).first();
    }
    const listRows = await page.locator('.el-table__body tr').allTextContents();
    console.log(`supplier-list-try${attempt}`, listRows.slice(0, 5).map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 120)));
  }

  if (!(await listRow.count())) {
    throw new Error(`供应商竞价列表未找到 ${title} / ${auctionNumFromInvite}`);
  }
  // 取行数据拼 schedule 全量 query（缺 auctionMemberId 会报「不合法的参数」）
  const rowInfo = await page.evaluate((t) => {
    const tr = [...document.querySelectorAll('.el-table__body tr')].find((r) => (r.textContent || '').includes(t));
    if (!tr) return null;
    const els = [tr, ...Array.from(tr.querySelectorAll('td'))];
    for (let i = 0; i < els.length; i++) {
      let vue = els[i] && (els[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 25) {
        const row = vue.row || (vue.scope && vue.scope.row) || (vue.$attrs && vue.$attrs.row);
        if (row && row.auctionId) {
          return {
            auctionId: String(row.auctionId),
            needFreight: row.needFreight != null ? String(row.needFreight) : '',
            quotationType: row.quotationType != null ? String(row.quotationType) : '',
            auctionNum: row.auctionNum != null ? String(row.auctionNum) : '',
            auctionItemType: row.auctionItemType != null ? String(row.auctionItemType) : '',
            auctionMemberId: row.auctionMemberId != null ? String(row.auctionMemberId) : '',
          };
        }
        vue = vue.$parent;
      }
    }
    return null;
  }, title);
  console.log('rowInfo', JSON.stringify(rowInfo));
  if (!rowInfo?.auctionId) {
    throw new Error(`未能解析 auctionId: ${title}`);
  }
  const q = new URLSearchParams();
  q.set('auctionId', rowInfo.auctionId);
  if (rowInfo.needFreight) q.set('needFreight', rowInfo.needFreight);
  if (rowInfo.quotationType) q.set('quotationType', rowInfo.quotationType);
  if (rowInfo.auctionNum) q.set('auctionNum', rowInfo.auctionNum);
  if (rowInfo.auctionItemType) q.set('auctionItemType', rowInfo.auctionItemType);
  if (rowInfo.auctionMemberId) q.set('auctionMemberId', rowInfo.auctionMemberId);
  await run(page, 'ui.nav.goto', { url: `${PUR}/auction/supplier/manage/schedule?${q.toString()}` });
  await page.waitForTimeout(3000);
  await dismiss(page);
  console.log('quote-page', page.url());

  // 等到开始后再进竞价大厅（节点 isItOn=1 才可点）
  const hallWait = start.getTime() - Date.now() + 8000;
  if (hallWait > 0) {
    console.log(`wait hall ${Math.ceil(hallWait / 1000)}s`);
    await page.waitForTimeout(hallWait);
  }

  let hallOk = false;
  for (let i = 0; i < 30; i++) {
    const clicked = await page.evaluate(() => {
      const all = document.querySelectorAll('*');
      for (let j = 0; j < all.length; j++) {
        let vue = all[j].__vue__;
        let g = 0;
        while (vue && g++ < 30) {
          if (Array.isArray(vue.steps) && vue.steps.length && typeof vue.clickStep === 'function') {
            if (typeof vue.loadBaseData === 'function') vue.loadBaseData(false);
            const hall = vue.steps.find((s) => s.currentNodeCode === 'quotationHall' && Number(s.isItOn) === 1)
              || vue.steps.find((s) => String(s.progressNodeNameEnum || '').indexOf('竞价大厅') >= 0 && Number(s.isItOn) === 1)
              || vue.steps.find((s) => s.currentNodeCode === 'quotationHall');
            if (hall) {
              vue.activeObj = hall;
              if (Number(hall.isItOn) === 1) vue.clickStep(hall);
              return {
                ok: true,
                code: hall.currentNodeCode,
                on: hall.isItOn,
                names: vue.steps.map((s) => s.progressNodeNameEnum + ':' + s.isItOn + ':' + s.currentNodeCode),
              };
            }
            return { ok: false, names: vue.steps.map((s) => s.progressNodeNameEnum + ':' + s.isItOn + ':' + s.currentNodeCode) };
          }
          vue = vue.$parent;
        }
      }
      return { ok: false, names: [] };
    });
    console.log(`hall-try${i}`, JSON.stringify(clicked));
    await page.waitForTimeout(1500);
    const hasSubmit = await page.locator('button, .el-button').filter({ hasText: /提交报价/ }).count();
    const hasPrice = await page.locator('text=/报价单价|原币单价|控制面板/').count();
    if (hasSubmit || hasPrice) {
      hallOk = true;
      break;
    }
    if (i % 4 === 3) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(3000);
      await dismiss(page);
    } else {
      await page.waitForTimeout(2000);
    }
  }
  if (!hallOk) {
    throw new Error(`未能进入竞价大厅 url=${page.url()} body=${(await page.locator('body').innerText()).slice(0, 500)}`);
  }
  await page.getByText('控制面板').first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(1000);

  // 写入报价（Vue 绑定，避免 input-number 填不上）
  const filled = await page.evaluate(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let vue = (all[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 20) {
        const ds = vue.formData && vue.formData.dataSource;
        if (Array.isArray(ds) && ds.length > 0 && ('quotePrice' in ds[0] || 'purchasingQuantity' in ds[0])) {
          for (let j = 0; j < ds.length; j++) {
            if (vue.$set) {
              vue.$set(ds[j], 'quotePrice', 100);
              vue.$set(ds[j], 'localTaxPrice', 100);
              if ('priceNow' in ds[j]) vue.$set(ds[j], 'priceNow', 100);
            } else {
              ds[j].quotePrice = 100;
              ds[j].localTaxPrice = 100;
              if ('priceNow' in ds[j]) ds[j].priceNow = 100;
            }
          }
          if (typeof vue.calcAmount === 'function') vue.calcAmount();
          return ds.length;
        }
        vue = vue.$parent;
      }
    }
    return 0;
  });
  console.log('quote-filled-rows', filled);
  if (!filled) {
    const priceInput = page.locator('.el-form-item').filter({ hasText: /报价单价|原币单价/ }).locator('input').first();
    if (await priceInput.count()) {
      await priceInput.click({ force: true });
      await priceInput.fill('100', { force: true });
      await priceInput.blur();
    } else {
      await page.locator('.el-input-number input').first().fill('100', { force: true }).catch(() => undefined);
    }
  }
  await page.waitForTimeout(500);

  const submitQuote = page.locator('button, .el-button').filter({ hasText: /提交报价/ }).first();
  if (!(await submitQuote.count())) {
    throw new Error(`报价页无提交按钮 url=${page.url()} body=${(await page.locator('body').innerText()).slice(0, 400)}`);
  }
  await submitQuote.click({ force: true });
  await confirmMsg(page);
  await page.waitForTimeout(2500);
  const quoteToast = await page.locator('.el-message').allTextContents();
  console.log('quote-toast', quoteToast);
  if (quoteToast.some((t) => /不合法|失败|错误|请检查/.test(t))) {
    throw new Error(`报价失败: ${quoteToast.join('|')}`);
  }
  if (!quoteToast.some((t) => /成功|报价/.test(t)) && filled === 0) {
    throw new Error(`报价结果未知: ${quoteToast.join('|')}`);
  }
}

async function buyerAuditAuction(page: Page, title: string) {
  await run(page, 'ui.nav.goto', { url: `${PUR}/auction/purchaser/project/audit/list` });
  await dismiss(page);
  await page.waitForTimeout(2000);
  // 先点查询加载；再按名称搜
  await page.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(1500);
  let row = page.locator('.el-table__body tr').filter({ hasText: title }).first();
  if (!(await row.count())) {
    const nameInput = page.locator('.app-container').locator('.el-form-item, .th-desc-item').filter({ hasText: '竞价名称' }).locator('input').first();
    if (await nameInput.count()) {
      await nameInput.fill(title, { force: true });
      await page.getByRole('button', { name: '查询' }).first().click({ force: true });
      await page.waitForTimeout(2000);
    }
    row = page.locator('.el-table__body tr').filter({ hasText: title }).first();
  }
  if (!(await row.count())) {
    row = page.locator('.el-table__body tr').filter({ hasText: /INVITE-AUC/ }).first();
  }
  const rows = await page.locator('.el-table__body tr').allTextContents();
  console.log('audit-list-rows', rows.slice(0, 8).map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 120)));
  if (!(await row.count())) {
    throw new Error(`审核列表未找到: ${title}; url=${page.url()}`);
  }
  // 直接取 auctionId 跳转审批页，避免列表里隐藏「审核通过」干扰
  const auctionId = await page.evaluate((t) => {
    const tr = [...document.querySelectorAll('.el-table__body tr')].find((r) => (r.textContent || '').includes(t));
    if (!tr) return '';
    const els = [tr, ...Array.from(tr.querySelectorAll('td'))];
    for (let i = 0; i < els.length; i++) {
      let vue = els[i].__vue__;
      let g = 0;
      while (vue && g++ < 25) {
        const rowData = vue.row || (vue.scope && vue.scope.row);
        if (rowData && rowData.auctionId) return String(rowData.auctionId);
        vue = vue.$parent;
      }
    }
    return '';
  }, title);
  console.log('audit-auctionId', auctionId);
  if (!auctionId) {
    const auditBtn = row.locator('button, .el-button, a').filter({ hasText: /^审批$/ }).first();
    if (await auditBtn.count()) await auditBtn.click({ force: true });
    else await row.getByText('审批', { exact: true }).first().click({ force: true });
  } else {
    await run(page, 'ui.nav.goto', { url: `${PUR}/auction/purchaser/project/audit/audit?auctionId=${auctionId}` });
  }
  await page.waitForTimeout(2500);
  await dismiss(page);
  // 默认已选审核通过(validity=2)，点提交即可
  const passRadio = page.locator('.app-container .el-radio, .app-container label.el-radio').filter({ hasText: '审核通过' }).first();
  if (await passRadio.count()) await passRadio.click({ force: true }).catch(() => undefined);
  await page.locator('.app-container').getByRole('button', { name: '提交' }).first().click({ force: true });
  await page.waitForTimeout(2500);
  console.log('audit-ok', page.url(), await page.locator('.el-message').allTextContents());
}

async function buyerOpenAwardEnd(page: Page, title: string, end: Date) {
  const waitMs = end.getTime() - Date.now() + 3000;
  if (waitMs > 0) {
    console.log(`wait end ${Math.ceil(waitMs / 1000)}s`);
    await page.waitForTimeout(waitMs);
  }

  await run(page, 'ui.nav.goto', { url: `${PUR}/auction/purchaser/project/manage/list` });
  await dismiss(page);
  await page.waitForTimeout(1500);

  const nameInput = page.locator('.app-container').locator('.el-form-item, .th-desc-item').filter({ hasText: '竞价名称' }).locator('input').first();
  if (await nameInput.count()) {
    await nameInput.fill(title, { force: true });
  } else {
    await page.locator('.app-container').locator('input').first().fill(title, { force: true }).catch(() => undefined);
  }
  await page.getByRole('button', { name: /查询|搜索/ }).first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(2000);

  const row = page.locator('.el-table__body tr, .el-card, .list-item').filter({ hasText: title }).first();
  const openBtn = row.locator('button, .el-button').filter({ hasText: /^开标$/ }).first();
  if (await openBtn.count()) {
    await openBtn.click({ force: true });
    await confirmMsg(page);
    await page.waitForTimeout(2000);
  }
  console.log('opened');

  await page.getByRole('button', { name: /查询|搜索/ }).first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(2000);

  const awardInfo = await page.evaluate((t) => {
    const cards = [...document.querySelectorAll('.el-table__body tr, .el-card, .list-item')].filter((r) => (r.textContent || '').includes(t));
    for (let i = 0; i < cards.length; i++) {
      let vue = (cards[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 30) {
        const rowData = vue.row || (vue.scope && vue.scope.row);
        if (rowData && rowData.auctionId) {
          return {
            auctionId: String(rowData.auctionId),
            quotationType: rowData.quotationType != null ? String(rowData.quotationType) : '1',
            auctionNum: rowData.auctionNum != null ? String(rowData.auctionNum) : '',
          };
        }
        vue = vue.$parent;
      }
    }
    return null;
  }, title);
  console.log('awardInfo', JSON.stringify(awardInfo));

  if (awardInfo?.auctionId) {
    const q = new URLSearchParams({
      auctionId: awardInfo.auctionId,
      quotationType: awardInfo.quotationType || '1',
    });
    if (awardInfo.auctionNum) q.set('auctionNum', awardInfo.auctionNum);
    await run(page, 'ui.nav.goto', { url: `${PUR}/auction/purchaser/project/manage/award?${q.toString()}` });
  } else {
    await row.locator('button, .el-button').filter({ hasText: /^授标$/ }).first().click({ force: true });
  }
  await page.waitForTimeout(3000);
  await dismiss(page);
  console.log('award-page', page.url());

  await page.locator('.el-table__expand-icon').first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(800);
  const cb = page.locator('.el-table__expanded-cell .el-checkbox__inner, .el-table--mini .el-checkbox__inner').first();
  if (await cb.count()) await cb.click({ force: true });
  else await page.locator('.el-table .el-checkbox__inner').nth(1).click({ force: true }).catch(() => undefined);

  const awardQty = page.locator('.el-table__expanded-cell input.el-input__inner, .el-table--mini input.el-input__inner').first();
  if (await awardQty.count()) {
    await awardQty.fill('10', { force: true });
  } else {
    await page.evaluate(() => {
      const all = document.querySelectorAll('*');
      for (let i = 0; i < all.length; i++) {
        let vue = (all[i] as any).__vue__;
        let g = 0;
        while (vue && g++ < 20) {
          const list = vue.dataSource;
          if (Array.isArray(list) && list[0] && list[0].auctionQuoteGoodsDTOList) {
            const goods = list[0].auctionQuoteGoodsDTOList;
            for (let j = 0; j < goods.length; j++) {
              if (vue.$set) vue.$set(goods[j], 'awardNum', 10);
              else goods[j].awardNum = 10;
            }
            list[0].selectList = goods.slice();
            return;
          }
          vue = vue.$parent;
        }
      }
    });
  }
  await page.waitForTimeout(500);

  let awardSubmit = page.locator('.base-page-footer button, .base-page-footer .el-button, .app-container button').filter({ hasText: /^授标$/ }).last();
  if (!(await awardSubmit.count())) {
    const dump = await page.evaluate(() => ({
      url: location.href,
      btns: [...document.querySelectorAll('button, .el-button')].map((b) => (b.textContent || '').trim()).filter(Boolean).slice(0, 40),
      toast: [...document.querySelectorAll('.el-message')].map((e) => (e as HTMLElement).innerText.trim()),
      body: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 500),
    }));
    console.log('award-dump', JSON.stringify(dump));
    throw new Error('授标页无授标按钮');
  }
  await awardSubmit.scrollIntoViewIfNeeded().catch(() => undefined);
  await awardSubmit.click({ force: true });
  await confirmMsg(page);
  await page.waitForTimeout(2000);
  console.log('award-submit-toast', await page.locator('.el-message').allTextContents());

  const confirmAward = page.locator('button, .el-button').filter({ hasText: '确认授标结果' }).first();
  if (await confirmAward.count()) {
    await confirmAward.click({ force: true });
    await confirmMsg(page);
    await page.waitForTimeout(2000);
  }
  console.log('awarded');

  const endOnPage = page.locator('button, .el-button').filter({ hasText: '结束授标' }).first();
  if (await endOnPage.count()) {
    await endOnPage.click({ force: true });
    await confirmMsg(page);
  } else {
    await run(page, 'ui.nav.goto', { url: `${PUR}/auction/purchaser/project/manage/list` });
    await page.waitForTimeout(1500);
    if (await nameInput.count()) await nameInput.fill(title, { force: true });
    await page.getByRole('button', { name: /查询|搜索/ }).first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(1500);
    const endRow = page.locator('.el-table__body tr, .el-card, .list-item').filter({ hasText: title }).first();
    await endRow.locator('button, .el-button').filter({ hasText: '结束授标' }).first().click({ force: true });
    await confirmMsg(page);
  }
  await page.waitForTimeout(2000);
  console.log('end-toast', await page.locator('.el-message').allTextContents());
}

async function main() {
  const title = `INVITE-AUC-${Date.now().toString().slice(-8)}`;
  const materialCode = `INV${Date.now().toString().slice(-8)}`;
  const demand = new Date(Date.now() + 7 * 86400_000);

  console.log(JSON.stringify({ title, materialCode }));

  const browser: Browser = await chromium.launch({ headless: process.env.HEADLESS !== 'false' });
  let buyerCtx: BrowserContext | undefined;
  let supplierCtx: BrowserContext | undefined;

  try {
    buyerCtx = await browser.newContext();
    const buyerPage = await buyerCtx.newPage();
    await login(buyerPage, BUYER);
    const { start, end } = await publishInvite(buyerPage, title, materialCode, demand);
    console.log('PHASE1_OK publish', { start: fmtDT(start), end: fmtDT(end) });

    await buyerAuditAuction(buyerPage, title);
    console.log('PHASE1B_OK audit');

    supplierCtx = await browser.newContext();
    const supplierPage = await supplierCtx.newPage();
    await supplierPage.addInitScript(() => {
      try {
        const keys = Object.keys(localStorage);
        keys.forEach((k) => {
          if (/SCHEME_|SEARCH|listSearch|COLUMN/i.test(k)) localStorage.removeItem(k);
        });
      } catch { /* ignore */ }
    });
    await login(supplierPage, SUPPLIER);
    await supplierAcceptAndQuote(supplierPage, title, start);
    console.log('PHASE2_OK quote');
    await supplierCtx.close();
    supplierCtx = undefined;

    await buyerOpenAwardEnd(buyerPage, title, end);
    console.log('PHASE3_OK end-award');

    console.log(JSON.stringify({ ok: true, title, materialCode, finalUrl: buyerPage.url() }, null, 2));
  } finally {
    await supplierCtx?.close();
    await buyerCtx?.close();
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
