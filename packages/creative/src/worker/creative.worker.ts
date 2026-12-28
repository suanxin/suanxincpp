import initWasm, { CreativeWasmEngine } from '../wasm/pkg/suanxincpp_creative.js';
import type {
  DrawCommand,
  CallStackFrame,
  TraceLimits,
  TraceStepRecord,
  TraceBundle,
  TraceTruncationInfo,
} from './types';

let engine: CreativeWasmEngine | null = null;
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
let isInteractive = true;

interface RecordedStep {
  line: number;
  stdout?: string;
  drawsJson?: string;
  stackJson?: string;
  draws?: DrawCommand[];
  callStack?: CallStackFrame[];
}

const DEFAULT_TRACE_LIMITS: Required<TraceLimits> = {
  maxSteps: 2000,
  maxDraws: 4000,
  maxOutputChars: 20000,
};
const TRUNCATION_FRIENDLY_MSG = '这次动作太多了，先用小一点的数试试。';

let forceTraceMode = false;
let activeTraceLimits: Required<TraceLimits> = { ...DEFAULT_TRACE_LIMITS };
let isTraceMode = false;
let isRecording = false;
let recordedSteps: RecordedStep[] = [];
let recordedDrawCount = 0;
let recordedOutputChars = 0;
let traceTruncated = false;
let traceTruncatedReason: TraceTruncationInfo['reason'] | undefined = undefined;
let traceIndex = 0;
let traceExitCode = 0;
let traceError: any = null;
let traceFormattedError = '';
let traceFinalStdout = '';
let traceFinalDraws: DrawCommand[] = [];

function resolveTraceLimits(limits?: TraceLimits): Required<TraceLimits> {
  return {
    maxSteps: limits?.maxSteps && limits.maxSteps > 0 ? limits.maxSteps : DEFAULT_TRACE_LIMITS.maxSteps,
    maxDraws: limits?.maxDraws && limits.maxDraws > 0 ? limits.maxDraws : DEFAULT_TRACE_LIMITS.maxDraws,
    maxOutputChars:
      limits?.maxOutputChars && limits.maxOutputChars > 0
        ? limits.maxOutputChars
        : DEFAULT_TRACE_LIMITS.maxOutputChars,
  };
}

function resetTraceBuffers(limits?: TraceLimits) {
  activeTraceLimits = resolveTraceLimits(limits);
  recordedSteps = [];
  recordedDrawCount = 0;
  recordedOutputChars = 0;
  traceTruncated = false;
  traceTruncatedReason = undefined;
  traceIndex = 0;
  traceExitCode = 0;
  traceError = null;
  traceFormattedError = '';
  traceFinalStdout = '';
  traceFinalDraws = [];
}

function recordStepWithLimits(
  line: number,
  stdout?: string,
  drawsJson?: string,
  stackJson?: string
) {
  if (traceTruncated) return;

  const outStr = stdout || '';
  let draws: DrawCommand[] = [];
  if (drawsJson && drawsJson.length > 2) {
    try {
      const parsed = JSON.parse(drawsJson);
      if (Array.isArray(parsed)) draws = parsed as DrawCommand[];
    } catch (_e) {}
  }

  let stack: CallStackFrame[] = [];
  if (stackJson && stackJson.length > 2) {
    try {
      const parsed = JSON.parse(stackJson);
      if (Array.isArray(parsed)) stack = parsed as CallStackFrame[];
    } catch (_e) {}
  }

  if (recordedSteps.length >= activeTraceLimits.maxSteps) {
    traceTruncated = true;
    traceTruncatedReason = 'steps';
    return;
  }
  if (recordedDrawCount + draws.length > activeTraceLimits.maxDraws) {
    traceTruncated = true;
    traceTruncatedReason = 'draws';
    return;
  }
  if (recordedOutputChars + outStr.length > activeTraceLimits.maxOutputChars) {
    traceTruncated = true;
    traceTruncatedReason = 'output';
    return;
  }

  recordedDrawCount += draws.length;
  recordedOutputChars += outStr.length;
  recordedSteps.push({
    line: line || (engine ? engine.get_current_line() : 0),
    stdout: outStr,
    drawsJson: drawsJson || '',
    stackJson: stackJson || '',
    draws,
    callStack: stack,
  });
}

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

