import fs from 'node:fs';
import path from 'node:path';
import { runCursorPrompt } from './cursor-agent';
import { extractJsonFromText, validatePlan } from './plan-schema';

const SYSTEM_PROMPT = `
你是企业级 UI 自动化测试编排器。
只输出 JSON，不要解释。
输出必须符合 PlanSchema：
{
  "meta": { "caseId": "...", "requirement": "...", "tags": ["@smoke"] },
  "steps": [
    {
      "stepId": "s1",
      "skillId": "biz.login",
      "skillVersion": "1.0.0",
      "args": {},
      "onFail": "heal_then_abort",
      "healPolicy": "whitelist",
      "assertRefs": []
    }
  ]
}
可用 Skills：biz.login, ui.click, ui.fill, ui.assertText
元素 ID：login.username, login.password, login.submit, login.message
`;

async function main(): Promise<void> {
  const requirement =
    process.argv.slice(2).join(' ') ||
    '验证默认账号登录成功，并断言提示为登录成功';

  const raw = await runCursorPrompt({
    systemPrompt: SYSTEM_PROMPT,
    prompt: `根据需求生成 PlanStep JSON：${requirement}`,
  });

  const plan = validatePlan(extractJsonFromText(raw));
  const outDir = path.resolve('reports/plans');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${plan.meta.caseId || 'plan'}.json`);
  fs.writeFileSync(outFile, JSON.stringify(plan, null, 2), 'utf8');
  console.log(outFile);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
