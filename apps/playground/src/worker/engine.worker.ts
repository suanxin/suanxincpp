import initWasm, { CreativeWasmEngine as WasmEngine } from '../../../../packages/creative/src/wasm/pkg/suanxincpp_creative.js';
import { WorkerInMessage, WorkerOutMessage, DrawCommand, CallStackFrame } from './types';

let engine: WasmEngine | null = null;
let isRunning = false;
let isPaused = false;
let isWaitingForInput = false;
let delayTimer: ReturnType<typeof setTimeout> | null = null;
let frameTimer: ReturnType<typeof setTimeout> | null = null;
let hasFrameCallback = false;
let inFrameLoop = false;
let pendingStdin = '';

function detectFrameCallback(source: string): boolean {
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
    .replace(/"(?:\\.|[^"\\])*"/g, '""');
  return /^void\s+(update|tick)\s*\(\s*(?:void\s*)?\)\s*\{/m.test(stripped);
}

function clearFrameTimer() {
  if (frameTimer) {
    clearTimeout(frameTimer);
    frameTimer = null;
  }
}
let isInteractive = true; // 交互模式（默认 true 为讲义 Lab 终端，false 为 IDE 批处理/OJ 评测）

// 非 SAB 模式下的确定性单步跟踪记录与回放（Trace Record & Step Replay）
interface RecordedStep {
  line: number;
  stdout?: string;
  drawsJson?: string;
  stackJson?: string;
}

let isTraceMode = false;
let isRecording = false;
let recordedSteps: RecordedStep[] = [];
let traceIndex = 0;
let traceExitCode = 0;
let traceError: any = null;
let traceFormattedError = '';
let traceFinalStdout = '';
let traceFinalDraws: DrawCommand[] = [];

// 跨线程共享内存（用于在 Worker 中同步等待用户输入与素材加载）
let sharedBuffer: SharedArrayBuffer | null = null;
let sharedInt32: Int32Array | null = null;
let sharedUint8: Uint8Array | null = null;
let currentAssets: Record<string, string> = {};

function resolveAssetUrl(rawPath: string): string {
  const trimmed = rawPath.trim().replace(/^(\.\/|\.\\)/, '');
  if (currentAssets[trimmed]) return currentAssets[trimmed];
  const basename = trimmed.split(/[\\/]/).pop() || '';
  if (currentAssets[basename]) return currentAssets[basename];
  return trimmed;
}

let initPromise: Promise<void> | null = null;
let cachedWasmUrl: string | undefined = undefined;

async function initialize(sab?: SharedArrayBuffer, wasmUrl?: string, mode?: string): Promise<void> {
  if (sab && !sharedBuffer) {
    sharedBuffer = sab;
    sharedInt32 = new Int32Array(sab);
    sharedUint8 = new Uint8Array(sab);
  }
  if (wasmUrl) {
    cachedWasmUrl = wasmUrl;
  }
  if (engine) {
    return;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    try {
      const urlToUse = wasmUrl || cachedWasmUrl;
      if (urlToUse) {
        await initWasm({ module_or_path: urlToUse });
      } else {
        await initWasm();
      }
      if (!engine) {
        engine = new WasmEngine(1000, mode);
      }
      postMsg({ type: 'READY' });
    } catch (err: any) {
      initPromise = null;
      postMsg({ type: 'ERROR', formattedError: `WebAssembly 初始化失败: ${err.message || err}` });
      throw err;
    }
  })();

  return initPromise;
}

function postMsg(msg: WorkerOutMessage) {
  if (msg.type === 'OUTPUT' && typeof msg.text === 'string') {
    if (msg.text.includes('未显式赋初值即被读取') && !msg.text.includes('是不是没有提供输入数据')) {
      msg = {
        ...msg,
        text: msg.text.replace(
          /未显式赋初值即被读取([！!])/g,
          '未显式赋初值即被读取（是不是没有提供输入数据？）$1'
        ),
      };
    }
  }
  self.postMessage(msg);
}

function syncSleep(ms: number) {
  if (ms <= 0) return;
  try {
    if (typeof SharedArrayBuffer !== 'undefined') {
      const sab = new SharedArrayBuffer(4);
      const int32 = new Int32Array(sab);
      Atomics.wait(int32, 0, 0, ms);
      return;
    }
  } catch (_e) {
    // Fallback if Atomics.wait is restricted
  }

  const start = performance.now();
  while (performance.now() - start < ms) {
    // High-precision worker sleep
  }
}

