import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');

let cachedExamples = null;
let cachedDocs = null;

function loadExamples() {
  if (!cachedExamples) {
    const raw = fs.readFileSync(path.join(dataDir, 'examples.json'), 'utf8');
    cachedExamples = JSON.parse(raw);
  }
  return cachedExamples;
}

function loadDocs() {
  if (!cachedDocs) {
    const cppApi = fs.readFileSync(path.join(dataDir, 'cpp-and-creative-api.md'), 'utf8');
    const reactGuide = fs.readFileSync(path.join(dataDir, 'react-integration.md'), 'utf8');
    cachedDocs = {
      'suanxincpp://reference/cpp-and-creative-api': {
        name: 'SuanxinCPP C++ & Creative API Reference',
        mimeType: 'text/markdown',
        text: cppApi,
      },
      'suanxincpp://reference/react-integration': {
        name: 'SuanxinCPP React & Markdown Integration Reference',
        mimeType: 'text/markdown',
        text: reactGuide,
      },
    };
  }
  return cachedDocs;
}

function splitMarkdownSections(markdown, docUri) {
  const lines = markdown.split(/\r?\n/);
  const sections = [];
  let heading = 'Overview';
  let buffer = [];

  const flush = () => {
    const content = buffer.join('\n').trim();
    if (content) {
      sections.push({ docUri, heading, content });
    }
    buffer = [];
  };

  for (const line of lines) {
    if (/^#{1,3}\s+/.test(line)) {
      flush();
      heading = line.replace(/^#{1,3}\s+/, '').trim();
    } else {
      buffer.push(line);
    }
  }
  flush();
  return sections;
}

export function listResources() {
  return [
    {
      uri: 'suanxincpp://reference/cpp-and-creative-api',
      name: 'SuanxinCPP C++ & Creative API Reference',
      description: 'Supported C++ subset, STL, Turtle graphics, 2D multi-layer Canvas, procedural audio, and 40 FPS input APIs',
      mimeType: 'text/markdown',
    },
    {
      uri: 'suanxincpp://reference/react-integration',
      name: 'SuanxinCPP React & Markdown Integration Reference',
      description: 'Using @suanxin/cpp-core, @suanxin/cpp-creative, @suanxin/cpp-helper, and Markdown fences',
      mimeType: 'text/markdown',
    },
    {
      uri: 'suanxincpp://examples/index',
      name: 'SuanxinCPP Built-in & Community Examples Index',
      description: 'JSON index of all official and community C++ examples with IDs, categories, and descriptions',
      mimeType: 'application/json',
    },
  ];
}

export function readResource(uri) {
  const docs = loadDocs();
  if (docs[uri]) {
    return {
      uri,
      mimeType: docs[uri].mimeType,
      text: docs[uri].text,
    };
  }
  if (uri === 'suanxincpp://examples/index') {
    const index = loadExamples().map(({ code: _code, ...meta }) => meta);
    return {
      uri,
      mimeType: 'application/json',
      text: JSON.stringify(index, null, 2),
    };
  }
  return null;
}

export function searchReferenceAndExamples(args = {}) {
  const examples = loadExamples();
  const docs = loadDocs();

  const id = typeof args.id === 'string' ? args.id.trim() : '';
  const query = typeof args.query === 'string' ? args.query.trim() : '';
  const category = typeof args.category === 'string' ? args.category.trim() : '';
  const includeCode = Boolean(args.includeCode);
  const limit = Math.max(1, Math.min(20, Number(args.limit) || 8));

  // Exact example lookup by ID
  if (id) {
    const found = examples.find((e) => e.id === id);
    if (!found) {
      return {
        found: false,
        message: `No example found with id "${id}".`,
        availableIds: examples.map((e) => e.id),
      };
    }
    return {
      found: true,
      example: found,
    };
  }

  // No filter -> overview of categories & example list
  if (!query && !category) {
    const categories = {};
    for (const ex of examples) {
      categories[ex.category] = (categories[ex.category] || 0) + 1;
    }
    return {
      totalExamples: examples.length,
      categories,
      examples: examples.slice(0, limit).map(({ code: _code, ...meta }) => meta),
      hint: 'Pass `query` to search APIs & examples, `category` to filter, or `id` to fetch full C++ source code.',
    };
  }

  const terms = query
    ? query.toLowerCase().split(/\s+/).filter(Boolean)
    : [];

  // Search examples
  const matchedExamples = [];
  for (const ex of examples) {
    const exId = String(ex.id || '');
    const exTitle = String(ex.title || '');
    const exCategory = String(ex.category || '');
    const exDesc = String(ex.description || '');
    if (category && !exCategory.toLowerCase().includes(category.toLowerCase())) {
      continue;
    }
    const haystack = [
      exId,
      exTitle,
      exCategory,
      exDesc,
      ex.filename,
      ...(Array.isArray(ex.tags) ? ex.tags : []),
      ex.code,
    ]
      .filter(Boolean)
      .join('\n')
      .toLowerCase();

    let score = 0;
    if (terms.length === 0) {
      score = 1;
    } else {
      for (const term of terms) {
        if (exId.toLowerCase().includes(term) || exTitle.toLowerCase().includes(term)) score += 4;
        else if (exDesc.toLowerCase().includes(term)) score += 2;
        else if (haystack.includes(term)) score += 1;
      }
    }

    if (score > 0) {
      matchedExamples.push({ score, ex });
    }
  }
  matchedExamples.sort((a, b) => b.score - a.score);

  // Search reference doc sections
  const matchedDocs = [];
  if (terms.length > 0) {
    for (const [docUri, doc] of Object.entries(docs)) {
      const sections = splitMarkdownSections(doc.text, docUri);
      for (const sec of sections) {
        const lowerHeading = sec.heading.toLowerCase();
        const lowerBody = sec.content.toLowerCase();
        let score = 0;
        for (const term of terms) {
          if (lowerHeading.includes(term)) score += 4;
          else if (lowerBody.includes(term)) score += 2;
        }
        if (score > 0) {
          matchedDocs.push({ score, ...sec });
        }
      }
    }
    matchedDocs.sort((a, b) => b.score - a.score);
  }

  return {
    query: query || undefined,
    category: category || undefined,
    apiMatches: matchedDocs.slice(0, 5).map(({ score: _s, ...rest }) => rest),
    exampleMatches: matchedExamples.slice(0, limit).map(({ ex }) => {
      if (includeCode) return ex;
      const { code: _code, ...meta } = ex;
      return meta;
    }),
  };
}
