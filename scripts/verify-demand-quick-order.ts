/**
 * 维护采购需求 → 需求清单快速下单
 */
import { chromium, type Page } from '@playwright/test';
import { skillRegistry } from '../src/skills/registry';

const SSO = 'http://sso.ith-test.srmcloud.com/';
const PUR = 'http://purchase.ith-test.srmcloud.com/purchaseview';
const BUYER = { username: '18256563133', password: 'a111111' };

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

async function confirmMsg(page: Page) {
  const box = page.locator('.el-message-box:visible, .el-dialog:visible').last();
  if (await box.count()) {
    await box.getByRole('button', { name: /确定|确认|是|提交|使用|不使用/ }).first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(800);
  }
}

async function waitPurchaseOrderNo(page: Page, timeout = 90_000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const no = await page.evaluate(() => {
      const all = document.querySelectorAll('*');
      for (let i = 0; i < all.length; i++) {
        let vue = (all[i] as any).__vue__;
        let g = 0;
        while (vue && g++ < 40) {
          if (vue.formData && vue.formData.purchaseOrderNo) return vue.formData.purchaseOrderNo;
          vue = vue.$parent;
        }
      }
      return '';
    });
    if (no) return no;
    await page.waitForTimeout(1000);
  }
  throw new Error('purchaseOrderNo 未生成');
}

async function openMaterialDialog(page: Page) {
  for (let i = 0; i < 3; i++) {
    const btn = page.locator('button, .el-button').filter({ hasText: '选择物料' }).first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click({ force: true });
    } else {
      await page.evaluate(() => {
        const all = document.querySelectorAll('*');
        for (let j = 0; j < all.length; j++) {
          let vue = (all[j] as any).__vue__;
          let g = 0;
          while (vue && g++ < 40) {
            if (vue.$refs && vue.$refs.DialogMaterialSelect && vue.formData) {
              vue.$refs.DialogMaterialSelect.show(vue.formData.demandDetailDTOList || []);
              return true;
            }
            vue = vue.$parent;
          }
        }
        return false;
      });
    }
    const dlg = page.locator('.el-dialog:visible, .el-dialog__wrapper:visible').filter({ hasText: '选择物料' }).last();
    if (await dlg.isVisible().catch(() => false)) return;
    await page.waitForTimeout(1500);
  }
  throw new Error('无法打开选择物料弹窗');
}

async function materialDialog(page: Page) {
  return page.locator('.el-dialog:visible, .el-dialog__wrapper:visible').filter({ hasText: '选择物料' }).last();
}

