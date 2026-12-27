import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const tscBin = path.resolve(rootDir, 'node_modules/typescript/lib/tsc.js');

const targets = [
  'packages/core',
  'packages/examples',
  'packages/creative',
  'packages/helper',
  'packages/cm-power-mode',
  'apps/playground',
  'apps/docs',
];

for (const rel of targets) {
  const cwd = path.resolve(rootDir, rel);
  console.log(`\n🔎 Type-checking ${rel}...`);
  execSync(`node "${tscBin}" --noEmit -p tsconfig.json`, {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });
}

console.log('\n✅ All workspace packages and apps passed TypeScript type-checking!');
