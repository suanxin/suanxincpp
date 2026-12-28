#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  ALLOWED_CATEGORIES,
  SLUG_PATTERN,
  getOfficialIds,
  validateSubmissionDirectory,
} from './validate_community_submissions.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const COMMUNITY_ROOT = path.join(ROOT, 'packages', 'examples', 'src', 'community');

/**
 * 解析 GitHub Issue Form 生成的 Markdown 段落（以 `### Heading` 分隔，自动忽略代码围栏内的 `###`）
 */
export function parseIssueFormSections(body) {
  const sections = {};
  const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
  let currentHeading = null;
  let buffer = [];
  let activeFenceChar = null;
  let activeFenceLen = 0;

  const flush = () => {
    if (currentHeading !== null) {
      sections[currentHeading] = buffer.join('\n').trim();
    }
  };

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const rest = fenceMatch[2] || '';
      if (!activeFenceChar) {
        activeFenceChar = marker[0];
        activeFenceLen = marker.length;
      } else if (marker[0] === activeFenceChar && marker.length >= activeFenceLen && rest.trim() === '') {
        activeFenceChar = null;
        activeFenceLen = 0;
      }
      if (currentHeading !== null) buffer.push(line);
      continue;
    }

    if (!activeFenceChar) {
      const m = line.match(/^###\s+(.+?)\s*$/);
      if (m) {
        flush();
        currentHeading = m[1].trim();
        buffer = [];
        continue;
      }
    }

    if (currentHeading !== null) {
      buffer.push(line);
    }
  }
  flush();
  return sections;
}

function getSection(sections, candidates) {
  for (const key of Object.keys(sections)) {
    const lower = key.toLowerCase();
    for (const c of candidates) {
      if (lower.includes(c.toLowerCase())) {
        const val = sections[key].trim();
        if (val === '_No response_') return '';
        return val;
      }
    }
  }
  return '';
}

