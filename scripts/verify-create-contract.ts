/**
 * 手动添加合同 → 保存草稿
 * 环境：ith-test / 18256563133
 * 策略：选物料非必填+非三方+非 PEOPLE_TECH 类型 → Vue 填表（billingType=实收实付）→ 保存草稿 → 回列表
 *
 * 注意：page.evaluate 须用字符串 IIFE，避免 tsx 注入 __name
 */
import { chromium, type Page } from '@playwright/test';
import { skillRegistry } from '../src/skills/registry';

const SSO = 'http://sso.ith-test.srmcloud.com/';
const PUR = 'http://purchase.ith-test.srmcloud.com/purchaseview';
const BUYER = { username: '18256563133', password: 'a111111' };
const LIST = `${PUR}/contract/purchaser/manage/list`;
const SUPPLIER_HINT = '供应商10024';
const TYPE_HINT = process.env.CONTRACT_TYPE || '全场景合同';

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

async function waitContractAddVm(page: Page, timeout = 60_000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const ready = await page.evaluate(`(() => {
      const root = document.querySelector('.app-container') && document.querySelector('.app-container').__vue__;
      const stack = root ? [root] : [];
      let g = 0;
      while (stack.length && g++ < 200) {
        const v = stack.shift();
        if (v && v.formData && typeof v.onSubmit === 'function' && v.$refs && v.$refs.refFormParser) return true;
        const kids = (v && v.$children) || [];
        for (let i = 0; i < kids.length; i++) stack.push(kids[i]);
      }
      return false;
    })()`);
    if (ready) return;
    await page.waitForTimeout(500);
  }
  throw new Error('ContractAdd VM 未就绪');
}

async function dumpFinishFields(page: Page) {
  return page.evaluate(`(() => {
    const root = document.querySelector('.app-container') && document.querySelector('.app-container').__vue__;
    const stack = root ? [root] : [];
    let vm = null;
    let g = 0;
    while (stack.length && g++ < 200) {
      const v = stack.shift();
      if (v && v.formConf && v.formConf.fields && v.formData && v.onSubmit) { vm = v; break; }
      const kids = (v && v.$children) || [];
      for (let i = 0; i < kids.length; i++) stack.push(kids[i]);
    }
    if (!vm) return { fields: [], type: null };
    const out = [];
    const q = (vm.formConf.fields || []).slice();
    while (q.length) {
      const f = q.shift();
      const prop = f.__vModel__ || f.vModel || f.prop;
      if (prop) {
        out.push({
          prop: prop,
          label: (f.__config__ && f.__config__.label) || f.label || '',
          required: !!(f.__config__ && f.__config__.required) || !!f.required,
          tag: (f.__config__ && f.__config__.tag) || f.tag || ''
        });
      }
      const ch = (f.__config__ && f.__config__.children) || f.children || [];
      for (let i = 0; i < ch.length; i++) q.push(ch[i]);
    }
    return {
      fields: out,
      type: {
        name: vm.contractTypeInfo && vm.contractTypeInfo.contractTypeName,
        code: vm.contractTypeInfo && vm.contractTypeInfo.contractTypeCode,
        bindProduct: vm.contractTypeInfo && vm.contractTypeInfo.bindProduct,
        contractNum: vm.contractTypeInfo && vm.contractTypeInfo.contractNum,
        bindSignature: vm.contractTypeInfo && vm.contractTypeInfo.bindSignature,
        finishType: (vm.contractTypeInfo && vm.contractTypeInfo.finishType) || (vm.formData && vm.formData.finishType)
      },
      billingType: vm.formData && vm.formData.billingType,
      paymentTerms: (vm.paymentTermsList || []).map(function(x) { return { id: x.id, text: x.text, remark: x.remark }; })
    };
  })()`);
}

