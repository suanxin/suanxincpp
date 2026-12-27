import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// 补齐 PATH 环境变量（Windows/Linux 下常缺少 ~/.cargo/bin 或 ~/.rustup/toolchains/*/bin）
const homeDir = process.env.HOME || process.env.USERPROFILE;
const cargoBinDir = homeDir ? path.join(homeDir, '.cargo', 'bin') : null;
const env = { ...process.env };
const pathSep = process.platform === 'win32' ? ';' : ':';

if (cargoBinDir && fs.existsSync(cargoBinDir)) {
  env.PATH = `${cargoBinDir}${pathSep}${env.PATH || ''}`;
}

if (homeDir) {
  const rustupToolchainsDir = path.join(homeDir, '.rustup', 'toolchains');
  if (fs.existsSync(rustupToolchainsDir)) {
    try {
      const dirs = fs.readdirSync(rustupToolchainsDir);
      for (const d of dirs) {
        const binDir = path.join(rustupToolchainsDir, d, 'bin');
        if (fs.existsSync(path.join(binDir, process.platform === 'win32' ? 'cargo.exe' : 'cargo'))) {
          env.PATH = `${binDir}${pathSep}${env.PATH || ''}`;
          break;
        }
      }
    } catch {}
  }
}

// 预压缩产物的参数（Brotli 11 = 最高压缩率，gzip 9 = 最高压缩率）
const BROTLI_QUALITY = 11;
const GZIP_LEVEL = 9;

// 为 wasm 生成同名同目录的 .br / .gz 预压缩产物，返回三者体积
function compressWasm(dir, wasmFileName) {
  const wasmPath = path.resolve(dir, wasmFileName);
  const raw = fs.readFileSync(wasmPath);
  const br = zlib.brotliCompressSync(raw, {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
    },
  });
  const gz = zlib.gzipSync(raw, { level: GZIP_LEVEL });
  fs.writeFileSync(`${wasmPath}.br`, br);
  fs.writeFileSync(`${wasmPath}.gz`, gz);
  return { raw: raw.length, br: br.length, gz: gz.length };
}

// 探测 wasm-pack 可执行文件
function findWasmPack() {
  try {
    execSync('wasm-pack --version', { env, stdio: 'ignore' });
    return 'wasm-pack';
  } catch {}

  if (cargoBinDir) {
    const cand = path.join(cargoBinDir, process.platform === 'win32' ? 'wasm-pack.exe' : 'wasm-pack');
    if (fs.existsSync(cand)) return cand;
  }

  return null;
}

const wasmPackBin = findWasmPack();
if (!wasmPackBin) {
  console.warn('⚠️ 未检测到 wasm-pack 工具，跳过 Rust 源码编译，直接使用现有 prebuilt wasm 产物。');
  console.warn('如需从源码编译 Rust，请执行: cargo install wasm-pack 或 npm i -g wasm-pack');

  // 没有 Rust 工具链时，仍为仓库里已有的 wasm 产物补生成 .br / .gz
  for (const pkgDir of [
    path.resolve(rootDir, 'packages/core/src/wasm/pkg'),
    path.resolve(rootDir, 'packages/creative/src/wasm/pkg'),
  ]) {
    if (!fs.existsSync(pkgDir)) continue;
    for (const f of fs.readdirSync(pkgDir).filter((n) => n.endsWith('.wasm'))) {
      const s = compressWasm(pkgDir, f);
      console.log(
        `📦 预压缩 ${f}: .br ${(s.br / 1024).toFixed(2)} KB / .gz ${(s.gz / 1024).toFixed(2)} KB（原始 ${(s.raw / 1024).toFixed(2)} KB）`,
      );
    }
  }
  process.exit(0);
}

