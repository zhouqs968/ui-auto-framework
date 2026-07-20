const fs = require('node:fs');
const path = require('node:path');

async function main() {
  const webhook = process.env.REPORT_WEBHOOK;
  if (!webhook) return;
  const resultPath = path.resolve('reports/junit-result.xml');
  const exists = fs.existsSync(resultPath);
  const response = await fetch(webhook, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      msgtype: 'text',
      text: { content: `UI 自动化执行完成，JUnit：${exists ? '已生成' : '未生成'}` },
    }),
  });
  if (!response.ok) throw new Error(`报告通知失败：${response.status}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
