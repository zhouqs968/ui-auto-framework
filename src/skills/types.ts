import { Page } from '@playwright/test';

export interface SkillContext {
  page: Page;
}

export interface SkillResult {
  status: 'ok' | 'error';
  data?: Record<string, unknown>;
  errorCode?: string;
  message?: string;
}

export type SkillHandler = (ctx: SkillContext, args: Record<string, unknown>) => Promise<SkillResult>;

export interface SkillDefinition {
  skillId: string;
  version: string;
  description: string;
  handler: SkillHandler;
}
