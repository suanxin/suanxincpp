#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { checkSyntax, runCpp, traceCpp } from './engine.mjs';
import { listResources, readResource, searchReferenceAndExamples } from './reference.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadServerInfo() {
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'meta.json'), 'utf8'));
    return {
      name: meta.name || 'suanxincpp-mcp',
      version: meta.version || '1.0.0',
    };
  } catch (_e) {
    return { name: 'suanxincpp-mcp', version: '1.0.0' };
  }
}

const SERVER_INFO = loadServerInfo();
const LATEST_PROTOCOL_VERSION = '2025-03-26';
const SUPPORTED_PROTOCOL_VERSIONS = new Set(['2025-03-26', '2024-11-05']);

const TOOLS = [
  {
    name: 'check_syntax',
    description:
      'Compile and statically lint a SuanxinCPP C++ program without executing it. Use this to verify syntax, required headers, and mode compatibility.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'C++ source code to check.' },
        mode: {
          type: 'string',
          enum: ['auto', 'csp', 'creative'],
          description: 'Engine mode: auto (default), csp (strict standard C++), or creative (graphics/turtle/audio).',
        },
        maxDepth: {
          type: 'integer',
          description: 'Max recursion depth (default 1000, max 10000).',
        },
      },
      required: ['code'],
    },
  },
  {
    name: 'run_cpp',
    description:
      'Compile and deterministically execute a SuanxinCPP C++ program in the local WebAssembly VM. Returns stdout, draw command summary, and runtime diagnostics.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'C++ source code to execute.' },
        stdin: { type: 'string', description: 'Optional standard input fed to cin/scanf/getline/getchar.' },
        mode: {
          type: 'string',
          enum: ['auto', 'csp', 'creative'],
          description: 'Engine mode (default auto).',
        },
        maxDepth: { type: 'integer', description: 'Max recursion depth (default 1000, max 10000).' },
        maxSteps: { type: 'integer', description: 'Safety step limit (default 100000, max 500000).' },
        maxWallTimeMs: { type: 'integer', description: 'Wall-time guard in milliseconds (default 2500, max 10000).' },
        maxOutputChars: { type: 'integer', description: 'Max captured stdout characters (default 65536, max 262144).' },
        includeDraws: {
          type: 'boolean',
          description: 'When true, include a sample of raw draw commands in addition to counts.',
        },
        maxDrawsSample: {
          type: 'integer',
          description: 'Max draw commands returned in sample when includeDraws is true (default 50, max 200).',
        },
      },
      required: ['code'],
    },
  },
  {
    name: 'trace_cpp',
    description:
      'Execute a SuanxinCPP C++ program step-by-step and return line numbers, variable snapshots, stdout deltas, and any interactive input pause point.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'C++ source code to trace.' },
        stdin: { type: 'string', description: 'Optional initial stdin.' },
        mode: {
          type: 'string',
          enum: ['auto', 'csp', 'creative'],
          description: 'Engine mode (default auto).',
        },
        maxDepth: { type: 'integer', description: 'Max recursion depth (default 1000, max 10000).' },
        maxSteps: { type: 'integer', description: 'Max trace steps to capture (default 120, max 2000).' },
        maxWallTimeMs: { type: 'integer', description: 'Wall-time guard in milliseconds (default 2500, max 10000).' },
        maxOutputChars: { type: 'integer', description: 'Max captured stdout characters (default 65536, max 262144).' },
        watchVars: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional list of variable names to filter snapshots.',
        },
        eofPolicy: {
          type: 'string',
          enum: ['pause', 'eof'],
          description: 'Behavior when stdin is exhausted: pause (default, reports needs_input) or eof.',
        },
      },
      required: ['code'],
    },
  },
  {
    name: 'search_reference_and_examples',
    description:
      'Search SuanxinCPP C++/Creative/React API documentation and browse or fetch full source code of the 40+ built-in and community examples.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword(s) to search across API docs and examples (e.g. "music.beep", "turtle", "piano").' },
        category: { type: 'string', description: 'Filter examples by category name.' },
        id: { type: 'string', description: 'Exact example ID (e.g. "piano", "hanoi") to fetch its full C++ source code.' },
        includeCode: { type: 'boolean', description: 'Include full C++ source in search results (default false).' },
        limit: { type: 'integer', description: 'Max example results to return (default 8, max 20).' },
      },
    },
  },
];

const KNOWN_TOOLS = new Set(TOOLS.map((t) => t.name));