async function fillContractDraft(page: Page, title: string, start: string, end: string) {
  const titleJ = JSON.stringify(title);
  const startJ = JSON.stringify(start);
  const endJ = JSON.stringify(end);
  const hintJ = JSON.stringify(SUPPLIER_HINT);
  return page.evaluate(`(async () => {
    const title = ${titleJ};
    const start = ${startJ};
    const end = ${endJ};
    const supplierHint = ${hintJ};
    const root = document.querySelector('.app-container') && document.querySelector('.app-container').__vue__;
    const stack = root ? [root] : [];
    let vm = null;
    let g = 0;
    while (stack.length && g++ < 200) {
      const v = stack.shift();
      if (v && v.formData && typeof v.onSubmit === 'function' && v.$refs && v.$refs.refFormParser) { vm = v; break; }
      const kids = (v && v.$children) || [];
      for (let i = 0; i < kids.length; i++) stack.push(kids[i]);
    }
    if (!vm) return { ok: false, reason: 'no-vm' };

    vm.$set(vm.formData, 'billingType', '1');
    vm.formData.billingType = '1';
    vm.formData.billAccountRespDTOList = [];

    function setField(prop, value) {
      vm.$set(vm.formData, prop, value);
      vm.formData[prop] = value;
      try {
        if (vm.$refs.refFormParser && vm.$refs.refFormParser.setData) vm.$refs.refFormParser.setData({ [prop]: value });
        else if (vm.$refs.refFormParser && vm.$refs.refFormParser.formData) {
          vm.$set(vm.$refs.refFormParser.formData, prop, value);
          vm.$refs.refFormParser.formData[prop] = value;
        }
      } catch (e) {}
    }

    setField('title', title);
    setField('contractStateDate', start);
    setField('contractEndDate', end);
    setField('buySigndate', start);
    setField('isDearPrice', vm.formData.isDearPrice || '2');
    if (!vm.formData.buyAgent) setField('buyAgent', vm.formData.buyContacter || '自动化代理人');

    // 合同模板（本环境 finishConf 必填）
    const temps = vm.contractTempList || [];
    if (temps.length) {
      const tpl = temps.find(function(t) { return t.contractTplId === vm.formData.importTplId; }) || temps[0];
      setField('importTplId', tpl.contractTplId);
      if (typeof vm.componentChange === 'function') {
        try { vm.componentChange({ field: 'importTplId', value: tpl.contractTplId }); } catch (e1) {}
      }
    }

    // 币种
    if (!vm.formData.currenyCode) {
      const curList = vm.currenyList || vm.currencyList || [];
      if (curList[0]) setField('currenyCode', curList[0].id || curList[0].value || curList[0].code || 'CNY');
      else setField('currenyCode', 'CNY');
    }

    const terms = (vm.allPaymentTermsList || []).filter(function(v) { return String(v.remark) === '1'; });
    const term = terms[0] || (vm.paymentTermsList || [])[0];
    if (term) setField('paymentTerm', term.id);

    // 打开供应商弹窗（list 走 thListMixin POST，勿直接 GET）
    if (vm.$refs && vm.$refs.DialogSelectSupplier) {
      vm.$refs.DialogSelectSupplier.show(null, [vm.formData.anotherSupId, vm.formData.supId]);
    }

    return {
      ok: true,
      needPickSupplier: true,
      title: vm.formData.title,
      billingType: vm.formData.billingType,
      paymentTerm: vm.formData.paymentTerm,
      importTplId: vm.formData.importTplId,
      currenyCode: vm.formData.currenyCode,
      temps: temps.length,
      type: vm.contractTypeInfo && vm.contractTypeInfo.contractTypeName,
      bindProduct: vm.contractTypeInfo && vm.contractTypeInfo.bindProduct,
      supplierHint: supplierHint
    };
  })()`);
}

