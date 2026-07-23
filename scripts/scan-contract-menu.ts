/**
 * Dump 合同管理菜单：登录后从 Vuex / DOM 取
 */
import { chromium } from '@playwright/test';
import { skillRegistry } from '../src/skills/registry';
import fs from 'node:fs';
import path from 'node:path';

const SSO = 'http://sso.ith-test.srmcloud.com/';
const PUR = 'http://purchase.ith-test.srmcloud.com/purchaseview';

async function run(page: any, id: string, args: Record<string, unknown> = {}) {
  const s = skillRegistry.get(id)!;
  const r = await s.handler({ page }, args);
  if (r.status === 'error') throw new Error(r.message);
}

async function main() {
  const b = await chromium.launch({ headless: true });
  const page = await b.newPage();
  await run(page, 'ui.sso.login.password', { baseUrl: SSO, username: '18256563133', password: 'a111111' });
  await page.waitUntil?.('networkidle').catch(() => undefined);
  await page.waitForTimeout(3000);
  await run(page, 'ui.shell.dismissOverlay', {}).catch(() => undefined);
  await page.goto(`${PUR}/contract/purchaser/manage/list`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.waitForTimeout(5000);
  await run(page, 'ui.shell.dismissOverlay', {}).catch(() => undefined);

  const dump = await page.evaluate(`(() => {
    function pickMenus(obj, depth) {
      if (!obj || depth > 6) return null;
      if (Array.isArray(obj) && obj[0] && (obj[0].menuName || obj[0].name || obj[0].path || obj[0].children)) return obj;
      if (typeof obj !== 'object') return null;
      for (const k of ['menus', 'routes', 'addRoutes', 'sidebarRouters', 'topbarRouters', 'permissionMenus', 'menuList']) {
        if (obj[k]) {
          const hit = pickMenus(obj[k], depth + 1);
          if (hit) return hit;
        }
      }
      for (const k of Object.keys(obj)) {
        const hit = pickMenus(obj[k], depth + 1);
        if (hit) return hit;
      }
      return null;
    }
    let store = null;
    const app = document.querySelector('#app');
    let v = app && app.__vue__;
    let g = 0;
    while (v && g++ < 40) {
      if (v.$store) { store = v.$store.state; break; }
      v = v.$parent;
    }
    const menus = pickMenus(store, 0);
    function slim(nodes) {
      return (nodes || []).map((n) => ({
        name: n.menuName || n.meta && n.meta.title || n.name || n.title || '',
        path: n.path || n.route || '',
        component: n.component || (n.meta && n.meta.component) || '',
        children: slim(n.children || n.childList || []),
      })).filter((x) => x.name || x.path || (x.children && x.children.length));
    }
    function find(nodes, re) {
      for (const n of nodes || []) {
        if (re.test(n.name || '')) return n;
        const h = find(n.children || [], re);
        if (h) return h;
      }
      return null;
    }
    const all = slim(menus || []);
    const contract = find(all, /合同管理/);
    // float sub menu
    const float = [...document.querySelectorAll('.float-sub-menu, .float-menu, [class*="float"]')].map((el) => ({
      cls: el.className,
      text: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 200),
    })).filter((x) => /合同/.test(x.text)).slice(0, 20);
    // try click 合同管理 first menu
    const firstMenus = [...document.querySelectorAll('.first-menu-item, .sidebar-logo-container ~ * .el-menu-item, .top-menu .el-menu-item, [class*="firstMenu"]')].map((el) => (el.textContent || '').replace(/\\s+/g, ' ').trim()).filter(Boolean).slice(0, 40);
    return {
      hasStore: !!store,
      storeKeys: store ? Object.keys(store) : [],
      contract,
      allTop: all.map((x) => ({ name: x.name, path: x.path, childCount: (x.children || []).length })),
      float,
      firstMenus,
      url: location.href,
    };
  })()`);

  const out = path.join('knowledge/flows/采购商/合同管理', '_menu-scan.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(dump, null, 2), 'utf8');
  console.log(JSON.stringify(dump, null, 2));
  await b.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
