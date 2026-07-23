/**
 * APQP 全流程：供应商维度 / 物料维度 各跑一遍，并校验列表+详情数据
 */
import { chromium, type Page } from '@playwright/test';
import { skillRegistry } from '../src/skills/registry';

const SSO = 'http://sso.ith-test.srmcloud.com/';
const PUR = 'http://purchase.ith-test.srmcloud.com/purchaseview';
const BUYER = { username: '18256563133', password: 'a111111' };
const LIST = `${PUR}/worstSupplier/purchase/advancedProduct`;
const ADD = `${PUR}/worstSupplier/purchase/advancedProduct/add`;
const SUPPLIER_NAME = '供应商10024';

type Dim = 1 | 2; // 1 供应商 2 物料

function pad(n: number) {
  return String(n).padStart(2, '0');
}
function fmtDate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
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
  await page.keyboard.press('Escape').catch(() => undefined);
}

async function setDim(page: Page, dim: Dim) {
  await page.getByText(dim === 1 ? '按供应商维度' : '按物料维度', { exact: true }).click({ force: true }).catch(() => undefined);
  await page.evaluate((d) => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = (all[i] as any).__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && v.formData.apqpNumber != null) {
          if (v.$set) v.$set(v.formData, 'configDimension', d);
          else v.formData.configDimension = d;
          return true;
        }
        v = v.$parent;
      }
    }
    return false;
  }, dim);
  await page.waitForTimeout(1200);
}

async function getForm(page: Page) {
  return page.evaluate(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = (all[i] as any).__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && v.formData.apqpNumber != null && 'configDimension' in v.formData) {
          return {
            apqpNumber: v.formData.apqpNumber,
            apqpName: v.formData.apqpName,
            supplierName: v.formData.supplierName,
            supplierCustId: v.formData.supplierCustId,
            configDimension: v.formData.configDimension,
            grade: v.formData.grade,
            startTime: v.formData.startTime,
            endTime: v.formData.endTime,
            createBy: v.formData.createBy,
            createDept: v.formData.createDept,
            docCount: (v.formData.documentTypeList || []).length,
            materialCount: (v.formData.materialList || []).length,
            materials: (v.formData.materialList || []).slice(0, 3).map((m: any) => ({
              code: m.productNumeric || m.materialCode,
              name: m.productName || m.materialName,
              docCount: (m.documentTypeList || []).length,
            })),
          };
        }
        v = v.$parent;
      }
    }
    return null;
  });
}

async function selectSupplier(page: Page) {
  await dismiss(page);
  await page.waitForTimeout(400);

  // Prefer Vue show() — th-dialog append-to-body
  await page.evaluate(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = (all[i] as any).__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (typeof v.selectSupplier === 'function') {
          v.selectSupplier();
          return 'selectSupplier';
        }
        if (v.$refs && v.$refs.dialogSelectSupplier && typeof v.$refs.dialogSelectSupplier.show === 'function') {
          v.$refs.dialogSelectSupplier.show();
          return 'ref.show';
        }
        v = v.$parent;
      }
    }
    return null;
  });
  await page.waitForTimeout(1500);

  // Fallback UI click
  const dlgProbe = page.locator('.el-dialog:visible, .th-dialog:visible').filter({ hasText: /选择供应商/ });
  if (!(await dlgProbe.count())) {
    await page.locator('.th-desc-item, .el-form-item').filter({ hasText: /^供应商/ }).getByRole('button', { name: '选择' }).click({ force: true });
  }

  const sDlg = page.locator('.el-dialog:visible').filter({ hasText: /选择供应商|供应商/ }).last();
  await sDlg.waitFor({ state: 'visible', timeout: 20_000 });
  await page.waitForTimeout(1500);
  await sDlg.locator('input').first().fill(SUPPLIER_NAME, { force: true }).catch(() => undefined);
  await sDlg.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(2000);

  // Try Vue emit from dialog dataSource
  const viaVue = await page.evaluate((name) => {
    const all = document.querySelectorAll('*');
    let dialogComp: any = null;
    let pageComp: any = null;
    for (let i = 0; i < all.length; i++) {
      let v = (all[i] as any).__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.dataSource && Array.isArray(v.dataSource) && v.dialogVisible && typeof v.editBtn === 'function') {
          dialogComp = v;
        }
        if (v.formData && 'supplierCustId' in v.formData && typeof v.handleSupplierSelected === 'function') {
          pageComp = v;
        }
        v = v.$parent;
      }
    }
    if (dialogComp && dialogComp.dataSource?.length) {
      const row =
        dialogComp.dataSource.find((r: any) => (r.custName || r.supplierName || '').includes(name)) ||
        dialogComp.dataSource[0];
      if (pageComp) {
        pageComp.handleSupplierSelected(row);
        dialogComp.dialogVisible = false;
        return { ok: true, name: row.custName || row.supplierName, id: row.custId || row.id };
      }
      dialogComp.editBtn(row);
      return { ok: true, name: row.custName || row.supplierName, id: row.custId || row.id, via: 'editBtn' };
    }
    return { ok: false };
  }, SUPPLIER_NAME);

  if (!viaVue.ok) {
    const row = sDlg.locator('.el-table__body tr').filter({ hasText: SUPPLIER_NAME }).first();
    if (await row.count()) {
      await row.locator('button, .el-button').filter({ hasText: '选择' }).click({ force: true });
    } else {
      await sDlg.locator('.el-table__body tr').first().locator('button, .el-button').filter({ hasText: '选择' }).click({ force: true });
    }
  }
  await page.waitForTimeout(800);

  const after = await page.evaluate(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = (all[i] as any).__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && 'supplierCustId' in v.formData) {
          return { name: v.formData.supplierName, id: v.formData.supplierCustId };
        }
        v = v.$parent;
      }
    }
    return null;
  });
  if (!after?.id) throw new Error(`选择供应商失败: vue=${JSON.stringify(viaVue)} form=${JSON.stringify(after)}`);
  return after;
}

