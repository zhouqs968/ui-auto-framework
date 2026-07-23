import { spawn } from 'node:child_process';
import { settings } from '../config/setting';

let serverProcess: ReturnType<typeof spawn> | null = null;

async function isServerUp(): Promise<boolean> {
  try {
    const response = await fetch(settings.baseURL, { method: 'GET' });
    return response.ok;
  } catch {
    return false;
  }
}

export async function ensureDevServer(): Promise<void> {
  const base = settings.baseURL || '';
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(base)) {
    return;
  }
  if (await isServerUp()) return;

  serverProcess = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['serve', 'fixtures', '-l', '4321', '--no-clipboard'],
    { cwd: process.cwd(), shell: true, stdio: 'ignore' },
  );

  for (let i = 0; i < 20; i += 1) {
    if (await isServerUp()) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error('演示站点启动失败：http://localhost:4321');
}

export function stopDevServer(): void {
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill();
    serverProcess = null;
  }
}