// 注册供 Wasm 调用的全局延迟钩子 (sxc_host_delay 与兼容别名 webcpp_host_delay)
const hostDelayHook = (
  ms: number,
  stdout?: string,
  drawsJson?: string,
  line?: number,
  stackJson?: string
) => {
  if (!isRunning) return;

  if (isRecording) {
    recordedSteps.push({
      line: line || (engine ? engine.get_current_line() : 0),
      stdout: stdout || '',
      drawsJson: drawsJson || '',
      stackJson: stackJson || '',
    });
    return;
  }

  if (stdout && stdout.length > 0) {
    postMsg({ type: 'OUTPUT', text: stdout });
  }

  if (drawsJson && drawsJson.length > 2) {
    try {
      const commands = JSON.parse(drawsJson) as DrawCommand[];
      if (commands.length > 0) {
        postMsg({ type: 'DRAW_BATCH', commands });
      }
    } catch (_e) {}
  }

  let stack: CallStackFrame[] = [];
  if (stackJson && stackJson.length > 2) {
    try {
      stack = JSON.parse(stackJson) as CallStackFrame[];
    } catch (_e) {}
  }

  postMsg({
    type: 'STEP_UPDATE',
    line: line || (engine ? engine.get_current_line() : 0),
    callStack: stack,
    status: isRunning ? (isPaused ? 'paused' : 'running') : 'idle',
  });

  syncSleep(ms);
};
(self as any).sxc_host_delay = hostDelayHook;
(self as any).webcpp_host_delay = hostDelayHook;

// 注册供 Wasm 调用的全局单步调试拦截钩子
const hostStepHook = (
  line: number,
  _col?: number,
  stdout?: string,
  drawsJson?: string,
  stackJson?: string
) => {
  if (!isRunning) return;

  // 1. 跨线程共享内存（SAB）模式：通过 Atomics.wait 同步挂起 Worker
  if (sharedInt32) {
    if (stdout && stdout.length > 0) {
      postMsg({ type: 'OUTPUT', text: stdout });
    }

    if (drawsJson && drawsJson.length > 2) {
      try {
        const commands = JSON.parse(drawsJson) as DrawCommand[];
        if (commands.length > 0) {
          postMsg({ type: 'DRAW_BATCH', commands });
        }
      } catch (_e) {}
    }

    let stack: CallStackFrame[] = [];
    if (stackJson && stackJson.length > 2) {
      try {
        stack = JSON.parse(stackJson) as CallStackFrame[];
      } catch (_e) {}
    }

    isPaused = true;
    postMsg({
      type: 'STEP_UPDATE',
      line: line || (engine ? engine.get_current_line() : 0),
      callStack: stack,
      status: 'paused',
    });

    Atomics.store(sharedInt32, 0, 2); // 2 = WAITING_FOR_STEP
    Atomics.wait(sharedInt32, 0, 2);
    // 被主线程唤醒后，检查主线程是否要求退出单步模式
    const modeFlag = Atomics.load(sharedInt32, 2);
    if (modeFlag === 0) {
      if (engine) engine.set_step_mode(false);
    }
    isPaused = false;
  } else {
    // 2. 非 SAB 模式：在录制阶段记录单步快照，毫秒级快速录完，不阻塞线程
    if (isRecording) {
      recordedSteps.push({
        line: line || (engine ? engine.get_current_line() : 0),
        stdout: stdout || '',
        drawsJson: drawsJson || '',
        stackJson: stackJson || '',
      });
    }
  }
};
(self as any).sxc_host_step = hostStepHook;
(self as any).webcpp_host_step = hostStepHook;
(self as any).sxc_host_is_paused = () => {
  if (sharedInt32) {
    return Atomics.load(sharedInt32, 2) === 1;
  }
  return isPaused;
};

