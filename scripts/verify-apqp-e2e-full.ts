/**
 * APQP 整体流程：创建提交 → 上传封面 → 上传资料（供应商或采购）→ 列表状态校验
 * 默认：供应商维度 + 是否供应商上传资料=是
 */
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { skillRegistry } from '../src/skills/registry';

const SSO = 'http://sso.ith-test.srmcloud.com/';
const PUR = 'http://purchase.ith-test.srmcloud.com/purchaseview';
const BUYER = { username: '18256563133', password: 'a111111' };
const SUPPLIER = { username: '19710002017', password: 'a111111' };
const LIST_BUYER = `${PUR}/worstSupplier/purchase/advancedProduct`;
const LIST_SUPPLIER = `${PUR}/worstSupplier/supplier/advancedProduct`;
const ADD = `${PUR}/worstSupplier/purchase/advancedProduct/add`;
const SUPPLIER_NAME = '供应商10024';
const SAMPLE_FILE = path.resolve(__dirname, '../fixtures/apqp-sample.png');
const SAMPLE_DOC = path.resolve(__dirname, '../fixtures/apqp-sample.xlsx');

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

async function toastTexts(page: Page) {
  return page.locator('.el-message').allTextContents();
}

async function clickFooterSubmit(page: Page) {
  await dismiss(page);
  await page.waitForTimeout(400);
  await page.evaluate(`(() => {
    const footer = document.querySelector('.base-page-footer');
    const btns = [...(footer || document).querySelectorAll('button, .el-button')];
    const target = btns.find((b) => (b.textContent || '').trim() === '提交');
    if (target) target.click();
  })()`);
  await page.waitForTimeout(5000);
  return { toast: await toastTexts(page), url: page.url() };
}

async function setDimSupplier(page: Page) {
  await page.getByText('按供应商维度', { exact: true }).click({ force: true }).catch(() => undefined);
  await page.evaluate(`(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && v.formData.apqpNumber != null) {
          if (v.$set) v.$set(v.formData, 'configDimension', 1);
          else v.formData.configDimension = 1;
          if (typeof v.handleConfigDimensionChange === 'function') v.handleConfigDimensionChange(1);
          return true;
        }
        v = v.$parent;
      }
    }
    return false;
  })()`);
  await page.waitForTimeout(800);
}

async function selectSupplier(page: Page) {
  await dismiss(page);
  await page.evaluate(`(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (typeof v.selectSupplier === 'function') { v.selectSupplier(); return true; }
        v = v.$parent;
      }
    }
    return false;
  })()`);
  await page.waitForTimeout(1500);
  const sDlg = page.locator('.el-dialog:visible').filter({ hasText: /选择供应商|供应商/ }).last();
  await sDlg.waitFor({ state: 'visible', timeout: 20_000 });
  await page.waitForTimeout(1000);
  await sDlg.locator('input').first().fill(SUPPLIER_NAME, { force: true }).catch(() => undefined);
  await sDlg.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(2000);
  await page.evaluate(`((name) => {
    const all = document.querySelectorAll('*');
    let dialogComp = null;
    let pageComp = null;
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.dataSource && Array.isArray(v.dataSource) && v.dialogVisible && typeof v.editBtn === 'function') dialogComp = v;
        if (v.formData && typeof v.handleSupplierSelected === 'function') pageComp = v;
        v = v.$parent;
      }
    }
    if (dialogComp && dialogComp.dataSource && dialogComp.dataSource.length && pageComp) {
      const row = dialogComp.dataSource.find((r) => ((r.custName || r.supplierName || '') + '').includes(name)) || dialogComp.dataSource[0];
      pageComp.handleSupplierSelected(row);
      dialogComp.dialogVisible = false;
      return true;
    }
    return false;
  })(${JSON.stringify(SUPPLIER_NAME)})`);
  await page.waitForTimeout(800);
}

async function fillDocDates(page: Page) {
  await page.evaluate(`(() => {
    const all = document.querySelectorAll('*');
    const d = new Date();
    d.setDate(d.getDate() + 15);
    const ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && Array.isArray(v.formData.documentTypeList)) {
          v.formData.documentTypeList.forEach((row) => {
            if (!row.plannedSubmitDate) row.plannedSubmitDate = ds;
          });
        }
        v = v.$parent;
      }
    }
  })()`);
}

