import fs from 'node:fs';
import path from 'node:path';

const recordingFile = process.argv[2];
if (!recordingFile) {
  console.error('用法: npm run recordings:to-skills -- recordings/login.spec.ts');
  process.exit(1);
}

const content = fs.readFileSync(path.resolve(recordingFile), 'utf8');
const drafts: string[] = [];

const clickMatches = content.matchAll(/getByTestId\('([^']+)'\)\.click\(\)/g);
for (const match of clickMatches) {
  drafts.push(`skillId: ui.click\nversion: 1.0.0\nelementId: ${match[1]}\nstatus: staging`);
}

const fillMatches = content.matchAll(/getByTestId\('([^']+)'\)\.fill\('([^']*)'\)/g);
for (const match of fillMatches) {
  drafts.push(`skillId: ui.fill\nversion: 1.0.0\nelementId: ${match[1]}\nvalue: ${match[2]}\nstatus: staging`);
}

const outDir = path.resolve('skills/staging');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `${path.basename(recordingFile, path.extname(recordingFile))}.draft.yaml`);
fs.writeFileSync(outFile, drafts.join('\n---\n'), 'utf8');
console.log(outFile);