async function selectMaterial(page: Page) {
  await dismiss(page);
  await page.waitForTimeout(300);

  await page.evaluate(`(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (typeof v.selectMaterial === 'function') {
          v.formData.configDimension = 2;
          v.selectMaterial();
          return 'selectMaterial';
        }
        if (v.$refs && v.$refs.dialogSelectMaterial && typeof v.$refs.dialogSelectMaterial.show === 'function') {
          v.formData.configDimension = 2;
          v.$refs.dialogSelectMaterial.show(v.formData.materialList || []);
          return 'ref.show';
        }
        v = v.$parent;
      }
    }
    const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === '选择物料');
    if (btn) { btn.click(); return 'ui'; }
    return null;
  })()`);
  await page.waitForTimeout(2500);

  const dlg = page.locator('.el-dialog:visible').filter({ hasText: /物料/ }).last();
  await dlg.waitFor({ state: 'visible', timeout: 20_000 });
  await page.waitForTimeout(1000);
  await dlg.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(1500);

  // toggle first row selection on el-table then confirm
  await page.evaluate(`(() => {
    const dialogs = [...document.querySelectorAll('.el-dialog')].filter((d) => d.getBoundingClientRect().width > 0 && (d.textContent || '').includes('物料'));
    const d = dialogs[dialogs.length - 1];
    if (!d) return null;
    const tr = d.querySelector('.el-table__body tr');
    let v = tr && tr.__vue__;
    let g = 0;
    while (v && g++ < 25) {
      if (typeof v.toggleRowSelection === 'function' && v.store && v.store.states && v.store.states.data) {
        v.toggleRowSelection(v.store.states.data[0], true);
        return 'toggle';
      }
      v = v.$parent;
    }
    const inner = tr && tr.querySelector('.el-checkbox__inner');
    if (inner) inner.click();
    return 'click';
  })()`);
  await page.waitForTimeout(400);
  await dlg.getByRole('button', { name: '确定' }).click({ force: true });
  await page.waitForTimeout(1500);

  // ensure materialList + docs; fallback inject via cloneDefaultDocumentTypeListForMaterial
  const ensured = await page.evaluate(`(() => {
    const all = document.querySelectorAll('*');
    let page = null;
    let dlg = null;
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && Array.isArray(v.formData.materialList) && typeof v.cloneDefaultDocumentTypeListForMaterial === 'function') page = v;
        if (v.$refs && v.$refs.dialogSelectMaterial) dlg = v.$refs.dialogSelectMaterial;
        v = v.$parent;
      }
    }
    if (!page) return { ok: false, via: 'none' };
    const dt = new Date();
    dt.setDate(dt.getDate() + 15);
    const ds = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
    const fillDates = (list) => {
      (list || []).forEach((x, idx) => {
        if (!x.plannedSubmitDate) x.plannedSubmitDate = ds;
        x.lineNumber = idx + 1;
      });
    };
    if (page.formData.materialList.length > 0) {
      page.formData.materialList.forEach((m) => {
        if (!m.documentTypeList || !m.documentTypeList.length) {
          m.documentTypeList = page.cloneDefaultDocumentTypeListForMaterial();
        }
        fillDates(m.documentTypeList);
      });
      const m0 = page.formData.materialList[0];
      return {
        ok: true,
        via: 'selected',
        code: m0.productNumeric,
        name: m0.productName,
        id: m0.productId,
        docs: (m0.documentTypeList || []).length,
        len: page.formData.materialList.length,
      };
    }
    const row = dlg && dlg.dataSource && dlg.dataSource[0];
    if (!row) return { ok: false, via: 'no-row' };
    const mat = Object.assign({}, row, { documentTypeList: page.cloneDefaultDocumentTypeListForMaterial() });
    fillDates(mat.documentTypeList);
    if (page.$set) page.$set(page.formData, 'materialList', [mat]);
    else page.formData.materialList = [mat];
    if (dlg) dlg.dialogVisible = false;
    return {
      ok: true,
      via: 'inject',
      code: mat.productNumeric,
      name: mat.productName,
      id: mat.productId,
      docs: (mat.documentTypeList || []).length,
      len: 1,
    };
  })()`);

  if (!ensured || !(ensured as any).ok) throw new Error(`无法写入 materialList: ${JSON.stringify(ensured)}`);
  return ensured as { code: string; name: string; id?: number; docs?: number; via?: string; len?: number; ok?: boolean };
}

