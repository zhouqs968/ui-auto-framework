import { LoginBiz } from '../business/loginBiz';
import { LocatorRepo } from '../knowledge/locator-repo';
import type { SkillDefinition } from './types';
import { ithBizSkills } from './ith-qd/biz-skills';
import { ithUiSkills } from './ith-qd/ui-skills';

export const uiClick: SkillDefinition = {
  skillId: 'ui.click',
  version: '1.0.0',
  description: '点击元素',
  handler: async ({ page }, args) => {
    const elementId = String(args.elementId || '');
    const locator = await new LocatorRepo(page).resolve(elementId);
    await locator.click();
    return { status: 'ok' };
  },
};

export const uiFill: SkillDefinition = {
  skillId: 'ui.fill',
  version: '1.0.0',
  description: '输入文本',
  handler: async ({ page }, args) => {
    const elementId = String(args.elementId || '');
    const value = String(args.value || '');
    const locator = await new LocatorRepo(page).resolve(elementId);
    await locator.fill(value);
    return { status: 'ok' };
  },
};

export const uiAssertText: SkillDefinition = {
  skillId: 'ui.assertText',
  version: '1.0.0',
  description: '断言文本',
  handler: async ({ page }, args) => {
    const elementId = String(args.elementId || '');
    const expected = String(args.expected || '');
    const locator = await new LocatorRepo(page).resolve(elementId);
    const text = await locator.textContent();
    if (!text?.includes(expected)) {
      return { status: 'error', errorCode: 'ASSERT_TEXT_FAILED', message: `期望包含：${expected}` };
    }
    return { status: 'ok', data: { text } };
  },
};

export const bizLogin: SkillDefinition = {
  skillId: 'biz.login',
  version: '1.0.0',
  description: '默认账号登录',
  handler: async ({ page }, args) => {
    const biz = new LoginBiz(page);
    const username = args.username ? String(args.username) : undefined;
    const password = args.password ? String(args.password) : undefined;
    await biz.loginPage.open();
    if (username && password) {
      await biz.loginPage.login(username, password);
    } else {
      await biz.loginAsDefaultUser();
    }
    return { status: 'ok' };
  },
};

const baseSkills: SkillDefinition[] = [uiClick, uiFill, uiAssertText, bizLogin];

export const skillRegistry = new Map<string, SkillDefinition>(
  [...baseSkills, ...ithUiSkills, ...ithBizSkills].map((skill) => [skill.skillId, skill]),
);

export function listSkills(): Array<{ skillId: string; version: string; description: string }> {
  return [...skillRegistry.values()].map(({ skillId, version, description }) => ({
    skillId,
    version,
    description,
  }));
}
