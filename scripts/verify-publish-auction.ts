import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { validatePlan } from '../src/agent/plan-schema';
import { skillRegistry } from '../src/skills/registry';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fmtDateTime(d: Date): string {
  return `${fmtDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

async function main(): Promise<void> {
  const planPath = path.resolve(process.argv[2] || 'reports/plans/verify-publish-auction.json');
  const plan = validatePlan(JSON.parse(fs.readFileSync(planPath, 'utf8')));
  const auctionTitle = `SKILL-AUC-${Date.now().toString().slice(-8)}`;
  const materialCode = `AUC${Date.now().toString().slice(-8)}`;

  const now = new Date();
  const release = new Date(now.getTime() + 5 * 60_000);
  const start = new Date(now.getTime() + 15 * 60_000);
  const end = new Date(now.getTime() + 3 * 60 * 60_000);
  const demand = new Date(now.getTime() + 7 * 24 * 60 * 60_000);

  for (const step of plan.steps) {
    if (step.skillId === 'ui.form.fillByLabel' && step.args.label === '竞价名称') {
      step.args.value = auctionTitle;
    }
    if (step.skillId === 'ui.form.fillByLabel' && step.args.label === '物料编码') {
      step.args.value = materialCode;
    }
    if (step.skillId === 'ui.datepicker.set' && step.args.label === '需求日期') {
      step.args.value = fmtDate(demand);
    }
    if (step.skillId === 'ui.datepicker.set' && step.args.label === '发布时间') {
      step.args.value = fmtDateTime(release);
    }
    if (step.skillId === 'ui.datepicker.set' && step.args.label === '开始时间') {
      step.args.value = fmtDateTime(start);
    }
    if (step.skillId === 'ui.datepicker.set' && step.args.label === '报价截止时间') {
      step.args.value = fmtDateTime(end);
    }
  }

  const browser = await chromium.launch({ headless: process.env.HEADLESS !== 'false' });
  const context = await browser.newContext();
  const page = await context.newPage();
  const results: Array<{ stepId: string; skillId: string; status: string; message?: string; url?: string }> = [];

  try {
    for (const step of plan.steps) {
      const skill = skillRegistry.get(step.skillId);
      if (!skill) throw new Error(`Skill 未注册: ${step.skillId}`);
      console.log(`>> ${step.stepId} ${step.skillId}`, JSON.stringify(step.args));
      try {
        if (step.stepId === 's21') {
          console.log('fill-mini-before-submit');
          const filled = await page.evaluate(() => {
            const flex = [...document.querySelectorAll('div.dis-flex, div[class*="flex"]')].find((d) => {
              const t = d.textContent || '';
              return t.includes('基数差价') && t.includes('百分比价差');
            });
            let input = flex?.querySelector('input.el-input__inner') as HTMLInputElement | null;
            if (!input) {
              input = [...document.querySelectorAll('input.el-input__inner')].find((el) => {
                const w = (el as HTMLElement).getBoundingClientRect().width;
                return w >= 100 && w <= 140;
              }) as HTMLInputElement | undefined || null;
            }
            let vue: any = input && ((input as any).__vue__ || (input.parentElement as any)?.__vue__);
            let guard = 0;
            while (vue && guard++ < 30) {
              if (vue.formData && 'miniLimitValue1' in vue.formData) {
                vue.$set ? vue.$set(vue.formData, 'miniLimitValue1', '1') : (vue.formData.miniLimitValue1 = '1');
                if ('miniLimitValue' in vue.formData) {
                  vue.$set ? vue.$set(vue.formData, 'miniLimitValue', '1') : (vue.formData.miniLimitValue = '1');
                }
                return { ok: true, via: 'formData', v1: vue.formData.miniLimitValue1 };
              }
              vue = vue.$parent;
            }
            if (input) {
              const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
              setter?.call(input, '1');
              input.dispatchEvent(new Event('input', { bubbles: true }));
              input.dispatchEvent(new Event('change', { bubbles: true }));
              return { ok: true, via: 'dom', value: input.value };
            }
            return { ok: false };
          });
          console.log('mini-fill', JSON.stringify(filled));
        }
        const result = await skill.handler({ page }, step.args);
        if (result.status === 'error') {
          if (step.onFail === 'continue') {
            results.push({ stepId: step.stepId, skillId: step.skillId, status: 'skipped-error', message: result.message });
            continue;
          }
          console.log('fail-debug', JSON.stringify(await page.evaluate(() => ({
            url: location.href,
            toast: [...document.querySelectorAll('.el-message')].map((e) => (e as HTMLElement).innerText.trim()),
            errors: [...document.querySelectorAll('.el-form-item.is-error, .is-error')].map((item) => {
              const el = item as HTMLElement;
              const label = (el.querySelector('.el-form-item__label, .th-desc-item__label') as HTMLElement | null)?.innerText
                || el.closest('.th-desc-item')?.querySelector('[class*="label"]')?.textContent
                || el.previousElementSibling?.textContent
                || el.parentElement?.textContent?.slice(0, 40)
                || '';
              const value = (el.querySelector('input,textarea') as HTMLInputElement | null)?.value || '';
              const msg = (el.querySelector('.el-form-item__error') as HTMLElement | null)?.innerText || el.innerText;
              return { label: label.replace(/\s+/g, ' ').trim().slice(0, 60), value, msg: msg.replace(/\s+/g, ' ').trim().slice(0, 80) };
            }).slice(0, 20),
            miniInputs: [...document.querySelectorAll('input')].filter((i) => {
              const p = i.closest('.th-desc-item, .el-form-item');
              return p && (p.textContent || '').includes('最小差价');
            }).map((i) => ({ value: i.value, name: i.name, cls: i.className })),
            tableQty: [...document.querySelectorAll('.el-table__body tbody tr')].map((tr) => ({
              text: (tr as HTMLElement).innerText.replace(/\s+/g, ' ').trim().slice(0, 80),
              inputs: [...tr.querySelectorAll('input')].map((i) => i.value),
            })),
            radios: [...document.querySelectorAll('.el-radio.is-checked')].map((e) => (e as HTMLElement).innerText.trim()).slice(0, 20),
            goodsRows: document.querySelectorAll('.el-table__body tbody tr').length,
          })), null, 2));
          throw new Error(result.message || result.errorCode || 'Skill failed');
        }
        results.push({
          stepId: step.stepId,
          skillId: step.skillId,
          status: 'ok',
          url: page.url(),
          message: result.message || (result.data ? JSON.stringify(result.data) : undefined),
        });
        if (step.stepId === 's15') {
          await page.waitForTimeout(800);
          const goodsInfo = await page.evaluate(() => ({
            toast: [...document.querySelectorAll('.el-message')].map((e) => (e as HTMLElement).innerText.trim()),
            rows: [...document.querySelectorAll('.el-table__body-wrapper tbody tr, .el-table__body tbody tr')].map((tr) => (tr as HTMLElement).innerText.replace(/\s+/g, ' ').trim().slice(0, 100)),
            drawerOpen: !!document.querySelector('.el-drawer__open, .el-dialog__wrapper'),
          }));
          console.log('after-drawer', JSON.stringify(goodsInfo, null, 2));
        }
        if (step.stepId === 's20') {
          console.log('fill-mini-before-desc');
          await page.locator('text=基数差价').first().click({ force: true }).catch(() => undefined);
          const filled = await page.evaluate(() => {
            const flex = [...document.querySelectorAll('div.dis-flex, div[class*="flex"]')].find((d) => {
              const t = d.textContent || '';
              return t.includes('基数差价') && t.includes('百分比价差');
            });
            let input = flex?.querySelector('input.el-input__inner') as HTMLInputElement | null;
            if (!input) {
              // th-desc 结构兜底：找含“最小差价限制”标题的块内第一个文本框
              const blocks = [...document.querySelectorAll('[class*="desc"], .el-form-item, .base-page-head ~ *')];
              for (const b of blocks) {
                if (!(b.textContent || '').includes('最小差价限制')) continue;
                input = b.querySelector('input.el-input__inner') as HTMLInputElement | null;
                if (input) break;
              }
            }
            if (!input) {
              // 再兜底：规则设置区域内 width=120px 的输入
              input = [...document.querySelectorAll('input.el-input__inner')].find((el) => {
                const w = (el as HTMLElement).getBoundingClientRect().width;
                return w >= 100 && w <= 140;
              }) as HTMLInputElement | undefined || null;
            }
            if (!input) return { ok: false, reason: 'no-input' };
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
            setter?.call(input, '1');
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            input.dispatchEvent(new Event('blur', { bubbles: true }));
            // Vue2 组件赋值
            let vue: any = (input as any).__vue__ || (input.parentElement as any)?.__vue__;
            let guard = 0;
            while (vue && guard++ < 20) {
              if (vue.formData && 'miniLimitValue1' in vue.formData) {
                vue.formData.miniLimitValue1 = '1';
                vue.formData.miniLimitValue = '1';
                return { ok: true, via: 'formData', value: input.value };
              }
              vue = vue.$parent;
            }
            return { ok: true, via: 'dom', value: input.value, cls: input.className };
          });
          console.log('mini-fill', JSON.stringify(filled));
        }
        if (step.stepId === 's19') {
          // skill 可能因找不到文本框失败；真正填充在 s20 前完成
        }
        if (step.stepId === 's11') {
          await page.waitForTimeout(800);
        }
        if (step.skillId === 'ui.form.submit') {
          await page.waitForURL(/\/auction\/purchaser\/project\/manage\/list/, { timeout: 20_000 }).catch(() => undefined);
          const debug = await page.evaluate(() => ({
            url: location.href,
            toast: [...document.querySelectorAll('.el-message')].map((e) => (e as HTMLElement).innerText.trim()),
            errors: [...document.querySelectorAll('.el-form-item__error,.is-error')].map((e) => (e as HTMLElement).innerText.trim()).filter(Boolean).slice(0, 30),
          }));
          console.log('submit-debug', JSON.stringify(debug, null, 2));
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (step.onFail === 'continue') {
          results.push({ stepId: step.stepId, skillId: step.skillId, status: 'continued', message });
          continue;
        }
        throw error;
      }
    }

    const onList = page.url().includes('/auction/purchaser/project/manage/list');
    const body = await page.locator('body').innerText();
    const found = body.includes(auctionTitle);

    console.log(JSON.stringify({
      ok: onList || found,
      auctionTitle,
      materialCode,
      finalUrl: page.url(),
      foundInList: found,
      onList,
      results,
    }, null, 2));

    if (!(onList || found)) process.exit(2);
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
