/**
 * Dump 物料管理菜单：登录后从 Vuex / DOM 取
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
  await page.waitForTimeout(3000);
  await run(page, 'ui.shell.dismissOverlay', {}).catch(() => undefined);
  await page.goto(`${PUR}/material/manage/manage/list`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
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
    const mat = find(all, /物料管理/);
    // DOM sidebar
    const dom = [...document.querySelectorAll('.el-submenu, .el-menu-item')].map((el) => {
      const title = el.querySelector('.el-submenu__title, span') || el;
      return {
        text: (title.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40),
        cls: el.className,
      };
    }).filter((x) => x.text).slice(0, 120);
    return {
      hasStore: !!store,
      storeKeys: store ? Object.keys(store) : [],
      material: mat,
      allTop: all.map((x) => x.name),
      dom,
      url: location.href,
    };
  })()`);

  // expand 物料管理 via DOM clicks and collect submenu texts
  await page.locator('.el-submenu').filter({ hasText: /物料管理/ }).locator('.el-submenu__title').first().click({ force: true }).catch(() => undefined);
  await page.waitForTimeout(800);
  const nested = await page.evaluate(`(() => {
    const root = [...document.querySelectorAll('.el-submenu')].find((el) => /物料管理/.test(el.textContent || ''));
    if (!root) return { err: 'no root' };
    function walk(el, depth) {
      const out = [];
      const title = el.querySelector(':scope > .el-submenu__title');
      const name = title ? (title.textContent || '').replace(/\\s+/g, ' ').trim() : (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40);
      const items = [...el.querySelectorAll(':scope > .el-menu > .el-menu-item, :scope > ul > .el-menu-item')];
      const subs = [...el.querySelectorAll(':scope > .el-menu > .el-submenu, :scope > ul > .el-submenu')];
      const node = { name, depth, items: items.map((i) => ({
        text: (i.textContent || '').replace(/\\s+/g, ' ').trim(),
        href: i.getAttribute('href') || (i.querySelector('a') && i.querySelector('a').getAttribute('href')) || '',
        index: i.getAttribute('index') || '',
      })), children: [] };
      for (const s of subs) node.children.push(walk(s, depth + 1));
      return node;
    }
    return walk(root, 0);
  })()`);

  // open each second-level and capture
  const openAll = await page.evaluate(`(async () => {
    const root = [...document.querySelectorAll('.el-submenu')].find((el) => {
      const t = el.querySelector(':scope > .el-submenu__title');
      return t && /^\\s*物料管理/.test((t.textContent || '').trim());
    });
    if (!root) return { err: 'no' };
    const titles = [...root.querySelectorAll('.el-submenu__title')];
    for (const t of titles) { t.click(); await new Promise((r) => setTimeout(r, 200)); }
    await new Promise((r) => setTimeout(r, 500));
    const leaves = [...root.querySelectorAll('.el-menu-item')].map((i) => ({
      text: (i.textContent || '').replace(/\\s+/g, ' ').trim(),
      index: i.getAttribute('index') || '',
      href: i.getAttribute('href') || '',
    }));
    return { leaves };
  })()`);

  const out = { dump, nested, openAll };
  const outPath = path.resolve('knowledge/flows/采购商/物料管理/_menu-scan.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');
  console.log(JSON.stringify(out, null, 2).slice(0, 12000));
  await b.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