// 注册供 Wasm 调用的全局请求输入钩子 (sxc_host_request_input 与兼容别名 webcpp_host_request_input)
const hostRequestInputHook = (
  stdout?: string,
  drawsJson?: string,
  line?: number,
  stackJson?: string
) => {
  // 1. 同步冲刷现有的输出（例如 printf 提示词）给主线程
  if (stdout && stdout.length > 0) {
    postMsg({ type: 'OUTPUT', text: stdout });
  }

  if (drawsJson && drawsJson.length > 2) {
    try {
      const commands = JSON.parse(drawsJson) as DrawCommand[];
      if (commands.length > 0) {
        postMsg({ type: 'DRAW_BATCH', commands });
      }
    } catch (_e) {}
  }

  let stack: CallStackFrame[] = [];
  if (stackJson && stackJson.length > 2) {
    try {
      stack = JSON.parse(stackJson) as CallStackFrame[];
    } catch (_e) {}
  }

  // 2. 非交互批处理模式（如 IDE / OJ 批处理评测场景）：
  // 若当前无预置输入，直接返回空字符串（EOF），绝不通过 Atomics.wait 阻塞挂起线程
  if (!isInteractive) {
    if (pendingStdin.length > 0) {
      const text = pendingStdin;
      pendingStdin = '';
      return text;
    }
    isWaitingForInput = false;
    return ''; // 返回 EOF，Wasm 虚拟机将视作标准输入结束，顺畅完成后续执行
  }

  isWaitingForInput = true;
  postMsg({ type: 'REQUEST_INPUT' });
  postMsg({
    type: 'STEP_UPDATE',
    line: line || (engine ? engine.get_current_line() : 0),
    callStack: stack,
    status: 'paused',
  });

  // 3. 交互模式（如讲义 Lab）：利用 SharedArrayBuffer 同步挂起 Worker 线程，等待主线程输入后唤醒
  if (sharedInt32 && sharedUint8) {
    Atomics.store(sharedInt32, 0, 1); // 1 = WAITING_FOR_INPUT
    // 挂起 Worker 线程，等待主线程 notify
    const waitResult = Atomics.wait(sharedInt32, 0, 1);
    if (waitResult === 'ok' || waitResult === 'not-equal') {
      const len = Atomics.load(sharedInt32, 1);
      if (len > 0) {
        // 数据缓冲区起始偏移为 16（前 16 字节供 4 个 32 位整型状态控制位使用）
        const textBytes = sharedUint8.slice(16, 16 + len);
        const text = new TextDecoder().decode(textBytes);
        Atomics.store(sharedInt32, 0, 0); // 0 = IDLE
        isWaitingForInput = false;
        return text;
      }
      Atomics.store(sharedInt32, 0, 0);
    }
  }

  // 3. 若有预置的 pendingStdin 则直接返回
  if (pendingStdin.length > 0) {
    const text = pendingStdin;
    pendingStdin = '';
    isWaitingForInput = false;
    return text;
  }

  // 4. 若既无 SharedArrayBuffer 又无预置输入，输出明确的运行环境诊断提示
  postMsg({
    type: 'OUTPUT',
    text: '\n[系统提示] 检测到程序执行 cin/scanf 交互输入，但当前浏览器环境未启用 SharedArrayBuffer（跨源隔离未开启）。\n原因：通过非 localhost 的普通 HTTP 访问（如 http://192.168.x.x:3000），浏览器安全策略禁止了线程挂起等待。\n解决方案：\n1. 本地开发：请通过 http://localhost:3000 访问（或配置 SSH 端口转发）；\n2. 或在 Chrome 中将该地址加入白名单（chrome://flags/#unsafely-treat-insecure-origin-as-secure）；\n3. 外网部署：配置 HTTPS 证书与 COOP/COEP 响应头后将自动 100% 支持。\n',
  });

  isWaitingForInput = false;
  return '';
};
(self as any).sxc_host_request_input = hostRequestInputHook;
(self as any).webcpp_host_request_input = hostRequestInputHook;

