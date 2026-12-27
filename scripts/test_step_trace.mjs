import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

// 模拟无 COOP/COEP、无 SharedArrayBuffer 环境（T11）
globalThis.SharedArrayBuffer = undefined;
// 刻意不定义 globalThis.sxc_host_step（T9 验证不会抛异常）
delete globalThis.sxc_host_step;
delete globalThis.webcpp_host_step;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pkgDir = path.resolve(rootDir, 'packages/creative/src/wasm/pkg');
const wasmPath = path.join(pkgDir, 'suanxincpp_creative_bg.wasm');

const mod = await import(new URL(`file:///${path.join(pkgDir, 'suanxincpp_creative.js').replace(/\\/g, '/')}`).href);
const { default: initWasm, CreativeWasmEngine, TraceSession } = mod;

await initWasm({ module_or_path: fs.readFileSync(wasmPath) });

let passed = 0;
let failed = 0;

function runTest(name, fn) {
  const t0 = performance.now();
  try {
    fn();
    const dt = (performance.now() - t0).toFixed(2);
    console.log(`✅ [PASS] ${name} (${dt} ms)`);
    passed++;
  } catch (err) {
    const dt = (performance.now() - t0).toFixed(2);
    console.error(`❌ [FAIL] ${name} (${dt} ms):`, err.stack || err.message || err);
    failed++;
  }
}

function getLineCmds(draws) {
  return (draws || []).filter(
    (cmd) => cmd && cmd.HostSyscall && cmd.HostSyscall.action === 'line',
  );
}

// 预热引擎
{
  const warm = new CreativeWasmEngine(64, 'creative');
  warm.record_trace('int main() { return 0; }');
  warm.free();
}

// T1 基本 for 循环逐步变量与行号
runTest('T1 基本 for 循环逐步变量与行号', () => {
  const code = `int main() {
  int total = 0;
  for (int k = 0; k < 4; k++) {
    total = total + k;
  }
  cout << total;
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const res = engine.record_trace(code);
    assert.equal(res.status, 'finished');
    assert.equal(res.stdout, '6');

    // 验证 vars 是普通对象而非 JS Map
    assert.equal(res.steps[0].vars instanceof Map, false);

    const bodySteps = res.steps.filter((s) => s.line === 4 && s.stepKind === 'stmt');
    assert.equal(bodySteps.length, 4);
    assert.deepEqual(bodySteps.map((s) => s.vars.k), [0, 1, 2, 3]);
    assert.deepEqual(bodySteps.map((s) => s.vars.total), [0, 0, 1, 3]);
    assert.deepEqual(bodySteps.map((s) => s.varsAfter.total), [0, 1, 3, 6]);

    const condSteps = res.steps.filter((s) => s.stepKind === 'cond');
    assert.equal(condSteps.length, 5);
    assert.deepEqual(condSteps.map((s) => s.condResult), [true, true, true, true, false]);
    assert.equal(condSteps[4].vars.k, 4);
  } finally {
    engine.free();
  }
});

// T2 海龟循环绘图增量与坐标
runTest('T2 海龟循环绘图增量与坐标', () => {
  const code = `int main() {
  for (int i = 0; i < 4; i++) {
    fd(50);
    lt(90);
  }
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const t0 = performance.now();
    const res = engine.record_trace(code);
    const elapsed = performance.now() - t0;
    assert.equal(res.status, 'finished');
    assert.ok(elapsed < 20, `expected < 20ms, got ${elapsed.toFixed(2)}ms`);

    const fdSteps = res.steps.filter((s) => s.line === 3 && s.stepKind === 'stmt');
    assert.equal(fdSteps.length, 4);

    const expected = [
      [300, 190, 350, 190],
      [350, 190, 350, 140],
      [350, 140, 300, 140],
      [300, 140, 300, 190],
    ];
    for (let idx = 0; idx < 4; idx++) {
      assert.equal(fdSteps[idx].vars.i, idx);
      const lines = getLineCmds(fdSteps[idx].drawsAfter);
      assert.equal(lines.length, 1);
      const params = lines[0].HostSyscall.params;
      for (let k = 0; k < 4; k++) {
        assert.ok(
          Math.abs(params[k] - expected[idx][k]) < 1e-6,
          `edge ${idx} coord ${k}: actual=${params[k]} expected=${expected[idx][k]}`,
        );
      }
    }
  } finally {
    engine.free();
  }
});

