import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../..');

function runSkill(skillId: string, args: Record<string, unknown> = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.platform === 'win32' ? 'npm.cmd' : 'npm',
      ['run', 'skill', '--', skillId, JSON.stringify(args)],
      { cwd: ROOT, shell: true },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('close', (code) => {
      if (code === 0) resolve(stdout.trim());
      else reject(new Error(stderr || stdout || `skill failed: ${skillId}`));
    });
  });
}

async function main(): Promise<void> {
  const input = await new Promise<string>((resolve) => {
    let data = '';
    process.stdin.on('data', (chunk) => { data += chunk.toString(); });
    process.stdin.on('end', () => resolve(data));
  });

  const request = JSON.parse(input || '{}') as {
    method?: string;
    params?: { name?: string; arguments?: Record<string, unknown> };
  };

  if (request.method === 'tools/list') {
    console.log(JSON.stringify({
      tools: [
        {
          name: 'run_skill',
          description: '执行已注册 Skill',
          inputSchema: {
            type: 'object',
            properties: {
              skillId: { type: 'string' },
              args: { type: 'object' },
            },
            required: ['skillId'],
          },
        },
      ],
    }));
    return;
  }

  if (request.method === 'tools/call' && request.params?.name === 'run_skill') {
    const args = request.params.arguments || {};
    const output = await runSkill(String(args.skillId), (args.args as Record<string, unknown>) || {});
    console.log(JSON.stringify({ content: [{ type: 'text', text: output }] }));
    return;
  }

  throw new Error(`Unsupported MCP request: ${request.method}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
