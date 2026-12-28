import { useEffect, useRef, useState, useCallback } from 'react';
import type {
  DrawCommand,
  CallStackFrame,
  UseWebCPPEngineOptions,
  DiagnosticErrorInfo,
  WebCPPEngineState,
  WebCPPEngineActions,
} from '@suanxin/cpp-core';
import type {
  EngineMode,
  TraceBundle,
  TraceLimits,
  TraceStepRecord,
  TraceTruncationInfo,
} from '../worker/types';
import CreativeWorker from '../worker/creative.worker.ts?worker&inline';

import { SUANXINCPP_CREATIVE_WASM_URL } from '../wasmAsset';
// @ts-ignore - Vite ?url asset import resolved on main thread for inline blob workers
import bundledCreativeWasmUrl from '../wasm/pkg/suanxincpp_creative_bg.wasm?url';

export { SUANXINCPP_CREATIVE_WASM_URL };
export type { TraceBundle, TraceLimits, TraceStepRecord, TraceTruncationInfo };

function resolveCreativeWasmUrl(explicitUrl?: string): string | undefined {
  const candidates = [explicitUrl, SUANXINCPP_CREATIVE_WASM_URL, bundledCreativeWasmUrl];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (/^(https?:|data:|blob:|file:)/i.test(trimmed)) {
      return trimmed;
    }
    if (
      typeof window !== 'undefined' &&
      window.location &&
      typeof window.location.href === 'string' &&
      !window.location.href.startsWith('blob:')
    ) {
      try {
        return new URL(trimmed, window.location.href).href;
      } catch {
        // Fallback to raw trimmed string
      }
    }
    return trimmed;
  }
  return undefined;
}

export interface RecordTraceOptions {
  mode?: EngineMode;
  stdin?: string;
  limits?: TraceLimits;
  maxDepth?: number;
  timeoutMs?: number;
  wasmUrl?: string;
}

export interface UseCreativeCPPEngineOptions extends UseWebCPPEngineOptions {
  assets?: Record<string, string>;
  resolveAssetPath?: (path: string) => string;
  forceTraceMode?: boolean;
  traceLimits?: TraceLimits;
}

export interface CreativeCPPEngineActions extends WebCPPEngineActions {
  setAssets: (assets: Record<string, string>) => void;
  recordTrace: (source?: string, options?: RecordTraceOptions) => Promise<TraceBundle>;
}

export type CreativeCPPEngine = WebCPPEngineState & CreativeCPPEngineActions;

let sharedTraceWorker: Worker | null = null;
let sharedTraceRunId = 0;

function resetSharedTraceWorker(): void {
  if (sharedTraceWorker) {
    sharedTraceWorker.terminate();
    sharedTraceWorker = null;
  }
}

export async function runCreativeTrace(
  source: string,
  options: RecordTraceOptions = {}
): Promise<TraceBundle> {
  const timeoutMs = options.timeoutMs ?? 6000;
  const runId = ++sharedTraceRunId;

  const resolvedWasmUrl = resolveCreativeWasmUrl(options.wasmUrl);

  if (!sharedTraceWorker) {
    sharedTraceWorker = new CreativeWorker();
    sharedTraceWorker.postMessage({
      type: 'INIT',
      wasmUrl: resolvedWasmUrl,
      mode: options.mode ?? 'creative',
      interactive: false,
      forceTraceMode: true,
      traceLimits: options.limits,
    });
  }

  const worker = sharedTraceWorker;

  return new Promise<TraceBundle>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.removeEventListener('message', onMessage);
      resetSharedTraceWorker();
      resolve({
        steps: [],
        finalStdout: '',
        finalDraws: [],
        exitCode: 1,
        truncation: {
          truncated: true,
          reason: 'steps',
          message: '这次动作太多了，先用小一点的数试试。',
        },
      });
    }, timeoutMs);

    const onMessage = (e: MessageEvent<any>) => {
      const msg = e.data;
      if (msg?.type === 'TRACE_RECORDED' && Number(msg.runId || 0) === runId) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        worker.removeEventListener('message', onMessage);
        resolve(msg.bundle as TraceBundle);
      }
    };

    worker.addEventListener('message', onMessage);
    worker.postMessage({
      type: 'RECORD_TRACE',
      runId,
      source,
      mode: options.mode ?? 'creative',
      maxDepth: options.maxDepth ?? 1000,
      stdin: options.stdin,
      limits: options.limits,
      wasmUrl: resolvedWasmUrl,
    });
  });
}