// 探测 wasm-opt 可执行程序以完成 -Oz 极致瘦身
function findWasmOpt() {
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const wasmPackDir = path.join(localAppData, '.wasm-pack');
    if (fs.existsSync(wasmPackDir)) {
      const dirs = fs.readdirSync(wasmPackDir);
      for (const d of dirs) {
        if (d.startsWith('wasm-opt')) {
          const cand = path.join(wasmPackDir, d, 'bin', 'wasm-opt.exe');
          if (fs.existsSync(cand)) return cand;
        }
      }
    }
  }

  if (homeDir) {
    const wasmPackDir = path.join(homeDir, '.cache', '.wasm-pack');
    if (fs.existsSync(wasmPackDir)) {
      const dirs = fs.readdirSync(wasmPackDir);
      for (const d of dirs) {
        if (d.startsWith('wasm-opt')) {
          const cand = path.join(wasmPackDir, d, 'bin', 'wasm-opt');
          if (fs.existsSync(cand)) return cand;
          const candExe = path.join(wasmPackDir, d, 'bin', 'wasm-opt.exe');
          if (fs.existsSync(candExe)) return candExe;
        }
      }
    }
  }

  try {
    execSync('wasm-opt --version', { env, stdio: 'ignore' });
    return 'wasm-opt';
  } catch {}

  try {
    execSync('npx --yes wasm-opt --version', { env, stdio: 'ignore', timeout: 6000 });
    return 'npx --yes wasm-opt';
  } catch {}

  return null;
}

const wasmOptBin = findWasmOpt();

