/**
 * Dump 供应商端「物料」相关菜单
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
  await run(page, 'ui.sso.login.password', { baseUrl: SSO, username: '19710002017', password: 'a111111' });
  await page.waitForTimeout(3000);
  await run(page, 'ui.shell.dismissOverlay', {}).catch(() => undefined);
  await page.goto(`${PUR}/material/supplier/manage/list`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.waitForTimeout(5000);

  const dump = await page.evaluate(`(() => {
    function slim(nodes) {
      return (nodes || []).map((n) => ({
        name: n.menuName || (n.meta && n.meta.title) || n.name || n.title || '',
        path: n.path || n.route || '',
        children: slim(n.children || n.childList || []),
      })).filter((x) => x.name || x.path || (x.children && x.children.length));
    }
    function pickMenus(obj, depth) {
      if (!obj || depth > 6) return null;
      if (Array.isArray(obj) && obj[0] && (obj[0].menuName || obj[0].path || obj[0].children || obj[0].meta)) return obj;
      if (typeof obj !== 'object') return null;
      for (const k of ['menus', 'routes', 'addRoutes', 'sidebarRouters', 'permissionMenus']) {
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
    function find(nodes, re) {
      for (const n of nodes || []) {
        if (re.test(n.name || '')) return n;
        const h = find(n.children || [], re);
        if (h) return h;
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
    const all = slim(pickMenus(store, 0) || []);
    const mat = find(all, /物料/);
    const apqp = find(all, /APQP|PPAP|先进产品/);
    return {
      materialish: mat,
      apqp,
      top: all.map((x) => x.name).filter(Boolean),
      url: location.href,
    };
  })()`);

  const outPath = path.resolve('knowledge/flows/供应商/物料管理/_menu-scan.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(dump, null, 2), 'utf8');
  console.log(JSON.stringify(dump, null, 2).slice(0, 8000));
  await b.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
