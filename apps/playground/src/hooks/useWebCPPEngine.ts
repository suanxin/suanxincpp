import { useEffect, useRef, useState, useCallback } from 'react';
import { DrawCommand, CallStackFrame, WorkerOutMessage } from '../worker/types';
import EngineWorker from '../worker/engine.worker.ts?worker&inline';
// @ts-ignore - Vite ?url asset import resolved on main thread for inline blob workers
import bundledCreativeWasmUrl from '../../../../packages/creative/src/wasm/pkg/suanxincpp_creative_bg.wasm?url';

function resolvePlaygroundWasmUrl(explicitUrl?: string): string | undefined {
  const candidates = [explicitUrl, bundledCreativeWasmUrl];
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

export interface UseWebCPPEngineOptions {
  initialCode?: string;
  defaultInput?: string;
  maxRecursionDepth?: number;
  autoRun?: boolean;
  wasmUrl?: string;
  workerFactory?: () => Worker;
  mode?: 'auto' | 'csp' | 'creative';
  interactive?: boolean;
  assets?: Record<string, string>;
  resolveAssetPath?: (path: string) => string;
  onOutput?: (text: string) => void;
  onError?: (err: string) => void;
  onFinished?: (exitCode: number) => void;
  onRequestInput?: () => void;
}

export interface DiagnosticErrorInfo {
  line: number;
  col: number;
  message: string;
}

export interface WebCPPEngineState {
  code: string;
  output: string;
  drawCommands: DrawCommand[];
  currentLine: number;
  callStack: CallStackFrame[];
  isRunning: boolean;
  isPaused: boolean;
  isWaitingForInput: boolean;
  maxDepth: number;
  mode: 'auto' | 'csp' | 'creative';
  effectiveMode: 'auto' | 'csp' | 'creative';
  diagnosticError: DiagnosticErrorInfo | null;
  formattedError: string;
}

export interface WebCPPEngineActions {
  setCode: (code: string) => void;
  setMaxDepth: (depth: number) => void;
  setMode: (mode: 'auto' | 'csp' | 'creative') => void;
  run: (sourceOverride?: string, inputOverride?: string) => void;
  pause: () => void;
  resume: () => void;
  step: (sourceOverride?: string) => void;
  stepLine: (sourceOverride?: string) => void;
  stop: () => void;
  reset: () => void;
  sendInput: (text: string) => void;
  clearOutput: () => void;
  clearCanvas: () => void;
  setDiagnosticError: (err: DiagnosticErrorInfo | null) => void;
  setAssets: (assets: Record<string, string>) => void;
  feedMouseMove: (x: number, y: number) => void;
  feedMouseDown: (button: number) => void;
  feedMouseUp: (button: number) => void;
  feedKeyDown: (keyCode: number, keyChar: string) => void;
  feedKeyUp: (keyCode: number, keyChar?: string) => void;
}

export type WebCPPEngine = WebCPPEngineState & WebCPPEngineActions;

// ── 算心CPP (SuanxinCPP) 别名对齐 ──
export type UseSuanxinCPPEngineOptions = UseWebCPPEngineOptions;
export type SuanxinCPPEngineState = WebCPPEngineState;
export type SuanxinCPPEngineActions = WebCPPEngineActions;
export type SuanxinCPPEngine = WebCPPEngine;

export function useWebCPPEngine(options: UseWebCPPEngineOptions = {}): WebCPPEngine {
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
    options.mode === 'csp' ? 'csp' : options.mode === 'creative' ? 'creative' : 'csp'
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

  // 避免在闭包中读取旧的回调函数引用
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

  // 当外部传入 initialCode 变动时同步更新当前代码
  useEffect(() => {
    if (initialCode && initialCode !== codeRef.current) {
      setCode(initialCode);
    }
  }, [initialCode]);

  // 初始化 Web Worker (单例常驻，仅在挂载时创建)
  const setupWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
    }

    const worker = workerFactory
      ? workerFactory()
      : new EngineWorker();
    workerRef.current = worker;

    worker.onmessage = (e: MessageEvent<WorkerOutMessage>) => {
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
            setIsRunning(false);
            setIsPaused(false);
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
                Atomics.store(sharedInt32Ref.current, 2, 1); // step_mode = true
              }
              worker.postMessage({ type: 'START_STEP' });
            } else {
              if (sharedInt32Ref.current) {
                Atomics.store(sharedInt32Ref.current, 2, 0); // step_mode = false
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
              const bgIdx = msg.commands.findIndex((c) => {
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

    const resolvedWasmUrl = resolvePlaygroundWasmUrl(wasmUrl);
    if (typeof SharedArrayBuffer !== 'undefined') {
      const sab = new SharedArrayBuffer(4096);
      sharedBufferRef.current = sab;
      sharedInt32Ref.current = new Int32Array(sab);
      sharedUint8Ref.current = new Uint8Array(sab);
      worker.postMessage({ type: 'INIT', sharedBuffer: sab, wasmUrl: resolvedWasmUrl, mode: modeRef.current, interactive: interactiveRef.current, assets: assetsRef.current });
    } else {
      worker.postMessage({ type: 'INIT', wasmUrl: resolvedWasmUrl, mode: modeRef.current, interactive: interactiveRef.current, assets: assetsRef.current });
    }
    return worker;
  }, [wasmUrl, workerFactory]);

  // 运行程序 (若当前有未完成的运行循环，强制终止并重启 Worker 保证干净执行)
  const run = useCallback((sourceOverride?: string, inputOverride?: string) => {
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
    setDiagnosticError(null);
    setFormattedError('');
    setOutput('');
    setDrawCommands([{ Clear: null }]);
    setIsRunning(true);
    setIsPaused(false);

    if (sharedInt32Ref.current) {
      Atomics.store(sharedInt32Ref.current, 0, 0);
      Atomics.store(sharedInt32Ref.current, 2, 0); // step_mode = false
    }

    worker.postMessage({
      type: 'COMPILE',
      source: targetSource,
      maxDepth: maxDepthRef.current,
      mode: modeRef.current,
      interactive: interactiveRef.current,
    });
  }, [setupWorker]);

  // 启动生命周期：Worker 在 Hook 挂载时仅初始化一次，代码变动不再重新创建 Worker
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
      Atomics.store(sharedInt32Ref.current, 2, 1); // 请求暂停进入单步状态
    }
    workerRef.current?.postMessage({ type: 'PAUSE' });
    setIsPaused(true);
  }, []);

  const resume = useCallback(() => {
    if (sharedInt32Ref.current) {
      Atomics.store(sharedInt32Ref.current, 2, 0); // 退出单步模式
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
    // 若当前正处于等待键盘输入状态，禁止步进破坏等待输入状态
    if (isWaitingForInputRef.current || (sharedInt32Ref.current && Atomics.load(sharedInt32Ref.current, 0) === 1)) {
      return;
    }

    if (!isRunningRef.current) {
      let worker = workerRef.current;
      if (!worker) return;
      pendingStepRef.current = true;
      isRunningRef.current = true;
      setDiagnosticError(null);
      setFormattedError('');
      setOutput('');
      setDrawCommands([{ Clear: null }]);
      setIsRunning(true);
      setIsPaused(true);

      if (sharedInt32Ref.current) {
        Atomics.store(sharedInt32Ref.current, 0, 0);
        Atomics.store(sharedInt32Ref.current, 2, 1); // step_mode = true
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
        Atomics.store(sharedInt32Ref.current, 2, 1); // 保持单步模式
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

    // 未处于运行态时仅缓存为预置输入，避免在未编译前向 Worker 提前发送被吞掉或重复消费
    if (!isRunningRef.current) {
      pendingInputRef.current += fullText;
      return;
    }

    let fedViaSAB = false;
    // 1. 若 Worker 处于 SharedArrayBuffer 挂起等待状态，通过 Atomics 写入并唤醒
    // 内存布局：[0] status, [1] input_length, [2] step_mode, [3] reserved -> 数据缓冲区起始偏移为 16
    if (sharedInt32Ref.current && sharedUint8Ref.current) {
      if (Atomics.load(sharedInt32Ref.current, 0) === 1) {
        const encoded = new TextEncoder().encode(fullText);
        sharedUint8Ref.current.set(encoded, 16);
        Atomics.store(sharedInt32Ref.current, 1, encoded.length);
        Atomics.store(sharedInt32Ref.current, 0, 0); // 0 = IDLE / RESUMED
        Atomics.notify(sharedInt32Ref.current, 0, 1);
        fedViaSAB = true;
      }
    }

    // 2. 仅在未通过 SAB 直接唤醒注入时，通过 postMessage 传递输入，防止重复消费
    if (!fedViaSAB && workerRef.current) {
      workerRef.current.postMessage({ type: 'INPUT', text: fullText });
    }
  }, []);

  const setMaxDepth = useCallback((depth: number) => {
    setMaxDepthState(depth);
    workerRef.current?.postMessage({ type: 'SET_MAX_DEPTH', depth });
  }, []);

  const stepLine = useCallback(() => {
    if (isWaitingForInputRef.current || (sharedInt32Ref.current && Atomics.load(sharedInt32Ref.current, 0) === 1)) {
      return;
    }

    if (!isRunningRef.current) {
      pendingStepRef.current = true;
      isRunningRef.current = true;
      setIsRunning(true);
      setIsPaused(true);
      workerRef.current?.postMessage({
        type: 'COMPILE',
        source: codeRef.current,
        maxDepth: maxDepthRef.current,
        mode: modeRef.current,
        interactive: interactiveRef.current,
      });
    } else {
      workerRef.current?.postMessage({ type: 'STEP_LINE' });
    }
  }, []);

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
    feedMouseMove,
    feedMouseDown,
    feedMouseUp,
    feedKeyDown,
    feedKeyUp,
  };
}

export const useSuanxinCPPEngine = useWebCPPEngine;
