import React, { useState, useRef } from 'react';
import { StageRenderer } from './StageRenderer';
import { sharedAudioEngine } from './AudioEngine';
import { PlayerControls } from './PlayerControls';
import { injectCreativePrelude } from './prelude';
import { useCreativeCPPEngine } from './hooks/useCreativeCPPEngine';
import type { WebCPPEngine } from '@suanxin/cpp-core';
import { Terminal as TermIcon, ChevronUp, ChevronDown, AlertCircle } from 'lucide-react';

export interface WebCPPPlayerProps {
  code?: string;
  engine?: WebCPPEngine;
  autoRun?: boolean;
  width?: number;
  height?: number;
  controlsVariant?: 'overlay' | 'inline' | 'compact';
  showControls?: boolean;
  showMiniTerminalToggle?: boolean;
  hideCanvasHeader?: boolean;
  zoomMode?: 'fit' | number;
  assets?: Record<string, string>;
  resolveAssetPath?: (path: string) => string;
  wasmUrl?: string;
  workerFactory?: () => Worker;
  className?: string;
  onFinished?: (exitCode: number) => void;
}

export type SuanxinCPPPlayerProps = WebCPPPlayerProps;

export const WebCPPPlayer: React.FC<WebCPPPlayerProps> = ({
  code,
  engine: externalEngine,
  autoRun = false,
  width = 600,
  height = 380,
  controlsVariant = 'overlay',
  showControls = true,
  showMiniTerminalToggle = true,
  hideCanvasHeader = false,
  zoomMode = 'fit',
  assets,
  resolveAssetPath,
  wasmUrl,
  workerFactory,
  className = '',
  onFinished,
}) => {
  // 若未传入外部 engine，则内部自动创建专属创意引擎实例
  const internalEngine = useCreativeCPPEngine({
    initialCode: code ? injectCreativePrelude(code) : '',
    autoRun,
    wasmUrl,
    workerFactory,
    assets,
    resolveAssetPath,
    onFinished,
  });

  const engine = externalEngine || internalEngine;

  const handleRun = () => {
    sharedAudioEngine.unlock();
    sharedAudioEngine.stopAll();
    if (code) {
      engine.run(injectCreativePrelude(code));
    } else {
      engine.run();
    }
  };

  const handleStop = () => {
    sharedAudioEngine.stopAll();
    engine.stop();
  };

  const handleReset = () => {
    sharedAudioEngine.stopAll();
    engine.reset();
  };

  const handleStep = () => {
    sharedAudioEngine.unlock();
    if (!engine.isRunning && code) {
      engine.step(injectCreativePrelude(code));
    } else {
      engine.step();
    }
  };

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showMiniOutput, setShowMiniOutput] = useState(false);

  // 全屏切换支持
  const handleToggleFullscreen = () => {
    if (!playerContainerRef.current) return;
    if (!document.fullscreenElement) {
      playerContainerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <div
      ref={playerContainerRef}
      className={`webcpp-container relative flex flex-col w-full h-full bg-slate-950 overflow-hidden ${hideCanvasHeader ? 'border-0' : 'rounded-xl border border-slate-800 shadow-xl'} ${className}`}
    >
      {/* 画布核心渲染区域 */}
      <div className="relative flex-1 min-h-0 min-w-0 w-full h-full overflow-hidden flex items-center justify-center">
        <StageRenderer
          commands={engine.drawCommands}
          onClear={engine.clearCanvas}
          width={width}
          height={height}
          hideHeader={hideCanvasHeader}
          zoomMode={zoomMode}
          assets={assets}
          resolveAssetPath={resolveAssetPath}
          onMouseMove={engine.feedMouseMove}
          onMouseDown={engine.feedMouseDown}
          onMouseUp={engine.feedMouseUp}
          onKeyDown={engine.feedKeyDown}
          onKeyUp={engine.feedKeyUp}
        />

        {/* 悬浮播放控制条 (若为 overlay 模式) */}
        {showControls && controlsVariant === 'overlay' && (
          <PlayerControls
            isRunning={engine.isRunning}
            isPaused={engine.isPaused}
            onRun={handleRun}
            onPause={engine.pause}
            onResume={engine.resume}
            onStop={handleStop}
            onReset={handleReset}
            onStep={handleStep}
            onToggleFullscreen={handleToggleFullscreen}
            isFullscreen={isFullscreen}
            variant="overlay"
          />
        )}

        {/* 右上角运行中脉冲状态点 / 报错指示 */}
        <div className="absolute top-3 right-3 z-20 flex items-center space-x-2">
          {engine.diagnosticError && (
            <div
              title={`编译/执行报错: ${engine.diagnosticError.message}`}
              className="flex items-center space-x-1 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[11px] backdrop-blur"
            >
              <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
              <span>语法错误 (L{engine.diagnosticError.line})</span>
            </div>
          )}
          {engine.isRunning && (
            <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-700/80 text-[11px] text-emerald-300 backdrop-blur shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>运行中</span>
            </div>
          )}
        </div>
      </div>

      {/* 内嵌控制条模式 */}
      {showControls && controlsVariant !== 'overlay' && (
        <div className="flex items-center justify-between px-3 py-2 bg-slate-900/95 border-t border-slate-800 shrink-0">
          <PlayerControls
            isRunning={engine.isRunning}
            isPaused={engine.isPaused}
            onRun={handleRun}
            onPause={engine.pause}
            onResume={engine.resume}
            onStop={handleStop}
            onReset={handleReset}
            onStep={handleStep}
            onToggleFullscreen={handleToggleFullscreen}
            isFullscreen={isFullscreen}
            variant={controlsVariant}
          />

          {showMiniTerminalToggle && (
            <button
              onClick={() => setShowMiniOutput(!showMiniOutput)}
              className="flex items-center space-x-1 text-xs text-slate-400 hover:text-slate-200 px-2.5 py-1 rounded hover:bg-slate-800 transition"
            >
              <TermIcon className="w-3.5 h-3.5 text-emerald-400" />
              <span>输出日志</span>
              {showMiniOutput ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>
          )}
        </div>
      )}

      {/* 底部折叠微型输出抽屉 (Mini Output Sheet) */}
      {showMiniOutput && (
        <div className="h-32 bg-slate-950 border-t border-slate-800 p-2 font-mono text-xs text-slate-300 overflow-y-auto shrink-0 select-text">
          <div className="flex items-center justify-between pb-1 border-b border-slate-800/80 text-[11px] text-slate-500 mb-1">
            <span>控制台标准输出 (cout / printf)</span>
            <button
              onClick={engine.clearOutput}
              className="text-slate-500 hover:text-slate-300 transition"
            >
              清空
            </button>
          </div>
          <pre className="whitespace-pre-wrap leading-relaxed text-slate-300">
            {engine.output || '（暂无输出日志）'}
          </pre>
        </div>
      )}
    </div>
  );
};
// ── 算心CPP (SuanxinCPP) 命名导出与向下兼容别名 ──
export const SuanxinCPPPlayer = WebCPPPlayer;
export default WebCPPPlayer;
