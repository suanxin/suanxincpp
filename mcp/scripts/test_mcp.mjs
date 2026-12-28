import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cliPath = path.resolve(__dirname, '..', 'dist', 'cli.mjs');

class McpTestClient {
  constructor(child) {
    this.child = child;
    this.nextId = 1;
    this.pending = new Map();
    this.nullIdResponses = [];
    const rl = readline.createInterface({ input: child.stdout });
    rl.on('line', (line) => {
      if (!line.trim()) return;
      const msg = JSON.parse(line);
      if (msg.id !== undefined && msg.id !== null && this.pending.has(msg.id)) {
        const { resolve } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        resolve(msg);
      } else {
        this.nullIdResponses.push(msg);
      }
    });
  }

  request(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout waiting for ${method} (id=${id})`));
      }, 15000);
      this.pending.set(id, {
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg);
        },
      });
      this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
  }

  notify(method, params = {}) {
    this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
  }

  sendRaw(obj) {
    this.child.stdin.write(`${JSON.stringify(obj)}\n`);
  }

  async callTool(name, args) {
    const resp = await this.request('tools/call', { name, arguments: args });
    assert.equal(resp.error, undefined, `RPC error for ${name}: ${JSON.stringify(resp.error)}`);
    assert.ok(!resp.result.isError, `Tool error for ${name}: ${JSON.stringify(resp.result)}`);
    return JSON.parse(resp.result.content[0].text);
  }
}

async function runTests() {
  const child = spawn(process.execPath, [cliPath], { stdio: ['pipe', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  const client = new McpTestClient(child);

  try {
    // 1. Handshake & protocol version negotiation
    const init = await client.request('initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'mcp-test', version: '1.0.0' },
    });
    assert.equal(init.result.serverInfo.name, 'suanxincpp-mcp');
    assert.equal(init.result.protocolVersion, '2025-03-26');
    client.notify('notifications/initialized');

    const ping = await client.request('ping');
    assert.deepEqual(ping.result, {});

    // 2. JSON-RPC 2.0 protocol edge cases
    const unknownTool = await client.request('tools/call', { name: 'nonexistent_tool', arguments: {} });
    assert.equal(unknownTool.error?.code, -32602);

    const missingCode = await client.request('tools/call', { name: 'run_cpp', arguments: {} });
    assert.equal(missingCode.error?.code, -32602);

    client.sendRaw({ jsonrpc: '2.0', id: null, method: 'ping' });
    client.sendRaw([{ jsonrpc: '2.0', id: 99, method: 'ping' }]);
    await client.request('ping'); // Barrier to ensure previous raw frames were processed
    assert.ok(client.nullIdResponses.length >= 2);
    assert.equal(client.nullIdResponses[0].error?.code, -32600);
    assert.equal(client.nullIdResponses[1].error?.code, -32600);

    // 3. List tools & resources
    const tools = await client.request('tools/list');
    const toolNames = tools.result.tools.map((t) => t.name);
    assert.deepEqual(toolNames, [
      'check_syntax',
      'run_cpp',
      'trace_cpp',
      'search_reference_and_examples',
    ]);

    const resList = await client.request('resources/list');
    assert.equal(resList.result.resources.length, 3);
    const apiRes = await client.request('resources/read', {
      uri: 'suanxincpp://reference/cpp-and-creative-api',
    });
    assert.ok(apiRes.result.contents[0].text.includes('music.beep'));

    // 4. check_syntax (valid + invalid)
    const okSyntax = await client.callTool('check_syntax', {
      code: '#include <iostream>\nusing namespace std;\nint main(){ cout << 123 << endl; return 0; }',
      mode: 'csp',
    });
    assert.equal(okSyntax.ok, true);

    const badSyntax = await client.callTool('check_syntax', {
      code: '#include <iostream>\nint main(){ int x = ; return 0; }',
      mode: 'csp',
    });
    assert.equal(badSyntax.ok, false);
    assert.ok(badSyntax.formattedError || badSyntax.error);

    // 5. run_cpp: CSP stdin (including pre-cin stdout), Creative draws + delay(), and infinite loop guard
    const runCin = await client.callTool('run_cpp', {
      code: '#include <iostream>\nusing namespace std;\nint main(){ int a, b; cout << "pre\\n"; cin >> a >> b; cout << (a * b) << endl; return 0; }',
      stdin: '6 7',
      mode: 'csp',
    });
    assert.equal(runCin.status, 'finished');
    assert.equal(runCin.stdout.trim(), 'pre\n42');

    const runCreativeDelay = await client.callTool('run_cpp', {
      code: '#include <creative.h>\n#include <iostream>\nusing namespace std;\nint main(){ canvas(400, 300); bg("#0f172a"); fill(255, 200, 0); circle(0, 0, 50); cout << "ok" << endl; delay(20); cout << "after" << endl; return 0; }',
      mode: 'creative',
      includeDraws: true,
    });
    assert.equal(runCreativeDelay.status, 'finished');
    assert.equal(runCreativeDelay.stdout.trim(), 'ok\nafter');
    assert.ok(runCreativeDelay.draws.totalCommands >= 4, `Expected >=4 draws, got ${JSON.stringify(runCreativeDelay.draws)}`);

    const runInfinite = await client.callTool('run_cpp', {
      code: '#include <iostream>\nusing namespace std;\nint main(){ int x = 0; while (true) { x++; } return 0; }',
      mode: 'csp',
      maxSteps: 6000,
      maxWallTimeMs: 1500,
    });
    assert.equal(runInfinite.status, 'step_limit_exceeded');
    assert.equal(runInfinite.executedSteps, 6000);

    // 6. trace_cpp: variable snapshots & needs_input pause
    const traceLoop = await client.callTool('trace_cpp', {
      code: '#include <iostream>\nusing namespace std;\nint main(){ int s = 0; for (int i = 1; i <= 3; i++) s += i; cout << s << endl; return 0; }',
      mode: 'csp',
      maxSteps: 50,
    });
    assert.equal(traceLoop.status, 'finished');
    assert.equal(traceLoop.totalStdout.trim(), '6');
    assert.ok(traceLoop.steps.length >= 5);

    const tracePause = await client.callTool('trace_cpp', {
      code: '#include <iostream>\nusing namespace std;\nint main(){ int n; cin >> n; cout << n << endl; return 0; }',
      stdin: '',
      mode: 'csp',
      eofPolicy: 'pause',
    });
    assert.equal(tracePause.status, 'needs_input');
    assert.equal(tracePause.inputLine, 3);

    // 7. search_reference_and_examples: exact ID + keyword search
    const piano = await client.callTool('search_reference_and_examples', { id: 'piano' });
    assert.equal(piano.found, true);
    assert.ok(piano.example.code.includes('music.beep'));

    const searchRes = await client.callTool('search_reference_and_examples', {
      query: 'music.beep',
    });
    assert.ok(searchRes.apiMatches.length > 0);
    assert.ok(searchRes.exampleMatches.length > 0);

    console.log('✅ All @suanxin/cpp-mcp stdio protocol & Wasm tool tests passed!');
  } finally {
    child.stdin.end();
    await new Promise((resolve) => {
      const t = setTimeout(() => {
        child.kill();
        resolve();
      }, 2000);
      child.once('exit', () => {
        clearTimeout(t);
        resolve();
      });
    });
    if (stderr.trim()) {
      console.error('MCP stderr:', stderr);
    }
  }
}

runTests().catch((err) => {
  console.error('❌ MCP test failed:', err);
  process.exit(1);
});