// 注册供 Wasm 调用的全局素材同步加载钩子 (sxc_host_load_asset)
const hostLoadAssetHook = (
  kind: string,
  rawPath: string,
  id: string,
  stdout?: string,
  drawsJson?: string,
  _line?: number,
  _stackJson?: string
) => {
  // 1. 同步冲刷现有的输出和绘制指令
  if (stdout && stdout.length > 0) {
    postMsg({ type: 'OUTPUT', text: stdout });
  }
  if (drawsJson && drawsJson.length > 2) {
    try {
      const commands = JSON.parse(drawsJson) as DrawCommand[];
      if (commands.length > 0) postMsg({ type: 'DRAW_BATCH', commands });
    } catch (_e) {}
  }

  const url = resolveAssetUrl(rawPath);

  // 检查是否是受限制的本地绝对路径
  if (/^[a-zA-Z]:[/\\]|^\/Users\/|^\/home\//.test(rawPath)) {
    postMsg({
      type: 'OUTPUT',
      text: `\n[提示] 检测到本地绝对路径: "${rawPath}"。浏览器安全限制无法直接读取本机磁盘文件，请先在素材栏上传该文件，然后直接使用文件名加载（如 "${rawPath.split(/[\\/]/).pop()}"）。\n`
    });
  }

  // 通知主线程开始加载素材（用于主线程中的图片与音频解码缓存）
  postMsg({ type: 'LOAD_ASSET', kind: kind as 'image' | 'music', path: url, id });

  // 2. 如果有 SharedArrayBuffer，通过 Atomics 同步等待主线程加载完并写回 { w, h }
  if (sharedInt32 && sharedUint8) {
    // 状态位：3 = WAITING_FOR_ASSET
    Atomics.store(sharedInt32, 0, 3);
    const waitRes = Atomics.wait(sharedInt32, 0, 3, 10000); // 10秒超时熔断
    if (waitRes === 'ok' || waitRes === 'not-equal') {
      const len = Atomics.load(sharedInt32, 1);
      if (len > 0) {
        const textBytes = sharedUint8.slice(16, 16 + len);
        const text = new TextDecoder().decode(textBytes);
        Atomics.store(sharedInt32, 0, 0);
        return text; // 返回 JSON 字符串如 '{"w": 200, "h": 150}'
      }
      Atomics.store(sharedInt32, 0, 0);
    }
  }

  // 兜底（如果无 SAB 或超时）：返回默认元数据
  return JSON.stringify({ w: 100, h: 100, success: true });
};
(self as any).sxc_host_load_asset = hostLoadAssetHook;


function flushOutputs() {
  if (!engine) return;
  const stdout = engine.get_stdout();
  if (stdout && stdout.length > 0) {
    postMsg({ type: 'OUTPUT', text: stdout });
  }

  const draws = engine.get_draw_commands() as DrawCommand[];
  if (draws && draws.length > 0) {
    postMsg({ type: 'DRAW_BATCH', commands: draws });
  }

  const stack = engine.get_call_stack() as CallStackFrame[];
  const line = engine.get_current_line();
  postMsg({
    type: 'STEP_UPDATE',
    line,
    callStack: stack || [],
    status: isRunning ? (isPaused ? 'paused' : 'running') : 'idle',
  });
}

function runLoop() {
  if (!engine || !isRunning || isPaused || isWaitingForInput || isTraceMode) {
    return;
  }

  // 每次执行 2000 个指令周期，然后交回时间片
  const output = engine.run_slice(2000);
  flushOutputs();

  if (output.status === 'running' || output.status === 'yielded') {
    if (isRunning && !isPaused) {
      setTimeout(runLoop, 0);
    }
  } else if (output.status === 'delayed') {
    const ms = output.delay_ms || 100;
    postMsg({ type: 'DELAY', ms });
    delayTimer = setTimeout(() => {
      delayTimer = null;
      runLoop();
    }, ms);
  } else if (output.status === 'needs_input') {
    isWaitingForInput = true;
    postMsg({ type: 'REQUEST_INPUT' });
  } else if (output.status === 'finished') {
    if (hasFrameCallback && !isTraceMode && isRunning && !isPaused) {
      inFrameLoop = true;
      scheduleNextFrame();
    } else {
      isRunning = false;
      inFrameLoop = false;
      postMsg({ type: 'FINISHED', exitCode: output.exit_code ?? 0 });
    }
  } else if (output.status === 'error') {
    isRunning = false;
    inFrameLoop = false;
    clearFrameTimer();
    postMsg({
      type: 'ERROR',
      error: output.error,
      formattedError: output.formatted_error,
    });
  }
}

function scheduleNextFrame() {
  clearFrameTimer();
  if (!engine || !isRunning || isPaused || !inFrameLoop) {
    return;
  }
  frameTimer = setTimeout(() => {
    frameTimer = null;
    if (!engine || !isRunning || isPaused || !inFrameLoop) {
      return;
    }
    const output = engine.step_frames(1);
    flushOutputs();
    if (output.status === 'error') {
      isRunning = false;
      inFrameLoop = false;
      postMsg({
        type: 'ERROR',
        error: output.error,
        formattedError: output.formatted_error,
      });
      return;
    }
    if (isRunning && !isPaused && inFrameLoop) {
      scheduleNextFrame();
    }
  }, 25);
}

