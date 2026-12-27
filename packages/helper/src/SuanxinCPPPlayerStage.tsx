import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useInView } from 'react-intersection-observer';
import { Square, RotateCcw, Repeat, AlertTriangle, Film, Clapperboard } from 'lucide-react';
import { useSuanxinCPPEngine, SUANXINCPP_WASM_URL, acquireRunSlot, releaseRunSlot } from '@suanxin/cpp-core';

/**
 * suanxinCPP 播放舞台：演示块（demo）与动画直引块（anim）的共享执行载体
 *
 * - 块内自持引擎（useWebCPPEngine），获得 pause / stop / run 控制权，
 *   可参与全局单运行槽位互斥：新块抢占时本块自动暂停；
 * - 滚动进入视口自动播放一次；anim 支持循环播放直至离开视口；
 * - 纯控制台程序（无画布命令）自动切换为终端输出面板。
 * - Anim 模式完全基于纯代码 / loadCode 驱动，不依赖本地写死的静态列表。
 */

export interface SuanxinCPPPlayerSlotProps {
  engine: ReturnType<typeof useSuanxinCPPEngine>;
  width: number;
  height: number;
  mode: 'demo' | 'anim';
  title?: string;
  drawCommands: any[];
  output: string;
}

export interface SuanxinCPPPlayerStageProps {
  mode: 'demo' | 'anim';
  /** demo 模式的代码；anim 模式如直接传 code 亦可直接运行 */
  code?: string;
  /** anim 模式的外部异步代码加载函数 */
  loadCode?: () => Promise<string>;
  /** 动画标识，仅用于标题展示 */
  animSrc?: string;
  title?: string;
  canvasWidth?: number;
  canvasHeight?: number;
  blockKey: string;
  renderPlayer?: (props: SuanxinCPPPlayerSlotProps) => React.ReactNode;
  renderCanvas?: (drawCommands: any[], width: number, height: number) => React.ReactNode;
  onActivity?: (data: { src: 'suanxincpp'; mode: 'demo' | 'anim'; blockKey: string; status: 'run' | 'pass' | 'fail' }) => void;
}

const DEFAULT_W = 640;
const DEFAULT_H = 400;

