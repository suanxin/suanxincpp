import React, { useCallback, useEffect, useMemo, useRef, useState, memo } from 'react';
import { createPortal } from 'react-dom';
import {
  Zap,
  Square,
  StepForward,
  Footprints,
  RotateCcw,
  Terminal as TerminalIcon,
  Palette,
  Columns,
  Rows,
  CheckCircle2,
  AlertCircle,
  Keyboard,
  Cloud,
  Variable,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { useSuanxinCPPEngine, SUANXINCPP_WASM_URL, acquireRunSlot, releaseRunSlot } from '@suanxin/cpp-core';
import { CodeEditor } from './CodeEditor';
import { Terminal } from './Terminal';
import { DebuggerPanel } from './DebuggerPanel';
import './style.css';

export interface CloudRunResult {
  status: string;
  output: string;
  error: string;
  time_used?: number;
  exit_code: number;
}

export interface LabCloudFallback {
  /** 运行前静态能力判定；返回 false 时直接走云端，不再尝试本地运行 */
  canRunLocal?: (code: string) => boolean;
  /** 本地报错后判断是否自动降级云端 GCC 兜底 */
  shouldFallbackOnError?: (err: string) => boolean;
  /** 执行云端编译运行 */
  runCloud: (code: string, input: string) => Promise<CloudRunResult>;
}

export interface SuanxinCPPLabStageProps {
  initialCode: string;
  defaultInput?: string;
  canvasWidth?: number;
  canvasHeight?: number;
  blockKey: string;
  autoRun?: boolean;
  renderCanvas?: (drawCommands: any[], width: number, height: number) => React.ReactNode;
  onFinished?: (exitCode: number) => void;
  onError?: (err: string) => void;
  onActivity?: (data: { src: 'suanxincpp'; mode: 'lab'; blockKey: string; status: 'run' | 'pass' | 'fail' }) => void;
  cloudFallback?: LabCloudFallback;
  theme?: 'light' | 'dark';
}

const DEFAULT_CANVAS_W = 600;
const DEFAULT_CANVAS_H = 380;
const GRAPHICS_KEYWORDS_RE =
  /\b(turtle|forward|backward|turn_left|turn_right|pen_up|pen_down|set_pen_color|draw_|CreateCanvas|suanxincpp_canvas|turtle_show|turtle_hide|rgb_color)\b/i;

/** 按钮行内安全样式，免疫全局 button 样式污染 */
const btnStyle = (
  bg: string,
  color: string,
  border = 'transparent'
): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  padding: '4px 9px',
  fontSize: '11px',
  fontWeight: 600,
  borderRadius: '6px',
  backgroundColor: bg,
  color: color,
  border: `1px solid ${border}`,
  cursor: 'pointer',
  lineHeight: 1.4,
  userSelect: 'none',
  transition: 'all 0.15s ease',
  boxSizing: 'border-box',
});

function notifyLearningActivity() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('orca:activity'));
  }
}