async function fillDemandFormViaVue(page: Page, demandName: string) {
  const ok = await page.evaluate(async (name) => {
    const all = document.querySelectorAll('*');
    let target: any = null;
    for (let i = 0; i < all.length; i++) {
      let vue = (all[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 40) {
        if (vue.formData && 'purchaseName' in vue.formData && vue.$refs && vue.$refs.refFormParser) {
          target = vue;
          break;
        }
        vue = vue.$parent;
      }
      if (target) break;
    }
    if (!target) return false;
    const userInfo = target.$store?.state?.user?.userInfo;
    if (userInfo?.userId) target.formData.userId = userInfo.userId;
    let dept = userInfo?.userInfo?.departmentList?.[0];
    if (!dept && target.$http && userInfo?.userId) {
      try {
        const res = await target.$http.get('/member/user/department/getdepartmentlistbyuserid', { userId: userInfo.userId });
        dept = (res.ext || [])[0];
      } catch { /* ignore */ }
    }
    if (!dept && target.$http) {
      try {
        const res = await target.$http.get('/member/user/department/newdepartments');
        const list = res.ext || [];
        dept = list.find((d: any) => (d.departmentName || '').includes('生产')) || list[0];
      } catch { /* ignore */ }
    }
    if (dept) {
      target.formData.departmentId = dept.departmentId;
      target.formData.departmentName = dept.departmentName;
    }
    target.formData.purchaseName = name;
    target.formData.demandType = target.formData.demandType || 1;
    target.formData.purchaseType = target.formData.purchaseType || 1;
    target.formData.bePressing = target.formData.bePressing || '0';
    const patch = {
      purchaseName: name,
      userId: target.formData.userId,
      departmentId: target.formData.departmentId,
      departmentName: target.formData.departmentName,
      demandType: target.formData.demandType,
      purchaseType: target.formData.purchaseType,
      bePressing: target.formData.bePressing,
    };
    target.$refs.refFormParser.updateFormValue(Object.keys(patch), patch);
    if (target.$refs.refForm) target.$refs.refForm.clearValidate();
    return !!target.formData.departmentId;
  }, demandName);
  if (!ok) console.log('warn: department not set via vue');
}

async function submitDemandViaApi(page: Page, demandName: string, purchaseOrderNo: string) {
  const res = await page.evaluate(async ({ name, orderNo }) => {
    const all = document.querySelectorAll('*');
    let target: any = null;
    for (let i = 0; i < all.length; i++) {
      let vue = (all[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 40) {
        if (vue.formData && Array.isArray(vue.formData.demandDetailDTOList) && vue.$http) {
          target = vue;
          break;
        }
        vue = vue.$parent;
      }
      if (target) break;
    }
    if (!target || !target.formData.demandDetailDTOList.length) return { ok: false, msg: 'no vue/material' };
    const userInfo = target.$store?.state?.user?.userInfo;
    let dept = userInfo?.userInfo?.departmentList?.[0];
    if (!dept) {
      try {
        const dr = await target.$http.get('/member/user/department/getdepartmentlistbyuserid', { userId: userInfo.userId });
        dept = (dr.ext || [])[0];
      } catch { /* ignore */ }
    }
    if (!dept) {
      try {
        const dr = await target.$http.get('/member/user/department/newdepartments');
        const list = dr.ext || [];
        dept = list.find((d: any) => (d.departmentName || '').includes('生产')) || list[0];
      } catch { /* ignore */ }
    }
    if (!dept) return { ok: false, msg: 'no department' };
    const params = {
      purchaseOrderNo: orderNo,
      purchaseName: name,
      state: 1,
      demandType: 1,
      purchaseType: 1,
      bePressing: '0',
      userId: userInfo.userId,
      departmentId: dept.departmentId,
      departmentName: dept.departmentName,
      demandDetailDTOList: target.formData.demandDetailDTOList.map((i: any) => ({
        ...i,
        purchaseOrderNo: orderNo,
        planNum: i.planNum,
        demandTime: i.demandTime,
      })),
      fileIds: [],
      description: '',
    };
    try {
      const r = await target.$http.post('/member/purchase/purchasedemand/submitPurchase', params);
      return { ok: true, msg: r.msg || 'ok' };
    } catch (e: any) {
      return { ok: false, msg: e?.msg || e?.message || String(e) };
    }
  }, { name: demandName, orderNo: purchaseOrderNo });
  console.log('demand-api-submit', res);
  if (!res.ok) throw new Error(`API提交需求失败: ${res.msg}`);
}

async function addDemand(page: Page, demandName: string) {
  await run(page, 'ui.nav.goto', { url: `${PUR}/purchaseManage/demand/demandApply` });
  await dismiss(page);
  await run(page, 'ui.wait.loading', {}).catch(() => undefined);
  const addBtn = page.locator('button, .el-button').filter({ hasText: '添加采购需求' }).first();
  if (await addBtn.isVisible().catch(() => false)) {
    await addBtn.click({ force: true });
  } else {
    await run(page, 'ui.nav.goto', { url: `${PUR}/purchaseManage/demand/add` });
  }
  await dismiss(page);
  await run(page, 'ui.wait.loading', {}).catch(() => undefined);
  if (page.url().includes('/error/')) throw new Error(`无法进入添加需求页: ${page.url()}`);

  const purchaseOrderNo = await waitPurchaseOrderNo(page);
  console.log('purchaseOrderNo', purchaseOrderNo);

  await fillDemandFormViaVue(page, demandName);
  await run(page, 'ui.form.fillByLabel', { label: '采购需求名称', value: demandName }).catch(() => undefined);
  await run(page, 'ui.select.option', { label: '需求类型', option: '标准采购申请' }).catch(() => undefined);
  await run(page, 'ui.select.option', { label: '采购类型', option: '物资类' }).catch(() => undefined);
  await run(page, 'ui.select.option', { label: '是否紧急', option: '否' }).catch(() => undefined);
  await run(page, 'ui.select.option', { label: '申请人', option: '18256563133' }).catch(() => undefined);
  await run(page, 'ui.select.option', { label: '申请部门', option: '生产中心' }).catch(() => undefined);

  await openMaterialDialog(page);
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(2000);

  const dlg = await materialDialog(page);
  const matRow = dlg.locator('.el-table__body tr').first();
  if (!(await matRow.count())) throw new Error('选择物料弹窗无数据');
  await matRow.locator('.el-checkbox__inner, .el-checkbox').first().click({ force: true });
  await dlg.getByRole('button', { name: '确定' }).click({ force: true });
  await page.waitForTimeout(1500);

  const addrBtn = page.getByRole('button', { name: '选择地址' }).first();
  if (await addrBtn.isVisible().catch(() => false)) {
    await page.locator('.app-container .el-table__body tr').first().locator('.el-checkbox').first().click({ force: true });
    await addrBtn.click({ force: true });
    const addrDlg = page.locator('.el-dialog:visible').filter({ hasText: /选择地址|收货地址/ }).last();
    await addrDlg.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined);
    const addrRow = addrDlg.locator('.el-table__body tr').first();
    if (await addrRow.count()) {
      await addrRow.locator('.el-checkbox').first().click({ force: true });
      await addrDlg.getByRole('button', { name: '确定' }).click({ force: true });
      await page.waitForTimeout(1000);
      const qtyAddr = page.locator('.address-expand-item input').first();
      if (await qtyAddr.count()) {
        await qtyAddr.fill('10', { force: true });
        await qtyAddr.blur();
      }
    }
  }

  const qty = page.locator('.app-container .el-table__body tr').first().locator('input[placeholder="请输入"], input[placeholder="输入采购数量"]').first();
  if (await qty.count()) {
    await qty.fill('10', { force: true });
    await qty.blur();
  }
  const demandDate = fmtDate(new Date(Date.now() + 7 * 86400_000));
  const dateInput = page.locator('.app-container .el-table__body tr').first().locator('.el-date-editor input').first();
  if (await dateInput.count()) {
    await run(page, 'ui.datepicker.set', { label: '需求日期', value: demandDate }).catch(async () => {
      await dateInput.click({ force: true });
      await dateInput.fill(demandDate, { force: true });
      await page.keyboard.press('Enter');
    });
  }

  await fillDemandFormViaVue(page, demandName);

  await page.getByRole('button', { name: '提交' }).last().click({ force: true });
  await page.waitForTimeout(4000);
  await confirmMsg(page);
  let toast = await page.locator('.el-message').allTextContents();
  console.log('demand-submit-toast', toast);
  if (!page.url().includes('/demandApply') && page.url().includes('/demand/add')) {
    const errors = await page.locator('.el-form-item__error').allTextContents();
    console.log('form-errors', errors.filter(Boolean));
    if (errors.some((e) => e.trim())) {
      await submitDemandViaApi(page, demandName, purchaseOrderNo);
      await run(page, 'ui.nav.goto', { url: `${PUR}/purchaseManage/demand/demandApply` });
    } else {
      await page.getByRole('button', { name: '提交' }).last().click({ force: true });
      await page.waitForTimeout(4000);
      toast = await page.locator('.el-message').allTextContents();
      console.log('demand-submit-retry-toast', toast);
    }
  }
  if (toast.some((t) => /失败|错误|请选择|请填写|请添加/.test(t))) {
    throw new Error(`提交需求失败: ${toast.join('|')}`);
  }
  await page.waitForURL(/demandApply/, { timeout: 60_000 }).catch(async () => {
    await run(page, 'ui.nav.goto', { url: `${PUR}/purchaseManage/demand/demandApply` });
  });
  console.log('demand-added', page.url());
  return purchaseOrderNo;
}

async function getTradeId(page: Page, purchaseOrderNo: string) {
  return page.evaluate(async (orderNo) => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let vue = (all[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 40) {
        if (vue.$http) {
          try {
            const res = await vue.$http.get('/member/purchase/purchasedemand/detail', { purchaseOrderNo: orderNo });
            return res.ext?.tradeId || '';
          } catch { /* ignore */ }
        }
        vue = vue.$parent;
      }
    }
    return '';
  }, purchaseOrderNo);
}