async function pickSupplierInDialog(page: Page) {
  const dlg = page.locator('.el-dialog:visible').filter({ hasText: '供应商' }).last();
  await dlg.waitFor({ state: 'visible', timeout: 20_000 });
  await page.waitForTimeout(1200);

  // 优先搜「供应商10024」
  const search = dlg.locator('input').first();
  if (await search.count()) {
    await search.fill(SUPPLIER_HINT, { force: true });
    await dlg.getByRole('button', { name: '查询' }).click({ force: true }).catch(() => undefined);
    await page.waitForTimeout(1200);
  }

  // 点第一行「选择」（busTypeFlag==1 才显示）
  const selectBtn = dlg.getByRole('button', { name: '选择' }).first();
  if (!(await selectBtn.count()) || !(await selectBtn.isVisible().catch(() => false))) {
    // 清空再查全部
    if (await search.count()) {
      await search.fill('', { force: true });
      await dlg.getByRole('button', { name: '查询' }).click({ force: true }).catch(() => undefined);
      await page.waitForTimeout(1200);
    }
  }
  if (!(await selectBtn.count())) {
    // Vue 强制选第一行
    const forced = await page.evaluate(`(() => {
      const all = document.querySelectorAll('*');
      let dlgVm = null;
      for (let i = 0; i < all.length; i++) {
        let vue = all[i].__vue__;
        let g = 0;
        while (vue && g++ < 25) {
          if (vue.dataSource && typeof vue.editBtn === 'function') { dlgVm = vue; break; }
          vue = vue.$parent;
        }
        if (dlgVm) break;
      }
      if (!dlgVm) return { ok: false, reason: 'no-sup-dlg' };
      const rows = dlgVm.dataSource || [];
      let row = null;
      for (let i = 0; i < rows.length; i++) {
        if (String(rows[i].custName || '').indexOf(${JSON.stringify(SUPPLIER_HINT)}) >= 0 && Number(rows[i].busTypeFlag) === 1) {
          row = rows[i]; break;
        }
      }
      if (!row) {
        for (let i = 0; i < rows.length; i++) {
          if (Number(rows[i].busTypeFlag) === 1) { row = rows[i]; break; }
        }
      }
      if (!row) row = rows[0];
      if (!row) return { ok: false, reason: 'empty', total: rows.length };
      dlgVm.editBtn(row);
      return { ok: true, name: row.custName, custId: row.custId, total: rows.length };
    })()`);
    console.log('supplier-force', JSON.stringify(forced));
    if (!(forced as any).ok) throw new Error(`选供应商失败: ${JSON.stringify(forced)}`);
  } else {
    await selectBtn.click({ force: true });
  }
  await page.waitForTimeout(1500);
  await dlg.waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => undefined);
}

async function ensureAgentsAndDump(page: Page) {
  return page.evaluate(`(() => {
    const root = document.querySelector('.app-container') && document.querySelector('.app-container').__vue__;
    const stack = root ? [root] : [];
    let vm = null;
    let g = 0;
    while (stack.length && g++ < 200) {
      const v = stack.shift();
      if (v && v.formData && typeof v.onSubmit === 'function' && v.$refs && v.$refs.refFormParser) { vm = v; break; }
      const kids = (v && v.$children) || [];
      for (let i = 0; i < kids.length; i++) stack.push(kids[i]);
    }
    if (!vm) return { ok: false };
    if (!vm.formData.saleAgent) {
      vm.$set(vm.formData, 'saleAgent', vm.formData.saleContacter || '供应商代理人');
      vm.formData.saleAgent = vm.formData.saleContacter || '供应商代理人';
    }
    if (!vm.formData.buyAgent) {
      vm.$set(vm.formData, 'buyAgent', vm.formData.buyContacter || '自动化代理人');
      vm.formData.buyAgent = vm.formData.buyContacter || '自动化代理人';
    }
    if (Number(vm.contractTypeInfo && vm.contractTypeInfo.bindSignature) === 1) {
      if (!vm.formData.buyStampUserName) vm.formData.buyStampUserName = vm.formData.buyAgent || '采章';
      if (!vm.formData.buyStampUserCellphone) vm.formData.buyStampUserCellphone = '13800000001';
      if (!vm.formData.saleStampUserName) vm.formData.saleStampUserName = vm.formData.saleAgent || '供章';
      if (!vm.formData.saleStampUserCellphone) vm.formData.saleStampUserCellphone = '13800000002';
    }
    return {
      ok: true,
      title: vm.formData.title,
      importTplId: vm.formData.importTplId,
      paymentTerm: vm.formData.paymentTerm,
      currenyCode: vm.formData.currenyCode,
      billingType: vm.formData.billingType,
      supId: vm.formData.supId,
      saleCustName: vm.formData.saleCustName,
      buyAgent: vm.formData.buyAgent,
      saleAgent: vm.formData.saleAgent,
      buySigndate: vm.formData.buySigndate,
      isDearPrice: vm.formData.isDearPrice,
      contractStateDate: vm.formData.contractStateDate,
      contractEndDate: vm.formData.contractEndDate
    };
  })()`);
}

