import { Agent } from '@cursor/sdk';
import { settings } from '../config/setting';
import { logger } from '../common/logger';

export interface CursorPromptOptions {
  prompt: string;
  systemPrompt?: string;
}

export async function runCursorPrompt(options: CursorPromptOptions): Promise<string> {
  const apiKey = settings.cursorApiKey || process.env.CURSOR_API_KEY;
  if (!apiKey) {
    throw new Error('缺少 CURSOR_API_KEY，无法调用桌面级 Cursor Agent');
  }

  const fullPrompt = options.systemPrompt
    ? `${options.systemPrompt}\n\n${options.prompt}`
    : options.prompt;

  logger.info({ runtime: settings.agentRuntime }, '调用 Cursor Agent 生成计划');

  if (settings.agentRuntime === 'cloud') {
    const result = await Agent.prompt(fullPrompt, {
      apiKey,
      model: { id: settings.cursorModel },
      cloud: {
        repos: [],
        skipReviewerRequest: true,
      },
    });
    if (result.status === 'error') {
      throw new Error(`Cursor cloud run failed: ${result.id}`);
    }
    return result.result || '';
  }

  const result = await Agent.prompt(fullPrompt, {
    apiKey,
    model: { id: settings.cursorModel },
    local: {
      cwd: process.cwd(),
      settingSources: [],
    },
  });

  if (result.status === 'error') {
    throw new Error(`Cursor local run failed: ${result.id}`);
  }

  return result.result || '';
}

export async function runCursorConversation(prompt: string): Promise<string> {
  return runCursorPrompt({ prompt });
}