// 探测 wasm-bindgen 命令行：wasm-pack 在无网络/只读 HOME 的环境下会尝试 cargo install 而失败，
// 此时退回 cargo build + 本地 wasm-bindgen，产物与 wasm-pack 一致（target web + 打包进 pkg 目录）。
function findWasmBindgen() {
  const candidates = [];
  try {
    const out = execSync('wasm-bindgen --version', { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    if (out) candidates.push('wasm-bindgen');
  } catch {}
  const cacheRoots = [
    path.join(homeDir || '', '.cache', '.wasm-pack'),
    path.join(homeDir || '', '.wasm-pack'),
  ];
  for (const root of cacheRoots) {
    if (!root || !fs.existsSync(root)) continue;
    for (const d of fs.readdirSync(root)) {
      const bin = path.join(root, d, 'wasm-bindgen');
      if (fs.existsSync(bin)) candidates.push(bin);
    }
  }
  return candidates.length ? candidates[0] : null;
}

function buildWithCargoFallback({ crateDir, outDir, wasmFileName }) {
  const cargoPackage = path.basename(crateDir) === 'crate' && crateDir.includes('creative')
    ? 'suanxincpp-creative'
    : 'suanxincpp-core';
  const libName = wasmFileName.replace(/_bg\.wasm$/, '');
  console.log(`⚠️ wasm-pack 不可用，退回 cargo build + wasm-bindgen 直接编译 ${cargoPackage}...`);
  execSync(`cargo build --release --target wasm32-unknown-unknown -p ${cargoPackage}`, {
    cwd: rootDir,
    env,
    stdio: 'inherit',
  });
  const builtWasm = path.resolve(rootDir, 'target/wasm32-unknown-unknown/release', `${libName}.wasm`);
  if (!fs.existsSync(builtWasm)) {
    throw new Error(`未找到 cargo 产物: ${builtWasm}`);
  }
  const bindgenBin = findWasmBindgen();
  if (!bindgenBin) {
    throw new Error('未找到 wasm-bindgen，无法生成 JS 绑定（请安装 wasm-pack 或 wasm-bindgen-cli）');
  }
  execSync(`"${bindgenBin}" --target web --out-dir "${outDir}" --out-name ${libName} "${builtWasm}"`, {
    cwd: rootDir,
    env,
    stdio: 'inherit',
  });
}

function buildWasmCrate({ name, crateDir, outDir, distDir, wasmFileName }) {
  console.log(`\n============================================================`);
  console.log(`🚀 正在编译 ${name} Wasm 核心 (${crateDir})...`);
  console.log(`============================================================`);

  try {
    execSync(`"${wasmPackBin}" build "${crateDir}" --target web --out-dir "${outDir}"`, {
      cwd: rootDir,
      env,
      stdio: 'inherit',
    });
  } catch (err) {
    buildWithCargoFallback({ crateDir, outDir, wasmFileName });
  }

  const wasmPath = path.resolve(outDir, wasmFileName);
  if (wasmOptBin && fs.existsSync(wasmPath)) {
    console.log(`⚡ 发现 wasm-opt (${wasmOptBin})，对 ${name} 执行 -Oz --strip-debug 极速尺寸瘦身...`);
    const tmpWasmPath = wasmPath + '.tmp.wasm';
    try {
      // Rust 1.8x 的 wasm32 产物默认带符号扩展与浮点转整数饱和指令，binaryen 需显式开启对应特性
      const wasmOptFlags = [
        '-Oz',
        '--enable-reference-types',
        '--enable-bulk-memory',
        '--enable-sign-ext',
        '--enable-nontrapping-float-to-int',
        '--enable-mutable-globals',
        '--enable-multivalue',
        '--strip-debug',
        '--strip-producers',
      ].join(' ');
      execSync(`${wasmOptBin.startsWith('npx') ? wasmOptBin : `"${wasmOptBin}"`} ${wasmOptFlags} "${wasmPath}" -o "${tmpWasmPath}"`, {
        cwd: rootDir,
        env,
        stdio: 'inherit',
      });
      if (fs.existsSync(tmpWasmPath) && fs.statSync(tmpWasmPath).size > 0) {
        if (fs.existsSync(wasmPath)) fs.unlinkSync(wasmPath);
        fs.renameSync(tmpWasmPath, wasmPath);
      }
    } catch (err) {
      console.warn('⚠️ wasm-opt 执行失败，保留原产物:', err.message);
    }
  }

  if (!fs.existsSync(wasmPath)) return;

  const size = fs.statSync(wasmPath).size;
  console.log(`🎉 [${name}] Wasm 编译与优化完成！`);
  console.log(`   最终体积: ${(size / 1024).toFixed(2)} KB (${size} 字节)`);

  // 生成预压缩产物：.br / .gz 与 wasm 同名同目录，服务端可直接按 Content-Encoding 下发
  const packed = compressWasm(outDir, wasmFileName);
  console.log(`   Brotli 压缩: ${(packed.br / 1024).toFixed(2)} KB (${packed.br} 字节)`);
  console.log(`   Gzip   压缩: ${(packed.gz / 1024).toFixed(2)} KB (${packed.gz} 字节)`);

  const artifactNames = [wasmFileName, `${wasmFileName}.br`, `${wasmFileName}.gz`];

  if (distDir) {
    if (!fs.existsSync(distDir)) {
      fs.mkdirSync(distDir, { recursive: true });
    }
    for (const f of artifactNames) {
      fs.copyFileSync(path.resolve(outDir, f), path.resolve(distDir, f));
    }
    // 同步复制到 dist/wasm/pkg/：源码态与打包态引用相对路径一致（./wasm/pkg/xxx.wasm）
    const distWasmDir = path.join(distDir, 'wasm', 'pkg');
    fs.mkdirSync(distWasmDir, { recursive: true });
    for (const f of artifactNames) {
      fs.copyFileSync(path.resolve(outDir, f), path.resolve(distWasmDir, f));
    }
  }

}

// 1. 编译 packages/core/crate
buildWasmCrate({
  name: 'Core',
  crateDir: path.resolve(rootDir, 'packages/core/crate'),
  outDir: path.resolve(rootDir, 'packages/core/src/wasm/pkg'),
  distDir: path.resolve(rootDir, 'packages/core/dist'),
  wasmFileName: 'suanxincpp_core_bg.wasm',
});

// 2. 编译 packages/creative/crate
buildWasmCrate({
  name: 'Creative',
  crateDir: path.resolve(rootDir, 'packages/creative/crate'),
  outDir: path.resolve(rootDir, 'packages/creative/src/wasm/pkg'),
  distDir: path.resolve(rootDir, 'packages/creative/dist'),
  wasmFileName: 'suanxincpp_creative_bg.wasm',
});
