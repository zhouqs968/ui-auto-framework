import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { validatePlan } from '../src/agent/plan-schema';
import { skillRegistry } from '../src/skills/registry';

async function main(): Promise<void> {
  const planPath = path.resolve(process.argv[2] || 'reports/plans/verify-publish-material.json');
  const plan = validatePlan(JSON.parse(fs.readFileSync(planPath, 'utf8')));
  const materialName = `SKILL-MAT-${Date.now().toString().slice(-8)}`;

  for (const step of plan.steps) {
    if (step.skillId === 'ui.form.fillByLabel' && step.args.label === '物料名称') {
      step.args.value = materialName;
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
      console.log(`>> ${step.stepId} ${step.skillId}`);
      try {
        const result = await skill.handler({ page }, step.args);
        if (result.status === 'error') {
          if (step.onFail === 'continue') {
            results.push({ stepId: step.stepId, skillId: step.skillId, status: 'skipped-error', message: result.message });
            continue;
          }
          throw new Error(result.message || result.errorCode || 'Skill failed');
        }
        results.push({
          stepId: step.stepId,
          skillId: step.skillId,
          status: 'ok',
          url: page.url(),
          message: result.message || (result.data ? JSON.stringify(result.data) : undefined),
        });
        if (step.skillId === 'ui.form.submit') {
          await page.waitForURL(/\/material\/manage\/manage\/list/, { timeout: 15_000 }).catch(() => undefined);
          const debug = await page.evaluate(() => ({
            url: location.href,
            toast: [...document.querySelectorAll('.el-message')].map((e) => (e as HTMLElement).innerText.trim()),
            errors: [...document.querySelectorAll('.el-form-item__error,.is-error')].map((e) => (e as HTMLElement).innerText.trim()).filter(Boolean).slice(0, 20),
            values: [...document.querySelectorAll('.app-container .el-form-item')].slice(0, 12).map((item) => ({
              label: (item.querySelector('.el-form-item__label') as HTMLElement | null)?.innerText || '',
              value: (item.querySelector('input,textarea') as HTMLInputElement | null)?.value || '',
            })),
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

    const onList = page.url().includes('/material/manage/manage/list');
    const body = await page.locator('body').innerText();
    const found = body.includes(materialName);

    console.log(JSON.stringify({
      ok: onList || found,
      materialName,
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
