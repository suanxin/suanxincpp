import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const viteBin = path.resolve(rootDir, 'node_modules/vite/bin/vite.js');
const tscBin = path.resolve(rootDir, 'node_modules/typescript/lib/tsc.js');

function run(cmd, cwd = rootDir) {
  console.log(`\n===> [${path.basename(cwd)}] ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit', env: process.env });
}

console.log('🚀 [SuanxinCPP] Starting unified build pipeline...');

// 0. Build Rust Wasm crates
console.log('\n🦀 Step 0/8: Compiling Rust Wasm crates (core & creative)...');
try {
  run(`node scripts/build_wasm.mjs`, rootDir);
} catch (e) {
  if (process.env.CI) {
    throw e;
  }
  console.warn('⚠️ Wasm 编译跳过或失败，使用既有产物:', e.message);
}

// 1. Build @suanxin/cpp-core
console.log('\n📦 Step 1/8: Building @suanxin/cpp-core...');
run(`node "${tscBin}" -p tsconfig.json`, path.resolve(rootDir, 'packages/core'));
run(`node "${viteBin}" build`, path.resolve(rootDir, 'packages/core'));

// 2. Build @suanxin/cpp-examples
console.log('\n📦 Step 2/8: Building @suanxin/cpp-examples...');
run(`node "${tscBin}" -p tsconfig.json`, path.resolve(rootDir, 'packages/examples'));
run(`node "${viteBin}" build`, path.resolve(rootDir, 'packages/examples'));

// 3. Build @suanxin/cpp-creative
console.log('\n📦 Step 3/8: Building @suanxin/cpp-creative...');
run(`node "${tscBin}" -p tsconfig.json`, path.resolve(rootDir, 'packages/creative'));
run(`node "${viteBin}" build`, path.resolve(rootDir, 'packages/creative'));

// 4. Build @suanxin/cpp-helper
console.log('\n📦 Step 4/8: Building @suanxin/cpp-helper...');
run(`node "${tscBin}" -p tsconfig.json`, path.resolve(rootDir, 'packages/helper'));
run(`node "${viteBin}" build`, path.resolve(rootDir, 'packages/helper'));

// 5. Build @suanxin/cm-power-mode
console.log('\n📦 Step 5/8: Building @suanxin/cm-power-mode...');
run(`node "${tscBin}" -p tsconfig.json`, path.resolve(rootDir, 'packages/cm-power-mode'));
run(`node "${viteBin}" build`, path.resolve(rootDir, 'packages/cm-power-mode'));

// 6. Build apps/playground
console.log('\n🚀 Step 6/8: Building apps/playground...');
run(`node "${viteBin}" build`, path.resolve(rootDir, 'apps/playground'));

// 7. Build apps/docs
console.log('\n📚 Step 7/8: Building apps/docs...');
run(`node "${viteBin}" build`, path.resolve(rootDir, 'apps/docs'));

// 8. Build @suanxin/cpp-mcp (standalone zero-dependency MCP server)
console.log('\n🤖 Step 8/8: Building @suanxin/cpp-mcp...');
run(`node mcp/scripts/build.mjs`, rootDir);

console.log('\n🎉 [SuanxinCPP] All packages, apps, and MCP server built successfully!');
