import React from 'react';
import {
  Play,
  Pause,
  Square,
  StepForward,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  ArrowLeftRight,
  Code2,
  Palette,
  Cpu,
  FolderOpen,
  Upload,
} from 'lucide-react';
import { EXAMPLE_LIST, ExampleMetadata, ExampleCode } from '@suanxin/cpp-examples';

interface ToolbarProps {
  isRunning: boolean;
  isPaused: boolean;
  onRun: () => void;
  onPause: () => void;
  onResume: () => void;
  onStep: () => void;
  onStop: () => void;
  onReset: () => void;
  maxRecursionDepth: number;
  onMaxDepthChange: (depth: number) => void;
  onSelectExample: (example: ExampleMetadata | ExampleCode) => void;
  selectedExampleId?: string;
  onSwapPanels?: () => void;
  isEditorOnLeft?: boolean;
  mode?: 'auto' | 'csp' | 'creative';
  effectiveMode?: 'auto' | 'csp' | 'creative';
  onModeChange?: (mode: 'auto' | 'csp' | 'creative') => void;
  onToggleAssets?: () => void;
  assetCount?: number;
  onSubmitProject?: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  isRunning,
  isPaused,
  onRun,
  onPause,
  onResume,
  onStep,
  onStop,
  onReset,
  maxRecursionDepth,
  onMaxDepthChange,
  onSelectExample,
  selectedExampleId,
  onSwapPanels,
  isEditorOnLeft = true,
  mode,
  effectiveMode,
  onModeChange,
  onToggleAssets,
  assetCount = 0,
  onSubmitProject,
}) => {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2 border rounded-xl shadow-md select-none backdrop-blur"
      style={{
        backgroundColor: 'var(--wcpp-header, #20203a)',
        borderColor: 'var(--wcpp-border, #3d3d62)',
        color: 'var(--wcpp-text, #f0edf5)',
      }}
    >
      {/* 左侧控制按钮群 */}
      <div className="flex items-center space-x-2">
        {!isRunning ? (
          <button
            onClick={onRun}
            className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg font-semibold text-xs transition shadow-sm active:scale-95"
            style={{
              backgroundColor: 'var(--wcpp-primary, #5ee0c1)',
              color: '#1a1a2e',
            }}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>运行程序</span>
          </button>
        ) : isPaused ? (
          <button
            onClick={onResume}
            className="flex items-center space-x-1.5 px-3.5 py-1.5 text-white rounded-lg font-semibold text-xs transition active:scale-95"
            style={{
              backgroundColor: 'var(--wcpp-accent, #f48a72)',
            }}
          >
            <Play className="w-4 h-4 fill-white" />
            <span>继续执行</span>
          </button>
        ) : (
          <button
            onClick={onPause}
            className="flex items-center space-x-1.5 px-3.5 py-1.5 text-white rounded-lg font-semibold text-xs transition active:scale-95"
            style={{
              backgroundColor: 'var(--wcpp-accent, #f48a72)',
            }}
          >
            <Pause className="w-4 h-4" />
            <span>暂停</span>
          </button>
        )}

        <button
          onClick={onStep}
          title="单步执行下一行"
          className="flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-medium border transition active:scale-95"
          style={{
            backgroundColor: 'var(--wcpp-input-bg, rgba(255,255,255,0.06))',
            borderColor: 'var(--wcpp-border, #3d3d62)',
            color: 'var(--wcpp-text, #f0edf5)',
          }}
        >
          <StepForward className="w-3.5 h-3.5" />
          <span>单步</span>
        </button>

        {isRunning && (
          <button
            onClick={onStop}
            title="终止运行"
            className="flex items-center space-x-1 px-3 py-1.5 bg-rose-950/60 hover:bg-rose-900 text-rose-300 rounded-lg text-xs font-medium border border-rose-800/60 transition active:scale-95"
          >
            <Square className="w-3.5 h-3.5 fill-rose-300" />
            <span>终止</span>
          </button>
        )}

        <button
          onClick={onReset}
          title="重置状态与画布"
          className="p-1.5 opacity-70 hover:opacity-100 rounded-lg transition"
          style={{ color: 'var(--wcpp-text, #f0edf5)' }}
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        {onSwapPanels && (
          <>
            <div className="h-4 w-px mx-0.5" style={{ backgroundColor: 'var(--wcpp-border, #3d3d62)' }} />
            <button
              onClick={onSwapPanels}
              title={`对调左右布局 (当前: ${isEditorOnLeft ? '代码在左、画板在右' : '画板在左、代码在右'}，点击对调)`}
              className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition active:scale-95 shadow-sm"
              style={{
                backgroundColor: 'var(--wcpp-input-bg, rgba(255,255,255,0.06))',
                borderColor: 'var(--wcpp-border, #3d3d62)',
                color: 'var(--wcpp-text, #f0edf5)',
              }}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" style={{ color: 'var(--wcpp-primary, #5ee0c1)' }} />
              <span>{isEditorOnLeft ? '代码 ⇄ 画板' : '画板 ⇄ 代码'}</span>
            </button>
          </>
        )}
      </div>

      {/* 右侧：全局参数与案例选择 */}
      <div className="flex items-center space-x-3">
        {/* 引擎运行模式选择器 */}
        {onModeChange && (
          <div
            className="flex items-center space-x-1.5 px-2 py-1 rounded-lg border text-xs"
            style={{
              backgroundColor: 'var(--wcpp-input-bg, rgba(255,255,255,0.06))',
              borderColor: 'var(--wcpp-border, #3d3d62)',
            }}
          >
            {effectiveMode === 'csp' ? (
              <Code2 className="w-3.5 h-3.5 text-blue-400" />
            ) : effectiveMode === 'creative' ? (
              <Palette className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Cpu className="w-3.5 h-3.5 text-purple-400" />
            )}
            <select
              value={mode || 'auto'}
              onChange={(e) => onModeChange(e.target.value as 'auto' | 'csp' | 'creative')}
              className="bg-transparent text-xs outline-none cursor-pointer font-medium"
              style={{ color: 'var(--wcpp-text, #f0edf5)' }}
              title="切换 WebCPP 引擎模式：Auto(智能识别) / CSP(严格信奥纯算法) / Creative(创意海龟绘图)"
            >
              <option value="auto" className="bg-slate-900 text-slate-200">
                ⚡ 智能推导 (Auto)
              </option>
              <option value="csp" className="bg-slate-900 text-slate-200">
                🏆 CSP 严格模式 (信奥)
              </option>
              <option value="creative" className="bg-slate-900 text-slate-200">
                🎨 Creative 模式 (海龟)
              </option>
            </select>
            {mode === 'auto' && effectiveMode && (
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                  effectiveMode === 'csp'
                    ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                }`}
                title={`当前自动识别为：${effectiveMode === 'csp' ? 'CSP-J 纯算法题' : '海龟绘图与交互'}`}
              >
                {effectiveMode === 'csp' ? 'CSP' : '海龟'}
              </span>
            )}
          </div>
        )}

        {/* 全局递归深度上限配置 */}
        <div
          className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg border text-xs"
          style={{
            backgroundColor: 'var(--wcpp-input-bg, rgba(255,255,255,0.06))',
            borderColor: 'var(--wcpp-border, #3d3d62)',
            color: 'var(--wcpp-text, #f0edf5)',
          }}
        >
          <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--wcpp-primary, #5ee0c1)' }} />
          <span className="opacity-70">递归上限:</span>
          <input
            type="number"
            min={10}
            max={10000}
            step={50}
            value={maxRecursionDepth}
            onChange={(e) => onMaxDepthChange(Math.max(10, parseInt(e.target.value) || 1000))}
            className="w-16 bg-transparent border rounded px-1.5 py-0.5 text-center font-mono outline-none"
            style={{
              borderColor: 'var(--wcpp-border, #3d3d62)',
              color: 'var(--wcpp-text, #f0edf5)',
            }}
          />
        </div>

        {/* 教学案例选择 */}
        <div
          className="flex items-center space-x-1.5 px-2 py-1 rounded-lg border text-xs"
          style={{
            backgroundColor: 'var(--wcpp-input-bg, rgba(255,255,255,0.06))',
            borderColor: 'var(--wcpp-border, #3d3d62)',
          }}
        >
          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--wcpp-accent, #f48a72)' }} />
          <select
            value={selectedExampleId || ''}
            onChange={(e) => {
              const ex = EXAMPLE_LIST.find((item) => item.id === e.target.value);
              if (ex) onSelectExample(ex);
            }}
            className="bg-transparent text-xs outline-none cursor-pointer"
            style={{ color: 'var(--wcpp-text, #f0edf5)' }}
          >
            <option value="" disabled className="bg-slate-900 text-slate-400">
              选择经典信奥教学范例...
            </option>
            {EXAMPLE_LIST.map((item) => (
              <option key={item.id} value={item.id} className="bg-slate-900 text-slate-200">
                {item.title}
              </option>
            ))}
          </select>
        </div>

        {/* 素材库管理按钮 */}
        {onToggleAssets && (
          <button
            onClick={onToggleAssets}
            title="管理与上传图片、音频素材"
            className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg border text-xs hover:opacity-90 transition font-medium cursor-pointer"
            style={{
              backgroundColor:
                assetCount > 0 ? 'rgba(56, 189, 248, 0.15)' : 'var(--wcpp-input-bg, rgba(255,255,255,0.06))',
              borderColor: assetCount > 0 ? '#38bdf8' : 'var(--wcpp-border, #3d3d62)',
              color: assetCount > 0 ? '#38bdf8' : 'var(--wcpp-text, #f0edf5)',
            }}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>素材库{assetCount > 0 ? ` (${assetCount})` : ''}</span>
          </button>
        )}

        {/* 投稿当前代码至社区展厅 */}
        {onSubmitProject && (
          <button
            onClick={onSubmitProject}
            title="将当前 C++ 作品投稿到展厅「社区作品」专区"
            className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg border text-xs hover:opacity-90 transition font-semibold cursor-pointer"
            style={{
              backgroundColor: 'rgba(16, 185, 129, 0.15)',
              borderColor: 'rgba(16, 185, 129, 0.45)',
              color: '#6ee7b7',
            }}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>投稿作品</span>
          </button>
        )}
      </div>
    </div>
  );
};