async function approveDemand(page: Page, purchaseOrderNo: string, demandName: string) {
  const bpm = await page.evaluate(async ({ orderNo, name }) => {
    const all = document.querySelectorAll('*');
    let http: any = null;
    for (let i = 0; i < all.length; i++) {
      let vue = (all[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 40) {
        if (vue.$http) {
          http = vue.$http;
          break;
        }
        vue = vue.$parent;
      }
      if (http) break;
    }
    if (!http) return { ok: false, msg: 'no http' };
    try {
      const { rows = [] } = await http.get('/member/bpm/listexetasks?offset=1&limit=50');
      const task = rows.find((r: any) => {
        const blob = JSON.stringify(r.formData || {}) + (r.showTitle || '') + (r.procName || '');
        return blob.includes(orderNo) || blob.includes(name);
      });
      if (!task) return { ok: false, msg: 'no bpm task' };
      const r = await http.post('/member/bpm/batchtaskcomplete', {
        commentType: 1,
        commentText: 'auto-approve',
        taskIds: [task.taskId],
      });
      return { ok: true, msg: r.msg || 'ok', taskId: task.taskId };
    } catch (e: any) {
      return { ok: false, msg: e?.msg || e?.message || String(e) };
    }
  }, { orderNo: purchaseOrderNo, name: demandName });
  console.log('bpm-approve', bpm);
}

async function searchDemandList(page: Page, purchaseOrderNo: string) {
  await run(page, 'ui.search.reset', {}).catch(() => undefined);
  await page.evaluate((orderNo) => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let vue = (all[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 40) {
        if (vue.loadData && vue.queryParam !== undefined && vue.url?.list?.includes?.('purchasedemandcontractrelation')) {
          vue.queryParam = { ...vue.queryParam, purchaseOrderNo: orderNo };
          vue.loadData(1);
          return true;
        }
        vue = vue.$parent;
      }
    }
    return false;
  }, purchaseOrderNo);
  await page.waitForTimeout(3000);
  await run(page, 'ui.search.fillField', { label: '采购需求单号', value: purchaseOrderNo }).catch(() => undefined);
  await run(page, 'ui.search.click', {}).catch(() => undefined);
  await page.waitForTimeout(2500);
}

