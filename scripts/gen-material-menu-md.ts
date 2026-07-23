import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('knowledge/flows/采购商/物料管理');
const j = JSON.parse(fs.readFileSync(path.join(root, '_menu-scan.json'), 'utf8'));
const tree = j.dump.material;

function lines(n: any, depth = 0): string[] {
  const pad = '  '.repeat(depth);
  const p = n.path || '';
  let s = `${pad}- **${n.name}**`;
  if (p) s += ` \`${p}\``;
  const out = [s];
  for (const c of n.children || []) out.push(...lines(c, depth + 1));
  return out;
}

const md = [
  '# 物料管理 · 菜单与路由',
  '',
  '来源：ith-test 采购端 Vuex `permission` 菜单（账号 `18256563133`）',
  '扫描：`scripts/scan-material-menu.ts` → `_menu-scan.json`',
  'Base：`/purchaseview`',
  '',
  '## 菜单树',
  '',
  ...lines(tree),
  '',
  '## 二级模块对照知识库',
  '',
  '| 菜单 | 知识条目 |',
  '|------|----------|',
  '| 物料工作台 | [物料工作台](./物料工作台/物料工作台.md) |',
  '| 物料设置 | [物料设置](./物料设置/物料设置.md) |',
  '| 物料维护 | [物料维护](./物料维护/物料维护.md) |',
  '| 物料价格 | [物料价格](./物料价格/物料价格.md) |',
  '| 市场价格管理 | [市场价格](./市场价格管理/市场价格.md) |',
  '| APQP管理 | [APQP列表与双维度PPAP](./APQP/APQP列表与双维度PPAP.md) |',
  '| 成本管理 | [成本管理](./成本管理/成本管理.md) |',
  '| （样品/PCN/图纸） | [样品申请](./样品申请/样品申请.md) · [PCN](./PCN物料变更/PCN物料变更.md) · [图纸附件](./图纸与附件/图纸与附件.md) |',
  '| 供应商端 | [供应商/物料管理/菜单与路由](../../供应商/物料管理/菜单与路由.md) |',
  '',
  '## 已验证自动化',
  '',
  '| 命令 | 覆盖 |',
  '|------|------|',
  '| `npm run verify:publish-material` | 发布物料 |',
  '| `npm run verify:apqp-list-ppap` | APQP 列表/双维度探查 |',
  '| `npm run verify:apqp-create-edit` | APQP 创建编辑 |',
  '| `npm run verify:apqp-dual-dim-full` | APQP 双维度提交校验 |',
  '| `npm run verify:apqp-e2e-full` | APQP 创建→封面→供应商资料 |',
  '',
].join('\n');

fs.writeFileSync(path.join(root, '菜单与路由.md'), md, 'utf8');
console.log('ok', lines(tree).length);
