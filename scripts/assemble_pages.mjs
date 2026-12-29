import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const SITE_SRC = path.join(ROOT, 'apps', 'site');
const PLAYGROUND_DIST = path.join(ROOT, 'apps', 'playground', 'dist');
const DOCS_DIST = path.join(ROOT, 'apps', 'docs', 'dist');
const LLMS_SRC = path.join(ROOT, 'apps', 'playground', 'public', 'llms.txt');
const OUT_DIR = path.join(ROOT, '_site');

function assertExists(targetPath, label) {
  if (!fs.existsSync(targetPath)) {
    throw new Error(`Missing required artifact (${label}): ${targetPath}`);
  }
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true, force: true });
}

function main() {
  assertExists(path.join(SITE_SRC, 'index.html'), 'landing page');
  assertExists(path.join(PLAYGROUND_DIST, 'index.html'), 'playground dist');
  assertExists(path.join(DOCS_DIST, 'index.html'), 'docs dist');
  assertExists(LLMS_SRC, 'llms.txt');

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 1. Static landing page at /
  copyDir(SITE_SRC, OUT_DIR);

  // 2. Playground at /playground/
  copyDir(PLAYGROUND_DIST, path.join(OUT_DIR, 'playground'));

  // 3. Docs at /docs/
  copyDir(DOCS_DIST, path.join(OUT_DIR, 'docs'));

  // 4. Preserve /llms.txt at Pages root
  fs.copyFileSync(LLMS_SRC, path.join(OUT_DIR, 'llms.txt'));

  // 5. Disable Jekyll processing on GitHub Pages
  fs.writeFileSync(path.join(OUT_DIR, '.nojekyll'), '');

  console.log('[assemble_pages] Assembled _site/ successfully:');
  console.log('  /              <- apps/site/*');
  console.log('  /playground/   <- apps/playground/dist/*');
  console.log('  /docs/         <- apps/docs/dist/*');
  console.log('  /llms.txt      <- apps/playground/public/llms.txt');
  console.log('  /.nojekyll');
}

main();