// ── 非 SAB 环境下的单步离线跟踪与回放机制 ──
function startTracePlayback() {
  if (!engine) return;

  isTraceMode = true;
  isRecording = true;
  recordedSteps = [];
  traceIndex = 0;
  traceExitCode = 0;
  traceError = null;
  traceFormattedError = '';
  traceFinalStdout = '';
  traceFinalDraws = [];
  isRunning = true;
  isPaused = false;
  isWaitingForInput = false;

  // 激活 step_mode 保证 Wasm AST 解释器对每条语句都触发 hostStepHook
  engine.set_step_mode(true);

  // 毫秒级快速运行并录制所有单步点
  const MAX_RECORDED_STEPS = 10000;
  let finished = false;

  while (!finished && recordedSteps.length < MAX_RECORDED_STEPS) {
    const output = engine.run_slice(5000);
    if (output.status === 'finished') {
      traceExitCode = output.exit_code ?? 0;
      finished = true;
    } else if (output.status === 'error') {
      traceError = output.error;
      traceFormattedError = output.formatted_error || '';
      finished = true;
    } else if (output.status === 'needs_input') {
      finished = true;
    } else if (output.status === 'delayed') {
      continue;
    }
  }

  isRecording = false;

  const remStdout = engine.get_stdout();
  if (remStdout && remStdout.length > 0) {
    traceFinalStdout = remStdout;
  }
  const remDraws = engine.get_draw_commands() as DrawCommand[];
  if (remDraws && remDraws.length > 0) {
    traceFinalDraws = remDraws;
  }

  // 开始播放第 1 步
  if (recordedSteps.length > 0) {
    playNextRecordedStep();
  } else {
    isRunning = false;
    isPaused = false;
    isTraceMode = false;
    if (traceFinalStdout) {
      postMsg({ type: 'OUTPUT', text: traceFinalStdout });
    }
    if (traceFinalDraws.length > 0) {
      postMsg({ type: 'DRAW_BATCH', commands: traceFinalDraws });
    }
    if (traceError) {
      postMsg({ type: 'ERROR', error: traceError, formattedError: traceFormattedError });
    } else {
      postMsg({ type: 'FINISHED', exitCode: traceExitCode });
    }
  }
}

function playNextRecordedStep() {
  if (traceIndex < recordedSteps.length) {
    const step = recordedSteps[traceIndex];
    traceIndex++;

    if (step.stdout && step.stdout.length > 0) {
      postMsg({ type: 'OUTPUT', text: step.stdout });
    }

    if (step.drawsJson && step.drawsJson.length > 2) {
      try {
        const commands = JSON.parse(step.drawsJson) as DrawCommand[];
        if (commands.length > 0) {
          postMsg({ type: 'DRAW_BATCH', commands });
        }
      } catch (_e) {}
    }

    let stack: CallStackFrame[] = [];
    if (step.stackJson && step.stackJson.length > 2) {
      try {
        stack = JSON.parse(step.stackJson) as CallStackFrame[];
      } catch (_e) {}
    }

    isPaused = true;
    postMsg({
      type: 'STEP_UPDATE',
      line: step.line,
      callStack: stack,
      status: 'paused',
    });
  } else {
    // 轨迹播放完毕，冲刷剩余输出并结束
    if (traceFinalStdout && traceFinalStdout.length > 0) {
      postMsg({ type: 'OUTPUT', text: traceFinalStdout });
      traceFinalStdout = '';
    }
    if (traceFinalDraws && traceFinalDraws.length > 0) {
      postMsg({ type: 'DRAW_BATCH', commands: traceFinalDraws });
      traceFinalDraws = [];
    }

    isRunning = false;
    isPaused = false;
    isTraceMode = false;
    if (traceError) {
      postMsg({
        type: 'ERROR',
        error: traceError,
        formattedError: traceFormattedError,
      });
    } else {
      postMsg({ type: 'FINISHED', exitCode: traceExitCode });
    }
  }
}