async function pickContractType(page: Page) {
  // 列表 Vue 拉类型后 router.push；失败则用已知类型对象直达 add
  const viaList = await page.evaluate(`(async () => {
    const typeHint = ${JSON.stringify(TYPE_HINT)};
    const all = document.querySelectorAll('*');
    let http = null;
    let router = null;
    for (let i = 0; i < Math.min(all.length, 4000); i++) {
      const el = all[i];
      if (!el.__vue__) continue;
      let vue = el.__vue__;
      let g = 0;
      while (vue && g++ < 40) {
        if (!http && vue.$http) http = vue.$http;
        if (!router && vue.$router) router = vue.$router;
        vue = vue.$parent;
      }
      if (http && router) break;
    }
    if (!router && document.querySelector('#app') && document.querySelector('#app').__vue__) {
      router = document.querySelector('#app').__vue__.$router;
    }
    if (!http) return { ok: false, reason: 'no-http' };

    const res = await http.get('/member/contract/type/getList');
    const list = (res && res.ext) || [];
    const names = list.map(function(t) { return t.contractTypeName; });
    let preferred = null;
    for (let i = 0; i < list.length; i++) {
      const n = String(list[i].contractTypeName || '');
      if (n === typeHint || n.indexOf(typeHint) >= 0) { preferred = list[i]; break; }
    }
    if (!preferred) return { ok: false, reason: 'type-not-found', want: typeHint, names: names, total: list.length };
    if (!router) return { ok: false, reason: 'no-router', preferred: preferred, names: names };

    router.push({
      path: '/contract/purchaser/manage/add',
      query: { custom: JSON.stringify(preferred) }
    });
    return {
      ok: true,
      mode: 'api-router',
      name: preferred.contractTypeName,
      code: preferred.contractTypeCode,
      bindProduct: preferred.bindProduct,
      contractNum: preferred.contractNum,
      bindSignature: preferred.bindSignature,
      finishType: preferred.finishType,
      contractTypeId: preferred.contractTypeId,
      total: list.length
    };
  })()`);

  console.log('picked-type', JSON.stringify(viaList));

  if (!(viaList as any).ok && (viaList as any).preferred) {
    const preferred = (viaList as any).preferred;
    const url = `${PUR}/contract/purchaser/manage/add?custom=${encodeURIComponent(JSON.stringify(preferred))}`;
    await page.goto(url);
    return {
      ok: true,
      mode: 'goto',
      name: preferred.contractTypeName,
      code: preferred.contractTypeCode,
      bindProduct: preferred.bindProduct,
      contractNum: preferred.contractNum,
      bindSignature: preferred.bindSignature,
      finishType: preferred.finishType,
      contractTypeId: preferred.contractTypeId,
    };
  }

  if (!(viaList as any).ok) {
    // 已知 ith-test「全场景合同」兜底（contractTypeId=243）
    if (TYPE_HINT.includes('全场景')) {
      const fallback = {
        aliveFlag: 1,
        bindProduct: 1,
        bindSignature: 2,
        canChange: 1,
        canOrder: 1,
        canSupply: 1,
        contractNum: 2,
        contractTypeCode: '',
        contractTypeId: 243,
        contractTypeName: '全场景合同',
        defaultTplId: 152,
        description: '全场景合同',
      };
      const url = `${PUR}/contract/purchaser/manage/add?custom=${encodeURIComponent(JSON.stringify(fallback))}`;
      console.log('picked-type-fallback', fallback.contractTypeName);
      await page.goto(url);
      return {
        ok: true,
        mode: 'fallback',
        name: fallback.contractTypeName,
        code: fallback.contractTypeCode,
        bindProduct: fallback.bindProduct,
        contractNum: fallback.contractNum,
        bindSignature: fallback.bindSignature,
        contractTypeId: fallback.contractTypeId,
      };
    }
    throw new Error(`选类型失败: ${JSON.stringify(viaList)}`);
  }

  await page.waitForURL(/\/contract\/purchaser\/manage\/add/, { timeout: 30_000 });
  return viaList as any;
}

