import type { SkillDefinition } from '../types';
import {
  clickButton,
  fillByLabel,
  formItemByLabel,
  radioByLabel,
  selectByLabel,
  tableRowByText,
  tableRows,
  visibleDialog,
  visibleDrawer,
  visibleMessageBox,
  waitLoadingGone,
} from './element-ui';

function ok(data?: Record<string, unknown>) {
  return { status: 'ok' as const, data };
}

function err(errorCode: string, message: string) {
  return { status: 'error' as const, errorCode, message };
}

export const ithUiSkills: SkillDefinition[] = [
  {
    skillId: 'ui.sso.login.password',
    version: '1.0.0',
    description: 'ITH SSO 用户名密码登录',
    handler: async ({ page }, args) => {
      const username = String(args.username || args.authid || '');
      const password = String(args.password || args.sec || '');
      if (!username || !password) return err('INVALID_ARGS', '缺少 username/password');
      if (args.baseUrl) await page.goto(String(args.baseUrl));
      await page.getByPlaceholder('请输入账号').fill(username);
      await page.getByPlaceholder('请输入密码').fill(password);
      await page.getByRole('button', { name: '登录' }).click();
      await page.waitForURL(/purchase\.|platform|organization|scene|admin/, { timeout: 60_000 }).catch(() => undefined);
      await waitLoadingGone(page);
      return ok({ url: page.url() });
    },
  },
  {
    skillId: 'ui.sso.login.sms',
    version: '1.0.0',
    description: 'ITH SSO 短信验证码登录',
    handler: async ({ page }, args) => {
      const phone = String(args.phone || '');
      const code = String(args.code || '');
      if (!phone || !code) return err('INVALID_ARGS', '缺少 phone/code');
      await page.getByRole('tab', { name: /验证码登录/ }).click().catch(() => undefined);
      await page.getByPlaceholder('请输入手机号码').fill(phone);
      await page.getByPlaceholder('请输入验证码').fill(code);
      await page.getByRole('button', { name: '登录' }).click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.sso.login.tab',
    version: '1.0.0',
    description: '切换登录页 Tab',
    handler: async ({ page }, args) => {
      const tabLabel = String(args.tabLabel || '');
      if (!tabLabel) return err('INVALID_ARGS', '缺少 tabLabel');
      await page.getByRole('tab', { name: tabLabel }).click();
      return ok();
    },
  },
  {
    skillId: 'ui.sso.platform.enter',
    version: '1.0.0',
    description: '选择平台并进入系统',
    handler: async ({ page }, args) => {
      const platformName = args.platformName ? String(args.platformName) : '';
      if (platformName) {
        await page.locator('.platform-item, .el-card, .card').filter({ hasText: platformName }).first().click();
      }
      await page.getByRole('button', { name: '进入系统' }).first().click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.sso.organization.select',
    version: '1.0.0',
    description: '选择组织',
    handler: async ({ page }, args) => {
      const orgName = String(args.orgName || '');
      if (!orgName) return err('INVALID_ARGS', '缺少 orgName');
      await page.getByText(orgName, { exact: false }).first().click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.sso.scene.select',
    version: '1.0.0',
    description: '选择场景',
    handler: async ({ page }, args) => {
      const sceneName = String(args.sceneName || '');
      if (!sceneName) return err('INVALID_ARGS', '缺少 sceneName');
      await page.getByText(sceneName, { exact: false }).first().click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.admin.login.password',
    version: '1.0.0',
    description: 'ITH Admin 用户名密码登录',
    handler: async ({ page }, args) => {
      const username = String(args.username || args.authid || '');
      const password = String(args.password || args.sec || '');
      if (!username || !password) return err('INVALID_ARGS', '缺少 username/password');
      if (args.baseUrl) await page.goto(String(args.baseUrl));
      await page.getByPlaceholder('请输入账号').fill(username);
      await page.getByPlaceholder('请输入密码').fill(password);
      await page.getByRole('button', { name: '登录' }).click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.shell.dismissOverlay',
    version: '1.0.0',
    description: '关闭右侧面板/抽屉/遮罩等浮层',
    handler: async ({ page }) => {
      await page.keyboard.press('Escape').catch(() => undefined);
      await page.evaluate(() => {
        document.querySelectorAll('.rightPanel-container').forEach((el) => {
          (el as HTMLElement).style.display = 'none';
          (el as HTMLElement).style.pointerEvents = 'none';
        });
        document.querySelectorAll('.rightPanel-container .el-drawer__container').forEach((el) => {
          (el as HTMLElement).style.display = 'none';
          (el as HTMLElement).style.pointerEvents = 'none';
        });
        document.body.classList.remove('el-popup-parent--hidden');
        document.body.style.overflow = '';
      });
      return ok();
    },
  },
  {
    skillId: 'ui.wait.loading',
    version: '1.0.0',
    description: '等待 Element loading 消失',
    handler: async ({ page }, args) => {
      await waitLoadingGone(page, Number(args.timeout || 30_000));
      return ok();
    },
  },
  {
    skillId: 'ui.nav.goto',
    version: '1.0.0',
    description: '打开指定 URL',
    handler: async ({ page }, args) => {
      const url = String(args.url || args.path || '');
      if (!url) return err('INVALID_ARGS', '缺少 url/path');
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await waitLoadingGone(page);
      return ok({ url: page.url() });
    },
  },
  {
    skillId: 'ui.nav.menu.click',
    version: '1.0.0',
    description: '按标题路径点击侧边栏菜单',
    handler: async ({ page }, args) => {
      const titles = Array.isArray(args.titles) ? args.titles.map(String) : String(args.title || '').split('/').filter(Boolean);
      if (!titles.length) return err('INVALID_ARGS', '缺少 titles');
      const sidebar = page.locator('.sidebar-container');
      for (const title of titles) {
        await sidebar.getByText(title, { exact: false }).first().click();
        await page.waitForTimeout(200);
      }
      await waitLoadingGone(page);
      return ok({ titles });
    },
  },
  {
    skillId: 'ui.nav.menu.search',
    version: '1.0.0',
    description: '菜单快捷搜索跳转',
    handler: async ({ page }, args) => {
      const query = String(args.query || '');
      if (!query) return err('INVALID_ARGS', '缺少 query');
      await page.locator('#guide-header-search').click();
      await page.getByPlaceholder('菜单快捷搜索').fill(query);
      await page.locator('.el-autocomplete-suggestion, .el-select-dropdown, .el-scrollbar').getByText(query, { exact: false }).first().click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.nav.hamburger.toggle',
    version: '1.0.0',
    description: '折叠/展开侧边栏',
    handler: async ({ page }) => {
      await page.locator('#guide-hamburger-container').click();
      return ok();
    },
  },
  {
    skillId: 'ui.nav.tags.click',
    version: '1.0.0',
    description: '点击 TagsView 标签',
    handler: async ({ page }, args) => {
      const title = String(args.title || '');
      if (!title) return err('INVALID_ARGS', '缺少 title');
      await page.locator('#tags-view-container .tags-view-item').filter({ hasText: title }).first().click();
      return ok();
    },
  },
  {
    skillId: 'ui.nav.tags.close',
    version: '1.0.0',
    description: '关闭 TagsView 标签',
    handler: async ({ page }, args) => {
      const title = String(args.title || '');
      if (!title) return err('INVALID_ARGS', '缺少 title');
      const tag = page.locator('#tags-view-container .tags-view-item').filter({ hasText: title }).first();
      await tag.locator('.el-icon-close').click();
      return ok();
    },
  },
  {
    skillId: 'ui.nav.firstMenu.switch',
    version: '1.0.0',
    description: '切换一级子系统菜单',
    handler: async ({ page }, args) => {
      const name = String(args.name || '');
      if (!name) return err('INVALID_ARGS', '缺少 name');
      await page.locator('#guide-frist-menu').click();
      await page.getByText(name, { exact: false }).first().click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.nav.org.switch',
    version: '1.0.0',
    description: '切换组织',
    handler: async ({ page }, args) => {
      const orgName = String(args.orgName || '');
      if (!orgName) return err('INVALID_ARGS', '缺少 orgName');
      await page.locator('.navbar, .right-menu').getByText(/组织|企业/).first().click().catch(async () => {
        await page.locator('.el-dropdown').first().click();
      });
      await page.getByText(orgName, { exact: false }).first().click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.tabs.select',
    version: '1.0.0',
    description: '选择页面 Tab',
    handler: async ({ page }, args) => {
      const tabName = String(args.tabName || '');
      if (!tabName) return err('INVALID_ARGS', '缺少 tabName');
      await page.getByRole('tab', { name: tabName }).click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.search.click',
    version: '1.0.0',
    description: '点击查询',
    handler: async ({ page }) => {
      await clickButton(page, '查询');
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.search.reset',
    version: '1.0.0',
    description: '点击重置',
    handler: async ({ page }) => {
      await clickButton(page, '重置');
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.search.fillField',
    version: '1.0.0',
    description: '按标签填写搜索字段',
    handler: async ({ page }, args) => {
      const label = String(args.label || '');
      const value = String(args.value || '');
      if (!label) return err('INVALID_ARGS', '缺少 label');
      await fillByLabel(page, label, value);
      return ok();
    },
  },
  {
    skillId: 'ui.select.option',
    version: '1.0.0',
    description: '按标签选择下拉项',
    handler: async ({ page }, args) => {
      const label = String(args.label || '');
      const option = String(args.option || '');
      if (!label || !option) return err('INVALID_ARGS', '缺少 label/option');
      const scope = (await visibleDrawer(page).count()) > 0
        ? visibleDrawer(page)
        : page.locator('.app-container').first();
      await selectByLabel(page, scope, label, option);
      return ok();
    },
  },
  {
    skillId: 'ui.radio.select',
    version: '1.0.0',
    description: '按标签选择单选项',
    handler: async ({ page }, args) => {
      const label = String(args.label || '');
      const option = String(args.option || '');
      if (!label || !option) return err('INVALID_ARGS', '缺少 label/option');
      const drawer = visibleDrawer(page);
      const inDrawer = (await drawer.count()) > 0
        && (await drawer.locator('.el-form-item, .th-desc-item, [class*="desc-item"]').filter({ hasText: label }).count()) > 0;
      const scope = inDrawer ? drawer : page.locator('.app-container').first();
      await radioByLabel(scope, label, option);
      return ok();
    },
  },
  {
    skillId: 'ui.button.click',
    version: '1.0.0',
    description: '点击按钮（可等待弹窗/抽屉）',
    handler: async ({ page }, args) => {
      const name = String(args.name || args.buttonName || '');
      const wait = String(args.wait || '');
      if (!name) return err('INVALID_ARGS', '缺少 name');
      await page.evaluate(() => {
        document.querySelectorAll('.rightPanel-container').forEach((el) => {
          (el as HTMLElement).style.display = 'none';
        });
      });
      const btn = page.locator('.app-container').getByRole('button', { name }).first();
      await btn.scrollIntoViewIfNeeded().catch(() => undefined);
      await btn.click({ force: true });
      if (wait === 'drawer') {
        await page.locator('.el-drawer:visible, .el-dialog:visible').last().waitFor({ state: 'visible', timeout: 15_000 });
      }
      if (wait === 'dialog') await visibleDialog(page).waitFor({ state: 'visible', timeout: 15_000 });
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.cascader.select',
    version: '1.0.0',
    description: '按标签选择级联/树形选项（物料分类等）',
    handler: async ({ page }, args) => {
      const label = String(args.label || '');
      const option = String(args.option || '');
      if (!label || !option) return err('INVALID_ARGS', '缺少 label/option');
      const root = (await visibleDrawer(page).count()) > 0
        ? visibleDrawer(page)
        : page.locator('.app-container').first();
      const formItem = root.locator('.el-form-item, .th-desc-item').filter({ hasText: label }).first();
      await formItem.scrollIntoViewIfNeeded();
      const input = formItem.locator('input').first();
      await input.click({ force: true });
      await page.waitForTimeout(500);
      // 优先精确匹配级联下拉；打不开时用输入过滤
      const opened = await page.locator('.el-cascader__dropdown, .el-popper .el-cascader-panel').count();
      if (!opened) {
        await input.fill(option, { force: true });
        await page.waitForTimeout(400);
      }
      const clicked = await page.evaluate((opt) => {
        const nodes = [...document.querySelectorAll('.el-cascader-node, .el-select-dropdown__item, [role="menuitem"]')];
        const visibleNodes = nodes.filter((n) => {
          const rect = (n as HTMLElement).getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        });
        const pool = visibleNodes.length ? visibleNodes : nodes;
        const target = pool.find((n) => (n.textContent || '').replace(/\s+/g, '').includes(opt.replace(/\s+/g, '')));
        if (!target) return `missing:count=${nodes.length};sample=${nodes.slice(0, 5).map((n) => (n.textContent || '').trim()).join('|')}`;
        const labelEl = target.querySelector('.el-cascader-node__label') as HTMLElement | null;
        (labelEl || target as HTMLElement).click();
        // 叶子节点可能需要点 radio
        const radio = target.querySelector('.el-radio__original, .el-cascader-node__prefix') as HTMLElement | null;
        radio?.click();
        return 'ok';
      }, option);
      if (clicked !== 'ok') return err('OPTION_NOT_FOUND', `未找到选项：${option} (${clicked})`);
      await page.keyboard.press('Enter').catch(() => undefined);
      await waitLoadingGone(page);
      const selected = await formItem.locator('input').first().inputValue().catch(() => '');
      if (!selected) return err('SELECT_EMPTY', `级联选择后仍为空：${option}`);
      return ok({ selected });
    },
  },
  {
    skillId: 'ui.datepicker.set',
    version: '1.0.0',
    description: '按标签设置日期',
    handler: async ({ page }, args) => {
      const label = String(args.label || '');
      const value = String(args.value || '');
      if (!label || !value) return err('INVALID_ARGS', '缺少 label/value');
      const scope = (await visibleDrawer(page).count()) > 0
        ? visibleDrawer(page)
        : page.locator('.app-container').first();
      const item = scope.locator('.el-form-item, .th-desc-item, [class*="desc-item"]').filter({ hasText: label }).first();
      const input = item.locator('.el-date-editor input, input').first();
      await input.click({ force: true });
      await input.fill(value, { force: true });
      await input.press('Enter');
      await page.keyboard.press('Escape').catch(() => undefined);
      return ok();
    },
  },
  {
    skillId: 'ui.table.wait',
    version: '1.0.0',
    description: '等待表格可见',
    handler: async ({ page }) => {
      await page.locator('.el-table:visible').first().waitFor({ state: 'visible' });
      await waitLoadingGone(page);
      return ok({ rows: await tableRows(page).count() });
    },
  },
  {
    skillId: 'ui.table.row.clickAction',
    version: '1.0.0',
    description: '表格行内操作按钮',
    handler: async ({ page }, args) => {
      const rowText = String(args.rowText || '');
      const action = String(args.action || '');
      if (!rowText || !action) return err('INVALID_ARGS', '缺少 rowText/action');
      const row = tableRowByText(page, rowText);
      await row.getByRole('button', { name: action }).first().click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.table.row.select',
    version: '1.0.0',
    description: '勾选表格行',
    handler: async ({ page }, args) => {
      const rowText = String(args.rowText || '');
      if (!rowText) return err('INVALID_ARGS', '缺少 rowText');
      await tableRowByText(page, rowText).locator('.el-checkbox').first().click();
      return ok();
    },
  },
  {
    skillId: 'ui.table.batchAction',
    version: '1.0.0',
    description: '工具栏批量操作',
    handler: async ({ page }, args) => {
      const action = String(args.action || '');
      if (!action) return err('INVALID_ARGS', '缺少 action');
      await clickButton(page, action);
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.pagination.next',
    version: '1.0.0',
    description: '表格下一页',
    handler: async ({ page }) => {
      await page.locator('.el-pagination .btn-next').first().click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.pagination.goto',
    version: '1.0.0',
    description: '跳转到指定页码',
    handler: async ({ page }, args) => {
      const pageNo = String(args.page || '');
      if (!pageNo) return err('INVALID_ARGS', '缺少 page');
      await page.locator('.el-pagination').getByText(pageNo, { exact: true }).first().click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.dialog.openByButton',
    version: '1.0.0',
    description: '通过按钮打开弹窗',
    handler: async ({ page }, args) => {
      const buttonName = String(args.buttonName || '');
      if (!buttonName) return err('INVALID_ARGS', '缺少 buttonName');
      await clickButton(page, buttonName);
      await visibleDialog(page).waitFor({ state: 'visible' });
      return ok();
    },
  },
  {
    skillId: 'ui.dialog.confirm',
    version: '1.0.0',
    description: '确认可见弹窗',
    handler: async ({ page }, args) => {
      const btnName = String(args.btnName || '确定');
      const dialog = visibleDialog(page);
      await dialog.getByRole('button', { name: btnName }).click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.dialog.cancel',
    version: '1.0.0',
    description: '取消可见弹窗',
    handler: async ({ page }) => {
      const dialog = visibleDialog(page);
      await dialog.getByRole('button', { name: /取消|关闭/ }).first().click();
      return ok();
    },
  },
  {
    skillId: 'ui.drawer.confirm',
    version: '1.0.0',
    description: '确认可见抽屉',
    handler: async ({ page }, args) => {
      const btnName = String(args.btnName || '确定');
      const drawer = visibleDrawer(page);
      const btn = page.locator('.el-drawer:visible, .el-dialog__wrapper:visible, .th-dialog:visible')
        .getByRole('button', { name: btnName })
        .last();
      if (await btn.count()) {
        await btn.click({ force: true });
      } else {
        await drawer.getByRole('button', { name: btnName }).click({ force: true });
      }
      await waitLoadingGone(page);
      await page.waitForTimeout(500);
      const toast = await page.locator('.el-message').allTextContents();
      const errors = await page.locator('.el-drawer:visible .el-form-item__error, .el-dialog:visible .el-form-item__error').allTextContents();
      const meaningful = errors.map((e) => e.trim()).filter(Boolean);
      if (meaningful.length) return err('FORM_INVALID', `抽屉校验失败：${meaningful.join('; ')}`);
      return ok({ toast, errors: meaningful });
    },
  },
  {
    skillId: 'ui.messagebox.confirm',
    version: '1.0.0',
    description: '确认 MessageBox',
    handler: async ({ page }) => {
      await visibleMessageBox(page).getByRole('button', { name: '确定' }).click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.form.fillByLabel',
    version: '1.0.0',
    description: '按标签填写表单',
    handler: async ({ page }, args) => {
      const label = String(args.label || '');
      const value = String(args.value || '');
      if (!label) return err('INVALID_ARGS', '缺少 label');
      const drawer = visibleDrawer(page);
      const inDrawer = (await drawer.count()) > 0
        && (await drawer.locator('.el-form-item, .th-desc-item').filter({ hasText: label }).count()) > 0;
      const scope = inDrawer ? drawer : page.locator('.app-container').first();
      await fillByLabel(scope, label, value);
      return ok();
    },
  },
  {
    skillId: 'ui.form.submit',
    version: '1.0.0',
    description: '点击提交/保存',
    handler: async ({ page }, args) => {
      const btnName = String(args.btnName || '提交');
      const scope = (await visibleDialog(page).count()) > 0 ? visibleDialog(page) : page.locator('.app-container').first();
      const before = page.url();
      await scope.getByRole('button', { name: btnName }).first().click({ force: true });
      await waitLoadingGone(page);
      await page.waitForTimeout(800);
      const toast = await page.locator('.el-message').allTextContents();
      const errors = await page.locator('.app-container .el-form-item__error, .app-container .is-error .el-form-item__label').allTextContents();
      const after = page.url();
      if (after === before && errors.length) {
        return err('FORM_INVALID', `表单校验失败：${errors.join('; ')}`);
      }
      return ok({ url: after, toast, errors });
    },
  },
  {
    skillId: 'ui.tree.selectNode',
    version: '1.0.0',
    description: '选择树节点',
    handler: async ({ page }, args) => {
      const nodeLabel = String(args.nodeLabel || '');
      if (!nodeLabel) return err('INVALID_ARGS', '缺少 nodeLabel');
      await page.locator('.el-tree-node__label').filter({ hasText: nodeLabel }).first().click();
      return ok();
    },
  },
  {
    skillId: 'ui.upload.file',
    version: '1.0.0',
    description: '上传文件',
    handler: async ({ page }, args) => {
      const filePath = String(args.filePath || '');
      if (!filePath) return err('INVALID_ARGS', '缺少 filePath');
      const scope = (await visibleDialog(page).count()) > 0 ? visibleDialog(page) : page;
      await scope.locator('input[type="file"]').first().setInputFiles(filePath);
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.switch.set',
    version: '1.0.0',
    description: '设置开关状态',
    handler: async ({ page }, args) => {
      const on = Boolean(args.on);
      const rowText = args.rowText ? String(args.rowText) : '';
      const sw = rowText
        ? tableRowByText(page, rowText).locator('.el-switch').first()
        : page.locator('.el-switch').first();
      const isOn = await sw.evaluate((el) => el.classList.contains('is-checked'));
      if (isOn !== on) await sw.click();
      return ok();
    },
  },
  {
    skillId: 'ui.popover.moreAction',
    version: '1.0.0',
    description: '行内更多操作',
    handler: async ({ page }, args) => {
      const rowText = String(args.rowText || '');
      const action = String(args.action || '');
      if (!rowText || !action) return err('INVALID_ARGS', '缺少 rowText/action');
      const row = tableRowByText(page, rowText);
      await row.getByText('更多').first().click();
      await page.locator('.el-popover:visible, .tabel-oper-more__popover:visible').getByText(action).first().click();
      await waitLoadingGone(page);
      return ok();
    },
  },
  {
    skillId: 'ui.toast.expect',
    version: '1.0.0',
    description: '断言 Toast 消息',
    handler: async ({ page }, args) => {
      const text = String(args.text || '');
      if (!text) return err('INVALID_ARGS', '缺少 text');
      const toast = page.locator('.el-message:visible').filter({ hasText: text });
      await toast.first().waitFor({ state: 'visible', timeout: 10_000 });
      return ok();
    },
  },
];