function sendJson(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function sendResult(id, result) {
  sendJson({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message, data) {
  const err = { code, message };
  if (data !== undefined) err.data = data;
  sendJson({ jsonrpc: '2.0', id, error: err });
}

function validateToolArgs(name, args) {
  if (!args || typeof args !== 'object' || Array.isArray(args)) {
    return 'Tool arguments must be a JSON object.';
  }
  if (name === 'check_syntax' || name === 'run_cpp' || name === 'trace_cpp') {
    if (typeof args.code !== 'string' || !args.code.trim()) {
      return `Tool "${name}" requires a non-empty string argument "code".`;
    }
  }
  return null;
}

async function executeTool(name, args) {
  try {
    let output;
    switch (name) {
      case 'check_syntax':
        output = await checkSyntax(args);
        break;
      case 'run_cpp':
        output = await runCpp(args);
        break;
      case 'trace_cpp':
        output = await traceCpp(args);
        break;
      case 'search_reference_and_examples':
        output = searchReferenceAndExamples(args);
        break;
      default:
        throw new Error(`Unknown tool: ${name}`);
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(output, null, 2),
        },
      ],
    };
  } catch (err) {
    process.stderr.write(`[suanxincpp-mcp] Tool "${name}" error: ${err?.stack || err}\n`);
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: JSON.stringify({ error: err?.message || String(err) }, null, 2),
        },
      ],
    };
  }
}

async function handleRequest(msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
    sendError(null, -32600, 'Invalid Request: expected a single JSON-RPC 2.0 object');
    return;
  }

  const hasId = Object.prototype.hasOwnProperty.call(msg, 'id');
  const { id, method, params } = msg;

  // MCP forbids id: null
  if (hasId && (id === null || (typeof id !== 'string' && typeof id !== 'number'))) {
    sendError(null, -32600, 'Invalid Request: id must be a string or number');
    return;
  }

  const isNotification = !hasId;

  if (typeof method !== 'string') {
    if (!isNotification) sendError(id, -32600, 'Invalid Request: missing method');
    return;
  }

  try {
    switch (method) {
      case 'initialize': {
        if (isNotification) return;
        const clientVersion = params?.protocolVersion;
        const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(clientVersion)
          ? clientVersion
          : LATEST_PROTOCOL_VERSION;
        sendResult(id, {
          protocolVersion,
          capabilities: {
            tools: {},
            resources: {},
          },
          serverInfo: SERVER_INFO,
        });
        return;
      }

      case 'notifications/initialized':
      case 'notifications/cancelled':
        return;

      case 'ping':
        if (!isNotification) sendResult(id, {});
        return;

      case 'tools/list':
        if (!isNotification) sendResult(id, { tools: TOOLS });
        return;

      case 'tools/call': {
        const toolName = params?.name;
        const toolArgs = params?.arguments ?? {};
        if (typeof toolName !== 'string' || !KNOWN_TOOLS.has(toolName)) {
          if (!isNotification) {
            sendError(id, -32602, `Invalid params: unknown tool "${String(toolName)}"`);
          }
          return;
        }
        const validationErr = validateToolArgs(toolName, toolArgs);
        if (validationErr) {
          if (!isNotification) {
            sendError(id, -32602, `Invalid params: ${validationErr}`);
          }
          return;
        }
        const toolResult = await executeTool(toolName, toolArgs);
        if (!isNotification) sendResult(id, toolResult);
        return;
      }

      case 'resources/list':
        if (!isNotification) sendResult(id, { resources: listResources() });
        return;

      case 'resources/read': {
        if (isNotification) return;
        const uri = params?.uri;
        if (typeof uri !== 'string') {
          sendError(id, -32602, 'Invalid params: uri is required');
          return;
        }
        const res = readResource(uri);
        if (!res) {
          sendError(id, -32002, `Resource not found: ${uri}`);
          return;
        }
        sendResult(id, { contents: [res] });
        return;
      }

      case 'prompts/list':
        if (!isNotification) sendResult(id, { prompts: [] });
        return;

      default:
        if (!isNotification) {
          sendError(id, -32601, `Method not found: ${method}`);
        }
        return;
    }
  } catch (err) {
    process.stderr.write(`[suanxincpp-mcp] Error handling ${method}: ${err?.stack || err}\n`);
    if (!isNotification) {
      sendError(id, -32603, err?.message || 'Internal error');
    }
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

// Process requests sequentially so Wasm host hooks never interleave across concurrent calls
let queue = Promise.resolve();
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  queue = queue
    .then(async () => {
      let parsed;
      try {
        parsed = JSON.parse(trimmed);
      } catch (err) {
        sendError(null, -32700, `Parse error: ${err.message}`);
        return;
      }
      await handleRequest(parsed);
    })
    .catch((err) => {
      process.stderr.write(`[suanxincpp-mcp] Unhandled queue error: ${err?.stack || err}\n`);
    });
});

// Let Node flush stdout and exit naturally once stdin closes and pending queue settles
rl.on('close', () => {
  queue.catch(() => {});
});
