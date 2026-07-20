import { chromium } from '@playwright/test';
import { ensureDevServer, stopDevServer } from '../common/dev-server';
import { settings } from '../config/setting';
import { skillRegistry } from '../skills/registry';

async function main(): Promise<void> {
  const [skillId, rawArgs = '{}'] = process.argv.slice(2);
  if (!skillId) {
    console.error('用法: npm run skill -- <skillId> [jsonArgs]');
    process.exit(1);
  }

  const skill = skillRegistry.get(skillId);
  if (!skill) {
    console.error(`未知 Skill: ${skillId}`);
    process.exit(1);
  }

  const args = JSON.parse(rawArgs) as Record<string, unknown>;
  await ensureDevServer();
  const browser = await chromium.launch({ headless: settings.headless });
  const context = await browser.newContext({ baseURL: settings.baseURL });
  const page = await context.newPage();
  await page.goto(settings.baseURL);

  try {
    const result = await skill.handler({ page }, args);
    console.log(JSON.stringify(result, null, 2));
    if (result.status === 'error') process.exit(2);
  } finally {
    await context.close();
    await browser.close();
    stopDevServer();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
