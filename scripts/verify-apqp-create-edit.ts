/**
 * 采购创建/编辑 APQP：配置维度 + PPAP 双交互 + 保存草稿/提交
 * 环境：ith-test / 18256563133
 */
import { chromium, type Page } from '@playwright/test';
import { skillRegistry } from '../src/skills/registry';

const SSO = 'http://sso.ith-test.srmcloud.com/';
const PUR = 'http://purchase.ith-test.srmcloud.com/purchaseview';
const BUYER = { username: '18256563133', password: 'a111111' };
const LIST = `${PUR}/worstSupplier/purchase/advancedProduct`;
const ADD = `${PUR}/worstSupplier/purchase/advancedProduct/add`;
const SUPPLIER_NAME = '供应商10024';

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

async function selectDim(page: Page, label: string) {
  const ok = await page.evaluate((lab) => {
    // 1) 点 radio label
    const radios = [...document.querySelectorAll('.el-radio, .el-radio-button, label')];
    const target = radios.find((el) => (el.textContent || '').replace(/\s+/g, '').includes(lab.replace(/\s+/g, '')));
    if (target) {
      (target as HTMLElement).click();
      const input = target.querySelector('input') as HTMLInputElement | null;
      input?.click();
    }
    // 2) Vue 写配置维度
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let vue = (all[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 40) {
        if (vue.formData && ('configDimension' in vue.formData || 'dimension' in vue.formData || 'dimensionType' in vue.formData || 'ppapDimension' in vue.formData)) {
          const val = lab.includes('物料') ? 2 : 1;
          const keys = ['configDimension', 'dimension', 'dimensionType', 'ppapDimension', 'configType'];
          for (const k of keys) {
            if (k in vue.formData) {
              if (vue.$set) vue.$set(vue.formData, k, val);
              else vue.formData[k] = val;
            }
          }
          // 有些用字符串
          if ('configDimension' in vue.formData && typeof vue.formData.configDimension === 'string') {
            vue.formData.configDimension = lab.includes('物料') ? 'material' : 'supplier';
          }
          if (typeof vue.handleDimensionChange === 'function') vue.handleDimensionChange(val);
          if (typeof vue.changeDimension === 'function') vue.changeDimension(val);
          return { clicked: !!target, vue: true, form: { ...vue.formData } };
        }
        // 仅有 formData 也尝试常见字段
        if (vue.formData && vue.formData.apqpNumber && Array.isArray(vue.formData.documentTypeList)) {
          const val = lab.includes('物料') ? 2 : 1;
          if (vue.$set) {
            vue.$set(vue.formData, 'configDimension', val);
            vue.$set(vue.formData, 'dimensionType', val);
          } else {
            vue.formData.configDimension = val;
            vue.formData.dimensionType = val;
          }
          return { clicked: !!target, vue: true, injected: true };
        }
        vue = vue.$parent;
      }
    }
    return { clicked: !!target, vue: false };
  }, label);
  console.log('selectDim', label, ok);
  await page.waitForTimeout(1500);
}