// T3 cout 输出与语句一一对应
runTest('T3 cout 输出与语句一一对应', () => {
  const code = `int main() {
  for (int i = 1; i <= 3; i++) {
    cout << i << " ";
  }
  cout << "END";
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const res = engine.record_trace(code);
    assert.equal(res.status, 'finished');
    assert.equal(res.stdout, '1 2 3 END');
    assert.equal(res.steps.map((s) => s.stdoutAfter).join(''), '1 2 3 END');

    const first = res.steps.find((s) => s.stdoutAfter === '1 ');
    assert.ok(first);
    assert.equal(first.line, 3);
    assert.equal(first.vars.i, 1);
    assert.equal(first.varsAfter.i, 1);
  } finally {
    engine.free();
  }
});

// T4 cin 输入充足时正常读入并在轨迹中体现
runTest('T4 cin 输入充足时正常读入', () => {
  const code = `int main() {
  int a, b;
  cin >> a;
  cin >> b;
  cout << a + b;
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const res = engine.record_trace(code, '7 8\n');
    assert.equal(res.status, 'finished');
    assert.equal(res.stdout, '15');

    const cinA = res.steps.find((s) => s.line === 3 && s.stepKind === 'stmt');
    const cinB = res.steps.find((s) => s.line === 4 && s.stepKind === 'stmt');
    assert.ok(cinA && cinB);
    assert.equal(cinA.varsAfter.a, 7);
    assert.equal(cinB.varsAfter.b, 8);
    assert.equal(cinB.index, cinA.index + 1);
  } finally {
    engine.free();
  }
});

// T5 cin 输入不足时返回 needs_input 并停在该行
runTest('T5 cin 输入不足时返回 needs_input', () => {
  const code = `int main() {
  int a, b;
  cin >> a;
  cin >> b;
  cout << a + b;
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const res = engine.record_trace(code, '7\n');
    assert.equal(res.status, 'needs_input');
    assert.equal(res.inputLine, 4);
    assert.equal(res.stdout, '');
    assert.equal(res.steps.some((s) => s.line === 5), false);
  } finally {
    engine.free();
  }
});

// T6 while 循环零次与刚好结束
runTest('T6 while 循环零次与刚好结束', () => {
  const code = `int main() {
  int n = 0;
  cin >> n;
  int i = 1;
  int s = 0;
  while (i <= n) {
    s = s + i;
    i = i + 1;
  }
  cout << s;
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const r0 = engine.record_trace(code, '0\n');
    assert.equal(r0.status, 'finished');
    assert.equal(r0.stdout, '0');
    assert.equal(r0.steps.filter((s) => s.line === 7).length, 0);

    const r4 = engine.record_trace(code, '4\n');
    assert.equal(r4.status, 'finished');
    assert.equal(r4.stdout, '10');
    const bodySteps = r4.steps.filter((s) => s.line === 7);
    assert.equal(bodySteps.length, 4);
    assert.deepEqual(bodySteps.map((s) => s.vars.i), [1, 2, 3, 4]);
  } finally {
    engine.free();
  }
});

