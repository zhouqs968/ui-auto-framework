import type { SkillDefinition } from '../types';
import { clickButton, tableRowByText, waitLoadingGone, visibleMessageBox } from './element-ui';

function ok(data?: Record<string, unknown>) {
  return { status: 'ok' as const, data };
}

function err(errorCode: string, message: string) {
  return { status: 'error' as const, errorCode, message };
}

async function openToolbar(page: import('@playwright/test').Page, name: string | RegExp) {
  await clickButton(page, name);
  await waitLoadingGone(page);
}

async function rowAction(page: import('@playwright/test').Page, rowText: string, action: string) {
  await tableRowByText(page, rowText).getByRole('button', { name: action }).first().click();
  await waitLoadingGone(page);
}

export const ithBizSkills: SkillDefinition[] = [
  {
    skillId: 'biz.supplier.list.openCreate',
    version: '1.0.0',
    description: '供应商列表打开新增',
    handler: async ({ page }) => {
      await openToolbar(page, '新增');
      return ok();
    },
  },
  {
    skillId: 'biz.supplier.row.audit',
    version: '1.0.0',
    description: '供应商行审核',
    handler: async ({ page }, args) => {
      const rowKey = String(args.rowKey || '');
      if (!rowKey) return err('INVALID_ARGS', '缺少 rowKey');
      await rowAction(page, rowKey, '审核');
      return ok();
    },
  },
  {
    skillId: 'biz.supplier.row.score',
    version: '1.0.0',
    description: '供应商行评分',
    handler: async ({ page }, args) => {
      const rowKey = String(args.rowKey || '');
      if (!rowKey) return err('INVALID_ARGS', '缺少 rowKey');
      await rowAction(page, rowKey, '评分');
      return ok();
    },
  },
  {
    skillId: 'biz.order.list.create',
    version: '1.0.0',
    description: '创建采购订单',
    handler: async ({ page }) => {
      await openToolbar(page, /创建订单|新增/);
      return ok();
    },
  },
  {
    skillId: 'biz.order.row.confirm',
    version: '1.0.0',
    description: '确认订单',
    handler: async ({ page }, args) => {
      const orderNo = String(args.orderNo || '');
      if (!orderNo) return err('INVALID_ARGS', '缺少 orderNo');
      await rowAction(page, orderNo, '确认订单');
      return ok();
    },
  },
  {
    skillId: 'biz.order.row.receive',
    version: '1.0.0',
    description: '确认收货',
    handler: async ({ page }, args) => {
      const orderNo = String(args.orderNo || '');
      if (!orderNo) return err('INVALID_ARGS', '缺少 orderNo');
      await rowAction(page, orderNo, '确认收货');
      if (await visibleMessageBox(page).count()) {
        await visibleMessageBox(page).getByRole('button', { name: '确定' }).click();
      }
      return ok();
    },
  },
  {
    skillId: 'biz.order.row.detail',
    version: '1.0.0',
    description: '打开订单详情',
    handler: async ({ page }, args) => {
      const orderNo = String(args.orderNo || '');
      if (!orderNo) return err('INVALID_ARGS', '缺少 orderNo');
      const row = tableRowByText(page, orderNo);
      const detailBtn = row.getByRole('button', { name: /订单详情|详情|查看/ });
      if (await detailBtn.count()) await detailBtn.first().click();
      else await row.getByText(orderNo).first().click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'biz.contract.list.create',
    version: '1.0.0',
    description: '新增合同（打开选类型弹窗）',
    handler: async ({ page }) => {
      await openToolbar(page, '新增');
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'biz.contract.tabs.filter',
    version: '1.0.0',
    description: '切换合同状态 Tab',
    handler: async ({ page }, args) => {
      const tabLabel = String(args.tabLabel || '');
      if (!tabLabel) return err('INVALID_ARGS', '缺少 tabLabel');
      await page.getByRole('tab', { name: tabLabel }).click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'biz.contract.row.invalid',
    version: '1.0.0',
    description: '作废合同',
    handler: async ({ page }, args) => {
      const rowKey = String(args.rowKey || '');
      if (!rowKey) return err('INVALID_ARGS', '缺少 rowKey');
      await rowAction(page, rowKey, '作废');
      if (await visibleMessageBox(page).count()) {
        await visibleMessageBox(page).getByRole('button', { name: '确定' }).click();
      }
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'biz.bidding.row.audit',
    version: '1.0.0',
    description: '招标项目审核',
    handler: async ({ page }, args) => {
      const rowKey = String(args.rowKey || '');
      if (!rowKey) return err('INVALID_ARGS', '缺少 rowKey');
      await rowAction(page, rowKey, '审核');
      return ok();
    },
  },
  {
    skillId: 'biz.material.tabs.mode',
    version: '1.0.0',
    description: '切换正式/临时物料 Tab',
    handler: async ({ page }, args) => {
      const mode = String(args.mode || '正式物料');
      await page.getByRole('tab', { name: mode }).click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'biz.material.list.publish',
    version: '1.0.0',
    description: '发布物料',
    handler: async ({ page }) => {
      await openToolbar(page, '发布物料');
      return ok();
    },
  },
  {
    skillId: 'biz.material.list.import',
    version: '1.0.0',
    description: '导入物料',
    handler: async ({ page }) => {
      await openToolbar(page, '导入物料');
      return ok();
    },
  },
  {
    skillId: 'biz.material.row.edit',
    version: '1.0.0',
    description: '编辑物料',
    handler: async ({ page }, args) => {
      const name = String(args.name || '');
      if (!name) return err('INVALID_ARGS', '缺少 name');
      await rowAction(page, name, '编辑');
      return ok();
    },
  },
  {
    skillId: 'biz.asset.list.create',
    version: '1.0.0',
    description: '资产列表新增',
    handler: async ({ page }) => {
      await openToolbar(page, '新增');
      return ok({ type: 'create' });
    },
  },
  {
    skillId: 'biz.quality.8d.create',
    version: '1.0.0',
    description: '新增 8D 报告',
    handler: async ({ page }) => {
      await openToolbar(page, '新增');
      return ok();
    },
  },
  {
    skillId: 'biz.finance.invoice.audit',
    version: '1.0.0',
    description: '发票审核',
    handler: async ({ page }, args) => {
      const rowKey = String(args.rowKey || '');
      if (!rowKey) return err('INVALID_ARGS', '缺少 rowKey');
      await rowAction(page, rowKey, '审核');
      return ok();
    },
  },
  {
    skillId: 'biz.portal.open',
    version: '1.0.0',
    description: '打开门户路径',
    handler: async ({ page }, args) => {
      const path = String(args.path || '/view/home');
      await page.goto(path);
      await waitLoadingGone(page);
      return ok({ path });
    },
  },
  {
    skillId: 'biz.mall.open',
    version: '1.0.0',
    description: '进入商城首页',
    handler: async ({ page }, args) => {
      if (args.path) {
        await page.goto(String(args.path));
      } else {
        const entry = page.getByText(/商城|前台门户/).first();
        if (await entry.count()) await entry.click();
        else await page.goto('/mall/home');
      }
      await waitLoadingGone(page);
      return ok();
    },
  },
];
