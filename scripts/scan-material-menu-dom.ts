/**
 * 从顶栏/侧栏「物料管理」mega-menu DOM 抓真实展示菜单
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
  await page.waitForTimeout(2500);
  await run(page, 'ui.shell.dismissOverlay', {}).catch(() => undefined);
  await page.goto(`${PUR}/material/manage/classify`, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  await page.waitForTimeout(4000);
  await run(page, 'ui.shell.dismissOverlay', {}).catch(() => undefined);

  // hover/click 物料管理 to open mega menu
  const triggers = [
    page.locator('.sidebar-container, .el-menu').getByText('物料管理', { exact: true }).first(),
    page.getByRole('menuitem', { name: '物料管理' }).first(),
    page.locator('span, li, div').filter({ hasText: /^物料管理$/ }).first(),
  ];
  for (const t of triggers) {
    if (await t.count()) {
      await t.hover({ force: true }).catch(() => undefined);
      await t.click({ force: true }).catch(() => undefined);
      await page.waitForTimeout(800);
      break;
    }
  }

  const mega = await page.evaluate(`(() => {
    // find panel that contains 物料维护 + 发布物料
    const all = [...document.querySelectorAll('div, section, ul')];
    let panel = null;
    for (const el of all) {
      const t = (el.innerText || '').replace(/\\s+/g, ' ');
      if (t.includes('物料维护') && t.includes('发布物料') && t.includes('物料设置') && t.length < 2500) {
        if (!panel || el.querySelectorAll('*').length < panel.querySelectorAll('*').length) panel = el;
      }
    }
    if (!panel) {
      // fallback: any visible with 发布物料
      for (const el of all) {
        const t = el.innerText || '';
        if (/发布物料/.test(t) && /PCN/.test(t) && el.getBoundingClientRect().width > 200) {
          panel = el;
          break;
        }
      }
    }
    if (!panel) return { err: 'no mega panel', bodyHint: document.body.innerText.slice(0, 500) };

    // parse columns: look for headings
    const columns = [];
    const heads = [...panel.querySelectorAll('h3,h4,.title,.menu-title,dt,strong,p,div')].filter((h) => {
      const tx = (h.textContent || '').replace(/\\s+/g, ' ').trim();
      return /^(物料工作台|物料设置|物料维护|物料价格|市场价格|APQP|成本管理)/.test(tx) && tx.length < 20;
    });
    // unique by text
    const seen = new Set();
    const headEls = [];
    for (const h of heads) {
      const tx = (h.textContent || '').replace(/\\s+/g, ' ').trim();
      if (seen.has(tx)) continue;
      seen.add(tx);
      headEls.push({ el: h, name: tx });
    }

    function collectLinks(root) {
      return [...root.querySelectorAll('a, .el-menu-item, li, span')]
        .map((a) => {
          const text = (a.textContent || '').replace(/\\s+/g, ' ').trim();
          const href = a.getAttribute('href') || a.getAttribute('to') || a.getAttribute('index') || '';
          return { text, href };
        })
        .filter((x) => x.text && x.text.length < 30 && !/^(物料工作台|物料设置|物料维护|物料价格|市场价格管理|APQP管理|成本管理)$/.test(x.text));
    }

    // column containers: parent of each head
    for (const { el, name } of headEls) {
      let col = el.parentElement;
      // climb to column wrapper
      for (let i = 0; i < 4 && col; i++) {
        const links = collectLinks(col);
        if (links.length >= 1 && links.length <= 20) {
          const uniq = [];
          const s = new Set();
          for (const l of links) {
            const k = l.text;
            if (s.has(k)) continue;
            // skip other column heads accidentally included
            if (/^(物料工作台|物料设置|物料维护|物料价格|市场价格|APQP|成本)/.test(k) && k !== name) continue;
            s.add(k);
            uniq.push(l);
          }
          columns.push({ name, items: uniq });
          break;
        }
        col = col.parentElement;
      }
    }

    // also dump plain text blocks
    const plain = (panel.innerText || '').split('\\n').map((x) => x.trim()).filter(Boolean).slice(0, 80);
    return { columns, plain, panelClass: panel.className, panelTag: panel.tagName };
  })()`);

  // also re-read vuex with display names for 物料维护 children only
  const vuexMaint = await page.evaluate(`(() => {
    function slim(nodes) {
      return (nodes || []).map((n) => ({
        name: n.menuName || (n.meta && n.meta.title) || n.name || '',
        path: n.path || '',
        children: slim(n.children || n.childList || []),
      }));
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
    let v = document.querySelector('#app') && document.querySelector('#app').__vue__;
    let g = 0;
    while (v && g++ < 40) {
      if (v.$store) { store = v.$store.state; break; }
      v = v.$parent;
    }
    function pick(obj, d) {
      if (!obj || d > 6) return null;
      if (Array.isArray(obj) && obj[0] && (obj[0].menuName || obj[0].path || obj[0].children)) return obj;
      if (typeof obj !== 'object') return null;
      for (const k of Object.keys(obj)) {
        const h = pick(obj[k], d + 1);
        if (h) return h;
      }
      return null;
    }
    const all = slim(pick(store && store.permission, 0) || pick(store, 0) || []);
    const mat = find(all, /^物料管理$/);
    const maint = mat && find(mat.children || [], /^物料维护$/);
    const setting = mat && find(mat.children || [], /^物料设置$/);
    const price = mat && find(mat.children || [], /^物料价格$/);
    return { maint, setting, price, topChildren: (mat && mat.children || []).map((c) => c.name) };
  })()`);

  const out = { mega, vuexMaint, url: page.url() };
  const outPath = path.resolve('knowledge/flows/采购商/物料管理/_menu-dom-scan.json');
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');
  console.log(JSON.stringify(out, null, 2));
  await b.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