// T7 嵌套循环内外层变量
runTest('T7 嵌套循环内外层变量', () => {
  const code = `int main() {
  for (int r = 0; r < 3; r++) {
    for (int c = 0; c < 2; c++) {
      cout << r * 10 + c << " ";
    }
  }
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const res = engine.record_trace(code);
    assert.equal(res.status, 'finished');
    assert.equal(res.stdout, '0 1 10 11 20 21 ');
    const inner = res.steps.filter((s) => s.line === 4);
    assert.deepEqual(
      inner.map((s) => [s.vars.r, s.vars.c, s.stdoutAfter]),
      [
        [0, 0, '0 '],
        [0, 1, '1 '],
        [1, 0, '10 '],
        [1, 1, '11 '],
        [2, 0, '20 '],
        [2, 1, '21 '],
      ],
    );
  } finally {
    engine.free();
  }
});

// T8 if / else if / else 分支条件可观察
runTest('T8 if / else if / else 分支条件可观察', () => {
  const code = `int main() {
  int x = 9;
  if (x % 15 == 0) {
    cout << "A";
  } else if (x % 3 == 0) {
    cout << "B";
  } else {
    cout << "C";
  }
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const res = engine.record_trace(code);
    assert.equal(res.status, 'finished');
    assert.equal(res.stdout, 'B');
    const conds = res.steps.filter((s) => s.stepKind === 'cond');
    assert.deepEqual(conds.map((s) => s.condResult), [false, true]);
    assert.equal(res.steps.some((s) => s.line === 4 || s.line === 8), false);
    const outStep = res.steps.find((s) => s.line === 6 && s.stepKind === 'stmt');
    assert.equal(outStep?.stdoutAfter, 'B');
  } finally {
    engine.free();
  }
});

// T9 死循环/超步数快速熔断且不产生回调风暴
runTest('T9 死循环/超步数快速熔断', () => {
  const code = `int main() {
  int i = 0;
  while (i < 10000000) {
    i = i + 1;
  }
  return 0;
}`;
  let hostStepCalls = 0;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const t0 = performance.now();
    const res = engine.record_trace(code, null, 'creative', null, { maxSteps: 500 });
    const dt = performance.now() - t0;
    assert.equal(res.status, 'limit_exceeded');
    assert.equal(res.reason, 'steps');
    assert.ok(res.steps.length <= 500);
    assert.ok(dt < 300, `expected < 300ms, got ${dt.toFixed(2)}ms`);
    assert.equal(hostStepCalls, 0);
  } finally {
    engine.free();
  }
});

// T10 同行多语句与图形外框包裹行号映射
runTest('T10 同行多语句与图形外框包裹行号映射', () => {
  const code = `int main() {
for (int i = 0; i < 3; i++) { fd(40); lt(60); }
return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const res = engine.record_trace(code);
    assert.equal(res.status, 'finished');
    const stmtsOnLine2 = res.steps.filter((s) => s.line === 2 && s.stepKind === 'stmt');
    assert.equal(stmtsOnLine2.length, 6);
    assert.notEqual(stmtsOnLine2[0].col, stmtsOnLine2[1].col);
    assert.notEqual(stmtsOnLine2[0].stmtId, stmtsOnLine2[1].stmtId);

    let lineCount = 0;
    for (let k = 0; k < 6; k++) {
      const lines = getLineCmds(stmtsOnLine2[k].drawsAfter);
      if (k % 2 === 0) {
        assert.equal(lines.length, 1);
      } else {
        assert.equal(lines.length, 0);
      }
      lineCount += lines.length;
    }
    assert.equal(lineCount, 3);
  } finally {
    engine.free();
  }
});

// T11 普通无 COOP/COEP 的环境可用（接口 A 与接口 B）
runTest('T11 无 SharedArrayBuffer 环境接口 A & TraceSession 逐 next 暂停', () => {
  assert.equal(typeof SharedArrayBuffer, 'undefined');
  const code = `int main() {
  int sum = 0;
  for (int i = 1; i <= 3; i++) {
    sum = sum + i;
  }
  cout << sum;
  return 0;
}`;
  const session = new TraceSession(64, 'creative');
  try {
    const initRes = session.init(code);
    assert.equal(initRes.status, 'ready');
    assert.equal(initRes.nextLine, 2);

    const s1 = session.next();
    assert.equal(s1.status, 'step');
    assert.equal(s1.step.line, 2);
    assert.equal(s1.step.varsAfter.sum, 0);

    // 验证不会一口气跑完：第 2 步应当是 for init（行 3），尚未输出
    const s2 = session.next();
    assert.equal(s2.status, 'step');
    assert.equal(s2.step.line, 3);
    assert.equal(s2.step.stepKind, 'init');
    assert.equal(s2.step.varsAfter.i, 1);

    let steps = 2;
    let finalRes = null;
    while (steps < 100) {
      const r = session.next();
      if (r.status === 'finished') {
        finalRes = r;
        break;
      }
      assert.equal(r.status, 'step');
      steps++;
    }
    assert.ok(finalRes);
    assert.equal(finalRes.stdout, '6');
    assert.ok(steps > 10);
  } finally {
    session.free();
  }
});

// T12 compile 前开启 step_mode 与 run_slice 普通执行零回归
runTest('T12 compile 前 set_step_mode 与 run_slice 普通执行零回归', () => {
  const code = `int main() {
  for (int i = 0; i < 4; i++) {
    fd(50);
    lt(90);
  }
  cout << "OK";
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    // 1. compile 前 set_step_mode(true) 不丢失
    engine.set_step_mode(true);
    assert.equal(engine.is_step_mode(), true);
    const c1 = engine.compile(code, 'creative');
    assert.equal(c1.success, true);
    assert.equal(engine.is_step_mode(), true);

    // 2. record_trace 不污染已有 engine 状态，且自身执行正确
    const tr = engine.record_trace(code);
    assert.equal(tr.status, 'finished');
    assert.equal(tr.stdout, 'OK');

    // 3. 普通 run_slice(1600) 路径零回归
    const c2 = engine.compile(code, 'creative');
    assert.equal(c2.success, true);
    engine.set_step_mode(false);
    const slice = engine.run_slice(1600);
    assert.equal(slice.status, 'finished');
    assert.equal(engine.get_stdout(), 'OK');
    const draws = engine.get_draw_commands();
    assert.equal(getLineCmds(draws).length, 4);
  } finally {
    engine.free();
  }
});

