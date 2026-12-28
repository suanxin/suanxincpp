#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const COMMUNITY_ROOT = path.join(ROOT, 'packages', 'examples', 'src', 'community');
const OFFICIAL_INDEX_PATH = path.join(ROOT, 'packages', 'examples', 'src', 'index.ts');
const WASM_JS_PATH = path.join(ROOT, 'packages', 'creative', 'src', 'wasm', 'pkg', 'suanxincpp_creative.js');
const WASM_BG_PATH = path.join(ROOT, 'packages', 'creative', 'src', 'wasm', 'pkg', 'suanxincpp_creative_bg.wasm');

export const ALLOWED_CATEGORIES = [
  '创意交互',
  '算法动画',
  '少儿编程海龟绘图',
  '分形与几何艺术',
  '算法与数学',
  'STL 与常用算法',
  '基础语法',
  '输入输出',
];

export const ALLOWED_LICENSES = ['Apache-2.0', 'MIT'];
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,47}$/;
export const MAX_CPP_BYTES = 64 * 1024; // 64 KB

let wasmInitPromise = null;
let CreativeWasmEngineCtor = null;

async function ensureWasmEngine() {
  if (CreativeWasmEngineCtor) return CreativeWasmEngineCtor;
  if (!wasmInitPromise) {
    wasmInitPromise = (async () => {
      if (!fs.existsSync(WASM_JS_PATH) || !fs.existsSync(WASM_BG_PATH)) {
        throw new Error(
          `未找到 Wasm 引擎产物 (${WASM_BG_PATH})，请先运行 pnpm run build:wasm`
        );
      }
      const mod = await import(pathToFileURL(WASM_JS_PATH).href);
      const bytes = fs.readFileSync(WASM_BG_PATH);
      await mod.default({ module_or_path: bytes });
      CreativeWasmEngineCtor = mod.CreativeWasmEngine;
      return CreativeWasmEngineCtor;
    })();
  }
  return wasmInitPromise;
}

export function getOfficialIds() {
  const ids = new Set();
  if (!fs.existsSync(OFFICIAL_INDEX_PATH)) return ids;
  const content = fs.readFileSync(OFFICIAL_INDEX_PATH, 'utf8');
  const re = /\bid:\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    ids.add(m[1]);
  }
  return ids;
}

export function detectFrameCallback(source) {
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/"(?:\\.|[^"\\])*"/g, '""');
  return /^void\s+(update|tick)\s*\(\s*(?:void\s*)?\)\s*\{/m.test(stripped);
}