async function quickOrderFromList(page: Page, demandName: string, purchaseOrderNo: string) {
  await run(page, 'ui.nav.goto', { url: `${PUR}/purchaseManage/demand/demandList` });
  await dismiss(page);
  await page.waitForTimeout(3000);
  await run(page, 'ui.wait.loading', {}).catch(() => undefined);

  await searchDemandList(page, purchaseOrderNo);

  let row = page.locator('.el-table__body tr').filter({ hasText: purchaseOrderNo }).first();
  if (!(await row.count())) row = page.locator('.el-table__body tr').filter({ hasText: demandName }).first();
  for (let i = 0; i < 15 && !(await row.count()); i++) {
    await page.getByRole('button', { name: '查询' }).first().click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(3000);
    row = page.locator('.el-table__body tr').filter({ hasText: purchaseOrderNo }).first();
    if (!(await row.count())) row = page.locator('.el-table__body tr').filter({ hasText: demandName }).first();
  }
  if (!(await row.count())) {
    const rows = await page.locator('.el-table__body tr').allTextContents();
    throw new Error(`需求清单未找到 ${purchaseOrderNo}; rows=${JSON.stringify(rows.slice(0, 3))}`);
  }
  await row.locator('.el-checkbox__inner, .el-checkbox').first().click({ force: true });

  const createBtn = page.getByRole('button', { name: '创建订单' }).first();
  const quickBtn = page.getByRole('button', { name: '快速下单' }).first();
  if (await quickBtn.isVisible().catch(() => false)) {
    await quickBtn.click({ force: true });
  } else {
    await createBtn.click({ force: true });
  }
  await confirmMsg(page);
  await page.waitForTimeout(3000);
  await page.waitForURL(/fillOrder\/(quick|purchaseDemand|normal)/, { timeout: 30_000 }).catch(() => undefined);
  console.log('order-page', page.url());
  await dismiss(page);
  await page.waitForTimeout(3000);
  await run(page, 'ui.wait.loading', {}).catch(() => undefined);

  // 选供应商
  const supplierBtn = page.getByRole('button', { name: '选择供应商' });
  if (await supplierBtn.isVisible().catch(() => false)) {
    await supplierBtn.click({ force: true });
    const sDlg = page.locator('.el-dialog:visible').filter({ hasText: '选择供应商' }).last();
    await sDlg.waitFor({ state: 'visible', timeout: 15_000 });
    await page.waitForTimeout(2000);
    await sDlg.locator('.el-table__body tr').first().locator('button, .el-button').filter({ hasText: '选择' }).click({ force: true });
    await page.waitForTimeout(1500);
  }

  // 收货地址
  const hasAddr = await page.evaluate(() => {
    const all = document.querySelectorAll('*');
    for (let i = 0; i < all.length; i++) {
      let vue = (all[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 40) {
        if (vue.selectAddress && vue.selectAddress.addressId) return true;
        vue = vue.$parent;
      }
    }
    return false;
  });
  if (!hasAddr) {
    await page.getByRole('button', { name: '更改收货地址' }).click({ force: true }).catch(() => undefined);
    const addrDlg = page.locator('.el-dialog:visible').last();
    await addrDlg.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined);
    await addrDlg.locator('.el-table__body tr').first().locator('.el-radio,.el-checkbox').first().click({ force: true }).catch(() => undefined);
    await addrDlg.getByRole('button', { name: '确定' }).click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(1000);
  }

  // Vue 兜底：供应商/地址/单价/必填下拉
  const filled = await page.evaluate(async () => {
    const all = document.querySelectorAll('*');
    let target: any = null;
    for (let i = 0; i < all.length; i++) {
      let vue = (all[i] as any).__vue__;
      let g = 0;
      while (vue && g++ < 40) {
        if (vue.formData && Array.isArray(vue.formData.orderItems) && vue.$http) {
          target = vue;
          break;
        }
        vue = vue.$parent;
      }
      if (target) break;
    }
    if (!target) return { ok: false, msg: 'no vue' };
    try {
      if (!target.formData.supCustId) {
        const sellers = await target.$http.post('/member/user/dealuserrelation/mysellerspost', { pageNo: 1, pageSize: 10 });
        const list = sellers.ext?.records || sellers.ext || sellers.rows || [];
        const s = list[0];
        if (s) {
          target.formData.supCustId = s.custId;
          target.formData.supCustName = s.custName;
          target.formData.groupContactPhone = s.groupContactPhone || '';
          if (typeof target.loadPayTypeByCust === 'function') target.loadPayTypeByCust(s.custId);
        }
      }
      if (!target.selectAddress?.addressId) {
        const addr = await target.$http.get('/member/order/goodsreceiptaddress/list', { pageNo: 1, pageSize: 10 });
        const list = addr.ext?.records || addr.ext || [];
        const a = list[0];
        if (a) {
          target.selectAddress = a;
          target.formData.addressId = a.addressId;
        }
      }
      target.formData.orderVariety = target.formData.orderVariety || 2;
      target.formData.billingType = 1;
      if (!target.formData.documentType && target.documentTypeList?.length) {
        target.formData.documentType = target.documentTypeList[0].typeDicCode;
      }
      if (!target.formData.paymentTerm && target.paymentTermsList?.length) {
        target.formData.paymentTerm = target.paymentTermsList[0].id;
      }
      if (!target.formData.orderTplCode && target.tplList?.length) {
        target.formData.orderTplCode = target.tplList[0].tplCode;
        target.formData.orderTplVersion = target.tplList[0].tplVersion;
      }
      if (!target.formData.contractTypeId && target.contractTypeList?.length) {
        target.formData.contractTypeId = target.contractTypeList[0].contractTypeId;
        target.formData.contractTypeName = target.contractTypeList[0].contractTypeName;
      }
      if (target.paymentTypeShow && !target.formData.paymentType && target.paymentList?.length) {
        target.formData.paymentType = target.paymentList[0].method;
      }
      if (target.payChannelShow && !target.formData.payChannel && target.payChannelList?.length) {
        target.formData.payChannel = target.payChannelList[0].id;
      }
      target.formData.orderItems.forEach((item: any) => {
        item.excludingTaxPrice = item.excludingTaxPrice || '100';
        item.purchasePrice = item.purchasePrice || '113';
        item.taxCode = item.taxCode || (target.taxList?.[0]?.id) || (target.taxRateList?.[0]?.id) || '13';
        item.orderNum = item.orderNum || item.canNum || item.planNum || '10';
        item.demandTime = item.demandTime || new Date().toISOString().slice(0, 10);
        if (target.feeProjectList?.length && !item.feeProject) {
          item.feeProject = target.feeProjectList[0].id || target.feeProjectList[0].value || target.feeProjectList[0].dicKey;
        }
      });
      if (typeof target.calcTotal === 'function') target.calcTotal();
      if (target.$refs?.refForm) target.$refs.refForm.clearValidate();
      return {
        ok: true,
        form: {
          orderVariety: target.formData.orderVariety,
          documentType: target.formData.documentType,
          orderTplCode: target.formData.orderTplCode,
          contractTypeId: target.formData.contractTypeId,
          billingType: target.formData.billingType,
          paymentTerm: target.formData.paymentTerm,
          paymentType: target.formData.paymentType,
          payChannel: target.formData.payChannel,
          supCustId: target.formData.supCustId,
          addressId: target.selectAddress?.addressId,
          items: target.formData.orderItems.map((i: any) => ({
            taxCode: i.taxCode,
            price: i.excludingTaxPrice,
            num: i.orderNum,
            demandTime: i.demandTime,
            feeProject: i.feeProject,
          })),
          flags: {
            paymentTypeShow: target.paymentTypeShow,
            payChannelShow: target.payChannelShow,
            contractFlag: target.contractFlag,
            bindTpl: target.documentTypeInfo?.isBindOrderTemplate,
          },
        },
      };
    } catch (e: any) {
      return { ok: false, msg: e?.message || String(e) };
    }
  });
  console.log('order-vue-fill', filled);
  await page.keyboard.press('Escape').catch(() => undefined);
  await dismiss(page);

  const submitBtn = page.locator('button, .el-button').filter({ hasText: '确认并提交订单' }).first();
  if (await submitBtn.isVisible().catch(() => false)) {
    await submitBtn.click({ force: true });
  } else {
    await page.evaluate(() => {
      const all = document.querySelectorAll('*');
      for (let i = 0; i < all.length; i++) {
        let vue = (all[i] as any).__vue__;
        let g = 0;
        while (vue && g++ < 40) {
          if (typeof vue.onSubmit === 'function' && vue.formData?.orderItems) {
            vue.onSubmit(1);
            return true;
          }
          vue = vue.$parent;
        }
      }
      return false;
    });
  }
  await confirmMsg(page);
  await page.waitForTimeout(5000);
  const toast = await page.locator('.el-message').allTextContents();
  console.log('order-submit-toast', toast);
  const errorLabels = await page.evaluate(() =>
    [...document.querySelectorAll('.el-form-item.is-error')].map((el) => {
      const label = (el.querySelector('.el-form-item__label') as HTMLElement)?.innerText
        || (el.closest('.th-desc-item')?.querySelector('.th-desc-item__label,.label') as HTMLElement)?.innerText
        || (el.closest('th-desc-item') as any)?.__vue__?.label
        || el.getAttribute('prop')
        || '';
      const prop = (el.querySelector('[prop]') as HTMLElement)?.getAttribute('prop')
        || [...el.querySelectorAll('*')].map((n) => (n as HTMLElement).getAttribute?.('prop')).find(Boolean)
        || '';
      const err = (el.querySelector('.el-form-item__error') as HTMLElement)?.innerText || '';
      const html = el.outerHTML.slice(0, 200);
      return { label, prop, err, html };
    }).slice(0, 10),
  );
  console.log('order-field-errors', errorLabels);
  if (toast.some((t) => /失败|错误|请/.test(t) && !/成功/.test(t))) {
    throw new Error(`下单失败: ${toast.join('|')}`);
  }
  await page.waitForURL(/order\/purchase\/order/, { timeout: 30_000 }).catch(() => undefined);
  if (!/order\/purchase\/order/.test(page.url()) && !toast.some((t) => /成功/.test(t))) {
    throw new Error(`下单未跳转: url=${page.url()} toast=${toast.join('|')} errors=${JSON.stringify(errorLabels)}`);
  }
}

async function main() {
  const demandName = `SKILL-DEM-${Date.now().toString().slice(-8)}`;
  console.log(JSON.stringify({ demandName }));

  const browser = await chromium.launch({ headless: process.env.HEADLESS !== 'false' });
  const page = await browser.newPage();
  try {
    await run(page, 'ui.sso.login.password', { baseUrl: SSO, ...BUYER });
    await page.waitForTimeout(1500);
    await dismiss(page);
    const purchaseOrderNo = await addDemand(page, demandName);
    await approveDemand(page, purchaseOrderNo, demandName);
    await page.waitForTimeout(3000);
    await quickOrderFromList(page, demandName, purchaseOrderNo);
    console.log(JSON.stringify({ ok: true, demandName, purchaseOrderNo, finalUrl: page.url() }, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