function normalizeWorkerWasmInput(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^(https?:|data:|blob:|file:)/i.test(trimmed)) {
    return trimmed;
  }
  if (typeof self !== 'undefined' && self.location) {
    if (typeof self.location.href === 'string' && !self.location.href.startsWith('blob:')) {
      try {
        return new URL(trimmed, self.location.href).href;
      } catch {
        // Fallback below
      }
    }
    if (typeof self.location.origin === 'string' && self.location.origin !== 'null') {
      return `${self.location.origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
    }
  }
  return trimmed;
}

async function initialize(sab?: SharedArrayBuffer, wasmUrl?: any, mode?: string): Promise<void> {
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
      const rawUrlToUse = wasmUrl || cachedWasmUrl;
      const urlToUse = normalizeWorkerWasmInput(rawUrlToUse);
      if (urlToUse) {
        await initWasm({ module_or_path: urlToUse as any });
      } else {
        await initWasm();
      }
      if (!engine) {
        engine = new CreativeWasmEngine(1000, mode);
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

function postMsg(msg: any) {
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
  } catch (_e) {}

  const start = performance.now();
  while (performance.now() - start < ms) {}
}

const hostDelayHook = (
  ms: number,
  stdout?: string,
  drawsJson?: string,
  line?: number,
  stackJson?: string
) => {
  if (!isRunning) return;

  if (isRecording) {
    recordStepWithLimits(
      line || (engine ? engine.get_current_line() : 0),
      stdout,
      drawsJson,
      stackJson
    );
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

const hostStepHook = (
  line: number,
  _col?: number,
  stdout?: string,
  drawsJson?: string,
  stackJson?: string
) => {
  if (!isRunning) return;

  if (isRecording) {
    recordStepWithLimits(
      line || (engine ? engine.get_current_line() : 0),
      stdout,
      drawsJson,
      stackJson
    );
    return;
  }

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

    Atomics.store(sharedInt32, 0, 2);
    Atomics.wait(sharedInt32, 0, 2);
    const modeFlag = Atomics.load(sharedInt32, 2);
    if (modeFlag === 0) {
      if (engine) engine.set_step_mode(false);
    }
    isPaused = false;
  } else if (isRecording) {
    recordStepWithLimits(
      line || (engine ? engine.get_current_line() : 0),
      stdout,
      drawsJson,
      stackJson
    );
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

const hostRequestInputHook = (
  stdout?: string,
  drawsJson?: string,
  line?: number,
  stackJson?: string
) => {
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

  if (!isInteractive) {
    if (pendingStdin.length > 0) {
      const text = pendingStdin;
      pendingStdin = '';
      return text;
    }
    isWaitingForInput = false;
    return '';
  }

  isWaitingForInput = true;
  postMsg({ type: 'REQUEST_INPUT' });
  postMsg({
    type: 'STEP_UPDATE',
    line: line || (engine ? engine.get_current_line() : 0),
    callStack: stack,
    status: 'paused',
  });

  if (sharedInt32 && sharedUint8) {
    Atomics.store(sharedInt32, 0, 1);
    const waitResult = Atomics.wait(sharedInt32, 0, 1);
    if (waitResult === 'ok' || waitResult === 'not-equal') {
      const len = Atomics.load(sharedInt32, 1);
      if (len > 0) {
        const textBytes = sharedUint8.slice(16, 16 + len);
        const text = new TextDecoder().decode(textBytes);
        Atomics.store(sharedInt32, 0, 0);
        isWaitingForInput = false;
        return text;
      }
      Atomics.store(sharedInt32, 0, 0);
    }
  }

  if (pendingStdin.length > 0) {
    const text = pendingStdin;
    pendingStdin = '';
    isWaitingForInput = false;
    return text;
  }

  isWaitingForInput = false;
  return '';
};
(self as any).sxc_host_request_input = hostRequestInputHook;
(self as any).webcpp_host_request_input = hostRequestInputHook;

// 创意引擎专属：素材同步加载钩子 (sxc_host_load_asset)
const hostLoadAssetHook = (
  kind: string,
  rawPath: string,
  id: string,
  stdout?: string,
  drawsJson?: string,
  _line?: number,
  _stackJson?: string
) => {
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

  if (/^[a-zA-Z]:[/\\]|^\/Users\/|^\/home\//.test(rawPath)) {
    postMsg({
      type: 'OUTPUT',
      text: `\n[提示] 检测到本地绝对路径: "${rawPath}"。浏览器安全限制无法直接读取本机磁盘文件，请先在素材栏上传该文件，然后直接使用文件名加载（如 "${rawPath.split(/[\\/]/).pop()}"）。\n`,
    });
  }

  postMsg({ type: 'LOAD_ASSET', kind: kind as 'image' | 'music', path: url, id });

  if (sharedInt32 && sharedUint8) {
    Atomics.store(sharedInt32, 0, 3);
    const waitRes = Atomics.wait(sharedInt32, 0, 3, 10000);
    if (waitRes === 'ok' || waitRes === 'not-equal') {
      const len = Atomics.load(sharedInt32, 1);
      if (len > 0) {
        const textBytes = sharedUint8.slice(16, 16 + len);
        const text = new TextDecoder().decode(textBytes);
        Atomics.store(sharedInt32, 0, 0);
        return text;
      }
      Atomics.store(sharedInt32, 0, 0);
    }
  }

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

function executeTraceRecording(
  limits?: TraceLimits,
  maxStepsPerLoop = 5000
): void {
  if (!engine) return;
  resetTraceBuffers(limits);
  isRecording = true;
  isRunning = true;
  isPaused = false;
  isWaitingForInput = false;

  engine.set_step_mode(true);

  let finished = false;
  while (!finished) {
    const output = engine.run_slice(maxStepsPerLoop);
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
    if (traceTruncated) {
      finished = true;
    }
  }

  isRecording = false;
  engine.set_step_mode(false);

  if (!traceTruncated) {
    const remStdout = engine.get_stdout();
    if (remStdout && remStdout.length > 0) {
      if (recordedOutputChars + remStdout.length > activeTraceLimits.maxOutputChars) {
        traceTruncated = true;
        traceTruncatedReason = 'output';
      } else {
        traceFinalStdout = remStdout;
        recordedOutputChars += remStdout.length;
      }
    }
    const remDraws = engine.get_draw_commands() as DrawCommand[];
    if (!traceTruncated && remDraws && remDraws.length > 0) {
      if (recordedDrawCount + remDraws.length > activeTraceLimits.maxDraws) {
        traceTruncated = true;
        traceTruncatedReason = 'draws';
      } else {
        traceFinalDraws = remDraws;
        recordedDrawCount += remDraws.length;
      }
    }
  } else {
    // Discard any residual uncollected buffers on truncation so memory does not grow
    engine.get_stdout();
    engine.get_draw_commands();
  }
}

function startTracePlayback() {
  if (!engine) return;

  isTraceMode = true;
  executeTraceRecording(activeTraceLimits);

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
    if (traceError && !traceTruncated) {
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

self.onmessage = async (e: MessageEvent<any>) => {
  const msg = e.data;

  switch (msg.type) {
    case 'INIT':
      if (msg.interactive !== undefined) {
        isInteractive = msg.interactive;
      }
      if (msg.forceTraceMode !== undefined) {
        forceTraceMode = Boolean(msg.forceTraceMode);
      }
      if (msg.traceLimits) {
        activeTraceLimits = resolveTraceLimits(msg.traceLimits);
      }
      if (msg.assets) {
        currentAssets = { ...currentAssets, ...msg.assets };
      }
      try {
        await initialize(msg.sharedBuffer, msg.wasmUrl, msg.mode);
      } catch (_e) {}
      break;

    case 'SET_FORCE_TRACE':
      forceTraceMode = Boolean(msg.enabled);
      if (msg.limits) {
        activeTraceLimits = resolveTraceLimits(msg.limits);
      }
      break;

    case 'RECORD_TRACE': {
      const prevInteractive = isInteractive;
      isTraceMode = false;
      isInteractive = false;
      resetTraceBuffers(msg.limits);
      if (!engine) {
        try {
          await initialize(sharedBuffer || undefined, msg.wasmUrl || cachedWasmUrl, msg.mode);
        } catch (err: any) {
          isInteractive = prevInteractive;
          const failBundle: TraceBundle = {
            steps: [],
            finalStdout: '',
            finalDraws: [],
            exitCode: 1,
            formattedError: err?.message || 'WebAssembly 初始化失败',
            truncation: { truncated: false },
          };
          postMsg({ type: 'TRACE_RECORDED', runId: msg.runId, bundle: failBundle });
          return;
        }
      }
      if (!engine) {
        isInteractive = prevInteractive;
        return;
      }
      if (msg.mode) {
        engine.set_engine_mode(msg.mode);
      }
      if (msg.maxDepth) {
        engine.set_max_recursion_depth(msg.maxDepth);
      }
      const compileRes = engine.compile(msg.source, msg.mode);
      if (!compileRes.success) {
        isInteractive = prevInteractive;
        const bundle: TraceBundle = {
          steps: [],
          finalStdout: '',
          finalDraws: [],
          exitCode: 1,
          error: compileRes.error,
          formattedError: compileRes.formatted_error,
          truncation: { truncated: false },
        };
        postMsg({ type: 'TRACE_RECORDED', runId: msg.runId, bundle });
        break;
      }
      if (typeof msg.stdin === 'string' && msg.stdin.length > 0) {
        const fed = msg.stdin.endsWith('\n') ? msg.stdin : `${msg.stdin}\n`;
        engine.feed_input(fed);
      }
      executeTraceRecording(msg.limits);
      isRunning = false;
      isPaused = false;
      isWaitingForInput = false;
      isInteractive = prevInteractive;

      const stepsOut: TraceStepRecord[] = recordedSteps.map((s, idx) => ({
        index: idx,
        line: s.line,
        stdout: s.stdout || '',
        draws: s.draws || [],
        callStack: s.callStack || [],
      }));
      const truncation: TraceTruncationInfo = traceTruncated
        ? {
            truncated: true,
            reason: traceTruncatedReason,
            message: TRUNCATION_FRIENDLY_MSG,
          }
        : { truncated: false };
      const bundle: TraceBundle = {
        steps: stepsOut,
        finalStdout: traceFinalStdout,
        finalDraws: traceFinalDraws,
        exitCode: traceExitCode,
        error: traceTruncated ? undefined : traceError,
        formattedError: traceTruncated ? undefined : traceFormattedError,
        truncation,
      };
      resetTraceBuffers(msg.limits);
      postMsg({ type: 'TRACE_RECORDED', runId: msg.runId, bundle });
      break;
    }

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
          Atomics.store(sharedInt32, 2, 0);
        }
        engine.set_step_mode(false);
        runLoop();
      }
      break;

    case 'START_STEP':
      inFrameLoop = false;
      clearFrameTimer();
      if (engine) {
        if (sharedInt32 && !forceTraceMode) {
          isRunning = true;
          isPaused = false;
          isWaitingForInput = false;
          Atomics.store(sharedInt32, 2, 1);
          engine.set_step_mode(true);
          runLoop();
        } else {
          startTracePlayback();
        }
      }
      break;

    case 'STEP':
    case 'STEP_LINE':
      inFrameLoop = false;
      clearFrameTimer();
      if (sharedInt32 && !forceTraceMode && Atomics.load(sharedInt32, 0) === 2) {
        Atomics.store(sharedInt32, 2, 1);
        Atomics.store(sharedInt32, 0, 0);
        Atomics.notify(sharedInt32, 0, 1);
      } else if (isTraceMode) {
        playNextRecordedStep();
      } else if (engine) {
        if (sharedInt32 && !forceTraceMode) {
          if (!isRunning) {
            isRunning = true;
            isPaused = false;
            Atomics.store(sharedInt32, 2, 1);
            engine.set_step_mode(true);
            runLoop();
          } else {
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

    case 'PAUSE':
      isPaused = true;
      if (sharedInt32) {
        Atomics.store(sharedInt32, 2, 1);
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
        Atomics.store(sharedInt32, 2, 0);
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

    case 'INPUT':
    case 'FEED_INPUT': {
      const fullText = msg.text.endsWith('\n') ? msg.text : msg.text + '\n';
      if (engine) {
        engine.feed_input(fullText);
      } else {
        pendingStdin += fullText;
      }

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