export function validateMetadataObject(meta, expectedSlug, existingIds = new Set()) {
  const errors = [];
  const warnings = [];

  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
    return { errors: ['meta.json 必须是一个 JSON 对象'], warnings };
  }

  const allowedKeys = new Set([
    'id',
    'title',
    'category',
    'description',
    'author',
    'authorUrl',
    'license',
    'tags',
    'defaultInput',
    'createdAt',
  ]);
  for (const key of Object.keys(meta)) {
    if (!allowedKeys.has(key)) {
      errors.push(`meta.json 包含未定义字段 "${key}"`);
    }
  }

  const id = typeof meta.id === 'string' ? meta.id.trim() : '';
  if (!id || !SLUG_PATTERN.test(id)) {
    errors.push(`id "${id}" 格式无效，仅允许小写字母、数字和连字符（长度 2~48，且不能以连字符开头）`);
  }
  if (expectedSlug && id !== expectedSlug) {
    errors.push(`meta.json 中的 id ("${id}") 必须与目录名 ("${expectedSlug}") 完全一致`);
  }
  if (id && existingIds.has(id)) {
    errors.push(`作品 id "${id}" 已被官方范例或其他社区作品占用，请更换一个唯一标识`);
  }

  const title = typeof meta.title === 'string' ? meta.title.trim() : '';
  if (title.length < 2 || title.length > 60) {
    errors.push('title 长度须在 2~60 个字符之间');
  }

  const category = typeof meta.category === 'string' ? meta.category.trim() : '';
  if (!ALLOWED_CATEGORIES.includes(category)) {
    errors.push(`category "${category}" 不在允许列表中，可选：${ALLOWED_CATEGORIES.join(' / ')}`);
  }

  const description = typeof meta.description === 'string' ? meta.description.trim() : '';
  if (description.length < 5 || description.length > 240) {
    errors.push('description 长度须在 5~240 个字符之间');
  }

  const author = typeof meta.author === 'string' ? meta.author.trim() : '';
  if (author.length < 1 || author.length > 50) {
    errors.push('author 不能为空且不能超过 50 个字符');
  }

  if (meta.authorUrl !== undefined && meta.authorUrl !== '') {
    let validUrl = false;
    if (typeof meta.authorUrl === 'string' && meta.authorUrl.trim().length <= 200) {
      try {
        const parsed = new URL(meta.authorUrl.trim());
        validUrl = parsed.protocol === 'https:';
      } catch {
        validUrl = false;
      }
    }
    if (!validUrl) {
      errors.push('authorUrl 必须是合法的 https:// 网址且不超过 200 字符');
    }
  }

  const license = typeof meta.license === 'string' ? meta.license.trim() : '';
  if (!ALLOWED_LICENSES.includes(license)) {
    errors.push(`license "${license}" 无效，社区作品须使用 ${ALLOWED_LICENSES.join(' 或 ')}`);
  }

  if (meta.tags !== undefined) {
    if (!Array.isArray(meta.tags) || meta.tags.length > 5) {
      errors.push('tags 必须是字符串数组且最多 5 个');
    } else {
      for (const tag of meta.tags) {
        if (typeof tag !== 'string' || tag.trim().length < 1 || tag.trim().length > 20) {
          errors.push(`无效标签 "${String(tag)}"，每个标签长度须为 1~20 个字符`);
        }
      }
    }
  }

  if (meta.defaultInput !== undefined) {
    if (typeof meta.defaultInput !== 'string' || meta.defaultInput.length > 2000) {
      errors.push('defaultInput 必须是字符串且不超过 2000 字符');
    }
  }

  if (meta.createdAt !== undefined && meta.createdAt !== '') {
    if (typeof meta.createdAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(meta.createdAt.trim())) {
      errors.push('createdAt 日期格式须为 YYYY-MM-DD');
    }
  }

  return { errors, warnings };
}