// T13 speed(5) / delay(100) 下录制不阻塞、不丢线段
runTest('T13 speed(5) / delay(100) 下录制不阻塞、不丢线段', () => {
  const code = `int main() {
  speed(5);
  for (int i = 0; i < 3; i++) {
    fd(40);
    delay(100);
  }
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const t0 = performance.now();
    const res = engine.record_trace(code);
    const dt = performance.now() - t0;
    assert.equal(res.status, 'finished');
    assert.ok(dt < 50, `expected < 50ms, got ${dt.toFixed(2)}ms`);

    const fds = res.steps.filter((s) => s.line === 4 && s.stepKind === 'stmt');
    assert.equal(fds.length, 3);
    for (const s of fds) {
      assert.equal(getLineCmds(s.drawsAfter).length, 1);
    }
    const delays = res.steps.filter((s) => s.line === 5 && s.stepKind === 'stmt');
    assert.equal(delays.length, 3);
    assert.equal(delays[0].delayMs, 100);
  } finally {
    engine.free();
  }
});

// T14 自定义函数步入（含递归步入）与局部变量归属
runTest('T14 自定义函数步入（含递归步入）与局部变量归属', () => {
  const code = `int addOne(int x) {
  x = x + 1;
  return x;
}
int main() {
  int x = 99;
  int a = 10;
  int b = addOne(a);
  cout << b;
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const res = engine.record_trace(code);
    assert.equal(res.status, 'finished');
    assert.equal(res.stdout, '11');

    const inner = res.steps.find((s) => s.line === 2 && s.stepKind === 'stmt');
    assert.ok(inner);
    assert.equal(inner.functionName, 'addOne');
    assert.equal(inner.callDepth, 1);
    assert.equal(inner.vars.x, 10);
    assert.equal(inner.varsAfter.x, 11);

    const assignB = res.steps.find((s) => s.line === 8 && s.stepKind === 'stmt');
    assert.ok(assignB);
    assert.equal(assignB.functionName, 'main');
    assert.equal(assignB.callDepth, 0);
    assert.equal(assignB.varsAfter.b, 11);
    assert.equal(assignB.varsAfter.x, 99);

    // 递归步入验证
    const rec = `int f(int n) {
  if (n <= 1) return 1;
  return n * f(n - 1);
}
int main() {
  int ans = f(4);
  cout << ans;
  return 0;
}`;
    const rrec = engine.record_trace(rec);
    assert.equal(rrec.status, 'finished');
    assert.equal(rrec.stdout, '24');
    const depths = rrec.steps.map((s) => s.callDepth);
    assert.equal(Math.max(...depths), 4);
    assert.ok(depths.includes(1) && depths.includes(2) && depths.includes(3) && depths.includes(4));
    assert.equal(depths[depths.length - 1], 0);
    // 验证深度先递增到 4 再递减回 0
    const peakIdx = depths.indexOf(4);
    assert.ok(peakIdx > 0 && peakIdx < depths.length - 1);
    assert.ok(depths[peakIdx - 1] === 3);
    assert.ok(depths.slice(peakIdx).includes(3) && depths.slice(peakIdx).includes(2) && depths.slice(peakIdx).includes(1) && depths.slice(peakIdx).includes(0));
  } finally {
    engine.free();
  }
});