export function useCreativeCPPEngine(
  options: UseCreativeCPPEngineOptions = {}
): CreativeCPPEngine {
  const {
    initialCode = '',
    defaultInput = '',
    maxRecursionDepth = 1000,
    autoRun = false,
    wasmUrl,
    workerFactory,
    interactive = true,
    onOutput,
    onError,
    onFinished,
    onRequestInput,
  } = options;

  const [code, setCode] = useState(initialCode);
  const [output, setOutput] = useState('');
  const [drawCommands, setDrawCommands] = useState<DrawCommand[]>([]);
  const [currentLine, setCurrentLine] = useState<number>(0);
  const [callStack, setCallStack] = useState<CallStackFrame[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isWaitingForInput, setIsWaitingForInput] = useState(false);
  const [maxDepth, setMaxDepthState] = useState(maxRecursionDepth);

  const [diagnosticError, setDiagnosticError] = useState<DiagnosticErrorInfo | null>(null);
  const [formattedError, setFormattedError] = useState<string>('');

  const [mode, setModeState] = useState<'auto' | 'csp' | 'creative'>(options.mode || 'auto');
  const [effectiveMode, setEffectiveMode] = useState<'auto' | 'csp' | 'creative'>(
    options.mode === 'csp' ? 'csp' : options.mode === 'creative' ? 'creative' : 'creative'
  );
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    if (options.mode && options.mode !== modeRef.current) {
      setModeState(options.mode);
      modeRef.current = options.mode;
      workerRef.current?.postMessage({ type: 'SET_MODE', mode: options.mode });
    }
  }, [options.mode]);

  const interactiveRef = useRef(interactive);
  useEffect(() => {
    interactiveRef.current = interactive;
    workerRef.current?.postMessage({ type: 'SET_INTERACTIVE', interactive });
  }, [interactive]);

  const workerRef = useRef<Worker | null>(null);
  const sharedBufferRef = useRef<SharedArrayBuffer | null>(null);
  const sharedInt32Ref = useRef<Int32Array | null>(null);
  const sharedUint8Ref = useRef<Uint8Array | null>(null);
  const pendingInputRef = useRef<string>(defaultInput || '');
  const defaultInputRef = useRef<string>(defaultInput || '');
  useEffect(() => {
    defaultInputRef.current = defaultInput || '';
  }, [defaultInput]);
  const pendingStepRef = useRef<boolean>(false);
  const traceRunIdRef = useRef(0);
  const pendingTraceMapRef = useRef<
    Map<number, { resolve: (bundle: TraceBundle) => void; reject: (err: Error) => void }>
  >(new Map());
  const forceTraceModeRef = useRef<boolean>(Boolean(options.forceTraceMode));
  const traceLimitsRef = useRef<TraceLimits | undefined>(options.traceLimits);
  useEffect(() => {
    forceTraceModeRef.current = Boolean(options.forceTraceMode);
    traceLimitsRef.current = options.traceLimits;
    workerRef.current?.postMessage({
      type: 'SET_FORCE_TRACE',
      enabled: forceTraceModeRef.current,
      limits: traceLimitsRef.current,
    });
  }, [options.forceTraceMode, options.traceLimits]);

  const callbacksRef = useRef({ onOutput, onError, onFinished, onRequestInput });
  useEffect(() => {
    callbacksRef.current = { onOutput, onError, onFinished, onRequestInput };
  }, [onOutput, onError, onFinished, onRequestInput]);

  const codeRef = useRef(code);
  useEffect(() => {
    codeRef.current = code;
  }, [code]);

  const maxDepthRef = useRef(maxDepth);
  useEffect(() => {
    maxDepthRef.current = maxDepth;
  }, [maxDepth]);

  const assetsRef = useRef<Record<string, string>>(options.assets || {});
  const resolveAssetPathRef = useRef(options.resolveAssetPath);
  useEffect(() => {
    assetsRef.current = options.assets || {};
    resolveAssetPathRef.current = options.resolveAssetPath;
    if (workerRef.current && options.assets) {
      workerRef.current.postMessage({ type: 'SET_ASSETS', assets: options.assets });
    }
  }, [options.assets, options.resolveAssetPath]);

  const isRunningRef = useRef(isRunning);
  useEffect(() => {
    isRunningRef.current = isRunning;
  }, [isRunning]);

  const isWaitingForInputRef = useRef(isWaitingForInput);
  useEffect(() => {
    isWaitingForInputRef.current = isWaitingForInput;
  }, [isWaitingForInput]);

  useEffect(() => {
    if (initialCode && initialCode !== codeRef.current) {
      setCode(initialCode);
    }
  }, [initialCode]);

  const setupWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
    }

    const worker = workerFactory ? workerFactory() : new CreativeWorker();
    workerRef.current = worker;

    worker.onmessage = (e: MessageEvent<any>) => {
      const msg = e.data;
      switch (msg.type) {
        case 'READY':
          break;

        case 'COMPILED':
          if (msg.effectiveMode) {
            setEffectiveMode(msg.effectiveMode);
          }
          if (!msg.success) {
            isRunningRef.current = false;
            isWaitingForInputRef.current = false;
            setIsRunning(false);
            setIsPaused(false);
            setIsWaitingForInput(false);
            pendingStepRef.current = false;
            if (msg.error) {
              setDiagnosticError({
                line: msg.error.span.start_line,
                col: msg.error.span.start_col,
                message: msg.error.message,
              });
            }
            if (msg.formattedError) {
              setFormattedError(msg.formattedError);
              setOutput((prev) => prev + '\n' + msg.formattedError);
              callbacksRef.current.onError?.(msg.formattedError);
            }
          } else {
            setDiagnosticError(null);
            setFormattedError('');
            if (pendingInputRef.current) {
              worker.postMessage({ type: 'INPUT', text: pendingInputRef.current });
              pendingInputRef.current = '';
            }
            if (pendingStepRef.current) {
              pendingStepRef.current = false;
              if (sharedInt32Ref.current) {
                Atomics.store(sharedInt32Ref.current, 2, 1);
              }
              worker.postMessage({ type: 'START_STEP' });
            } else {
              if (sharedInt32Ref.current) {
                Atomics.store(sharedInt32Ref.current, 2, 0);
              }
              worker.postMessage({ type: 'RUN' });
            }
          }
          break;

        case 'OUTPUT':
          setOutput((prev) => prev + msg.text);
          callbacksRef.current.onOutput?.(msg.text);
          break;

        case 'DRAW_BATCH':
          setDrawCommands((prev) => {
            if (prev.length > 50000) {
              const bgIdx = msg.commands.findIndex((c: any) => {
                if (typeof c === 'string') return c === 'Clear';
                return c.Background !== undefined || c.Clear !== undefined;
              });
              if (bgIdx >= 0) {
                return msg.commands.slice(bgIdx);
              }
            }
            return [...prev, ...msg.commands];
          });
          break;

        case 'STEP_UPDATE':
          setCurrentLine(msg.line);
          setCallStack(msg.callStack);
          if (msg.status === 'paused') {
            setIsPaused(true);
          } else if (msg.status === 'running') {
            setIsPaused(false);
          }
          break;

        case 'REQUEST_INPUT':
          isWaitingForInputRef.current = true;
          setIsWaitingForInput(true);
          callbacksRef.current.onRequestInput?.();
          break;

        case 'LOAD_ASSET': {
          const { kind, path } = msg;
          const resolver = resolveAssetPathRef.current;
          const resolved = resolver ? resolver(path) : path;
          if (kind === 'image') {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            const finish = (w: number, h: number, success: boolean, err?: string) => {
              if (sharedInt32Ref.current && sharedUint8Ref.current) {
                if (Atomics.load(sharedInt32Ref.current, 0) === 3) {
                  const resJson = JSON.stringify({ w, h, success, error: err });
                  const encoded = new TextEncoder().encode(resJson);
                  sharedUint8Ref.current.set(encoded, 16);
                  Atomics.store(sharedInt32Ref.current, 1, encoded.length);
                  Atomics.store(sharedInt32Ref.current, 0, 0);
                  Atomics.notify(sharedInt32Ref.current, 0, 1);
                }
              }
            };
            img.onload = () => {
              finish(img.naturalWidth || 100, img.naturalHeight || 100, true);
            };
            img.onerror = () => {
              finish(100, 100, false, '图片加载失败');
            };
            img.src = resolved;
          } else if (kind === 'music') {
            if (sharedInt32Ref.current && sharedUint8Ref.current) {
              if (Atomics.load(sharedInt32Ref.current, 0) === 3) {
                const resJson = JSON.stringify({ success: true });
                const encoded = new TextEncoder().encode(resJson);
                sharedUint8Ref.current.set(encoded, 16);
                Atomics.store(sharedInt32Ref.current, 1, encoded.length);
                Atomics.store(sharedInt32Ref.current, 0, 0);
                Atomics.notify(sharedInt32Ref.current, 0, 1);
              }
            }
          }
          break;
        }

        case 'FINISHED':
          isRunningRef.current = false;
          isWaitingForInputRef.current = false;
          setIsRunning(false);
          setIsPaused(false);
          setIsWaitingForInput(false);
          setCurrentLine(0);
          callbacksRef.current.onFinished?.(msg.exitCode);
          break;

        case 'TRACE_RECORDED': {
          const runId = Number(msg.runId || 0);
          const pending = pendingTraceMapRef.current.get(runId);
          if (pending) {
            pendingTraceMapRef.current.delete(runId);
            pending.resolve(msg.bundle as TraceBundle);
          }
          break;
        }

        case 'ERROR':
          isRunningRef.current = false;
          isWaitingForInputRef.current = false;
          setIsRunning(false);
          setIsPaused(false);
          setIsWaitingForInput(false);
          if (msg.error) {
            setDiagnosticError({
              line: msg.error.span.start_line,
              col: msg.error.span.start_col,
              message: msg.error.message,
            });
          }
          if (msg.formattedError) {
            setFormattedError(msg.formattedError);
            setOutput((prev) => prev + '\n' + msg.formattedError);
            callbacksRef.current.onError?.(msg.formattedError);
          }
          break;
      }
    };

    const resolvedWasmUrl = resolveCreativeWasmUrl(wasmUrl);

    if (typeof SharedArrayBuffer !== 'undefined') {
      const sab = new SharedArrayBuffer(4096);
      sharedBufferRef.current = sab;
      sharedInt32Ref.current = new Int32Array(sab);
      sharedUint8Ref.current = new Uint8Array(sab);
      worker.postMessage({
        type: 'INIT',
        sharedBuffer: sab,
        wasmUrl: resolvedWasmUrl,
        mode: modeRef.current,
        interactive: interactiveRef.current,
        assets: assetsRef.current,
        forceTraceMode: forceTraceModeRef.current,
        traceLimits: traceLimitsRef.current,
      });
    } else {
      worker.postMessage({
        type: 'INIT',
        wasmUrl: resolvedWasmUrl,
        mode: modeRef.current,
        interactive: interactiveRef.current,
        assets: assetsRef.current,
        forceTraceMode: forceTraceModeRef.current,
        traceLimits: traceLimitsRef.current,
      });
    }
    return worker;
  }, [wasmUrl, workerFactory]);

  const run = useCallback(
    (sourceOverride?: string, inputOverride?: string) => {
      let worker = workerRef.current;
      if (isRunningRef.current && worker) {
        worker.terminate();
        worker = setupWorker();
      }
      if (!worker) return;
      pendingStepRef.current = false;
      if (typeof inputOverride === 'string') {
        pendingInputRef.current = inputOverride;
      } else if (!pendingInputRef.current && defaultInputRef.current) {
        pendingInputRef.current = defaultInputRef.current;
      }
      const targetSource = typeof sourceOverride === 'string' ? sourceOverride : codeRef.current;
      isRunningRef.current = true;
      isWaitingForInputRef.current = false;
      setDiagnosticError(null);
      setFormattedError('');
      setOutput('');
      setDrawCommands([{ Clear: null }]);
      setCallStack([]);
      setCurrentLine(0);
      setIsRunning(true);
      setIsPaused(false);
      setIsWaitingForInput(false);

      if (sharedInt32Ref.current) {
        Atomics.store(sharedInt32Ref.current, 0, 0);
        Atomics.store(sharedInt32Ref.current, 2, 0);
      }

      worker.postMessage({
        type: 'COMPILE',
        source: targetSource,
        maxDepth: maxDepthRef.current,
        mode: modeRef.current,
        interactive: interactiveRef.current,
      });
    },
    [setupWorker]
  );

  const autoRunRef = useRef(autoRun);
  useEffect(() => {
    setupWorker();
    if (autoRunRef.current) {
      run();
    }
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, [setupWorker, run]);

  const pause = useCallback(() => {
    if (sharedInt32Ref.current) {
      Atomics.store(sharedInt32Ref.current, 2, 1);
    }
    workerRef.current?.postMessage({ type: 'PAUSE' });
    setIsPaused(true);
  }, []);

  const resume = useCallback(() => {
    if (sharedInt32Ref.current) {
      Atomics.store(sharedInt32Ref.current, 2, 0);
      if (Atomics.load(sharedInt32Ref.current, 0) === 2) {
        Atomics.store(sharedInt32Ref.current, 0, 0);
        Atomics.notify(sharedInt32Ref.current, 0, 1);
      }
    }
    workerRef.current?.postMessage({ type: 'RESUME' });
    setIsPaused(false);
  }, []);

  const setMode = useCallback((newMode: 'auto' | 'csp' | 'creative') => {
    setModeState(newMode);
    modeRef.current = newMode;
    workerRef.current?.postMessage({ type: 'SET_MODE', mode: newMode });
  }, []);

  const step = useCallback((codeOverride?: string) => {
    if (
      isWaitingForInputRef.current ||
      (sharedInt32Ref.current && Atomics.load(sharedInt32Ref.current, 0) === 1)
    ) {
      return;
    }

    if (!isRunningRef.current) {
      const worker = workerRef.current;
      if (!worker) return;
      pendingStepRef.current = true;
      isRunningRef.current = true;
      isWaitingForInputRef.current = false;
      setDiagnosticError(null);
      setFormattedError('');
      setOutput('');
      setDrawCommands([{ Clear: null }]);
      setCallStack([]);
      setCurrentLine(0);
      setIsRunning(true);
      setIsPaused(true);
      setIsWaitingForInput(false);

      if (sharedInt32Ref.current) {
        Atomics.store(sharedInt32Ref.current, 0, 0);
        Atomics.store(sharedInt32Ref.current, 2, 1);
      }

      const hasCodeOverride = typeof codeOverride === 'string';
      const targetSource = hasCodeOverride ? codeOverride : codeRef.current;
      if (hasCodeOverride) {
        setCode(codeOverride);
        codeRef.current = codeOverride;
      }

      worker.postMessage({
        type: 'COMPILE',
        source: targetSource,
        maxDepth: maxDepthRef.current,
        mode: modeRef.current,
        interactive: interactiveRef.current,
      });
    } else {
      setIsPaused(true);
      if (sharedInt32Ref.current) {
        Atomics.store(sharedInt32Ref.current, 2, 1);
        if (Atomics.load(sharedInt32Ref.current, 0) === 2) {
          Atomics.store(sharedInt32Ref.current, 0, 0);
          Atomics.notify(sharedInt32Ref.current, 0, 1);
        } else {
          workerRef.current?.postMessage({ type: 'STEP' });
        }
      } else {
        workerRef.current?.postMessage({ type: 'STEP' });
      }
    }
  }, []);

  const stop = useCallback(() => {
    pendingStepRef.current = false;
    pendingTraceMapRef.current.forEach((p) => p.reject(new Error('已停止运行')));
    pendingTraceMapRef.current.clear();
    if (sharedInt32Ref.current) {
      Atomics.store(sharedInt32Ref.current, 0, 0);
      Atomics.store(sharedInt32Ref.current, 2, 0);
    }
    if (isRunningRef.current && workerRef.current) {
      workerRef.current.terminate();
      setupWorker();
    } else {
      workerRef.current?.postMessage({ type: 'STOP' });
    }
    isRunningRef.current = false;
    isWaitingForInputRef.current = false;
    setIsRunning(false);
    setIsPaused(false);
    setIsWaitingForInput(false);
    setCurrentLine(0);
  }, [setupWorker]);

  const reset = useCallback(() => {
    stop();
    setOutput('');
    setDrawCommands([{ Clear: null }]);
    setCallStack([]);
    setDiagnosticError(null);
    setFormattedError('');
    pendingInputRef.current = '';
  }, [stop]);

  const sendInput = useCallback((text: string) => {
    const fullText = text.endsWith('\n') ? text : text + '\n';
    setOutput((prev) => prev + fullText);
    isWaitingForInputRef.current = false;
    setIsWaitingForInput(false);

    if (!isRunningRef.current) {
      pendingInputRef.current += fullText;
      return;
    }

    let fedViaSAB = false;
    if (sharedInt32Ref.current && sharedUint8Ref.current) {
      if (Atomics.load(sharedInt32Ref.current, 0) === 1) {
        const encoded = new TextEncoder().encode(fullText);
        sharedUint8Ref.current.set(encoded, 16);
        Atomics.store(sharedInt32Ref.current, 1, encoded.length);
        Atomics.store(sharedInt32Ref.current, 0, 0);
        Atomics.notify(sharedInt32Ref.current, 0, 1);
        fedViaSAB = true;
      }
    }

    if (!fedViaSAB && workerRef.current) {
      workerRef.current.postMessage({ type: 'INPUT', text: fullText });
    }
  }, []);

  const setMaxDepth = useCallback((depth: number) => {
    setMaxDepthState(depth);
    workerRef.current?.postMessage({ type: 'SET_MAX_DEPTH', depth });
  }, []);

  const stepLine = useCallback((codeOverride?: string) => {
    step(codeOverride);
  }, [step]);

  const feedMouseMove = useCallback((x: number, y: number) => {
    workerRef.current?.postMessage({ type: 'MOUSE_MOVE', x, y });
  }, []);

  const feedMouseDown = useCallback((button: number) => {
    workerRef.current?.postMessage({ type: 'MOUSE_DOWN', button });
  }, []);

  const feedMouseUp = useCallback((button: number) => {
    workerRef.current?.postMessage({ type: 'MOUSE_UP', button });
  }, []);

  const feedKeyDown = useCallback((keyCode: number, keyChar: string) => {
    workerRef.current?.postMessage({ type: 'KEY_DOWN', keyCode, keyChar });
  }, []);

  const feedKeyUp = useCallback((keyCode: number, keyChar?: string) => {
    workerRef.current?.postMessage({ type: 'KEY_UP', keyCode, keyChar });
  }, []);

  const setAssets = useCallback((assets: Record<string, string>) => {
    assetsRef.current = assets;
    workerRef.current?.postMessage({ type: 'SET_ASSETS', assets });
  }, []);

  const resolvedWasmUrlForTrace = resolveCreativeWasmUrl(wasmUrl);

  const recordTrace = useCallback(
    (sourceOverride?: string, traceOpts: RecordTraceOptions = {}): Promise<TraceBundle> => {
      const worker = workerRef.current ?? setupWorker();
      const targetSource = typeof sourceOverride === 'string' ? sourceOverride : codeRef.current;
      const runId = ++traceRunIdRef.current;
      return new Promise<TraceBundle>((resolve, reject) => {
        pendingTraceMapRef.current.set(runId, { resolve, reject });
        worker.postMessage({
          type: 'RECORD_TRACE',
          runId,
          source: targetSource,
          mode: traceOpts.mode ?? modeRef.current,
          maxDepth: traceOpts.maxDepth ?? maxDepthRef.current,
          stdin: traceOpts.stdin,
          limits: traceOpts.limits ?? traceLimitsRef.current,
          wasmUrl: resolveCreativeWasmUrl(traceOpts.wasmUrl) ?? resolvedWasmUrlForTrace,
        });
      });
    },
    [setupWorker, resolvedWasmUrlForTrace]
  );

  const clearOutput = useCallback(() => {
    setOutput('');
  }, []);

  const clearCanvas = useCallback(() => {
    setDrawCommands([{ Clear: null }]);
  }, []);

  return {
    code,
    setCode,
    output,
    drawCommands,
    currentLine,
    callStack,
    isRunning,
    isPaused,
    isWaitingForInput,
    maxDepth,
    mode,
    effectiveMode,
    diagnosticError,
    formattedError,
    setMaxDepth,
    setMode,
    run,
    pause,
    resume,
    step,
    stepLine,
    stop,
    reset,
    sendInput,
    clearOutput,
    clearCanvas,
    setDiagnosticError,
    setAssets,
    recordTrace,
    feedMouseMove,
    feedMouseDown,
    feedMouseUp,
    feedKeyDown,
    feedKeyUp,
  };
}