function stripCodeFence(raw) {
  const trimmed = String(raw || '').replace(/\r\n/g, '\n').trim();
  const dynamicFence = trimmed.match(/^(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n\1$/);
  if (dynamicFence) return dynamicFence[2];
  const emptyFence = trimmed.match(/^(`{3,}|~{3,})[^\n]*\n\1$/);
  if (emptyFence) return '';
  return trimmed;
}

function wrapCodeBlock(text, lang = 'text') {
  const content = String(text || '');
  const backtickRuns = content.match(/`+/g) || [];
  const maxRun = backtickRuns.reduce((m, s) => Math.max(m, s.length), 2);
  const fence = '`'.repeat(maxRun + 1);
  return `${fence}${lang}\n${content}\n${fence}`;
}

function slugify(raw, issueNumber) {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  if (SLUG_PATTERN.test(cleaned)) return cleaned;
  return `community-work-${issueNumber || Date.now().toString(36)}`;
}

function parseAgreementCheckboxes(raw) {
  const lines = String(raw || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^-\s*\[[xX ]\]/.test(l));
  const checked = lines
    .filter((l) => /^-\s*\[[xX]\]/.test(l))
    .map((l) => l.replace(/^-\s*\[[xX]\]\s*/, ''));
  const unchecked = lines
    .filter((l) => /^-\s*\[\s\]/.test(l))
    .map((l) => l.replace(/^-\s*\[\s\]\s*/, ''));

  const missing = [...unchecked];
  if (checked.length < 3) {
    const joined = checked.join('\n');
    if (!joined.includes('原创')) missing.push('缺少「原创/合法授权」勾选声明');
    if (!joined.includes('Apache-2.0')) missing.push('缺少「Apache-2.0 开源协议」勾选声明');
    if (missing.length === 0) missing.push('须完整保留并勾选全部 3 项开源与原创声明');
  }
  return { ok: missing.length === 0 && checked.length >= 3, unchecked: missing };
}

export function extractSubmissionFromIssue({ body, authorLogin, issueNumber, createdAt }) {
  const sections = parseIssueFormSections(body);
  const title = getSection(sections, ['作品标题', 'Project Title']);
  const rawSlug = getSection(sections, ['作品英文标识', 'Project Slug']);
  const categoryRaw = getSection(sections, ['作品分类', 'Category']);
  const description = getSection(sections, ['作品简介', 'Description']);
  const tagsRaw = getSection(sections, ['标签', 'Tags']);
  const defaultInput = stripCodeFence(getSection(sections, ['默认控制台输入', 'Default Input']));
  const codeRaw = getSection(sections, ['C++ 源代码', 'C++ Source Code']);
  const agreementRaw = getSection(sections, ['开源与原创声明', 'License & Originality']);

  const slug = rawSlug ? rawSlug.trim().toLowerCase() : slugify(title, issueNumber);
  const category = ALLOWED_CATEGORIES.find((c) => categoryRaw.includes(c)) || categoryRaw;
  const tags = tagsRaw
    ? tagsRaw
        .split(/[,，、\s]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 5)
    : [];

  const dateStr = (createdAt || new Date().toISOString()).slice(0, 10);
  const cleanAuthor = authorLogin ? `@${authorLogin.replace(/^@/, '')}` : 'Community Contributor';
  const authorUrl = authorLogin
    ? `https://github.com/${authorLogin.replace(/^@/, '')}`
    : undefined;

  const meta = {
    id: slug,
    title,
    category,
    description,
    author: cleanAuthor,
    ...(authorUrl ? { authorUrl } : {}),
    license: 'Apache-2.0',
    ...(tags.length > 0 ? { tags } : {}),
    ...(defaultInput ? { defaultInput } : {}),
    createdAt: dateStr,
  };

  const code = stripCodeFence(codeRaw);
  const agreement = parseAgreementCheckboxes(agreementRaw);

  return { slug, meta, code, agreement };
}

export function formatMarkdownReport(extracted, validation, issueNumber) {
  const { slug, meta, agreement } = extracted;
  const allErrors = [...validation.errors];
  if (!agreement.ok) {
    allErrors.unshift(
      `请勾选全部开源与原创声明复选框（未勾选：${agreement.unchecked.join('；')}）`
    );
  }
  const ok = allErrors.length === 0;
  const m = validation.metrics;

  const lines = [
    '<!-- suanxincpp-submission-bot -->',
    ok ? '### ✅ 作品自动验收通过' : '### ❌ 作品自动验收未通过',
    '',
    `- **作品标识 (slug)**：\`${slug}\``,
    `- **标题**：${meta.title || '（未填写）'}`,
    `- **分类**：${meta.category || '（未填写）'}`,
    `- **作者署名**：${meta.authorUrl ? `[${meta.author}](${meta.authorUrl})` : meta.author}`,
    `- **开源协议**：\`${meta.license}\``,
  ];

  if (m) {
    lines.push(
      `- **引擎试跑结果**：模式 \`${m.effectiveMode}\` · 状态 \`${m.status}\` · 绘制指令 \`${m.drawCommands}\` 条 · 每帧交互 \`${m.hasFrameLoop ? '是' : '否'}\` · 合成音频 \`${m.hasAudio ? '是' : '否'}\` · 源码 \`${m.lines}\` 行 (${m.bytes} 字节)`
    );
    if (m.stdoutPreview) {
      lines.push('', '<details><summary>查看控制台输出摘要</summary>', '', wrapCodeBlock(m.stdoutPreview, 'text'), '</details>');
    }
  }

  if (validation.warnings.length > 0) {
    lines.push('', '#### ⚠️ 提示建议');
    for (const w of validation.warnings) lines.push(`- ${w}`);
  }

  if (allErrors.length > 0) {
    lines.push('', '#### ✖ 需要修复的问题');
    for (const e of allErrors) {
      if (e.includes('\n')) {
        const [head, ...rest] = e.split('\n');
        lines.push(`- ${head}`, '', wrapCodeBlock(rest.join('\n'), 'text'));
      } else {
        lines.push(`- ${e}`);
      }
    }
    lines.push('', '> 直接编辑本 Issue 修正上述问题后，机器人会自动重新验收。');
  } else {
    lines.push(
      '',
      `> 感谢投稿！本作品已通过算心 WebC++ 引擎自动编译试跑。仓库维护者人工复核后，只需给本 Issue 打上 \`approved\` 标签，系统将自动生成收录 PR（关联 #${issueNumber || 'N/A'}）并在合并后上线「社区作品」展厅。`
    );
  }

  return { ok, markdown: lines.join('\n') };
}

function collectExistingIds(excludeSlug = null) {
  const ids = getOfficialIds();
  if (fs.existsSync(COMMUNITY_ROOT)) {
    for (const d of fs.readdirSync(COMMUNITY_ROOT, { withFileTypes: true })) {
      if (d.isDirectory() && d.name !== excludeSlug) {
        ids.add(d.name);
      }
    }
  }
  return ids;
}

function parseCliArgs(argv) {
  const opts = {
    mode: 'validate',
    bodyFile: null,
    author: process.env.ISSUE_AUTHOR || '',
    issueNumber: process.env.ISSUE_NUMBER || '',
    createdAt: process.env.ISSUE_CREATED_AT || '',
    reportOut: null,
    metaOut: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--mode' && argv[i + 1]) opts.mode = argv[++i];
    else if (a === '--body-file' && argv[i + 1]) opts.bodyFile = argv[++i];
    else if (a === '--author' && argv[i + 1]) opts.author = argv[++i];
    else if (a === '--issue' && argv[i + 1]) opts.issueNumber = argv[++i];
    else if (a === '--created-at' && argv[i + 1]) opts.createdAt = argv[++i];
    else if (a === '--report-out' && argv[i + 1]) opts.reportOut = argv[++i];
    else if (a === '--meta-out' && argv[i + 1]) opts.metaOut = argv[++i];
  }
  return opts;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const opts = parseCliArgs(process.argv.slice(2));
  const run = async () => {
    const body = opts.bodyFile
      ? fs.readFileSync(opts.bodyFile, 'utf8')
      : process.env.ISSUE_BODY || '';

    const extracted = extractSubmissionFromIssue({
      body,
      authorLogin: opts.author,
      issueNumber: opts.issueNumber,
      createdAt: opts.createdAt,
    });

    const tmpParent = fs.mkdtempSync(path.join(os.tmpdir(), 'sxc-sub-'));
    const safeDirName = SLUG_PATTERN.test(extracted.slug) ? extracted.slug : 'invalid-slug';
    const tmpDir = path.join(tmpParent, safeDirName);
    fs.mkdirSync(tmpDir, { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'meta.json'), `${JSON.stringify(extracted.meta, null, 2)}\n`, 'utf8');
    fs.writeFileSync(path.join(tmpDir, 'main.cpp'), `${extracted.code.trimEnd()}\n`, 'utf8');

    let validation;
    try {
      const existingIds = collectExistingIds();
      validation = await validateSubmissionDirectory(tmpDir, existingIds);
      // 若 slug 本身非法，保留原始 slug 报错而非临时目录名
      if (!SLUG_PATTERN.test(extracted.slug)) {
        validation.errors = validation.errors.filter((e) => !e.includes('invalid-slug'));
        validation.errors.unshift(
          `作品英文标识 "${extracted.slug}" 格式无效，仅允许小写字母、数字和连字符（长度 2~48）`
        );
        validation.ok = false;
      }
    } finally {
      fs.rmSync(tmpParent, { recursive: true, force: true });
    }

    const report = formatMarkdownReport(extracted, validation, opts.issueNumber);

    if (opts.reportOut) {
      fs.writeFileSync(opts.reportOut, report.markdown, 'utf8');
    } else {
      console.log(report.markdown);
    }

    if (opts.metaOut) {
      fs.writeFileSync(
        opts.metaOut,
        JSON.stringify({ ok: report.ok, slug: extracted.slug, meta: extracted.meta }, null, 2),
        'utf8'
      );
    }

    if (opts.mode === 'scaffold') {
      if (!report.ok) {
        console.error('❌ 投稿校验未通过，中止生成社区作品目录');
        process.exit(1);
      }
      if (!SLUG_PATTERN.test(extracted.slug)) {
        console.error(`❌ 非法目录标识：${extracted.slug}`);
        process.exit(1);
      }
      const targetDir = path.resolve(COMMUNITY_ROOT, extracted.slug);
      const expectedPrefix = `${path.resolve(COMMUNITY_ROOT)}${path.sep}`;
      if (!targetDir.startsWith(expectedPrefix)) {
        console.error(`❌ 目标路径越界：${targetDir}`);
        process.exit(1);
      }
      if (fs.existsSync(targetDir)) {
        console.error(`❌ 目标目录已存在：${targetDir}`);
        process.exit(1);
      }
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(
        path.join(targetDir, 'meta.json'),
        `${JSON.stringify(extracted.meta, null, 2)}\n`,
        'utf8'
      );
      fs.writeFileSync(
        path.join(targetDir, 'main.cpp'),
        `${extracted.code.trimEnd()}\n`,
        'utf8'
      );
      console.log(`✅ 已生成社区作品目录：packages/examples/src/community/${extracted.slug}/`);
    }

    process.exit(report.ok ? 0 : 1);
  };

  run().catch((err) => {
    console.error('❌ Issue 解析脚本异常:', err);
    process.exit(1);
  });
}
