import React from 'react';
import { Play, Pause, RotateCcw, StepForward, Square, Maximize2, Minimize2 } from 'lucide-react';

export interface PlayerControlsProps {
  isRunning: boolean;
  isPaused: boolean;
  onRun: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop?: () => void;
  onReset: () => void;
  onStep?: () => void;
  onToggleFullscreen?: () => void;
  isFullscreen?: boolean;
  variant?: 'overlay' | 'inline' | 'compact';
  className?: string;
}

export const PlayerControls: React.FC<PlayerControlsProps> = ({
  isRunning,
  isPaused,
  onRun,
  onPause,
  onResume,
  onStop,
  onReset,
  onStep,
  onToggleFullscreen,
  isFullscreen = false,
  variant = 'inline',
  className = '',
}) => {
  const isOverlay = variant === 'overlay';
  const isCompact = variant === 'compact';

  const baseContainerClass = isOverlay
    ? 'absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center space-x-2 px-3 py-1.5 bg-slate-900/85 hover:bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-full shadow-2xl transition-all'
    : isCompact
    ? 'flex items-center space-x-1.5 p-1 bg-slate-900/90 border border-slate-800 rounded-lg'
    : 'flex items-center space-x-2 p-1.5 bg-slate-900/90 border border-slate-800 rounded-xl shadow-md';

  return (
    <div className={`${baseContainerClass} ${className}`}>
      {/* 核心播放/暂停按钮 */}
      {!isRunning ? (
        <button
          onClick={onRun}
          title="运行动画 / 开始执行"
          className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-md shadow-emerald-900/30 transition"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>运行</span>
        </button>
      ) : isPaused ? (
        <button
          onClick={onResume}
          title="继续执行"
          className="flex items-center space-x-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-md shadow-amber-900/30 transition"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>继续</span>
        </button>
      ) : (
        <button
          onClick={onPause}
          title="暂停动画"
          className="flex items-center space-x-1.5 px-3 py-1.5 bg-amber-600/90 hover:bg-amber-500 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-md shadow-amber-900/30 transition"
        >
          <Pause className="w-3.5 h-3.5 fill-current" />
          <span>暂停</span>
        </button>
      )}

      {/* 单步按钮 (仅在有 onStep 时显示) */}
      {onStep && (
        <button
          onClick={onStep}
          title="单步微调 (Step)"
          className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 active:scale-95 rounded-lg text-xs transition"
        >
          <StepForward className="w-3.5 h-3.5" />
        </button>
      )}

      {/* 停止按钮 */}
      {isRunning && onStop && (
        <button
          onClick={onStop}
          title="停止当前运行"
          className="p-1.5 text-slate-300 hover:text-rose-400 hover:bg-slate-800 active:scale-95 rounded-lg text-xs transition"
        >
          <Square className="w-3.5 h-3.5 fill-current" />
        </button>
      )}

      {/* 复位按钮 */}
      <button
        onClick={onReset}
        title="复位清空状态与画布"
        className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 active:scale-95 rounded-lg text-xs transition"
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>

      {/* 全屏按钮 */}
      {onToggleFullscreen && (
        <>
          <div className="w-px h-4 bg-slate-700 mx-1" />
          <button
            onClick={onToggleFullscreen}
            title={isFullscreen ? '退出全屏' : '全屏播放'}
            className="p-1.5 text-slate-300 hover:text-cyan-300 hover:bg-slate-800 active:scale-95 rounded-lg text-xs transition"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </>
      )}
    </div>
  );
};