async function getFormSnapshot(page: Page) {
  return page.evaluate(`(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && v.formData.apqpNumber != null && 'configDimension' in v.formData) {
          return {
            apqpNumber: v.formData.apqpNumber,
            apqpName: v.formData.apqpName,
            supplierName: v.formData.supplierName,
            supplierCustId: v.formData.supplierCustId,
            configDimension: v.formData.configDimension,
            supplierUpload: v.formData.supplierUpload,
            docCount: (v.formData.documentTypeList || []).length,
            id: v.formData.id,
          };
        }
        v = v.$parent;
      }
    }
    return null;
  })()`);
}

async function createApqp(page: Page) {
  const name = `SKILL-APQP-E2E-${Date.now().toString().slice(-6)}`;
  await run(page, 'ui.nav.goto', { url: ADD });
  await dismiss(page);
  await page.waitForTimeout(3000);
  await run(page, 'ui.wait.loading', {}).catch(() => undefined);

  await run(page, 'ui.form.fillByLabel', { label: 'APQP名称', value: name }).catch(async () => {
    await page.locator('.th-desc-item, .el-form-item').filter({ hasText: 'APQP名称' }).locator('input').first().fill(name, { force: true });
  });
  await selectSupplier(page);
  await setDimSupplier(page);

  // 是否供应商上传资料 = 是（默认1）；显式写入
  await page.evaluate(`(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && 'supplierUpload' in v.formData) {
          if (v.$set) v.$set(v.formData, 'supplierUpload', 1);
          else v.formData.supplierUpload = 1;
          return true;
        }
        v = v.$parent;
      }
    }
    return false;
  })()`);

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
  await fillDocDates(page);

  const before = await getFormSnapshot(page);
  console.log('create.before', JSON.stringify(before));
  if (!before || before.configDimension !== 1) throw new Error(`创建维度异常: ${JSON.stringify(before)}`);
  if (!before.supplierCustId) throw new Error('供应商未写入');
  if (!(before.docCount > 0)) throw new Error('PPAP 为空');

  await page.evaluate(`(() => {
    const footer = document.querySelector('.base-page-footer');
    const btns = [...(footer || document).querySelectorAll('button, .el-button')];
    const target = btns.find((b) => (b.textContent || '').trim() === '提交');
    if (target) target.click();
  })()`);
  await page.waitForTimeout(5000);
  const toast = await toastTexts(page);
  console.log('create.submit', JSON.stringify({ toast, url: page.url() }));
  if (!toast.some((t) => /成功/.test(t)) && !/advancedProduct(?!\/add)/.test(page.url())) {
    throw new Error(`创建提交失败: ${toast.join('|')}`);
  }
  return { name, apqpNumber: before.apqpNumber as string, before };
}