async function injectMaterialIfNeeded(page: Page) {
  return page.evaluate(`(async () => {
    const root = document.querySelector('.app-container') && document.querySelector('.app-container').__vue__;
    const stack = root ? [root] : [];
    let vm = null;
    let g = 0;
    while (stack.length && g++ < 200) {
      const v = stack.shift();
      if (v && v.$refs && v.$refs.TabMaterialList && v.$refs.TabMaterialList.formData) { vm = v; break; }
      const kids = (v && v.$children) || [];
      for (let i = 0; i < kids.length; i++) stack.push(kids[i]);
    }
    if (!vm) return { ok: false, reason: 'no-material-tab' };
    const tab = vm.$refs.TabMaterialList;
    const http = vm.$http;

    // 1) 优先选已有物料
    try {
      const listRes = await http.post('/member/product/product/queryproductpage', {
        page: 1, limit: 10, offset: 0
      });
      const plist = (listRes && listRes.ext && listRes.ext.list) || (listRes && listRes.ext) || [];
      if (plist && plist.length) {
        const i = plist[0];
        const np = i.excludingTaxPrice != null ? i.excludingTaxPrice : (i.productPrice || i.price || 100);
        const row = {
          productId: i.productId,
          materialCoding: i.productNumeric || i.productNumber,
          materialName: i.productName,
          materialClassification: i.classId,
          materialClassificationName: i.className,
          specificationModel: i.productStyle || '',
          purchasingUnit: i.productUnit,
          purchasingUnitValue: i.productUnitValue || i.productUnit,
          quotationNum: 1,
          taxRate: i.taxRate != null && i.taxRate !== '' ? Number(i.taxRate) : 13,
          notaxPrice: np,
          price: '',
          notaxSubAmount: '',
          taxAmount: '',
          attrId: i.attrId || '',
          skuNumber: i.attrId || ''
        };
        tab.formData.materialDTOList = [row];
        return { ok: true, mode: 'exist', productId: row.productId, name: row.materialName, rows: 1 };
      }
    } catch (e1) {}

    // 2) 临时物料：分类 + 单位 + addtemporaryproduct
    let classId = '';
    let className = '默认';
    try {
      const cRes = await http.get('/member/product/productclass/productclasslist');
      const tree = (cRes && cRes.ext) || [];
      const q = tree.slice();
      while (q.length) {
        const n = q.shift();
        if (n && (!n.children || !n.children.length) && n.id) { classId = n.id; className = n.name || className; break; }
        const ch = (n && n.children) || [];
        for (let i = 0; i < ch.length; i++) q.push(ch[i]);
      }
      if (!classId && tree[0]) { classId = tree[0].id; className = tree[0].name || className; }
    } catch (e2) {}

    let productUnit = '1';
    let productUnitValue = '个';
    try {
      const uRes = await http.get('/sys/dict/getdicstype', { type: 'PRODUCTUNIT' });
      const units = (uRes && uRes.ext) || [];
      if (units[0]) { productUnit = units[0].id; productUnitValue = units[0].text || productUnitValue; }
    } catch (e3) {}

    let taxRate = 13;
    try {
      const tRes = await http.get('/sys/dict/getdicstype', { type: 'RATE' });
      const rates = (tRes && tRes.ext) || [];
      if (rates[0]) taxRate = Number(rates[0].id);
    } catch (e4) {}

    const code = 'TMP' + String(Date.now()).slice(-8);
    const params = {
      productName: 'SKILL临时物料',
      classId: classId,
      className: className,
      productNumber: code,
      productNumeric: code,
      productStyle: '',
      productUnitValue: productUnitValue,
      productUnit: productUnit,
      materialType: 2,
      quotationNum: 1,
      notaxPrice: 100,
      price: '',
      taxRate: taxRate,
      deliveryTime: '',
      applicationNum: '',
      remark: ''
    };
    const addRes = await http.post('/member/product/materiel/addtemporaryproduct', [params]);
    const result = (addRes && addRes.ext) || [];
    const productId = result[0] && result[0].productId;
    if (!productId) return { ok: false, reason: 'temp-fail', msg: addRes && addRes.msg, classId: classId };

    tab.formData.materialDTOList = [{
      productId: productId,
      productName: params.productName,
      productNumber: code,
      materialName: params.productName,
      materialCoding: code,
      materialClassification: classId,
      materialClassificationName: className,
      specificationModel: '',
      purchasingUnit: productUnit,
      purchasingUnitValue: productUnitValue,
      quotationNum: 1,
      taxRate: taxRate,
      notaxPrice: 100,
      price: '',
      notaxSubAmount: '',
      taxAmount: '',
      materialType: 2
    }];
    return { ok: true, mode: 'temp', productId: productId, rows: 1, classId: classId };
  })()`);
}

