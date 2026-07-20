import path from 'node:path';
import dotenv from 'dotenv';

export interface TestEnv {
  name: string;
  baseURL: string;
  apiBaseURL: string;
  username: string;
  password: string;
  headless: boolean;
  timeout: number;
  retries: number;
  workers: number;
  storageState: string;
  cursorApiKey?: string;
  cursorModel: string;
  agentRuntime: 'local' | 'cloud';
}

function required(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`缺少环境变量：${key}`);
  return value;
}

export function loadEnv(): TestEnv {
  const name = process.env.ENV || 'test';
  dotenv.config({ path: path.resolve(process.cwd(), `.env.${name}`) });
  dotenv.config({ path: path.resolve(process.cwd(), '.env'), override: true });

  return {
    name,
    baseURL: required('BASE_URL'),
    apiBaseURL: required('API_BASE_URL'),
    username: required('TEST_USERNAME'),
    password: required('TEST_PASSWORD'),
    headless: process.env.HEADLESS !== 'false',
    timeout: Number(process.env.TIMEOUT || 30_000),
    retries: Number(process.env.RETRIES || (process.env.CI ? 2 : 0)),
    workers: Number(process.env.WORKERS || (process.env.CI ? 1 : 2)),
    storageState: process.env.STORAGE_STATE || '.auth/user.json',
    cursorApiKey: process.env.CURSOR_API_KEY,
    cursorModel: process.env.CURSOR_MODEL || 'composer-2.5',
    agentRuntime: process.env.AGENT_RUNTIME === 'cloud' ? 'cloud' : 'local',
  };
}