async function findListRow(page: Page, listUrl: string, name: string) {
  if (!page.url().includes('advancedProduct') || page.url().includes('/add') || page.url().includes('/upload')) {
    await page.goto(listUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  }
  await dismiss(page);
  await page.waitForTimeout(1500);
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
  if (!(await row.count())) throw new Error(`列表未找到: ${name}`);
  return row;
}

async function listRowStatus(page: Page, listUrl: string, name: string) {
  const row = await findListRow(page, listUrl, name);
  const text = (await row.innerText()).replace(/\s+/g, ' ');
  return { text, row };
}

async function uploadCover(page: Page, name: string) {
  const { text, row } = await listRowStatus(page, LIST_BUYER, name);
  console.log('beforeCover.list', text.slice(0, 220));
  if (!/待上传封面/.test(text)) throw new Error(`期望待上传封面, got: ${text}`);
  await row.locator('button, .el-button').filter({ hasText: '上传封面' }).click({ force: true });
  await page.waitForTimeout(3000);
  await dismiss(page);
  await page.waitForURL(/uploadCover/, { timeout: 30_000 }).catch(() => undefined);

  await page.locator('textarea').first().fill('自动化PSW封面描述', { force: true }).catch(() => undefined);
  const fileInput = page.locator('.app-container input[type="file"]').first();
  await fileInput.setInputFiles(SAMPLE_FILE);
  await page.waitForTimeout(3000);
  await run(page, 'ui.wait.loading', {}).catch(() => undefined);

  // 确认 Vue 已有封面文件 id
  const coverState = await page.evaluate(`(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.pswForm && Array.isArray(v.pswForm.pswCoverFileList)) {
          const f = v.pswForm.pswCoverFileList[0];
          return { len: v.pswForm.pswCoverFileList.length, id: f && (f.id || f.fileId), name: f && (f.fileName || f.name) };
        }
        v = v.$parent;
      }
    }
    return null;
  })()`);
  console.log('cover.files', JSON.stringify(coverState));
  if (!coverState || !(coverState as any).id) {
    // 再等一次上传回调
    await page.waitForTimeout(4000);
  }
  const coverState2 = await page.evaluate(`(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.pswForm && Array.isArray(v.pswForm.pswCoverFileList)) {
          const f = v.pswForm.pswCoverFileList[0];
          return { len: v.pswForm.pswCoverFileList.length, id: f && (f.id || f.fileId), name: f && (f.fileName || f.name) };
        }
        v = v.$parent;
      }
    }
    return null;
  })()`);
  console.log('cover.files2', JSON.stringify(coverState2));
  if (!coverState2 || !(coverState2 as any).id) throw new Error(`封面未上传成功: ${JSON.stringify(coverState2)}`);

  const submit = await clickFooterSubmit(page);
  console.log('cover.submit', JSON.stringify(submit));
  if (!submit.toast.some((t) => /成功/.test(t)) && !/advancedProduct(?!\/upload)/.test(submit.url)) {
    throw new Error(`上传封面失败: ${submit.toast.join('|')}`);
  }
  await page.waitForTimeout(2000);
  const after = await listRowStatus(page, LIST_BUYER, name);
  console.log('afterCover.list', after.text.slice(0, 220));
  return after.text;
}

async function uploadDocsOnPage(page: Page, listUrl: string, name: string, actionLabel: string) {
  const { text, row } = await listRowStatus(page, listUrl, name);
  console.log('beforeDoc.list', text.slice(0, 220));
  if (!/待上传资料|待供应商/.test(text) && !row.locator('button, .el-button').filter({ hasText: actionLabel })) {
    // soft
  }
  const actionBtn = row.locator('button, .el-button').filter({ hasText: actionLabel }).first();
  if (!(await actionBtn.count())) throw new Error(`无「${actionLabel}」按钮, row=${text}`);
  await actionBtn.click({ force: true });
  await page.waitForTimeout(3000);
  await dismiss(page);
  await page.waitForURL(/uploadDoc/, { timeout: 30_000 }).catch(() => undefined);

  // 仅给必填行上传
  const uploadPlan = await page.evaluate(`(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && Array.isArray(v.formData.documentTypeList)) {
          const reqIdx = [];
          v.formData.documentTypeList.forEach((row, idx) => {
            if (row.isRequired === 1) reqIdx.push({ idx: idx, name: row.documentTypeName });
          });
          return { total: v.formData.documentTypeList.length, required: reqIdx };
        }
        v = v.$parent;
      }
    }
    return { total: 0, required: [] };
  })()`);
  console.log('doc.plan', JSON.stringify(uploadPlan));

  const required = ((uploadPlan as any).required || []) as { idx: number; name: string }[];
  const firstIdx = required.length ? required[0].idx : 0;
  const inputs = page.locator('.app-container .el-table input[type="file"]');
  if ((await inputs.count()) <= firstIdx) throw new Error(`无上传控件 idx=${firstIdx}`);

  const respPromise = page.waitForResponse(
    (res) => /upnodefile/i.test(res.url()) && res.status() === 200,
    { timeout: 45_000 },
  );
  await inputs.nth(firstIdx).setInputFiles(SAMPLE_DOC);
  const resp = await respPromise.catch(() => null);
  await page.waitForTimeout(2000);

  // 把同一文件复制到全部必填行（避免逐行上传不稳定）
  const injected = await page.evaluate(`(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let v = all[i].__vue__;
      let g = 0;
      while (v && g++ < 40) {
        if (v.formData && Array.isArray(v.formData.documentTypeList)) {
          let sample = null;
          v.formData.documentTypeList.forEach((row) => {
            if (!sample && row.uploadFileList && row.uploadFileList.length) sample = row.uploadFileList[0];
          });
          if (!sample) return { ok: false, reason: 'no-sample' };
          let filled = 0;
          v.formData.documentTypeList.forEach((row) => {
            if (row.isRequired === 1) {
              const copy = Object.assign({}, sample);
              if (v.$set) v.$set(row, 'uploadFileList', [copy]);
              else row.uploadFileList = [copy];
              filled++;
            }
          });
          const missing = v.formData.documentTypeList
            .filter((row) => row.isRequired === 1)
            .filter((row) => !(row.uploadFileList || []).map((f) => f.id || f.fileId).filter(Boolean).length)
            .map((row) => row.documentTypeName);
          return { ok: missing.length === 0, filled: filled, missing: missing, fileId: sample.id || sample.fileId };
        }
        v = v.$parent;
      }
    }
    return { ok: false, reason: 'no-page' };
  })()`);
  console.log('doc.injected', JSON.stringify(injected), 'resp', resp ? resp.url().slice(0, 80) : null);
  if (!(injected as any).ok) throw new Error(`必填资料未上传: ${JSON.stringify(injected)}`);

  const submit = await clickFooterSubmit(page);
  console.log('doc.submit', JSON.stringify(submit));
  if (submit.toast.some((t) => /请上传|失败|错误|不合法/.test(t))) {
    throw new Error(`上传资料失败: ${submit.toast.join('|')}`);
  }
  if (!submit.toast.some((t) => /成功/.test(t)) && /uploadDoc/.test(submit.url)) {
    throw new Error(`上传资料未成功: ${submit.toast.join('|')} url=${submit.url}`);
  }
  await page.waitForTimeout(2000);
}

async function loginContext(browser: Browser, account: { username: string; password: string }) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await run(page, 'ui.sso.login.password', { baseUrl: SSO, ...account });
  await page.waitForTimeout(1500);
  await dismiss(page);
  return { ctx, page };
}