async function fillDocDates(page: Page) {
  await page.evaluate(() => {
    const all = document.querySelectorAll('*');
    const d = new Date();
    d.setDate(d.getDate() + 15);
    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    for (let i = 0; i < all.length; i++) {
      let v = (all[i] as any).__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && Array.isArray(v.formData.documentTypeList)) {
          v.formData.documentTypeList.forEach((row: any) => {
            if (!row.plannedSubmitDate) row.plannedSubmitDate = ds;
          });
        }
        if (v.formData && Array.isArray(v.formData.materialList)) {
          v.formData.materialList.forEach((m: any) => {
            (m.documentTypeList || []).forEach((row: any) => {
              if (!row.plannedSubmitDate) row.plannedSubmitDate = ds;
            });
          });
        }
        v = v.$parent;
      }
    }
  });
}

async function fillBasic(page: Page, name: string, dim: Dim) {
  await run(page, 'ui.form.fillByLabel', { label: 'APQP名称', value: name }).catch(async () => {
    await page.locator('.th-desc-item, .el-form-item').filter({ hasText: 'APQP名称' }).locator('input').first().fill(name, { force: true });
  });
  await selectSupplier(page);
  await setDim(page, dim);
  await run(page, 'ui.select.option', { label: '等级', option: '等级2' }).catch(async () => {
    const item = page.locator('.th-desc-item, .el-form-item').filter({ hasText: '等级' }).first();
    await item.locator('input').click({ force: true });
    await page.waitForTimeout(400);
    await page.locator('.el-select-dropdown:visible .el-select-dropdown__item').first().click({ force: true });
  });
  const start = fmtDate(new Date());
  const end = fmtDate(new Date(Date.now() + 30 * 86400_000));
  await run(page, 'ui.datepicker.set', { label: '开始时间', value: start }).catch(async () => {
    await page.locator('.th-desc-item, .el-form-item').filter({ hasText: '开始时间' }).locator('input').first().fill(start, { force: true });
    await page.keyboard.press('Enter');
  });
  await run(page, 'ui.datepicker.set', { label: '结束时间', value: end }).catch(async () => {
    await page.locator('.th-desc-item, .el-form-item').filter({ hasText: /结束时间/ }).locator('input').first().fill(end, { force: true });
    await page.keyboard.press('Enter');
  });
  return { start, end };
}