export async function runEngineCheck(source, defaultInput = '') {
  const errors = [];
  const warnings = [];
  const metrics = {
    bytes: Buffer.byteLength(source, 'utf8'),
    lines: source.split(/\r?\n/).length,
    effectiveMode: 'unknown',
    status: 'not_run',
    drawCommands: 0,
    hasAudio: false,
    hasFrameLoop: detectFrameCallback(source),
    delayCalls: 0,
    stdoutPreview: '',
  };

  if (metrics.bytes === 0 || source.trim().length === 0) {
    errors.push('main.cpp 内容不能为空');
    return { errors, warnings, metrics };
  }
  if (metrics.bytes > MAX_CPP_BYTES) {
    errors.push(`main.cpp 体积 (${metrics.bytes} 字节) 超出上限 (${MAX_CPP_BYTES} 字节 / 64 KB)`);
    return { errors, warnings, metrics };
  }

  const EngineCtor = await ensureWasmEngine();

  let collectedDraws = [];
  let collectedStdout = '';
  let delayCalls = 0;

  const appendDraws = (drawsJson) => {
    if (!drawsJson || drawsJson.length <= 2) return;
    try {
      const parsed = JSON.parse(drawsJson);
      if (Array.isArray(parsed)) {
        for (const item of parsed) collectedDraws.push(item);
      }
    } catch {
      // ignore
    }
  };

  const prevSxcDelay = globalThis.sxc_host_delay;
  const prevLegacyDelay = globalThis.webcpp_host_delay;
  const prevSxcInput = globalThis.sxc_host_request_input;
  const prevLegacyInput = globalThis.webcpp_host_request_input;
  const prevLoadAsset = globalThis.sxc_host_load_asset;

  const delayHook = (_ms, stdout, drawsJson) => {
    delayCalls++;
    if (stdout) collectedStdout += stdout;
    appendDraws(drawsJson);
  };
  globalThis.sxc_host_delay = delayHook;
  globalThis.webcpp_host_delay = delayHook;
  globalThis.sxc_host_request_input = () => '';
  globalThis.webcpp_host_request_input = () => '';
  globalThis.sxc_host_load_asset = () => JSON.stringify({ w: 100, h: 100, success: false });

  const engine = new EngineCtor(1000, 'auto');
  try {
    const compileRes = engine.compile(source, 'auto');
    metrics.effectiveMode = engine.get_effective_mode ? engine.get_effective_mode() : 'auto';
    if (!compileRes.success) {
      const errText = compileRes.formatted_error || compileRes.error?.message || '未知编译错误';
      errors.push(`C++ 编译失败：\n${errText}`);
      metrics.status = 'compile_error';
      return { errors, warnings, metrics };
    }

    if (defaultInput && defaultInput.trim().length > 0) {
      engine.feed_input(defaultInput.endsWith('\n') ? defaultInput : `${defaultInput}\n`);
    }

    const SLICE_STEPS = 8000;
    const MAX_SLICES = 50; // 400,000 steps cap
    let lastStatus = 'running';

    for (let s = 0; s < MAX_SLICES; s++) {
      const res = engine.run_slice(SLICE_STEPS);
      lastStatus = res.status;
      const out = engine.get_stdout();
      if (out) collectedStdout += out;
      const draws = engine.get_draw_commands();
      if (Array.isArray(draws) && draws.length > 0) {
        for (const item of draws) collectedDraws.push(item);
      }

      if (res.status === 'finished') break;
      if (res.status === 'error') {
        const errText = res.formatted_error || res.error?.message || '未知运行时错误';
        errors.push(`运行时错误：\n${errText}`);
        break;
      }
      if (res.status === 'needs_input') {
        warnings.push('程序在运行时等待标准输入 (cin/scanf)，建议在 meta.json 中提供 defaultInput 以便展厅自动生成预览');
        break;
      }
      if (delayCalls >= 25 && collectedDraws.length >= 25) {
        lastStatus = 'animation_loop';
        break;
      }
    }

    // 若源码定义了 void update() / void tick() 帧回调且 main() 正常结束，额外试跑 3 帧
    if (errors.length === 0 && lastStatus === 'finished' && metrics.hasFrameLoop) {
      for (let f = 0; f < 3; f++) {
        const fres = engine.step_frames(1);
        const out = engine.get_stdout();
        if (out) collectedStdout += out;
        const draws = engine.get_draw_commands();
        if (Array.isArray(draws) && draws.length > 0) {
          for (const item of draws) collectedDraws.push(item);
        }
        if (fres.status === 'error') {
          const errText = fres.formatted_error || fres.error?.message || '未知帧回调错误';
          errors.push(`每帧更新函数 update()/tick() 运行报错：\n${errText}`);
          lastStatus = 'frame_error';
          break;
        }
      }
    }

    metrics.status = lastStatus;
    metrics.delayCalls = delayCalls;
    metrics.drawCommands = collectedDraws.length;
    metrics.hasAudio = collectedDraws.some(
      (cmd) => typeof cmd === 'object' && cmd?.HostSyscall?.action?.startsWith('music_')
    );
    metrics.stdoutPreview = collectedStdout.trim().slice(0, 300);

    if (errors.length === 0 && collectedDraws.length === 0 && collectedStdout.trim().length === 0) {
      warnings.push('程序运行后既没有产生画布绘制指令，也没有控制台输出，展厅卡片将缺少预览内容');
    }
    if (lastStatus === 'yielded' || lastStatus === 'running') {
      warnings.push('程序在 40 万步内未结束且未检测到足够延时帧，请确认是否存在无 delay() 的死循环');
    }
  } finally {
    engine.free();
    globalThis.sxc_host_delay = prevSxcDelay;
    globalThis.webcpp_host_delay = prevLegacyDelay;
    globalThis.sxc_host_request_input = prevSxcInput;
    globalThis.webcpp_host_request_input = prevLegacyInput;
    globalThis.sxc_host_load_asset = prevLoadAsset;
  }

  return { errors, warnings, metrics };
}