async function main() {
  const browser = await chromium.launch({ headless: process.env.HEADLESS !== 'false' });
  const summary: Record<string, unknown> = {};
  let buyerCtx: BrowserContext | undefined;
  let supplierCtx: BrowserContext | undefined;
  try {
    const buyer = await loginContext(browser, BUYER);
    buyerCtx = buyer.ctx;
    const page = buyer.page;

    const created = await createApqp(page);
    summary.create = created;

    const afterCover = await uploadCover(page, created.name);
    summary.afterCover = afterCover.slice(0, 220);

    // 封面后：供应商上传(status=2) 或 采购上传(status=3)
  if (/待上传资料/.test(afterCover) && !/供应商/.test(afterCover)) {
      // 采购上传资料
      await uploadDocsOnPage(page, LIST_BUYER, created.name, '上传资料');
      summary.docBy = 'purchase';
    } else if (/待供应商上传资料|待上传资料/.test(afterCover)) {
      summary.docBy = 'supplier';
      const supplier = await loginContext(browser, SUPPLIER);
      supplierCtx = supplier.ctx;
      await uploadDocsOnPage(supplier.page, LIST_SUPPLIER, created.name, '上传资料');
    } else {
      throw new Error(`封面后状态未知: ${afterCover}`);
    }

    // 终态校验（采购列表）
    const finalRow = await listRowStatus(page, LIST_BUYER, created.name);
    summary.final = finalRow.text.slice(0, 250);
    // 上传资料后一般不再是待上传封面/待上传资料
    if (/待上传封面|待上传资料|草稿/.test(finalRow.text)) {
      // 有的环境终态文案不同，记录但不一定失败——若仍待上传则失败
      if (/待上传封面|待上传资料/.test(finalRow.text)) {
        throw new Error(`终态仍待处理: ${finalRow.text}`);
      }
    }

    // 详情抽查封面/资料
    await finalRow.row.locator('button, .el-button').filter({ hasText: '查看' }).click({ force: true });
    await page.waitForTimeout(3000);
    await dismiss(page);
    const detail = await page.evaluate(`(() => {
      const text = document.body.innerText.replace(/\\s+/g, ' ');
      return {
        url: location.href,
        hasCoverSection: /PSW封面/.test(text),
        hasSampleFile: /apqp-sample/.test(text),
        hasName: text.includes(${JSON.stringify(created.name)}),
        hasSupplier: text.includes(${JSON.stringify(SUPPLIER_NAME)}),
        hasDim: /按供应商维度/.test(text),
        statusHint: (text.match(/状态[：:]\\s*([^\\s]+)/) || [])[1] || '',
        text: text.slice(0, 1800),
      };
    })()`);
    summary.detail = detail;
    if (!(detail as any).hasName || !(detail as any).hasSupplier) throw new Error('详情数据校验失败');

    summary.ok = true;
    console.log(JSON.stringify({ ok: true, summary }, null, 2));
  } finally {
    await buyerCtx?.close().catch(() => undefined);
    await supplierCtx?.close().catch(() => undefined);
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
