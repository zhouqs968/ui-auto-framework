import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ensureDevServer, stopDevServer } from '../common/dev-server';
import { KnowledgeBase } from '../knowledge/loader';
import { settings } from '../config/setting';
import { skillRegistry } from '../skills/registry';
import type { Plan, PlanStep } from './plan-schema';
import { extractJsonFromText, validatePlan } from './plan-schema';
import { runCursorPrompt } from './cursor-agent';

const HEAL_WHITELIST = new Set(['wait_network_idle', 'close_known_modal', 'retry_step']);

async function tryHeal(step: PlanStep, error: unknown): Promise<boolean> {
  if (step.healPolicy !== 'whitelist') return false;
  const message = error instanceof Error ? error.message : String(error);
  const kb = new KnowledgeBase();
  const strategies = kb.getHealStrategies().filter((s) => new RegExp(s.errorPattern, 'i').test(message));

  for (const strategy of strategies) {
    for (const action of strategy.actions) {
      if (!HEAL_WHITELIST.has(action)) continue;
      if (action === 'retry_step') return true;
    }
    if (strategy.maxRetries > 0) return true;
  }
  return false;
}

async function executeStep(step: PlanStep, page: import('@playwright/test').Page): Promise<void> {
  const skill = skillRegistry.get(step.skillId);
  if (!skill) throw new Error(`Skill 未注册：${step.skillId}`);

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const result = await skill.handler({ page }, step.args);
      if (result.status === 'error') {
        throw new Error(result.message || result.errorCode || 'Skill 执行失败');
      }
      return;
    } catch (error) {
      lastError = error;
      const healed = await tryHeal(step, error);
      if (!healed || step.onFail === 'abort') break;
    }
  }
  throw lastError;
}

async function fallbackLogin(page: import('@playwright/test').Page): Promise<void> {
  await page.goto(settings.baseURL);
  await page.getByTestId('username').fill(settings.username);
  await page.getByTestId('password').fill(settings.password);
  await page.getByTestId('login-button').click();
}

export async function runPlan(plan: Plan): Promise<void> {
  await ensureDevServer();
  const browser = await chromium.launch({ headless: settings.headless });
  const context = await browser.newContext({ baseURL: settings.baseURL });
  const page = await context.newPage();

  try {
    for (const step of plan.steps) {
      await executeStep(step, page);
    }
  } finally {
    await context.close();
    await browser.close();
    stopDevServer();
  }
}

async function main(): Promise<void> {
  const planFile = process.argv[2];
  const requirement = process.argv.slice(3).join(' ');

  let plan: Plan;
  if (planFile && fs.existsSync(path.resolve(planFile))) {
    plan = validatePlan(JSON.parse(fs.readFileSync(path.resolve(planFile), 'utf8')));
  } else {
    const raw = await runCursorPrompt({
      systemPrompt: '只输出 Plan JSON。',
      prompt: requirement || '验证默认账号登录成功',
    });
    plan = validatePlan(extractJsonFromText(raw));
  }

  try {
    await runPlan(plan);
    console.log('plan executed by cursor+skills');
  } catch (error) {
    console.error('计划执行失败，降级 Fallback：', error);
    await ensureDevServer();
    const browser = await chromium.launch({ headless: settings.headless });
    const context = await browser.newContext({ baseURL: settings.baseURL });
    const page = await context.newPage();
    try {
      await fallbackLogin(page);
    } finally {
      await context.close();
      await browser.close();
      stopDevServer();
    }
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