async function clickFooter(page: Page, kind: '保存' | '提交') {
  await page.keyboard.press('Escape').catch(() => undefined);
  await dismiss(page);
  await page.waitForTimeout(400);
  await page.evaluate((k) => {
    const footer = document.querySelector('.base-page-footer');
    const btns = [...(footer || document).querySelectorAll('button, .el-button')];
    const target = btns.find((b) => (b.textContent || '').trim() === k);
    (target as HTMLElement)?.click();
  }, kind);
  await page.waitForTimeout(5000);
  return {
    toast: await page.locator('.el-message').allTextContents(),
    errors: (await page.locator('.el-form-item__error').allTextContents()).filter(Boolean).slice(0, 10),
    url: page.url(),
  };
}

async function gotoWithRetry(page: Page, url: string, times = 3) {
  let last: unknown;
  for (let i = 0; i < times; i++) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await page.waitForTimeout(1500);
      return;
    } catch (e) {
      last = e;
      await page.waitForTimeout(2000);
    }
  }
  throw last;
}

async function findListRow(page: Page, name: string) {
  if (!/advancedProduct(?!\/add)/.test(page.url())) {
    await gotoWithRetry(page, LIST).catch(async () => {
      await run(page, 'ui.nav.goto', { url: LIST });
    });
  }
  await dismiss(page);
  await page.waitForTimeout(2000);
  await run(page, 'ui.search.fillField', { label: 'APQP名称', value: name }).catch(async () => {
    await page.locator('input[placeholder*="APQP名称"]').first().fill(name, { force: true });
  });
  await run(page, 'ui.search.click', {}).catch(async () => {
    await page.getByRole('button', { name: '查询' }).first().click({ force: true });
  });
  await page.waitForTimeout(2500);
  let row = page.locator('.el-table__body tr').filter({ hasText: name }).first();
  for (let i = 0; i < 5 && !(await row.count()); i++) {
    await page.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(2000);
    row = page.locator('.el-table__body tr').filter({ hasText: name }).first();
  }
  return row;
}

async function openDetail(page: Page, name: string) {
  const row = await findListRow(page, name);
  if (!(await row.count())) throw new Error(`列表未找到 ${name}`);
  const text = (await row.innerText()).replace(/\s+/g, ' ');
  await row.locator('button, .el-button').filter({ hasText: '查看' }).click({ force: true });
  await page.waitForTimeout(3000);
  await dismiss(page);
  const detail = await page.evaluate(`(() => {
    const bodyText = document.body.innerText.replace(/\\s+/g, ' ');
    return { url: location.href, text: bodyText.slice(0, 2500) };
  })()`);
  return { listRow: text, detail: detail as { url: string; text: string } };
}

async function assertContains(actual: string, expected: string, field: string) {
  if (!actual.includes(expected) && actual !== expected) {
    throw new Error(`校验失败 ${field}: expect incl "${expected}", got "${actual}"`);
  }
}

async function runSupplierFlow(page: Page) {
  const name = `SKILL-APQP-S-${Date.now().toString().slice(-6)}`;
  const report: Record<string, unknown> = { dim: 'supplier', name };

  await run(page, 'ui.nav.goto', { url: ADD });
  await dismiss(page);
  await page.waitForTimeout(3000);
  await run(page, 'ui.wait.loading', {}).catch(() => undefined);

  await setDim(page, 1);
  const dates = await fillBasic(page, name, 1);
  await fillDocDates(page);
  const before = await getForm(page);
  report.beforeSubmit = before;
  console.log('supplier.before', JSON.stringify(before));
  if (!before || before.configDimension !== 1) throw new Error(`供应商维度 form.configDimension!=1: ${JSON.stringify(before)}`);
  if (!before.supplierCustId && !before.supplierName) throw new Error(`供应商未写入: ${JSON.stringify(before)}`);
  if (!(before.docCount > 0)) throw new Error('供应商维度 PPAP 资料类型为空');
  if (before.apqpName !== name) throw new Error(`名称未写入: ${before.apqpName}`);

  const save = await clickFooter(page, '提交');
  report.submit = save;
  console.log('supplier.submit', JSON.stringify(save));
  if (save.errors.length) throw new Error(`提交校验: ${save.errors.join('|')}`);
  if (save.toast.some((t) => /失败|错误/.test(t))) throw new Error(`提交失败: ${save.toast.join('|')}`);
  if (!save.toast.some((t) => /成功/.test(t)) && !/advancedProduct(?!\/add)/.test(save.url)) {
    throw new Error(`未看到成功 toast: ${save.toast.join('|')} url=${save.url}`);
  }

  const { listRow, detail } = await openDetail(page, name);
  report.listRow = listRow.slice(0, 250);
  report.detail = detail;

  await assertContains(listRow, name, 'list.name');
  await assertContains(listRow, SUPPLIER_NAME, 'list.supplier');
  await assertContains(listRow, '按供应商维度', 'list.dim');
  await assertContains(detail.text, name, 'detail.name');
  await assertContains(detail.text, SUPPLIER_NAME, 'detail.supplier');
  await assertContains(detail.text, '按供应商维度', 'detail.dim');
  if (before.apqpNumber) await assertContains(listRow, before.apqpNumber, 'list.apqpNumber');
  if (before.apqpNumber) await assertContains(detail.text, before.apqpNumber, 'detail.apqpNumber');
  report.dates = dates;
  report.ok = true;
  return report;
}

