import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mcpDir = path.resolve(__dirname, '..');
const rootDir = path.resolve(mcpDir, '..');
const distDir = path.join(mcpDir, 'dist');
const wasmOutDir = path.join(distDir, 'wasm');
const dataOutDir = path.join(distDir, 'data');

const creativePkgDir = path.join(rootDir, 'packages', 'creative', 'src', 'wasm', 'pkg');
const examplesSrcDir = path.join(rootDir, 'packages', 'examples', 'src');
const skillRefDir = path.join(rootDir, 'skills', 'suanxincpp', 'references');

const require = createRequire(import.meta.url);
const ts = require(path.join(rootDir, 'node_modules', 'typescript', 'lib', 'typescript.js'));

function ensureFile(filePath, hint) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${filePath}${hint ? ` (${hint})` : ''}`);
  }
}

/**
 * Safely evaluate a static AST literal expression (string/number/boolean/array/object)
 * without executing arbitrary JS code.
 */
function evalStaticAstNode(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  if (ts.isNumericLiteral(node)) {
    return Number(node.text);
  }
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(node.operand)) {
    return -Number(node.operand.text);
  }
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression?.(node) || ts.isParenthesizedExpression(node)) {
    return evalStaticAstNode(node.expression);
  }
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.map((el) => evalStaticAstNode(el));
  }
  if (ts.isObjectLiteralExpression(node)) {
    const obj = {};
    for (const prop of node.properties) {
      if (!ts.isPropertyAssignment(prop)) continue;
      let key;
      if (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) || ts.isNumericLiteral(prop.name)) {
        key = prop.name.text;
      } else {
        continue;
      }
      obj[key] = evalStaticAstNode(prop.initializer);
    }
    return obj;
  }
  throw new Error(`Unsupported non-literal expression in OFFICIAL_EXAMPLE_LIST: kind=${ts.SyntaxKind[node.kind]}`);
}

/**
 * Parse OFFICIAL_EXAMPLE_LIST from packages/examples/src/index.ts via TypeScript AST.
 */
function loadOfficialExampleMetadata(indexTsPath) {
  const src = fs.readFileSync(indexTsPath, 'utf8');
  const sf = ts.createSourceFile(indexTsPath, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

  let foundArrayNode = null;
  const visit = (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === 'OFFICIAL_EXAMPLE_LIST' &&
      node.initializer
    ) {
      foundArrayNode = node.initializer;
      return;
    }
    if (!foundArrayNode) {
      ts.forEachChild(node, visit);
    }
  };
  visit(sf);

  if (!foundArrayNode) {
    throw new Error(`Could not locate OFFICIAL_EXAMPLE_LIST in ${indexTsPath}`);
  }

  const parsed = evalStaticAstNode(foundArrayNode);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('OFFICIAL_EXAMPLE_LIST parsed empty');
  }
  return parsed;
}

function buildExamplesBundle() {
  const indexTsPath = path.join(examplesSrcDir, 'index.ts');
  ensureFile(indexTsPath);

  const officialList = loadOfficialExampleMetadata(indexTsPath);
  const examples = [];

  for (const item of officialList) {
    if (!item?.filename) continue;
    const cppPath = path.join(examplesSrcDir, item.filename);
    if (!fs.existsSync(cppPath)) continue;
    examples.push({
      ...item,
      source: 'official',
      code: fs.readFileSync(cppPath, 'utf8'),
    });
  }

  const communityDir = path.join(examplesSrcDir, 'community');
  if (fs.existsSync(communityDir)) {
    for (const entry of fs.readdirSync(communityDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('_')) continue;
      const metaPath = path.join(communityDir, entry.name, 'meta.json');
      const mainCppPath = path.join(communityDir, entry.name, 'main.cpp');
      if (!fs.existsSync(metaPath) || !fs.existsSync(mainCppPath)) continue;
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      examples.push({
        ...meta,
        filename: `community/${entry.name}/main.cpp`,
        source: 'community',
        code: fs.readFileSync(mainCppPath, 'utf8'),
      });
    }
  }

  return examples;
}

function main() {
  const wasmJs = path.join(creativePkgDir, 'suanxincpp_creative.js');
  const wasmBin = path.join(creativePkgDir, 'suanxincpp_creative_bg.wasm');
  ensureFile(wasmJs, 'run `node scripts/build_wasm.mjs` first');
  ensureFile(wasmBin, 'run `node scripts/build_wasm.mjs` first');

  const cppApiDoc = path.join(skillRefDir, 'cpp-and-creative-api.md');
  const reactDoc = path.join(skillRefDir, 'react-integration.md');
  ensureFile(cppApiDoc);
  ensureFile(reactDoc);

  const pkgJson = JSON.parse(fs.readFileSync(path.join(mcpDir, 'package.json'), 'utf8'));

  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(wasmOutDir, { recursive: true });
  fs.mkdirSync(dataOutDir, { recursive: true });

  // 1. Copy MCP source modules & ensure POSIX executable bit on cli.mjs
  const srcDir = path.join(mcpDir, 'src');
  for (const file of fs.readdirSync(srcDir)) {
    if (!file.endsWith('.mjs')) continue;
    const dst = path.join(distDir, file);
    fs.copyFileSync(path.join(srcDir, file), dst);
    if (file === 'cli.mjs') {
      try {
        fs.chmodSync(dst, 0o755);
      } catch (_e) {}
    }
  }

  // 2. Copy compiled Creative Wasm (includes CoreTraceSession, TraceSession, WasmEngine, CreativeWasmEngine)
  fs.copyFileSync(wasmJs, path.join(wasmOutDir, 'suanxincpp_creative.js'));
  fs.copyFileSync(wasmBin, path.join(wasmOutDir, 'suanxincpp_creative_bg.wasm'));

  // 3. Copy LICENSE & NOTICE for Apache-2.0 distribution
  for (const legalFile of ['LICENSE', 'NOTICE']) {
    const srcLegal = path.join(rootDir, legalFile);
    if (fs.existsSync(srcLegal)) {
      fs.copyFileSync(srcLegal, path.join(distDir, legalFile));
    }
  }

  // 4. Generate examples bundle, metadata & copy references
  const examples = buildExamplesBundle();
  fs.writeFileSync(
    path.join(dataOutDir, 'examples.json'),
    JSON.stringify(examples, null, 2),
    'utf8'
  );
  fs.writeFileSync(
    path.join(dataOutDir, 'meta.json'),
    JSON.stringify({ name: 'suanxincpp-mcp', version: pkgJson.version || '1.0.0' }, null, 2),
    'utf8'
  );
  fs.copyFileSync(cppApiDoc, path.join(dataOutDir, 'cpp-and-creative-api.md'));
  fs.copyFileSync(reactDoc, path.join(dataOutDir, 'react-integration.md'));

  const wasmKb = (fs.statSync(wasmBin).size / 1024).toFixed(1);
  console.log(`✅ Built @suanxin/cpp-mcp v${pkgJson.version} -> ${distDir} (${examples.length} examples, Wasm ${wasmKb} KB)`);
}

main();