export const SuanxinCPPPlayerStage: React.FC<SuanxinCPPPlayerStageProps> = ({
  mode,
  code = '',
  loadCode,
  animSrc,
  title,
  canvasWidth,
  canvasHeight,
  blockKey,
  renderPlayer,
  renderCanvas,
  onActivity,
}) => {
  const isAnim = mode === 'anim';
  const [animCode, setAnimCode] = useState<string | null>(isAnim ? (code || null) : code);
  const [animError, setAnimError] = useState<string | null>(null);
  const [loop, setLoop] = useState(isAnim);
  const [ranOnce, setRanOnce] = useState(false);
  const [hasCanvas, setHasCanvas] = useState(false);
  const slotHeldRef = useRef(false);
  const loopRef = useRef(loop);
  const inViewRef = useRef(false);
  const animCodeRef = useRef(animCode);

  useEffect(() => {
    loopRef.current = loop;
  }, [loop]);
  useEffect(() => {
    animCodeRef.current = animCode;
  }, [animCode]);

  const engine = useSuanxinCPPEngine({
    initialCode: code,
    autoRun: false,
    wasmUrl: SUANXINCPP_WASM_URL,
  });

  // 画布是否被使用：drawCommands 出现任何非 Clear 命令即视为画布程序
  useEffect(() => {
    const anyReal = engine.drawCommands.some((c) => {
      if (typeof c === 'string') return c !== 'Clear' && c !== 'ClearAll';
      return c.Clear === undefined && c.ClearAll === undefined;
    });
    setHasCanvas(anyReal);
  }, [engine.drawCommands]);

  const releaseSlot = useCallback(() => {
    if (slotHeldRef.current) {
      slotHeldRef.current = false;
      releaseRunSlot(blockKey);
    }
  }, [blockKey]);

  const startRun = useCallback(() => {
    acquireRunSlot(blockKey, () => engine.pause());
    slotHeldRef.current = true;
    setRanOnce(true);
    onActivity?.({ src: 'suanxincpp', mode, blockKey, status: 'run' });
    if (isAnim && animCodeRef.current) {
      engine.run(animCodeRef.current);
    } else {
      engine.run();
    }
  }, [blockKey, engine, isAnim, mode, onActivity]);

  // demo：进入视口自动播放一次（此后由重播按钮接管）
  const { ref: viewRef, inView } = useInView({ threshold: 0.15 });
  const autoPlayedRef = useRef(false);
  useEffect(() => {
    if (!inView || autoPlayedRef.current) return;
    if (isAnim && !animCode) return;
    autoPlayedRef.current = true;
    const timer = setTimeout(startRun, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, animCode]);

  useEffect(() => {
    inViewRef.current = inView;
  }, [inView]);

  // anim：加载动画源码（通过 loadCode 或 code 驱动）
  useEffect(() => {
    if (!isAnim) {
      setAnimCode(code);
      return;
    }
    if (code) {
      setAnimCode(code);
      setAnimError(null);
      return;
    }
    if (loadCode) {
      let cancelled = false;
      loadCode()
        .then((src) => {
          if (!cancelled) {
            setAnimCode(src);
            setAnimError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setAnimError(err?.message || `动画 "${animSrc || ''}" 资源加载失败`);
          }
        });
      return () => {
        cancelled = true;
      };
    } else {
      setAnimError(`未提供动画源码或加载器`);
    }
  }, [isAnim, code, loadCode, animSrc]);

  // anim：自然结束后若仍循环且在视口内，自动续播
  useEffect(() => {
    if (!loop || !inView || engine.isRunning || engine.isPaused || !ranOnce || !animCode) return;
    const timer = setTimeout(() => {
      if (!loopRef.current || !inViewRef.current || !animCodeRef.current) return;
      startRun();
    }, 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine.isRunning, engine.isPaused, loop, inView, animCode, ranOnce]);

  // 卸载时释放槽位
  useEffect(() => releaseSlot, [releaseSlot]);

  // 自然结束（非暂停、无运行）时释放槽位
  useEffect(() => {
    if (!engine.isRunning && !engine.isPaused && slotHeldRef.current) {
      releaseSlot();
    }
  }, [engine.isRunning, engine.isPaused, releaseSlot]);

  const handleReplay = useCallback(() => {
    if (engine.isRunning || engine.isPaused) {
      engine.stop();
    }
    startRun();
  }, [engine, startRun]);

  const handleStop = useCallback(() => {
    engine.stop();
    releaseSlot();
  }, [engine, releaseSlot]);

  const w = canvasWidth || DEFAULT_W;
  const h = canvasHeight || DEFAULT_H;

  return (
    <div ref={viewRef}>
      {isAnim && animError && (
        <div className="my-2 rounded-lg border border-amber-600/50 bg-amber-950/30 p-3 text-sm text-amber-300 flex items-start gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <div>
            <div>{animError}</div>
          </div>
        </div>
      )}

      {isAnim && !animCode && !animError && (
        <div className="my-2 rounded-lg border border-slate-700 bg-slate-950 p-6 flex flex-col items-center gap-2 text-slate-400">
          <div className="w-6 h-6 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs">正在加载动画资产...</span>
        </div>
      )}

      {(isAnim ? !!animCode && !animError : !!code) && (
        <>
          <div
            className="w-full relative bg-slate-950 rounded-lg overflow-hidden border border-slate-700"
            style={{ aspectRatio: `${w} / ${h}`, maxHeight: '72vh' }}
          >
            {renderPlayer ? (
              renderPlayer({
                engine,
                width: w,
                height: h,
                mode,
                title,
                drawCommands: engine.drawCommands,
                output: engine.output,
              })
            ) : renderCanvas ? (
              <div className="w-full h-full flex items-center justify-center bg-slate-950">
                {renderCanvas(engine.drawCommands, w, h)}
              </div>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950 p-6 text-center text-slate-400 select-none">
                <Clapperboard className="w-10 h-10 text-slate-600 mb-2" />
                <span className="text-xs font-medium text-slate-300 mb-1">未配置动画/演示播放器 (Player)</span>
                <span className="text-[11px] text-slate-500 max-w-xs">
                  如需展示图形动画，请通过 renderPlayer 或 renderCanvas 插槽传入渲染组件。
                </span>
              </div>
            )}

            {/* 块徽标 */}
            <div className="absolute top-2 left-2 z-20 flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium backdrop-blur ${
                  isAnim
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                }`}
              >
                {isAnim ? <Clapperboard size={12} /> : <Film size={12} />}
                {title || (isAnim ? '经典动画' : '魔法演示')}
              </span>
            </div>

            {/* 控制条 */}
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-900/85 border border-slate-700/80 backdrop-blur">
              {engine.isRunning ? (
                <button
                  onClick={handleStop}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium text-rose-200 bg-rose-950/90 hover:bg-rose-900 border border-rose-800 transition active:scale-95"
                  title="终止播放"
                >
                  <Square size={12} className="fill-current text-rose-400" />
                  <span>停止</span>
                </button>
              ) : (
                <button
                  onClick={handleReplay}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium text-white bg-emerald-600/90 hover:bg-emerald-500 transition active:scale-95"
                  title="重新播放"
                >
                  <RotateCcw size={12} />
                  <span>重播</span>
                </button>
              )}
              {isAnim && (
                <button
                  onClick={() => setLoop((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition active:scale-95 border ${
                    loop
                      ? 'text-sky-300 bg-sky-500/20 border-sky-500/40'
                      : 'text-slate-400 bg-slate-800 border-slate-700 hover:text-slate-200'
                  }`}
                  title={loop ? '循环播放中（离开视口自动停止）' : '单次播放'}
                >
                  <Repeat size={12} />
                  <span>循环</span>
                </button>
              )}
            </div>
          </div>

          {/* 纯控制台程序：画布为空时展示终端输出 */}
          {!hasCanvas && engine.output.length > 0 && (
            <div className="bg-[#0d1117] border border-t-0 border-slate-800 rounded-b-lg">
              <pre className="p-3 text-[13px] leading-relaxed font-mono text-emerald-200 whitespace-pre-wrap break-all max-h-56 overflow-auto">
                {engine.output}
              </pre>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default SuanxinCPPPlayerStage;