export async function validateSubmissionDirectory(dirPath, existingIds = new Set()) {
  const slug = path.basename(dirPath);
  const errors = [];
  const warnings = [];

  if (!SLUG_PATTERN.test(slug)) {
    errors.push(`目录名 "${slug}" 不符合规范，仅允许小写字母、数字和连字符（2~48 位）`);
  }

  const metaPath = path.join(dirPath, 'meta.json');
  const cppPath = path.join(dirPath, 'main.cpp');

  const entries = fs.readdirSync(dirPath);
  const allowedFiles = new Set(['meta.json', 'main.cpp']);
  for (const name of entries) {
    if (!allowedFiles.has(name)) {
      errors.push(`社区作品目录只允许包含 meta.json 和 main.cpp，发现多余文件/目录："${name}"`);
    }
  }

  let meta = null;
  if (!fs.existsSync(metaPath)) {
    errors.push('缺少必需文件 meta.json');
  } else {
    try {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } catch (err) {
      errors.push(`meta.json 解析失败：${err.message}`);
    }
  }

  if (meta) {
    const metaCheck = validateMetadataObject(meta, slug, existingIds);
    errors.push(...metaCheck.errors);
    warnings.push(...metaCheck.warnings);
  }

  let engineResult = null;
  if (!fs.existsSync(cppPath)) {
    errors.push('缺少必需文件 main.cpp');
  } else {
    const source = fs.readFileSync(cppPath, 'utf8');
    engineResult = await runEngineCheck(source, meta?.defaultInput || '');
    errors.push(...engineResult.errors);
    warnings.push(...engineResult.warnings);
  }

  return {
    slug,
    dirPath,
    meta,
    ok: errors.length === 0,
    errors,
    warnings,
    metrics: engineResult?.metrics || null,
  };
}

export async function validateAllCommunitySubmissions(rootDir = COMMUNITY_ROOT) {
  const officialIds = getOfficialIds();
  const seenIds = new Set(officialIds);
  const results = [];

  if (!fs.existsSync(rootDir)) {
    return { ok: true, results };
  }

  const dirs = fs
    .readdirSync(rootDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(rootDir, d.name))
    .sort();

  for (const dirPath of dirs) {
    const res = await validateSubmissionDirectory(dirPath, seenIds);
    if (res.meta?.id) seenIds.add(res.meta.id);
    results.push(res);
  }

  return {
    ok: results.every((r) => r.ok),
    results,
  };
}

function parseCliArgs(argv) {
  const args = { singleDir: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dir' && argv[i + 1]) {
      args.singleDir = path.resolve(argv[++i]);
    } else if (argv[i] === '--json') {
      args.json = true;
    }
  }
  return args;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const args = parseCliArgs(process.argv.slice(2));
  const run = async () => {
    if (args.singleDir) {
      const existingIds = getOfficialIds();
      // 同时排除已存在的其他社区作品 ID（跳过自身目录）
      if (fs.existsSync(COMMUNITY_ROOT)) {
        for (const d of fs.readdirSync(COMMUNITY_ROOT, { withFileTypes: true })) {
          if (d.isDirectory()) {
            const p = path.join(COMMUNITY_ROOT, d.name);
            if (path.resolve(p) !== path.resolve(args.singleDir)) {
              existingIds.add(d.name);
            }
          }
        }
      }
      const res = await validateSubmissionDirectory(args.singleDir, existingIds);
      if (args.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(res.ok ? `✅ 社区作品 [${res.slug}] 验收通过` : `❌ 社区作品 [${res.slug}] 验收失败`);
        for (const w of res.warnings) console.log(`  ⚠️ ${w}`);
        for (const e of res.errors) console.error(`  ✖ ${e}`);
      }
      process.exit(res.ok ? 0 : 1);
    }

    const summary = await validateAllCommunitySubmissions();
    if (args.json) {
      console.log(JSON.stringify(summary, null, 2));
    } else if (summary.results.length === 0) {
      console.log('ℹ️ 当前 packages/examples/src/community/ 下暂无社区投稿作品（校验跳过并视为通过）。');
    } else {
      for (const r of summary.results) {
        const modeInfo = r.metrics
          ? `mode=${r.metrics.effectiveMode}, draws=${r.metrics.drawCommands}, frameLoop=${r.metrics.hasFrameLoop}, audio=${r.metrics.hasAudio}`
          : '';
        console.log(`${r.ok ? '✅' : '❌'} [${r.slug}] ${r.meta?.title || ''} (${modeInfo})`);
        for (const w of r.warnings) console.log(`   ⚠️ ${w}`);
        for (const e of r.errors) console.error(`   ✖ ${e}`);
      }
    }
    process.exit(summary.ok ? 0 : 1);
  };

  run().catch((err) => {
    console.error('❌ 社区作品校验脚本异常:', err);
    process.exit(1);
  });
}