self.onmessage = async (e: MessageEvent<WorkerInMessage>) => {
  const msg = e.data;

  switch (msg.type) {
    case 'INIT':
      if (msg.interactive !== undefined) {
        isInteractive = msg.interactive;
      }
      if (msg.assets) {
        currentAssets = { ...currentAssets, ...msg.assets };
      }
      try {
        await initialize(msg.sharedBuffer, msg.wasmUrl, msg.mode);
      } catch (_e) {}
      break;

    case 'SET_ASSETS':
      currentAssets = { ...currentAssets, ...msg.assets };
      break;

    case 'SET_INTERACTIVE':
      isInteractive = msg.interactive;
      break;

    case 'SET_MODE':
      if (engine) {
        engine.set_engine_mode(msg.mode);
      }
      break;

    case 'COMPILE':
      isTraceMode = false;
      isRecording = false;
      inFrameLoop = false;
      clearFrameTimer();
      recordedSteps = [];
      traceIndex = 0;
      if (msg.interactive !== undefined) {
        isInteractive = msg.interactive;
      }
      if (!engine) {
        try {
          await initialize(sharedBuffer || undefined, cachedWasmUrl, msg.mode);
        } catch (_e) {
          return;
        }
      }
      if (engine) {
        if (msg.mode) {
          engine.set_engine_mode(msg.mode);
        }
        if (msg.maxDepth) {
          engine.set_max_recursion_depth(msg.maxDepth);
        }
        const compileRes = engine.compile(msg.source, msg.mode);
        hasFrameCallback = Boolean(compileRes.success && detectFrameCallback(msg.source));
        const effectiveMode = (engine.get_effective_mode ? engine.get_effective_mode() : 'auto') as any;
        // 如果编译前有已缓存的 stdin 数据，立即补喂给新 VM
        if (pendingStdin) {
          engine.feed_input(pendingStdin);
          pendingStdin = '';
        }
        postMsg({
          type: 'COMPILED',
          success: compileRes.success,
          error: compileRes.error,
          formattedError: compileRes.formatted_error,
          effectiveMode,
        });
        flushOutputs();
      }
      break;

    case 'RUN':
      isTraceMode = false;
      isRecording = false;
      inFrameLoop = false;
      clearFrameTimer();
      recordedSteps = [];
      traceIndex = 0;
      if (engine) {
        isRunning = true;
        isPaused = false;
        isWaitingForInput = false;
        if (sharedInt32) {
          Atomics.store(sharedInt32, 2, 0); // 0 = step_mode false
        }
        engine.set_step_mode(false);
        runLoop();
      }
      break;

    case 'START_STEP':
      inFrameLoop = false;
      clearFrameTimer();
      if (engine) {
        if (sharedInt32) {
          isRunning = true;
          isPaused = false;
          isWaitingForInput = false;
          Atomics.store(sharedInt32, 2, 1); // 1 = step_mode active
          engine.set_step_mode(true);
          runLoop();
        } else {
          startTracePlayback();
        }
      }
      break;

    case 'STEP':
      inFrameLoop = false;
      clearFrameTimer();
      if (sharedInt32 && Atomics.load(sharedInt32, 0) === 2) {
        // 当前正挂起在单步断点：唤醒 Worker 执行下一步
        Atomics.store(sharedInt32, 2, 1); // 保持单步模式
        Atomics.store(sharedInt32, 0, 0);
        Atomics.notify(sharedInt32, 0, 1);
      } else if (isTraceMode) {
        playNextRecordedStep();
      } else if (engine) {
        if (sharedInt32) {
          if (!isRunning) {
            isRunning = true;
            isPaused = false;
            Atomics.store(sharedInt32, 2, 1);
            engine.set_step_mode(true);
            runLoop();
          } else {
            // 若之前处于非 step 模式暂停，激活 step 模式并继续步进
            Atomics.store(sharedInt32, 2, 1);
            engine.set_step_mode(true);
            isPaused = false;
            runLoop();
          }
        } else {
          startTracePlayback();
        }
      }
      break;

    case 'STEP_LINE':
      inFrameLoop = false;
      clearFrameTimer();
      if (sharedInt32 && Atomics.load(sharedInt32, 0) === 2) {
        Atomics.store(sharedInt32, 2, 1);
        Atomics.store(sharedInt32, 0, 0);
        Atomics.notify(sharedInt32, 0, 1);
      } else if (isTraceMode) {
        playNextRecordedStep();
      } else if (engine) {
        if (sharedInt32) {
          if (!isRunning) {
            isRunning = true;
            isPaused = false;
            Atomics.store(sharedInt32, 2, 1);
            engine.set_step_mode(true);
            runLoop();
          }
        } else {
          startTracePlayback();
        }
      }
      break;

    case 'PAUSE':
      isPaused = true;
      if (sharedInt32) {
        Atomics.store(sharedInt32, 2, 1); // 请求暂停
      }
      if (engine) {
        engine.set_step_mode(true);
      }
      if (delayTimer) {
        clearTimeout(delayTimer);
        delayTimer = null;
      }
      clearFrameTimer();
      if (!isTraceMode) {
        postMsg({
          type: 'STEP_UPDATE',
          line: engine ? engine.get_current_line() : 0,
          callStack: engine ? (engine.get_call_stack() as any) : [],
          status: 'paused',
        });
      }
      break;

    case 'RESUME':
      if (isTraceMode) {
        // 非 SAB 单步录制回放模式下，快速将剩余步骤播放完毕
        while (traceIndex < recordedSteps.length) {
          const step = recordedSteps[traceIndex];
          traceIndex++;
          if (step.stdout && step.stdout.length > 0) {
            postMsg({ type: 'OUTPUT', text: step.stdout });
          }
          if (step.drawsJson && step.drawsJson.length > 2) {
            try {
              const commands = JSON.parse(step.drawsJson) as DrawCommand[];
              if (commands.length > 0) postMsg({ type: 'DRAW_BATCH', commands });
            } catch (_e) {}
          }
        }
        if (traceFinalStdout) {
          postMsg({ type: 'OUTPUT', text: traceFinalStdout });
          traceFinalStdout = '';
        }
        if (traceFinalDraws && traceFinalDraws.length > 0) {
          postMsg({ type: 'DRAW_BATCH', commands: traceFinalDraws });
          traceFinalDraws = [];
        }
        isRunning = false;
        isPaused = false;
        isTraceMode = false;
        postMsg({ type: 'FINISHED', exitCode: traceExitCode });
        break;
      }

      isPaused = false;
      if (sharedInt32) {
        Atomics.store(sharedInt32, 2, 0); // 退出单步模式
        if (Atomics.load(sharedInt32, 0) === 2) {
          Atomics.store(sharedInt32, 0, 0);
          Atomics.notify(sharedInt32, 0, 1);
        }
      }
      if (engine) {
        engine.set_step_mode(false);
      }
      if (isRunning) {
        if (inFrameLoop) {
          scheduleNextFrame();
        } else {
          runLoop();
        }
      }
      break;

    case 'STOP':
      isRunning = false;
      isPaused = false;
      isWaitingForInput = false;
      isTraceMode = false;
      isRecording = false;
      inFrameLoop = false;
      recordedSteps = [];
      traceIndex = 0;
      if (delayTimer) {
        clearTimeout(delayTimer);
        delayTimer = null;
      }
      clearFrameTimer();
      break;

    case 'INPUT': {
      const fullText = msg.text.endsWith('\n') ? msg.text : msg.text + '\n';
      if (engine) {
        engine.feed_input(fullText);
      } else {
        pendingStdin += fullText;
      }

      // 如果当前通过 SharedArrayBuffer 处于挂起等待状态，通知唤醒
      if (sharedInt32 && sharedUint8) {
        if (Atomics.load(sharedInt32, 0) === 1) {
          const encoded = new TextEncoder().encode(fullText);
          sharedUint8.set(encoded, 16);
          Atomics.store(sharedInt32, 1, encoded.length);
          Atomics.store(sharedInt32, 0, 0);
          Atomics.notify(sharedInt32, 0, 1);
        }
      }

      if (isWaitingForInput) {
        isWaitingForInput = false;
        if (isRunning && !isPaused) {
          runLoop();
        }
      }
      break;
    }

    case 'SET_MAX_DEPTH':
      if (engine) {
        engine.set_max_recursion_depth(msg.depth);
      }
      break;

    case 'MOUSE_MOVE':
      engine?.feed_mouse_move(msg.x, msg.y);
      break;

    case 'MOUSE_DOWN':
      engine?.feed_mouse_down(msg.button);
      break;

    case 'MOUSE_UP':
      engine?.feed_mouse_up(msg.button);
      break;

    case 'KEY_DOWN':
      engine?.feed_key_down(msg.keyCode, msg.keyChar);
      break;

    case 'KEY_UP':
      engine?.feed_key_up(msg.keyCode, msg.keyChar);
      break;
  }
};