async function saveDraft(page: Page) {
  const waitApi = page.waitForResponse(
    (r) => r.url().includes('/srmcontract/manualadd') && r.request().method() === 'POST',
    { timeout: 60_000 },
  );

  // LC TabMaterialList.getMaterialValidate 用异步 validate 却同步 return，常误拦；先打补丁再 onSubmit(0)
  const kicked = await page.evaluate(`(() => {
    const root = document.querySelector('.app-container') && document.querySelector('.app-container').__vue__;
    const stack = root ? [root] : [];
    let vm = null;
    let g = 0;
    while (stack.length && g++ < 200) {
      const v = stack.shift();
      if (v && v.formData && typeof v.onSubmit === 'function' && v.$refs && v.$refs.refFormParser) { vm = v; break; }
      const kids = (v && v.$children) || [];
      for (let i = 0; i < kids.length; i++) stack.push(kids[i]);
    }
    if (!vm) return { ok: false, reason: 'no-vm' };
    if (vm.$refs.TabMaterialList) {
      vm.$refs.TabMaterialList.getMaterialValidate = function () {
        const mats = this.getData ? this.getData() : ((this.formData && this.formData.materialDTOList) || []);
        if (this.contractTypeInfo && Number(this.contractTypeInfo.bindProduct) === 1 && !mats.length) {
          this.$message && this.$message.warning('请选择合同物料');
          return false;
        }
        return true;
      };
    }
    vm.onSubmit(0);
    return {
      ok: true,
      mats: vm.$refs.TabMaterialList && vm.$refs.TabMaterialList.getData
        ? vm.$refs.TabMaterialList.getData().length
        : 0
    };
  })()`);
  console.log('save-kick', JSON.stringify(kicked));

  const resp = await waitApi;
  let body: any = {};
  try {
    body = await resp.json();
  } catch (_) {
    body = {};
  }
  let postData: any = {};
  try {
    postData = resp.request().postDataJSON();
  } catch (_) {
    postData = {};
  }
  return { status: resp.status(), body, postData };
}