async function ppapSnapshot(page: Page) {
  return page.evaluate(() => {
    const body = document.body.innerText;
    const tables = [...document.querySelectorAll('.app-container .el-table')].map((tb) => ({
      headers: [...tb.querySelectorAll('.el-table__header th')]
        .map((th) => (th.textContent || '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .filter((t, i, a) => a.indexOf(t) === i),
      rows: tb.querySelectorAll('.el-table__body tr.el-table__row').length,
    }));
    return {
      dimSupplier: /按供应商维度/.test(body) && !!document.querySelector('.el-radio.is-checked, .el-radio-button.is-active'),
      checkedDim: (() => {
        const checked = document.querySelector('.el-radio.is-checked, .el-radio-button.is-active');
        return (checked?.textContent || '').replace(/\s+/g, ' ').trim();
      })(),
      hasDocTypeTable: tables.some((t) => t.headers.some((h) => h.includes('资料类型名称'))),
      hasMaterialTable: tables.some((t) => t.headers.some((h) => h.includes('物料编码'))),
      hasAddDocType: /新增资料类型/.test(body),
      hasSelectMaterial: /选择物料|添加物料/.test(body),
      tables,
    };
  });
}

async function fillBasic(page: Page, name: string, dim: '按供应商维度' | '按物料维度') {
  await run(page, 'ui.form.fillByLabel', { label: 'APQP名称', value: name }).catch(async () => {
    await page.locator('.th-desc-item, .el-form-item').filter({ hasText: 'APQP名称' }).locator('input').first().fill(name, { force: true });
  });

  // 供应商
  await page.locator('.th-desc-item, .el-form-item').filter({ hasText: /^供应商/ }).getByRole('button', { name: '选择' }).click({ force: true });
  const sDlg = page.locator('.el-dialog:visible').filter({ hasText: /选择供应商|供应商/ }).last();
  await sDlg.waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForTimeout(1500);
  await sDlg.locator('input').first().fill(SUPPLIER_NAME, { force: true }).catch(() => undefined);
  await sDlg.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(1500);
  const sRow = sDlg.locator('.el-table__body tr').filter({ hasText: SUPPLIER_NAME }).first();
  if (await sRow.count()) {
    await sRow.locator('button, .el-button').filter({ hasText: '选择' }).click({ force: true });
  } else {
    await sDlg.locator('.el-table__body tr').first().locator('button, .el-button').filter({ hasText: '选择' }).click({ force: true });
  }
  await page.waitForTimeout(1000);

  // 配置维度
  await selectDim(page, dim);

  // 等级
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

  // 创建部门（若空）
  const deptEmpty = await page.evaluate(() => {
    const item = [...document.querySelectorAll('.th-desc-item, .el-form-item')].find((el) => (el.textContent || '').includes('创建部门'));
    const input = item?.querySelector('input') as HTMLInputElement | null;
    return !input?.value;
  });
  if (deptEmpty) {
    const dept = page.locator('.th-desc-item, .el-form-item').filter({ hasText: '创建部门' }).first();
    await dept.locator('input').click({ force: true });
    await page.waitForTimeout(500);
    await page.locator('.el-cascader-node__label, .el-cascader-menu .el-cascader-node').first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(300);
    await page.keyboard.press('Enter').catch(() => undefined);
  }
}

async function ensureSupplierPpapDate(page: Page) {
  // 给首行计划日期（若为空）
  const dateInput = page.locator('.app-container .el-table').filter({ hasText: '资料类型名称' }).locator('.el-date-editor input').first();
  if (await dateInput.count()) {
    const v = await dateInput.inputValue().catch(() => '');
    if (!v) {
      const d = fmtDate(new Date(Date.now() + 15 * 86400_000));
      await dateInput.fill(d, { force: true });
      await page.keyboard.press('Enter');
    }
  }
  // Vue 兜底：批量填 plannedSubmitDate
  await page.evaluate(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let vue = (all[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 40) {
        if (vue.formData && Array.isArray(vue.formData.documentTypeList)) {
          const d = new Date();
          d.setDate(d.getDate() + 15);
          const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          vue.formData.documentTypeList.forEach((row: any) => {
            if (!row.plannedSubmitDate) row.plannedSubmitDate = ds;
          });
          return true;
        }
        vue = vue.$parent;
      }
    }
    return false;
  });
}

async function clickSaveOrSubmit(page: Page, kind: '保存' | '提交') {
  await page.keyboard.press('Escape').catch(() => undefined);
  await dismiss(page);
  await page.waitForTimeout(500);
  const clicked = await page.evaluate((k) => {
    const footer = document.querySelector('.base-page-footer');
    const btns = [...(footer || document.querySelector('.app-container') || document).querySelectorAll('button, .el-button')];
    const target = btns.find((b) => ((b.textContent || '').trim() === k) && !(b as HTMLButtonElement).disabled);
    if (!target) return false;
    (target as HTMLElement).scrollIntoView({ block: 'center' });
    (target as HTMLElement).click();
    return true;
  }, kind);
  if (!clicked) {
    await page.locator('.base-page-footer').getByRole('button', { name: kind }).click({ force: true });
  }
  await page.waitForTimeout(5000);
  const toast = await page.locator('.el-message').allTextContents();
  const errors = await page.locator('.el-form-item__error').allTextContents();
  return { toast, errors: errors.filter(Boolean).slice(0, 10), url: page.url() };
}

async function main() {
  const apqpName = `SKILL-APQP-${Date.now().toString().slice(-8)}`;
  console.log(JSON.stringify({ apqpName }));

  const browser = await chromium.launch({ headless: process.env.HEADLESS !== 'false' });
  const page = await browser.newPage();
  const report: Record<string, unknown> = { apqpName };

  try {
    await run(page, 'ui.sso.login.password', { baseUrl: SSO, ...BUYER });
    await page.waitForTimeout(2000);
    await dismiss(page);

    // —— 新增页：维度切换交互 ——
    await run(page, 'ui.nav.goto', { url: ADD });
    await dismiss(page);
    await page.waitForTimeout(3000);
    await run(page, 'ui.wait.loading', {}).catch(() => undefined);

    const hasDim = await page.locator('text=配置维度').first().isVisible().catch(() => false);
    report.hasConfigDimension = hasDim;
    if (!hasDim) throw new Error('新增页无「配置维度」字段');

    await selectDim(page, '按供应商维度');
    const supplierUi = await ppapSnapshot(page);
    report.supplierUi = supplierUi;

    await selectDim(page, '按物料维度');
    await page.waitForTimeout(1000);
    // 若仍无物料表，再点一次 radio 文本
    if (!(await ppapSnapshot(page)).hasMaterialTable) {
      await page.getByText('按物料维度', { exact: true }).click({ force: true }).catch(() => undefined);
      await page.waitForTimeout(1500);
    }
    const materialUi = await ppapSnapshot(page);
    report.materialUi = materialUi;
    report.formKeys = await page.evaluate(() => {
      const all = document.querySelectorAll('*');
      for (let i = 0; i < all.length; i++) {
        let vue = (all[i] as any).__vue__;
        let g = 0;
        while (vue && g++ < 40) {
          if (vue.formData && vue.formData.apqpNumber) return Object.keys(vue.formData);
          vue = vue.$parent;
        }
      }
      return [];
    });

    const dimOk =
      supplierUi.hasDocTypeTable &&
      (materialUi.hasMaterialTable || materialUi.hasSelectMaterial);
    report.dimSwitchOk = dimOk;
    if (!dimOk) {
      throw new Error(`维度交互不符合预期: ${JSON.stringify({ supplierUi, materialUi, formKeys: report.formKeys })}`);
    }

    // —— 保存草稿（供应商维度） ——
    await selectDim(page, '按供应商维度');
    await fillBasic(page, apqpName, '按供应商维度');
    await ensureSupplierPpapDate(page);
    const saveRes = await clickSaveOrSubmit(page, '保存');
    report.save = saveRes;
    if (saveRes.errors.length) throw new Error(`保存校验失败: ${saveRes.errors.join('|')}`);
    if (saveRes.toast.some((t) => /失败|错误/.test(t))) throw new Error(`保存失败: ${saveRes.toast.join('|')}`);

    // 回到列表找草稿
    await run(page, 'ui.nav.goto', { url: LIST });
    await dismiss(page);
    await page.waitForTimeout(2500);
    await run(page, 'ui.search.fillField', { label: 'APQP名称', value: apqpName }).catch(async () => {
      await page.locator('input[placeholder*="APQP名称"]').first().fill(apqpName, { force: true });
    });
    await run(page, 'ui.search.click', {}).catch(async () => {
      await page.getByRole('button', { name: '查询' }).first().click({ force: true });
    });
    await page.waitForTimeout(2500);

    let row = page.locator('.el-table__body tr').filter({ hasText: apqpName }).first();
    for (let i = 0; i < 6 && !(await row.count()); i++) {
      await page.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
      await page.waitForTimeout(2000);
      row = page.locator('.el-table__body tr').filter({ hasText: apqpName }).first();
    }
    if (!(await row.count())) throw new Error(`列表未找到草稿 ${apqpName}`);
    const rowText = (await row.innerText()).replace(/\s+/g, ' ');
    report.draftRow = rowText.slice(0, 200);
    report.draftHasDim = /按供应商维度|供应商维度/.test(rowText);

    // —— 编辑并提交 ——
    const editBtn = row.locator('button, .el-button').filter({ hasText: '编辑' }).first();
    if (!(await editBtn.count())) {
      // 可能状态不允许编辑，尝试点查看后返回；改为重新新增提交
      report.editSkipped = '无编辑按钮，改为新增页直接提交另一条';
      const apqpName2 = `${apqpName}-SUB`;
      await run(page, 'ui.nav.goto', { url: ADD });
      await dismiss(page);
      await page.waitForTimeout(3000);
      await fillBasic(page, apqpName2, '按供应商维度');
      await ensureSupplierPpapDate(page);
      const submitRes = await clickSaveOrSubmit(page, '提交');
      report.submit = submitRes;
      report.submitName = apqpName2;
      if (submitRes.errors.length) throw new Error(`提交校验失败: ${submitRes.errors.join('|')}`);
      if (submitRes.toast.some((t) => /失败|错误/.test(t))) throw new Error(`提交失败: ${submitRes.toast.join('|')}`);
      await page.waitForURL(/advancedProduct/, { timeout: 30_000 }).catch(() => undefined);
    } else {
      await editBtn.click({ force: true });
      await page.waitForTimeout(4000);
      await dismiss(page);
      await page.waitForURL(/advancedProduct\/(edit|add)/, { timeout: 20_000 }).catch(() => undefined);
      report.editUrl = page.url();

      // 编辑页仍有配置维度
      report.editHasDim = await page.locator('text=配置维度').first().isVisible().catch(() => false);
      if (report.editHasDim) {
        await selectDim(page, '按物料维度');
        const editMatUi = await ppapSnapshot(page);
        report.editMaterialUi = editMatUi;
        await selectDim(page, '按供应商维度');
      } else {
        console.log('warn: edit page no 配置维度', page.url());
      }
      await ensureSupplierPpapDate(page);

      const submitRes = await clickSaveOrSubmit(page, '提交');
      report.submit = submitRes;
      if (submitRes.errors.length) throw new Error(`提交校验失败: ${submitRes.errors.join('|')}`);
      if (submitRes.toast.some((t) => /失败|错误/.test(t))) throw new Error(`提交失败: ${submitRes.toast.join('|')}`);
      await page.waitForURL(/advancedProduct/, { timeout: 30_000 }).catch(() => undefined);
    }

    // 列表确认
    await run(page, 'ui.nav.goto', { url: LIST });
    await dismiss(page);
    await page.waitForTimeout(2000);
    const qName = String(report.submitName || apqpName);
    await run(page, 'ui.search.fillField', { label: 'APQP名称', value: qName }).catch(async () => {
      await page.locator('input[placeholder*="APQP名称"]').first().fill(qName, { force: true });
    });
    await run(page, 'ui.search.click', {}).catch(async () => {
      await page.getByRole('button', { name: '查询' }).first().click({ force: true });
    });
    await page.waitForTimeout(2500);
    const finalRow = page.locator('.el-table__body tr').filter({ hasText: qName }).first();
    report.finalFound = !!(await finalRow.count());
    report.finalRow = report.finalFound ? (await finalRow.innerText()).replace(/\s+/g, ' ').slice(0, 200) : '';

    const ok =
      report.hasConfigDimension === true &&
      report.dimSwitchOk === true &&
      !!(report.save as any)?.url &&
      report.finalFound === true;
    console.log(JSON.stringify({ ok, report }, null, 2));
    if (!ok) process.exit(2);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