async function runMaterialFlow(page: Page) {
  const name = `SKILL-APQP-M-${Date.now().toString().slice(-6)}`;
  const report: Record<string, unknown> = { dim: 'material', name };

  await run(page, 'ui.nav.goto', { url: ADD });
  await dismiss(page);
  await page.waitForTimeout(3000);
  await run(page, 'ui.wait.loading', {}).catch(() => undefined);

  await setDim(page, 2);
  const dates = await fillBasic(page, name, 2);
  const picked = await selectMaterial(page);
  report.pickedMaterial = picked;
  console.log('material.picked', JSON.stringify(picked));

  await fillDocDates(page);

  const before = await getForm(page);
  report.beforeSubmit = before;
  console.log('material.before', JSON.stringify(before));
  if (!before || before.configDimension !== 2) throw new Error(`物料维度 form.configDimension!=2: ${JSON.stringify(before)}`);
  if (!(before.materialCount > 0)) throw new Error('物料维度未选中物料');
  if (!(before.materials?.[0]?.docCount > 0) && !(picked as any).docs) throw new Error('物料 PPAP 资料类型为空');
  if (before.apqpName !== name) throw new Error(`名称未写入: ${before.apqpName}`);
  if (!before.supplierCustId) throw new Error('供应商未写入');

  const save = await clickFooter(page, '提交');
  report.submit = save;
  console.log('material.submit', JSON.stringify(save));
  if (save.errors.length) throw new Error(`提交校验: ${save.errors.join('|')}`);
  if (save.toast.some((t) => /失败|错误|不合法/.test(t))) throw new Error(`提交失败: ${save.toast.join('|')}`);
  if (!save.toast.some((t) => /成功/.test(t)) && !/advancedProduct(?!\/add)/.test(save.url)) {
    throw new Error(`未看到成功 toast: ${save.toast.join('|')} url=${save.url}`);
  }

  const { listRow, detail } = await openDetail(page, name);
  report.listRow = listRow.slice(0, 250);
  report.detail = detail;

  await assertContains(listRow, name, 'list.name');
  await assertContains(listRow, SUPPLIER_NAME, 'list.supplier');
  await assertContains(listRow, '按物料维度', 'list.dim');
  await assertContains(detail.text, name, 'detail.name');
  await assertContains(detail.text, SUPPLIER_NAME, 'detail.supplier');
  await assertContains(detail.text, '按物料维度', 'detail.dim');
  if (before.apqpNumber) await assertContains(listRow, before.apqpNumber, 'list.apqpNumber');
  if ((picked as any).name) await assertContains(detail.text, (picked as any).name, 'detail.materialName');
  if ((picked as any).code) await assertContains(detail.text, (picked as any).code, 'detail.materialCode');
  report.dates = dates;
  report.ok = true;
  return report;
}

async function main() {
  const browser = await chromium.launch({ headless: process.env.HEADLESS !== 'false' });
  const page = await browser.newPage();
  const summary: Record<string, unknown> = {};
  try {
    await run(page, 'ui.sso.login.password', { baseUrl: SSO, ...BUYER });
    await page.waitForTimeout(2000);
    await dismiss(page);

    summary.supplier = await runSupplierFlow(page);
    summary.material = await runMaterialFlow(page);

    const ok = !!(summary.supplier as any).ok && !!(summary.material as any).ok;
    console.log(JSON.stringify({ ok, summary }, null, 2));
    if (!ok) process.exit(2);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