export const SuanxinCPPLabStage: React.FC<SuanxinCPPLabStageProps> = memo(({
  initialCode,
  defaultInput = '',
  canvasWidth = DEFAULT_CANVAS_W,
  canvasHeight = DEFAULT_CANVAS_H,
  blockKey,
  autoRun = false,
  renderCanvas,
  onFinished,
  onError,
  onActivity,
  cloudFallback,
  theme: controlledTheme,
}) => {
  const [editorCode, setEditorCode] = useState(initialCode);
  const [activeTab, setActiveTab] = useState<'terminal' | 'canvas'>('terminal');
  const [layoutMode, setLayoutMode] = useState<'split' | 'vertical'>(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 960) {
      return 'split';
    }
    return 'vertical';
  });
  const [ranOnce, setRanOnce] = useState(false);
  const [isTracing, setIsTracing] = useState(false);
  const [executionMode, setExecutionMode] = useState<'idle' | 'run' | 'step' | 'trace'>('idle');
  const [lastActiveLine, setLastActiveLine] = useState(0);
  const [runSource, setRunSource] = useState<'local' | 'cloud'>('local');
  const [cloudRunning, setCloudRunning] = useState(false);
  const [cloudOutput, setCloudOutput] = useState('');
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [cloudInput, setCloudInput] = useState(defaultInput);
  const [cloudRequiredForCode, setCloudRequiredForCode] = useState<string | null>(null);
  const [showVarWatch, setShowVarWatch] = useState(false);
  const [watchSessionId, setWatchSessionId] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const [inkStageEl, setInkStageEl] = useState<HTMLElement | null>(null);
  const [paneTop, setPaneTop] = useState(0);
  const isPaneFullscreen = Boolean(isFullscreen && inkStageEl);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      setIsFullscreen(false);
      return;
    }
    const stage = (anchorRef.current?.closest('.sx-ink-web-stage') as HTMLElement | null) ?? null;
    const pane = (stage?.closest('.sx-ink-web-pane') as HTMLElement | null) ?? null;
    setInkStageEl(stage);
    setPaneTop(pane ? pane.scrollTop : 0);
    setIsFullscreen(true);
  }, [isFullscreen]);

  // 全屏模式：非批注窗格全屏时锁定底层页面滚动，并支持按 Esc 键一键退出
  useEffect(() => {
    if (!isFullscreen || typeof window === 'undefined') return;
    let prevOverflow: string | null = null;
    if (!isPaneFullscreen) {
      prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      if (prevOverflow !== null) {
        document.body.style.overflow = prevOverflow;
      }
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen, isPaneFullscreen]);

  // 批注分屏内全屏：锁住左侧窗格滚动，通知 SDK 进入独立临时批注（退出时清空并还原讲义批注）
  useEffect(() => {
    if (!isFullscreen || !inkStageEl) return;
    const pane = inkStageEl.closest('.sx-ink-web-pane') as HTMLElement | null;
    setPaneTop(pane ? pane.scrollTop : 0);
    inkStageEl.dispatchEvent(new CustomEvent('suanxin-ink:pane-fullscreen-enter'));
    const syncPaneTop = () => {
      if (pane) setPaneTop(pane.scrollTop);
    };
    window.addEventListener('resize', syncPaneTop);
    return () => {
      window.removeEventListener('resize', syncPaneTop);
      inkStageEl.dispatchEvent(new CustomEvent('suanxin-ink:pane-fullscreen-exit'));
    };
  }, [isFullscreen, inkStageEl]);

  // 全屏期间批注外壳挂载/卸载时自动切换 Portal 容器，避免挂在已脱离文档的节点上
  useEffect(() => {
    if (!isFullscreen || typeof window === 'undefined') return;
    const onInkDestroy = () => setInkStageEl(null);
    const onInkMount = () => {
      const stage = (anchorRef.current?.closest('.sx-ink-web-stage') as HTMLElement | null) ?? null;
      const pane = (stage?.closest('.sx-ink-web-pane') as HTMLElement | null) ?? null;
      setInkStageEl(stage);
      setPaneTop(pane ? pane.scrollTop : 0);
    };
    window.addEventListener('suanxin-ink:destroy', onInkDestroy);
    window.addEventListener('suanxin-ink:mount', onInkMount);
    return () => {
      window.removeEventListener('suanxin-ink:destroy', onInkDestroy);
      window.removeEventListener('suanxin-ink:mount', onInkMount);
    };
  }, [isFullscreen]);

  // 主题模式：默认明亮 (light)
  const [internalTheme, setInternalTheme] = useState<'light' | 'dark'>(() => {
    if (controlledTheme) return controlledTheme;
    try {
      const saved = localStorage.getItem('suanxincpp-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light'; // 默认明亮配色
  });

  const theme = controlledTheme || internalTheme;
  const isLight = theme === 'light';

  const handleToggleTheme = useCallback(() => {
    const next = isLight ? 'dark' : 'light';
    setInternalTheme(next);
    try {
      localStorage.setItem('suanxincpp-theme', next);
    } catch {
      // ignore
    }
  }, [isLight]);

  const slotHeldRef = useRef(false);
  const traceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cloudRunSeqRef = useRef(0);
  const executionModeRef = useRef(executionMode);
  executionModeRef.current = executionMode;
  const updateExecutionMode = useCallback((mode: 'idle' | 'run' | 'step' | 'trace') => {
    executionModeRef.current = mode;
    setExecutionMode(mode);
  }, []);
  const editorCodeRef = useRef(editorCode);
  editorCodeRef.current = editorCode;
  const cloudInputRef = useRef(cloudInput);
  cloudInputRef.current = cloudInput;
  const cloudFallbackRef = useRef(cloudFallback);
  cloudFallbackRef.current = cloudFallback;
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onActivityRef = useRef(onActivity);
  onActivityRef.current = onActivity;
  const hasGraphicsRef = useRef(false);

  const stopTracing = useCallback(() => {
    if (traceTimerRef.current) {
      clearInterval(traceTimerRef.current);
      traceTimerRef.current = null;
    }
    setIsTracing(false);
  }, []);

  const executeCloudRun = useCallback(async (codeToRun: string, inputToUse: string, notice?: string) => {
    const fallback = cloudFallbackRef.current;
    if (!fallback) return;

    const seq = ++cloudRunSeqRef.current;
    awaitingAutoRunStartRef.current = false;
    stopTracing();
    if (engineRef.current.isRunning || engineRef.current.isPaused) {
      engineRef.current.stop();
    }
    if (slotHeldRef.current) {
      releaseRunSlot(blockKey);
      slotHeldRef.current = false;
    }

    setRunSource('cloud');
    setCloudRunning(true);
    setCloudError(null);
    setCloudNotice(notice ?? null);
    setCloudOutput('☁️ 正在云端编译并运行...\n');
    setRanOnce(false);
    setLastActiveLine(0);
    updateExecutionMode('run');
    onActivityRef.current?.({ src: 'suanxincpp', mode: 'lab', blockKey, status: 'run' });

    try {
      const res = await fallback.runCloud(codeToRun, inputToUse);
      if (cloudRunSeqRef.current !== seq) return;

      setCloudRunning(false);
      updateExecutionMode('idle');
      setRanOnce(true);

      if (res.status === 'success') {
        setCloudError(null);
        setCloudOutput(res.output || '运行完成，无标准输出');
        onFinishedRef.current?.(res.exit_code ?? 0);
      } else {
        const errMsg = res.error || (res.status === 'timeout' ? '云端运行超时' : '云端运行出错');
        setCloudError(errMsg);
        setCloudOutput(res.output ? `${res.output}\n${errMsg}` : errMsg);
        onErrorRef.current?.(errMsg);
      }
    } catch (err) {
      if (cloudRunSeqRef.current !== seq) return;
      const errMsg = err instanceof Error ? err.message : String(err);
      setCloudRunning(false);
      updateExecutionMode('idle');
      setRanOnce(true);
      setCloudError(errMsg);
      setCloudOutput(`云端运行失败: ${errMsg}`);
      onErrorRef.current?.(errMsg);
    }
  }, [blockKey, stopTracing, updateExecutionMode]);

  const initialHasGraphics = GRAPHICS_KEYWORDS_RE.test(initialCode);
  const initialCanRunLocal =
    initialHasGraphics || !cloudFallback?.canRunLocal || cloudFallback.canRunLocal(initialCode);
  const awaitingAutoRunStartRef = useRef(autoRun && initialCanRunLocal);

  const engine = useSuanxinCPPEngine({
    initialCode,
    defaultInput,
    autoRun: autoRun && initialCanRunLocal,
    wasmUrl: SUANXINCPP_WASM_URL,
    onOutput: () => {},
    onFinished: (exitCode) => {
      awaitingAutoRunStartRef.current = false;
      setRanOnce(true);
      updateExecutionMode('idle');
      stopTracing();
      if (slotHeldRef.current) {
        releaseRunSlot(blockKey);
        slotHeldRef.current = false;
      }
      onFinishedRef.current?.(exitCode);
    },
    onError: (err) => {
      awaitingAutoRunStartRef.current = false;
      const currentMode = executionModeRef.current;
      if (
        (currentMode === 'run' || currentMode === 'step' || currentMode === 'trace') &&
        !hasGraphicsRef.current &&
        cloudFallbackRef.current?.shouldFallbackOnError?.(err)
      ) {
        stopTracing();
        if (slotHeldRef.current) {
          releaseRunSlot(blockKey);
          slotHeldRef.current = false;
        }
        const failedCode = editorCodeRef.current;
        setCloudRequiredForCode(failedCode);
        engineRef.current.clearOutput();
        const notice =
          currentMode === 'step' || currentMode === 'trace'
            ? '当前写法暂不支持本地单步/慢速跟随，已自动切换云端 GCC 运行'
            : '端侧引擎暂不支持当前写法，已自动切换云端 GCC 运行';
        void executeCloudRun(failedCode, cloudInputRef.current, notice);
        return;
      }
      setRanOnce(true);
      updateExecutionMode('idle');
      stopTracing();
      if (slotHeldRef.current) {
        releaseRunSlot(blockKey);
        slotHeldRef.current = false;
      }
      onErrorRef.current?.(err);
    },
  });

  const engineRef = useRef(engine);
  useEffect(() => {
    engineRef.current = engine;
  });

  // 跟踪并记录当前执行行
  useEffect(() => {
    if (engine.currentLine > 0) {
      setLastActiveLine(engine.currentLine);
    }
  }, [engine.currentLine]);

  // 初次装载且 autoRun 时占用槽位（或直接转云端），卸载时确保释放并取消在途请求
  useEffect(() => {
    if (autoRun) {
      if (initialCanRunLocal) {
        awaitingAutoRunStartRef.current = true;
        updateExecutionMode('run');
        acquireRunSlot(blockKey, () => {
          if (engineRef.current.isRunning) engineRef.current.pause();
        });
        slotHeldRef.current = true;
        onActivityRef.current?.({ src: 'suanxincpp', mode: 'lab', blockKey, status: 'run' });
      } else if (cloudFallbackRef.current) {
        awaitingAutoRunStartRef.current = false;
        void executeCloudRun(initialCode, defaultInput, '检测到高阶语法，已自动使用云端 GCC 运行');
      }
    }

    return () => {
      cloudRunSeqRef.current += 1;
      stopTracing();
      if (slotHeldRef.current) {
        releaseRunSlot(blockKey);
        slotHeldRef.current = false;
      }
    };
  }, [autoRun, blockKey, initialCanRunLocal, initialCode, defaultInput, executeCloudRun, stopTracing, updateExecutionMode]);

  // 同步外部 props 变化（例如同 blockKey 切换代码/输入）
  const prevInitialCodeRef = useRef(initialCode);
  useEffect(() => {
    if (prevInitialCodeRef.current !== initialCode) {
      prevInitialCodeRef.current = initialCode;
      setCloudRequiredForCode(null);
      setEditorCode(initialCode);
      engineRef.current.setCode(initialCode);
    }
  }, [initialCode]);

  const prevDefaultInputRef = useRef(defaultInput);
  useEffect(() => {
    if (prevDefaultInputRef.current !== defaultInput) {
      prevDefaultInputRef.current = defaultInput;
      setCloudInput(defaultInput);
    }
  }, [defaultInput]);

  // ── 严格检测是否为图形程序 ──
  const hasGraphicsKeywords = useMemo(() => {
    return GRAPHICS_KEYWORDS_RE.test(editorCode);
  }, [editorCode]);

  const hasRealDrawCommands = useMemo(() => {
    if (!engine.drawCommands || engine.drawCommands.length === 0) return false;
    return engine.drawCommands.some((cmd) => {
      if (!cmd) return false;
      if (typeof cmd === 'string') return cmd !== 'Clear' && cmd !== 'ClearAll' && cmd !== 'NoFill' && cmd !== 'NoStroke';
      if (typeof cmd === 'object') {
        const keys = Object.keys(cmd);
        if (keys.length === 1 && (keys[0] === 'Clear' || keys[0] === 'ClearAll')) return false;
        return true;
      }
      return false;
    });
  }, [engine.drawCommands]);

  const hasGraphics = hasGraphicsKeywords || hasRealDrawCommands;
  hasGraphicsRef.current = hasGraphics;
  const canRunCurrentCodeLocal = useMemo(() => {
    if (hasGraphics) return true;
    if (cloudRequiredForCode !== null && cloudRequiredForCode === editorCode) return false;
    if (!cloudFallback?.canRunLocal) return true;
    return cloudFallback.canRunLocal(editorCode);
  }, [hasGraphics, cloudRequiredForCode, cloudFallback, editorCode]);

  const autoSwitchedCanvasRef = useRef(false);
  useEffect(() => {
    if (hasGraphics && hasRealDrawCommands && !autoSwitchedCanvasRef.current) {
      autoSwitchedCanvasRef.current = true;
      setActiveTab('canvas');
    }
  }, [hasGraphics, hasRealDrawCommands]);

  // ── 执行动作 ──

  // 1. 快速全速运行
  const handleRun = useCallback(() => {
    stopTracing();
    setShowVarWatch(false);
    notifyLearningActivity();
    if (cloudFallback && !canRunCurrentCodeLocal) {
      const notice =
        cloudRequiredForCode === editorCode
          ? '端侧引擎暂不支持当前写法，已使用云端 GCC 运行'
          : '检测到高阶语法，已自动使用云端 GCC 运行';
      void executeCloudRun(editorCode, cloudInputRef.current, notice);
      return;
    }
    cloudRunSeqRef.current += 1;
    setRunSource('local');
    setCloudRunning(false);
    setCloudError(null);
    setCloudNotice(null);
    updateExecutionMode('run');
    acquireRunSlot(blockKey, () => {
      if (engineRef.current.isRunning) engineRef.current.pause();
    });
    slotHeldRef.current = true;
    setRanOnce(false);
    setLastActiveLine(0);
    setWatchSessionId((s) => s + 1);
    engineRef.current.clearOutput();
    engineRef.current.run(editorCode);
    onActivity?.({ src: 'suanxincpp', mode: 'lab', blockKey, status: 'run' });
  }, [blockKey, editorCode, stopTracing, onActivity, cloudFallback, cloudRequiredForCode, canRunCurrentCodeLocal, executeCloudRun, updateExecutionMode]);

  // 2. 单步跟随（执行单条语句）
  const handleStep = useCallback(() => {
    if (!canRunCurrentCodeLocal || engineRef.current.isWaitingForInput) {
      return;
    }
    cloudRunSeqRef.current += 1;
    setRunSource('local');
    setCloudRunning(false);
    setCloudError(null);
    setCloudNotice(null);
    stopTracing();
    updateExecutionMode('step');
    notifyLearningActivity();
    acquireRunSlot(blockKey, () => {
      if (engineRef.current.isRunning) engineRef.current.pause();
    });
    slotHeldRef.current = true;

    if (!engineRef.current.isRunning && !engineRef.current.isPaused) {
      engineRef.current.clearOutput();
      setRanOnce(false);
      setLastActiveLine(0);
      setWatchSessionId((s) => s + 1);
      setShowVarWatch(true);
    }

    engineRef.current.step(editorCode);
    onActivity?.({ src: 'suanxincpp', mode: 'lab', blockKey, status: 'run' });
  }, [blockKey, editorCode, stopTracing, onActivity, canRunCurrentCodeLocal, updateExecutionMode]);

  // 3. 慢速动画跟随
  const handleStartTrace = useCallback(() => {
    if (!canRunCurrentCodeLocal) {
      return;
    }
    const startSeq = ++cloudRunSeqRef.current;
    setRunSource('local');
    setCloudRunning(false);
    setCloudError(null);
    setCloudNotice(null);
    stopTracing();
    updateExecutionMode('trace');
    notifyLearningActivity();
    acquireRunSlot(blockKey, () => {
      if (engineRef.current.isRunning) engineRef.current.pause();
    });
    slotHeldRef.current = true;
    setIsTracing(true);
    onActivity?.({ src: 'suanxincpp', mode: 'lab', blockKey, status: 'run' });

    if (!engineRef.current.isRunning && !engineRef.current.isPaused) {
      engineRef.current.clearOutput();
      setRanOnce(false);
      setLastActiveLine(0);
      setWatchSessionId((s) => s + 1);
      setShowVarWatch(true);
    }

    engineRef.current.step(editorCode);

    if (cloudRunSeqRef.current === startSeq) {
      traceTimerRef.current = setInterval(() => {
        if (!engineRef.current.isRunning || !engineRef.current.isPaused || engineRef.current.isWaitingForInput) {
          return;
        }
        engineRef.current.step();
      }, 400);
    }
  }, [blockKey, editorCode, stopTracing, onActivity, canRunCurrentCodeLocal, updateExecutionMode]);

  // 4. 停止运行
  const handleStop = useCallback(() => {
    cloudRunSeqRef.current += 1;
    awaitingAutoRunStartRef.current = false;
    if (cloudRunning) {
      setCloudRunning(false);
      setCloudOutput((prev) => (prev ? `${prev}\n已停止云端运行` : '已停止云端运行'));
    }
    stopTracing();
    updateExecutionMode('idle');
    engineRef.current.stop();
    if (slotHeldRef.current) {
      releaseRunSlot(blockKey);
      slotHeldRef.current = false;
    }
  }, [blockKey, cloudRunning, stopTracing, updateExecutionMode]);

  // 5. 恢复初始代码
  const isCodeModified = editorCode !== initialCode;
  const handleResetCode = useCallback(() => {
    cloudRunSeqRef.current += 1;
    awaitingAutoRunStartRef.current = false;
    stopTracing();
    updateExecutionMode('idle');
    setRunSource('local');
    setCloudRunning(false);
    setCloudOutput('');
    setCloudError(null);
    setCloudNotice(null);
    setCloudRequiredForCode(null);
    setCloudInput(defaultInput);
    setEditorCode(initialCode);
    engineRef.current.reset();
    engineRef.current.setCode(initialCode);
    setShowVarWatch(false);
    setWatchSessionId((s) => s + 1);
    setRanOnce(false);
    setLastActiveLine(0);
  }, [initialCode, defaultInput, stopTracing, updateExecutionMode]);

  // 引擎完全空闲时重置 executionMode
  useEffect(() => {
    if (engine.isRunning || engine.isPaused || engine.isWaitingForInput || ranOnce || cloudRunning) {
      awaitingAutoRunStartRef.current = false;
    }
    if (
      !awaitingAutoRunStartRef.current &&
      !cloudRunning &&
      !engine.isRunning &&
      !engine.isPaused &&
      !engine.isWaitingForInput &&
      !isTracing
    ) {
      updateExecutionMode('idle');
    }
  }, [cloudRunning, engine.isRunning, engine.isPaused, engine.isWaitingForInput, isTracing, ranOnce, updateExecutionMode]);

  // 单步调试快捷键：按 F10 快速执行下一步（不干扰控制台 cin 输入与代码编辑）
  useEffect(() => {
    if (executionMode !== 'step' || !canRunCurrentCodeLocal || typeof window === 'undefined') return;
    const handleStepShortcut = (e: KeyboardEvent) => {
      if (e.key === 'F10') {
        e.preventDefault();
        handleStep();
      }
    };
    window.addEventListener('keydown', handleStepShortcut);
    return () => {
      window.removeEventListener('keydown', handleStepShortcut);
    };
  }, [executionMode, canRunCurrentCodeLocal, handleStep]);

  const isSplit = layoutMode === 'split';
  // 运行与调试活跃状态判定
  const isDebugActive = executionMode === 'step' && (engine.isPaused || engine.currentLine > 0);
  const isRunningActive = cloudRunning || executionMode === 'run' || (engine.isRunning && !engine.isPaused) || isTracing;
  const isExecutionActive = cloudRunning || executionMode !== 'idle' || isRunningActive || isDebugActive || engine.isWaitingForInput;
  const isVarWatchVisible = showVarWatch && runSource === 'local' && canRunCurrentCodeLocal;
  const isFinishedLocal = !cloudRunning && !engine.isRunning && !engine.isPaused && ranOnce && runSource === 'local';
  const canStepNext = executionMode === 'step' && canRunCurrentCodeLocal && !engine.isWaitingForInput;

  const actionButtonsNode = (
    <div className="flex items-center gap-1.5 shrink-0">
      {isExecutionActive ? (
        <>
          {/* 单步调试进行中：显示 单步(下一步) 按钮。快速运行、慢速跟随或其它运行态绝不显示 */}
          {executionMode === 'step' && (
            <button
              type="button"
              onClick={handleStep}
              disabled={engine.isWaitingForInput}
              style={
                engine.isWaitingForInput
                  ? { ...btnStyle(isLight ? '#e2e8f0' : '#1e293b', '#94a3b8'), cursor: 'not-allowed', opacity: 0.65 }
                  : btnStyle(
                      isLight ? '#0284c7' : '#0369a1',
                      '#ffffff',
                      isLight ? '#0284c7' : '#0284c7'
                    )
              }
              title={engine.isWaitingForInput ? '请先在右侧控制台输入数据并按 Enter' : '执行下一条语句 (F10)'}
            >
              <StepForward size={12} />
              <span>下一步</span>
            </button>
          )}

          {/* 运行态下始终保留 停止 按钮 */}
          <button
            type="button"
            onClick={handleStop}
            style={btnStyle(
              isLight ? '#fee2e2' : '#4c0519',
              '#dc2626',
              isLight ? '#fca5a5' : '#9f1239'
            )}
            title="终止当前程序执行并退出调试"
          >
            <Square size={12} className="fill-current" />
            <span>停止</span>
          </button>
        </>
      ) : (
        <>
          {/* 常规态：完整展示所有操作按钮 */}
          <button
            type="button"
            onClick={handleRun}
            style={btnStyle(isLight ? '#007a62' : '#059669', '#ffffff')}
            title={canRunCurrentCodeLocal ? '极速运行代码并直接输出结果' : '使用云端 GCC 运行代码'}
          >
            {canRunCurrentCodeLocal ? <Zap size={13} className="fill-current" /> : <Cloud size={13} />}
            <span>{canRunCurrentCodeLocal ? '快速运行' : '云端运行'}</span>
          </button>
          <button
            type="button"
            onClick={handleStep}
            disabled={!canRunCurrentCodeLocal}
            style={
              canRunCurrentCodeLocal
                ? isLight
                  ? btnStyle('#ffffff', '#0284c7', '#cbd5e1')
                  : btnStyle('#1e293b', '#38bdf8', '#334155')
                : isLight
                  ? { ...btnStyle('#f8fafc', '#94a3b8', '#e2e8f0'), cursor: 'not-allowed', opacity: 0.55 }
                  : { ...btnStyle('#1e293b', '#64748b', '#334155'), cursor: 'not-allowed', opacity: 0.55 }
            }
            title={
              canRunCurrentCodeLocal
                ? '单步逐行执行，观察当前代码行高亮与变量变化'
                : '当前代码将通过云端 GCC 运行，暂不支持本地单步/慢速跟随'
            }
          >
            <StepForward size={12} />
            <span>单步</span>
          </button>
          <button
            type="button"
            onClick={handleStartTrace}
            disabled={!canRunCurrentCodeLocal}
            style={
              canRunCurrentCodeLocal
                ? isLight
                  ? btnStyle('#ffffff', '#7c3aed', '#cbd5e1')
                  : btnStyle('#1e293b', '#c084fc', '#334155')
                : isLight
                  ? { ...btnStyle('#f8fafc', '#94a3b8', '#e2e8f0'), cursor: 'not-allowed', opacity: 0.55 }
                  : { ...btnStyle('#1e293b', '#64748b', '#334155'), cursor: 'not-allowed', opacity: 0.55 }
            }
            title={
              canRunCurrentCodeLocal
                ? '以慢速动画自动逐行步进执行，实时跟随高亮行与变量变化'
                : '当前代码将通过云端 GCC 运行，暂不支持本地单步/慢速跟随'
            }
          >
            <Footprints size={12} />
            <span>慢速跟随</span>
          </button>
          <button
            type="button"
            onClick={handleResetCode}
            disabled={!isCodeModified}
            style={
              isCodeModified
                ? isLight
                  ? btnStyle('#ffffff', '#0284c7', '#cbd5e1')
                  : btnStyle('#1e293b', '#38bdf8', '#0284c7')
                : isLight
                  ? { ...btnStyle('#f8fafc', '#94a3b8', '#e2e8f0'), cursor: 'not-allowed', opacity: 0.6 }
                  : { ...btnStyle('#1e293b', '#64748b', '#334155'), cursor: 'not-allowed', opacity: 0.6 }
            }
            title={isCodeModified ? '恢复为讲义初始代码' : '当前代码已是初始代码'}
          >
            <RotateCcw size={12} />
            <span className="hidden sm:inline">恢复初始代码</span>
          </button>
        </>
      )}
    </div>
  );

  const stageContent = (
    <div
      ref={!isFullscreen ? anchorRef : undefined}
      className={`suanxincpp-lab-stage flex flex-col w-full select-none transition-colors duration-200 ${
        isLight ? 'bg-white text-slate-800' : 'bg-[#0d1117] text-slate-200'
      }`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: isFullscreen ? (isPaneFullscreen ? '100%' : '100vw') : '100%',
        height: isFullscreen ? '100vh' : undefined,
        position: isFullscreen ? (isPaneFullscreen ? 'absolute' : 'fixed') : undefined,
        inset: isFullscreen && !isPaneFullscreen ? 0 : undefined,
        top: isPaneFullscreen ? paneTop : undefined,
        left: isPaneFullscreen ? 0 : undefined,
        right: isPaneFullscreen ? 0 : undefined,
        zIndex: isFullscreen ? (isPaneFullscreen ? 5 : 100000) : undefined,
        backgroundColor: isLight ? '#ffffff' : '#0d1117',
        color: isLight ? '#1e293b' : '#e2e8f0',
        boxSizing: 'border-box',
      }}
    >
      {/* 操作栏：全屏与非全屏完全统一 —— 运行/单步态三列居中贴近中线，常规态左右排布防挤压 */}
      <div
        className="px-3 py-2 text-xs overflow-x-auto transition-colors duration-200"
        style={
          isExecutionActive
            ? {
                display: 'grid',
                gridTemplateColumns: '1fr auto 1fr',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                backgroundColor: isLight ? '#f1f5f9' : '#0f172a',
                borderColor: isLight ? '#e2e8f0' : '#1e293b',
                borderBottomWidth: '1px',
                borderBottomStyle: 'solid',
                fontSize: '12px',
                boxSizing: 'border-box',
                flexShrink: 0,
              }
            : {
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                padding: '8px 12px',
                backgroundColor: isLight ? '#f1f5f9' : '#0f172a',
                borderColor: isLight ? '#e2e8f0' : '#1e293b',
                borderBottomWidth: '1px',
                borderBottomStyle: 'solid',
                fontSize: '12px',
                boxSizing: 'border-box',
                flexShrink: 0,
              }
        }
      >
        {isExecutionActive ? <div /> : actionButtonsNode}

        {/* 中间：运行/单步态将主操作按钮与状态指示器居中放在中线上方；常规态仅展示运行结果徽标 */}
        <div
          className="flex items-center gap-1.5 min-w-0 shrink-0"
          style={isExecutionActive ? { justifySelf: 'center' } : undefined}
        >
          {isExecutionActive && actionButtonsNode}
          {(isTracing || engine.isPaused) && engine.currentLine > 0 && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border"
              style={{
                backgroundColor: isLight ? 'rgba(245, 158, 11, 0.15)' : 'rgba(245, 158, 11, 0.25)',
                color: isLight ? '#b45309' : '#fcd34d',
                borderColor: isLight ? '#f59e0b' : 'rgba(245, 158, 11, 0.4)',
              }}
            >
              <Footprints size={12} />
              执行跟随：第 {engine.currentLine} 行
            </span>
          )}
          {engine.isWaitingForInput && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border animate-pulse"
              style={{
                backgroundColor: isLight ? 'rgba(245, 158, 11, 0.15)' : 'rgba(245, 158, 11, 0.25)',
                color: isLight ? '#b45309' : '#fcd34d',
                borderColor: isLight ? '#f59e0b' : 'rgba(245, 158, 11, 0.4)',
              }}
            >
              <Keyboard size={12} />
              等待输入 (cin)
            </span>
          )}
          {engine.isRunning && !engine.currentLine && !engine.isWaitingForInput && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border animate-pulse"
              style={{
                backgroundColor: isLight ? 'rgba(0, 122, 98, 0.12)' : 'rgba(16, 185, 129, 0.2)',
                color: isLight ? '#007a62' : '#6ee7b7',
                borderColor: isLight ? '#007a62' : 'rgba(16, 185, 129, 0.3)',
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: isLight ? '#007a62' : '#34d399' }} />
              解释执行中...
            </span>
          )}
          {engine.isPaused && !isTracing && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border"
              style={{
                backgroundColor: isLight ? 'rgba(245, 158, 11, 0.15)' : 'rgba(245, 158, 11, 0.2)',
                color: isLight ? '#b45309' : '#fcd34d',
                borderColor: isLight ? '#f59e0b' : 'rgba(245, 158, 11, 0.3)',
              }}
            >
              已暂停
            </span>
          )}
          {cloudRunning && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border animate-pulse"
              style={{
                backgroundColor: isLight ? 'rgba(2, 132, 199, 0.12)' : 'rgba(56, 189, 248, 0.18)',
                color: isLight ? '#0369a1' : '#7dd3fc',
                borderColor: isLight ? '#0284c7' : 'rgba(56, 189, 248, 0.35)',
              }}
            >
              <Cloud size={12} />
              云端运行中...
            </span>
          )}
          {!cloudRunning && runSource === 'cloud' && cloudNotice && (
            <span
              className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border"
              style={{
                backgroundColor: isLight ? 'rgba(2, 132, 199, 0.1)' : 'rgba(56, 189, 248, 0.15)',
                color: isLight ? '#0369a1' : '#7dd3fc',
                borderColor: isLight ? '#7dd3fc' : 'rgba(56, 189, 248, 0.3)',
              }}
              title={cloudNotice}
            >
              <Cloud size={12} />
              自动云端运行
            </span>
          )}
          {!cloudRunning && !engine.isRunning && !engine.isPaused && ranOnce && (
            (runSource === 'cloud' ? cloudError : (engine.diagnosticError || engine.formattedError)) ? (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border"
                style={{
                  backgroundColor: isLight ? '#fee2e2' : 'rgba(244, 63, 94, 0.2)',
                  color: isLight ? '#b91c1c' : '#fda4af',
                  borderColor: isLight ? '#fca5a5' : 'rgba(244, 63, 94, 0.4)',
                }}
              >
                <AlertCircle size={12} />
                {runSource === 'cloud' ? '云端报错' : '存在报错'}
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border"
                style={{
                  backgroundColor: isLight ? 'rgba(0, 122, 98, 0.1)' : 'rgba(2, 44, 34, 0.6)',
                  color: isLight ? '#007a62' : '#6ee7b7',
                  borderColor: isLight ? '#007a62' : 'rgba(6, 78, 59, 0.6)',
                }}
              >
                <CheckCircle2 size={12} />
                {runSource === 'cloud'
                  ? '云端执行完毕'
                  : `执行完毕${lastActiveLine > 0 ? ` (至第 ${lastActiveLine} 行)` : ''}`}
              </span>
            )
          )}
        </div>

        {/* 右侧：[控制台 / 画布] + [变量监控] + [常规态：调色盘 / 布局切换] + [全屏] */}
        <div
          className="flex items-center gap-1.5 shrink-0"
          style={isExecutionActive ? { justifySelf: 'end' } : undefined}
        >
          {hasGraphics && (
            <div
              className="flex items-center rounded p-0.5 border"
              style={{
                backgroundColor: isLight ? '#ffffff' : '#1e293b',
                borderColor: isLight ? '#cbd5e1' : '#334155',
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTab('terminal')}
                style={
                  activeTab === 'terminal'
                    ? btnStyle(isLight ? '#007a62' : '#334155', isLight ? '#ffffff' : '#6ee7b7', 'transparent')
                    : btnStyle('transparent', isLight ? '#64748b' : '#94a3b8')
                }
                title="查看文字控制台"
              >
                <TerminalIcon size={12} />
                <span>控制台</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('canvas')}
                style={
                  activeTab === 'canvas'
                    ? btnStyle(isLight ? '#007a62' : '#334155', isLight ? '#ffffff' : '#38bdf8', 'transparent')
                    : btnStyle('transparent', isLight ? '#64748b' : '#94a3b8')
                }
                title="查看海龟/图形画布"
              >
                <Palette size={12} />
                <span>画布</span>
              </button>
            </div>
          )}

          {/* 变量监控开关：本地模式下在常规态、单步与慢速跟随中展示，快速运行阶段隐藏 */}
          {canRunCurrentCodeLocal && runSource === 'local' && executionMode !== 'run' && (
            <button
              type="button"
              onClick={() => setShowVarWatch((v) => !v)}
              style={
                showVarWatch
                  ? btnStyle(
                      isLight ? 'rgba(0, 122, 98, 0.12)' : 'rgba(94, 224, 193, 0.16)',
                      isLight ? '#007a62' : '#5ee0c1',
                      isLight ? '#007a62' : 'rgba(94, 224, 193, 0.5)'
                    )
                  : isLight
                    ? btnStyle('#ffffff', '#334155', '#cbd5e1')
                    : btnStyle('#1e293b', '#94a3b8', '#334155')
              }
              title={showVarWatch ? '收起变量监控窗' : '展开变量监控窗（单步或慢速跟随自动显示变量当前值）'}
            >
              <Variable size={12} />
              <span>变量监控</span>
            </button>
          )}

          {/* 常规态下展示调色切换与分栏布局按钮，运行/调试态自动隐藏 */}
          {!isExecutionActive && (
            <>
              {/* 调色主题切换按钮 */}
              <button
                type="button"
                onClick={handleToggleTheme}
                style={
                  isLight
                    ? btnStyle('#ffffff', '#334155', '#cbd5e1')
                    : btnStyle('#1e293b', '#94a3b8', '#334155')
                }
                title={isLight ? '当前为明亮主题，点击切换为暗色主题' : '当前为暗色主题，点击切换为明亮主题'}
              >
                <Palette size={12} />
                <span className="hidden md:inline">{isLight ? '明亮' : '暗色'}</span>
              </button>

              {/* 左右并排 / 上下堆叠 切换 */}
              <button
                type="button"
                onClick={() => setLayoutMode((m) => (m === 'split' ? 'vertical' : 'split'))}
                style={
                  isLight
                    ? btnStyle('#ffffff', '#475569', '#cbd5e1')
                    : btnStyle('#1e293b', '#94a3b8', '#334155')
                }
                title={isSplit ? '切换为上下堆叠布局' : '切换为左右分栏布局'}
              >
                {isSplit ? <Rows size={12} /> : <Columns size={12} />}
                <span className="hidden md:inline">{isSplit ? '上下布局' : '左右分栏'}</span>
              </button>
            </>
          )}
          {/* 全屏 / 退出全屏按钮：所有运行态与常规态均常驻 */}
          <button
            type="button"
            onClick={toggleFullscreen}
            style={
              isFullscreen
                ? btnStyle(
                    isLight ? '#e2e8f0' : '#334155',
                    isLight ? '#0f172a' : '#f8fafc',
                    isLight ? '#cbd5e1' : '#475569'
                  )
                : isLight
                  ? btnStyle('#ffffff', '#475569', '#cbd5e1')
                  : btnStyle('#1e293b', '#94a3b8', '#334155')
            }
            title={isFullscreen ? '退出全屏 (Esc)' : '全屏放大工作台'}
          >
            {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            <span className="hidden sm:inline">{isFullscreen ? '退出全屏' : '全屏'}</span>
          </button>
        </div>
      </div>

      {/* 主展示区 */}
      <div
        style={{
          display: 'flex',
          flexDirection: isSplit ? 'row' : 'column',
          flex: isFullscreen ? '1 1 0%' : undefined,
          minHeight: isFullscreen ? 0 : undefined,
          overflow: isFullscreen ? 'hidden' : undefined,
          width: '100%',
          padding: isFullscreen ? '10px' : '8px',
          gap: isFullscreen ? '10px' : '8px',
          boxSizing: 'border-box',
          backgroundColor: isLight ? '#f8fafc' : '#0d1117',
        }}
      >
        {/* 代码编辑区 */}
        <div
          className="rounded-lg overflow-hidden border transition-colors duration-200"
          style={{
            flex: isSplit ? '1 1 50%' : isFullscreen ? '1 1 50%' : 'none',
            minWidth: 0,
            minHeight: isFullscreen ? 0 : undefined,
            width: isSplit ? '50%' : '100%',
            height: isFullscreen ? (isSplit ? '100%' : 'auto') : isSplit ? '420px' : '280px',
            boxSizing: 'border-box',
            borderColor: isLight ? '#e2e8f0' : '#334155',
            backgroundColor: isLight ? '#ffffff' : '#141426',
          }}
        >
          <CodeEditor
            code={editorCode}
            theme={theme}
            onThemeChange={setInternalTheme}
            onChange={(val) => {
              setEditorCode(val);
              engine.setCode(val);
              notifyLearningActivity();
            }}
            currentLine={runSource === 'cloud' ? 0 : engine.currentLine}
            diagnosticError={runSource === 'cloud' ? null : engine.diagnosticError}
          />
        </div>

        {/* 输出区 */}
        <div
          className="rounded-lg overflow-hidden border relative transition-colors duration-200"
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: isSplit ? '1 1 50%' : isFullscreen ? '1 1 50%' : 'none',
            minWidth: 0,
            minHeight: isFullscreen ? 0 : undefined,
            width: isSplit ? '50%' : '100%',
            height: isFullscreen
              ? isSplit ? '100%' : 'auto'
              : isSplit ? '420px' : isVarWatchVisible ? '380px' : '220px',
            boxSizing: 'border-box',
            borderColor: isLight ? '#e2e8f0' : '#334155',
            backgroundColor: isLight ? '#ffffff' : '#080c14',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', flex: isVarWatchVisible ? '1 1 52%' : '1 1 100%', minHeight: 0, width: '100%' }}>
            {activeTab === 'canvas' && hasGraphics ? (
              <div
                className="w-full h-full relative overflow-hidden flex items-center justify-center"
                style={{
                  backgroundColor: isLight ? '#ffffff' : '#020617',
                }}
              >
                {renderCanvas ? (
                  renderCanvas(engine.drawCommands, canvasWidth, canvasHeight)
                ) : (
                  <div className="text-center p-6 text-xs select-none" style={{ color: isLight ? '#64748b' : '#94a3b8' }}>
                    <div
                      className="w-10 h-10 mx-auto mb-2 rounded-full flex items-center justify-center"
                      style={{
                        backgroundColor: isLight ? '#f1f5f9' : 'rgba(30, 41, 59, 0.8)',
                        color: isLight ? '#007a62' : '#64748b',
                      }}
                    >
                      <Palette size={18} />
                    </div>
                    <p className="font-medium mb-1" style={{ color: isLight ? '#1e293b' : '#cbd5e1' }}>未配置绘图渲染器</p>
                    <p className="text-[11px]" style={{ color: isLight ? '#94a3b8' : '#64748b' }}>如需查看图形输出，请向组件传入 renderCanvas 插槽</p>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', flex: '1 1 0%', minHeight: 0, width: '100%' }}>
                {runSource === 'cloud' && cloudNotice && (
                  <div
                    className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] border-b shrink-0"
                    style={{
                      backgroundColor: isLight ? 'rgba(2, 132, 199, 0.08)' : 'rgba(56, 189, 248, 0.12)',
                      color: isLight ? '#0369a1' : '#7dd3fc',
                      borderColor: isLight ? '#bae6fd' : 'rgba(56, 189, 248, 0.25)',
                    }}
                  >
                    <Cloud size={12} className="shrink-0" />
                    <span className="truncate" title={cloudNotice}>{cloudNotice}</span>
                  </div>
                )}
                <div style={{ flex: '1 1 0%', minHeight: 0 }}>
                  <Terminal
                    output={runSource === 'cloud' ? cloudOutput : engine.output}
                    theme={theme}
                    isWaitingForInput={runSource === 'cloud' ? false : engine.isWaitingForInput}
                    onSendInput={engine.sendInput}
                    onClear={() => {
                      if (runSource === 'cloud') {
                        setCloudOutput('');
                        setCloudError(null);
                      } else {
                        engine.clearOutput();
                      }
                    }}
                    hideHeader={false}
                    borderless={true}
                  />
                </div>
                {cloudFallback && (runSource === 'cloud' || !canRunCurrentCodeLocal) && (
                  <div
                    className="flex items-center gap-2 px-2.5 py-1.5 border-t shrink-0"
                    style={{
                      backgroundColor: isLight ? '#f8fafc' : '#0f172a',
                      borderColor: isLight ? '#e2e8f0' : '#1e293b',
                    }}
                  >
                    <textarea
                      value={cloudInput}
                      onChange={(e) => setCloudInput(e.target.value)}
                      rows={1}
                      placeholder="云端标准输入 (cin 测试数据，支持多行粘贴)..."
                      className="flex-1 rounded px-2 py-1 text-xs font-mono outline-none resize-none"
                      style={{
                        backgroundColor: isLight ? '#ffffff' : '#020617',
                        color: isLight ? '#0f172a' : '#e2e8f0',
                        border: `1px solid ${isLight ? '#cbd5e1' : '#334155'}`,
                        minHeight: '28px',
                        maxHeight: '64px',
                      }}
                    />
                    <button
                      type="button"
                      disabled={cloudRunning}
                      onClick={() =>
                        void executeCloudRun(
                          editorCode,
                          cloudInput,
                          cloudNotice ?? undefined
                        )
                      }
                      style={
                        cloudRunning
                          ? { ...btnStyle(isLight ? '#e2e8f0' : '#1e293b', '#94a3b8'), cursor: 'not-allowed', opacity: 0.7 }
                          : btnStyle(isLight ? '#0284c7' : '#0369a1', '#ffffff')
                      }
                      title="使用上方输入数据重新运行云端 GCC"
                    >
                      <Cloud size={12} />
                      <span>带输入运行</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 上下同屏：下方变量监控面板（单步 / 慢速跟随默认自动展开） */}
          {isVarWatchVisible && (
            <div
              style={{
                flex: '1 1 48%',
                minHeight: 0,
                width: '100%',
                borderTop: `1px solid ${isLight ? '#e2e8f0' : '#334155'}`,
                boxSizing: 'border-box',
              }}
            >
              <DebuggerPanel
                variant="compact"
                theme={theme}
                callStack={engine.callStack}
                maxRecursionDepth={engine.maxDepth}
                currentLine={engine.currentLine}
                isPaused={engine.isPaused}
                isFinished={isFinishedLocal}
                runSessionId={watchSessionId}
                onClose={() => setShowVarWatch(false)}
                canStepNext={canStepNext}
                onStepNext={handleStep}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (isFullscreen && typeof document !== 'undefined') {
    return (
      <>
        <div
          ref={anchorRef}
          style={{
            width: '100%',
            height: isSplit ? '468px' : '540px',
            backgroundColor: isLight ? '#f8fafc' : '#0d1117',
            color: isLight ? '#64748b' : '#94a3b8',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '12px',
          }}
        >
          正在全屏调试中… 按 Esc 或点击右上角「退出全屏」返回讲义
        </div>
        {createPortal(stageContent, inkStageEl || document.body)}
      </>
    );
  }

  return stageContent;
});

SuanxinCPPLabStage.displayName = 'SuanxinCPPLabStage';

export default SuanxinCPPLabStage;