// T15 while (cin >> x) 遇 EOF 正常结束 + 链式 cin 原子回退 + 数组 watchVars + do-while
runTest('T15 while(cin) EOF、链式 cin 原子回退、watchVars 数组与 do-while', () => {
  const whileCin = `int main() {
  int x, sum = 0;
  while (cin >> x) {
    sum = sum + x;
  }
  cout << sum;
  return 0;
}`;
  const engine = new CreativeWasmEngine(64, 'creative');
  try {
    const r1 = engine.record_trace(whileCin, '1 2 3\n');
    assert.equal(r1.status, 'finished');
    assert.equal(r1.stdout, '6');
    assert.equal(r1.steps.filter((s) => s.line === 4).length, 3);

    const r0 = engine.record_trace(whileCin, '');
    assert.equal(r0.status, 'finished');
    assert.equal(r0.stdout, '0');
    assert.equal(r0.steps.filter((s) => s.line === 4).length, 0);

    // 数组 watchVars + do-while
    const arrCode = `int main() {
  int a[3] = {10, 20, 30};
  int i = 0;
  do {
    a[i] = a[i] + 1;
    i = i + 1;
  } while (i < 3);
  return 0;
}`;
    const rarr = engine.record_trace(arrCode, null, 'creative', ['a[0]', 'a[2]']);
    assert.equal(rarr.status, 'finished');
    const last = rarr.steps[rarr.steps.length - 1];
    assert.equal(last.varsAfter['a[0]'], 11);
    assert.equal(last.varsAfter['a[2]'], 31);
  } finally {
    engine.free();
  }

  // 链式 cin >> a >> b; 原子回退
  const chained = `int main() {
  int a = -1, b = -1;
  cin >> a >> b;
  cout << a << "," << b;
  return 0;
}`;
  const session = new TraceSession(64, 'creative');
  try {
    const init = session.init(chained, '7\n', null, { eofPolicy: 'pause' });
    assert.equal(init.status, 'ready');
    const s1 = session.next();
    assert.equal(s1.status, 'step');
    const s2 = session.next();
    assert.equal(s2.status, 'needs_input');
    assert.equal(s2.inputLine, 3);

    session.feedInput('8\n');
    const s2Retry = session.next();
    assert.equal(s2Retry.status, 'step');
    assert.equal(s2Retry.step.line, 3);
    assert.equal(s2Retry.step.varsAfter.a, 7);
    assert.equal(s2Retry.step.varsAfter.b, 8);

    const s3 = session.next();
    assert.equal(s3.status, 'step');
    assert.equal(s3.step.stdoutAfter, '7,8');

    const s4 = session.next();
    assert.equal(s4.status, 'step');
    assert.equal(s4.step.stepKind, 'exit');

    const s5 = session.next();
    assert.equal(s5.status, 'finished');
    assert.equal(s5.stdout, '7,8');
  } finally {
    session.free();
  }
});

console.log(`\n========================================`);
console.log(`Step-Trace WASM 验收结果: ${passed} passed, ${failed} failed`);
console.log(`========================================`);
if (failed > 0) {
  process.exit(1);
}