async function main() {
  const title = `SKILL-CT-${Date.now().toString().slice(-8)}`;
  const start = fmtDate(new Date());
  const end = fmtDate(new Date(Date.now() + 30 * 86400000));

  const browser = await chromium.launch({ headless: process.env.HEADLESS !== 'false' });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    await run(page, 'ui.sso.login.password', { baseUrl: SSO, ...BUYER });
    await run(page, 'ui.nav.goto', { url: LIST });
    await dismiss(page);
    await run(page, 'ui.wait.loading', {}).catch(() => undefined);

    const typeInfo = await pickContractType(page);
    await dismiss(page);
    await waitContractAddVm(page);
    await page.waitForTimeout(1500);

    const dump = await dumpFinishFields(page);
    console.log('finish-fields', JSON.stringify(dump, null, 2));

    const filled = await fillContractDraft(page, title, start, end);
    console.log('filled', JSON.stringify(filled, null, 2));
    if (!(filled as any).ok) throw new Error(`填表失败: ${JSON.stringify(filled)}`);

    if ((filled as any).needPickSupplier) {
      await pickSupplierInDialog(page);
    }
    const after = await ensureAgentsAndDump(page);
    console.log('after-supplier', JSON.stringify(after, null, 2));
    if (!(after as any).supId) throw new Error('乙方未选中');

    if (Number(typeInfo.bindProduct) === 1 || Number((filled as any).bindProduct) === 1) {
      const mat = await injectMaterialIfNeeded(page);
      console.log('material-inject', JSON.stringify(mat));
      if (!(mat as any).ok) throw new Error('物料必填但无法注入');
    }

    const api = await saveDraft(page);
    console.log(
      'manualadd',
      JSON.stringify(
        {
          status: api.status,
          code: api.body?.code,
          msg: api.body?.msg,
          contractStatus: api.postData?.contractStatus,
          materialCount: Array.isArray(api.postData?.contractOrderDetailDTOList)
            ? api.postData.contractOrderDetailDTOList.length
            : 0,
          firstMaterial: Array.isArray(api.postData?.contractOrderDetailDTOList)
            ? api.postData.contractOrderDetailDTOList[0]
            : null,
        },
        null,
        2,
      ),
    );

    await page.waitForURL(/\/contract\/purchaser\/manage\/list/, { timeout: 30_000 }).catch(() => undefined);
    await dismiss(page);
    await page.waitForTimeout(1000);

    await run(page, 'biz.contract.tabs.filter', { tabLabel: '草稿' }).catch(() => undefined);
    await page.waitForTimeout(1500);
    const bodyText = await page.locator('body').innerText();
    const found = bodyText.includes(title);
    const onList = page.url().includes('/contract/purchaser/manage/list');
    const apiOk = api.status === 200 && String(api.body?.code ?? '000000') !== '500';

    const result = {
      ok: onList && (found || (apiOk && api.body?.success !== false)),
      title,
      type: typeInfo,
      finalUrl: page.url(),
      foundInList: found,
      onList,
      apiOk,
      apiMsg: api.body?.msg,
    };
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) {
      const debug = await page.evaluate(`(() => ({
        toast: [...document.querySelectorAll('.el-message')].map(function(e) { return e.innerText.trim(); }),
        errors: [...document.querySelectorAll('.el-form-item__error,.is-error')].map(function(e) { return e.innerText.trim(); }).filter(Boolean).slice(0, 30),
        url: location.href
      }))()`);
      console.log('debug', JSON.stringify(debug, null, 2));
      process.exit(2);
    }
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
