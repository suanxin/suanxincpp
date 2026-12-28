import React, { useEffect, useRef, useState } from 'react';
import { CodeEditor } from './CodeEditor';
import { Terminal } from './Terminal';
import { DebuggerPanel } from './DebuggerPanel';
import { Toolbar } from './Toolbar';
import { FloatingWindow } from './FloatingWindow';
import { DiagnosticDialog } from './DiagnosticDialog';
import { ExampleMetadata, ExampleCode, EXAMPLE_LIST, loadExampleCode } from '@suanxin/cpp-examples';
import { useSuanxinCPPEngine as useWebCPPEngine } from '@suanxin/cpp-core';
import {
  LayoutState,
  loadLayoutState,
  saveLayoutState,
  resetLayoutState,
  DebuggerDockPosition,
  WindowGeometry,
} from './utils/layoutStorage';
import { Terminal as TermIcon, Bug, RotateCcw, Trash2, ArrowLeftRight, Palette } from 'lucide-react';

export interface WebCPPRunnerProps {
  initialCode?: string;
  defaultInput?: string;
  layout?: 'full' | 'split' | 'compact' | 'canvas-only' | 'terminal-only';
  maxRecursionDepth?: number;
  readOnly?: boolean;
  autoRun?: boolean;
  showToolbar?: boolean;
  canvasWidth?: number;
  canvasHeight?: number;
  customTurtleIcon?: string;
  wasmUrl?: string;
  workerFactory?: () => Worker;
  mode?: 'auto' | 'csp' | 'creative';
  className?: string;
  renderCanvas?: (drawCommands: any[], width: number, height: number) => React.ReactNode;
  onOutput?: (text: string) => void;
  onError?: (err: string) => void;
  onFinished?: (exitCode: number) => void;
}

export type SuanxinCPPRunnerProps = WebCPPRunnerProps;

// ──────────────────────────────────────────────
// 分隔条 UI 组件
// ──────────────────────────────────────────────
interface ResizerProps {
  direction: 'horizontal' | 'vertical';
  onMouseDown: (e: React.MouseEvent) => void;
  onDoubleClick?: () => void;
  title?: string;
}

const Resizer: React.FC<ResizerProps> = ({
  direction,
  onMouseDown,
  onDoubleClick,
  title = '拖动调整大小，双击复位',
}) => {
  const isH = direction === 'horizontal';
  return (
    <div
      onMouseDown={onMouseDown}
      onDoubleClick={onDoubleClick}
      title={title}
      className={`
        group relative flex items-center justify-center shrink-0 select-none z-10 transition-colors
        ${isH ? 'w-2 hover:w-2 cursor-col-resize' : 'h-2 hover:h-2 cursor-row-resize'}
        hover:bg-emerald-500/20 active:bg-emerald-500/40
      `}
    >
      <div
        className={`
          bg-slate-700/80 group-hover:bg-emerald-400 group-active:bg-emerald-400 transition-colors rounded-full
          ${isH ? 'w-0.5 h-6 group-hover:h-10' : 'h-0.5 w-6 group-hover:w-10'}
        `}
      />
    </div>
  );
};

const DefaultCanvasPlaceholder: React.FC<{ width?: number; height?: number }> = () => (
  <div className="w-full h-full flex flex-col items-center justify-center bg-slate-950/80 text-slate-400 p-6 text-center select-none">
    <div className="w-10 h-10 rounded-full bg-slate-800/80 flex items-center justify-center mb-2 text-slate-500">
      <Palette className="w-5 h-5" />
    </div>
    <div className="text-xs font-medium text-slate-300 mb-1">未配置绘图渲染器 (Canvas Renderer)</div>
    <div className="text-[11px] text-slate-500 max-w-xs">
      当前环境运行于信奥算法教学模式；如需渲染图形输出，请通过 renderCanvas 属性传入自定义渲染组件。
    </div>
  </div>
);

export const WebCPPRunner: React.FC<WebCPPRunnerProps> = ({
  initialCode,
  defaultInput = '',
  layout = 'full',
  maxRecursionDepth: propMaxDepth = 1000,
  readOnly = false,
  autoRun = false,
  showToolbar = true,
  canvasWidth = 600,
  canvasHeight = 380,
  wasmUrl,
  workerFactory,
  mode,
  className = '',
  renderCanvas,
  onOutput,
  onError,
  onFinished,
}) => {
  // ──────────────────────────────────────────
  // 布局与持久化状态 (localStorage)
  // ──────────────────────────────────────────
  const [layoutState, setLayoutState] = useState<LayoutState>(() => loadLayoutState());

  useEffect(() => {
    saveLayoutState(layoutState);
  }, [layoutState]);

  // ──────────────────────────────────────────
  // 接入核心解耦执行引擎 (useWebCPPEngine)
  // ──────────────────────────────────────────
  const engine = useWebCPPEngine({
    initialCode,
    defaultInput,
    maxRecursionDepth: propMaxDepth,
    autoRun,
    wasmUrl,
    workerFactory,
    mode,
    onOutput,
    onError,
    onFinished,
    onRequestInput: () => {
      // 智能感应：检测到等待输入时，如果在创意模式则自动弹出控制台浮窗
      if (engine.effectiveMode !== 'csp') {
        setLayoutState((prev) => ({
          ...prev,
          floatingTerminal: {
            ...prev.floatingTerminal,
            isOpen: true,
          },
        }));
      }
    },
  });

  const [selectedExampleId, setSelectedExampleId] = useState<string>(EXAMPLE_LIST[0].id);

  // 初次进入页面且未指定 initialCode 时，按需异步拉取选中的范例代码
  useEffect(() => {
    let cancelled = false;
    if (initialCode !== undefined) {
      engine.setCode(initialCode);
    } else {
      loadExampleCode(selectedExampleId).then((code) => {
        if (!cancelled) {
          engine.setCode(code);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [initialCode]);

  // 诊断报错定位
  const [targetJumpLine, setTargetJumpLine] = useState<{
    line: number;
    col?: number;
    ts: number;
  } | null>(null);

  // 全局拖拽状态管理
  const [activeDrag, setActiveDrag] = useState<'mainH' | 'subV' | null>(null);

  const mainContainerRef = useRef<HTMLDivElement | null>(null);
  const leftColRef = useRef<HTMLDivElement | null>(null);
  const rightColRef = useRef<HTMLDivElement | null>(null);

  // 面板左右顺序判定
  const isEditorOnLeft = (layoutState.panelOrder?.[0] ?? 'editor') === 'editor';

  // 左右面板对调切换
  const handleSwapPanels = () => {
    setLayoutState((prev) => ({
      ...prev,
      panelOrder:
        (prev.panelOrder?.[0] ?? 'editor') === 'editor'
          ? ['canvas', 'editor']
          : ['editor', 'canvas'],
    }));
  };

  // 拖拽尺寸计算逻辑
  useEffect(() => {
    if (!activeDrag) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (activeDrag === 'mainH' && mainContainerRef.current) {
        const rect = mainContainerRef.current.getBoundingClientRect();
        const ratio = (e.clientX - rect.left) / rect.width;
        // 如果代码在左侧，代码宽度比例就是 ratio；如果在右侧，则为 1 - ratio
        const newEditorRatio = isEditorOnLeft ? ratio : 1 - ratio;
        const clamped = Math.min(Math.max(newEditorRatio, 0.15), 0.85);
        setLayoutState((prev) => ({ ...prev, editorWidthRatio: clamped }));
      } else if (activeDrag === 'subV') {
        const targetRef =
          layoutState.debuggerDock === 'editor-bottom'
            ? (isEditorOnLeft ? leftColRef.current : rightColRef.current)
            : (isEditorOnLeft ? rightColRef.current : leftColRef.current);
        if (targetRef) {
          const rect = targetRef.getBoundingClientRect();
          const r = (rect.bottom - e.clientY) / rect.height;
          const clamped = Math.min(Math.max(r, 0.15), 0.80);
          setLayoutState((prev) => ({ ...prev, debuggerHeightRatio: clamped }));
        }
      }
    };

    const handleMouseUp = () => {
      setActiveDrag(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [activeDrag, layoutState.debuggerDock, isEditorOnLeft]);

  const handleSelectExample = async (ex: ExampleMetadata | ExampleCode) => {
    engine.reset();
    setSelectedExampleId(ex.id);
    const code = 'loadCode' in ex && ex.loadCode ? await ex.loadCode() : await loadExampleCode(ex.id);
    engine.setCode(code);
  };

  // 布局复位
  const handleResetLayout = () => {
    const fresh = resetLayoutState();
    setLayoutState(fresh);
  };

  // 切换调试区最小化
  const handleToggleDebugger = () => {
    setLayoutState((prev) => ({
      ...prev,
      isDebuggerMinimized: !prev.isDebuggerMinimized,
    }));
  };

  // 切换控制台浮窗显示
  const handleToggleTerminal = () => {
    setLayoutState((prev) => ({
      ...prev,
      floatingTerminal: {
        ...prev.floatingTerminal,
        isOpen: !prev.floatingTerminal.isOpen,
      },
    }));
  };

  // 调试区吸附位置变更
  const handleDebuggerDockChange = (pos: DebuggerDockPosition) => {
    setLayoutState((prev) => ({
      ...prev,
      debuggerDock: pos,
      isDebuggerMinimized: false,
    }));
  };

  const isCanvasOnly = layout === 'canvas-only';
  const isTerminalOnly = layout === 'terminal-only';

  const isDebuggerVisible = !layoutState.isDebuggerMinimized;
  const isDebuggerUnderEditor = isDebuggerVisible && layoutState.debuggerDock === 'editor-bottom';
  const isDebuggerUnderCanvas = isDebuggerVisible && layoutState.debuggerDock === 'canvas-bottom';

  // ── 渲染代码编辑器面板 ──
  const renderEditorPanel = () => (
    <div
      key="panel-editor"
      ref={isEditorOnLeft ? leftColRef : rightColRef}
      className={`${isEditorOnLeft ? '' : 'flex-1'} flex flex-col min-h-0 min-w-0 overflow-hidden`}
      style={{ width: `${layoutState.editorWidthRatio * 100}%` }}
    >
      {isDebuggerUnderEditor ? (
        <>
          {/* 编辑器在上 */}
          <div
            className="w-full min-h-0 overflow-hidden"
            style={{ height: `${(1 - layoutState.debuggerHeightRatio) * 100}%` }}
          >
            <CodeEditor
              code={engine.code}
              onChange={engine.setCode}
              currentLine={engine.currentLine}
              diagnosticError={engine.diagnosticError}
              targetJumpLine={targetJumpLine}
              readOnly={readOnly}
            />
          </div>

          {/* 编辑区与调试区分隔条 */}
          <Resizer
            direction="vertical"
            onMouseDown={() => setActiveDrag('subV')}
            onDoubleClick={() =>
              setLayoutState((prev) => ({ ...prev, debuggerHeightRatio: 0.35 }))
            }
            title="上下拖动调整调试面板高度，双击复位"
          />

          {/* 调试区在下 */}
          <div
            className="w-full min-h-0 overflow-hidden"
            style={{ height: `${layoutState.debuggerHeightRatio * 100}%` }}
          >
            <DebuggerPanel
              callStack={engine.callStack}
              maxRecursionDepth={engine.maxDepth}
              dockPosition={layoutState.debuggerDock}
              onDockChange={handleDebuggerDockChange}
              onMinimize={() =>
                setLayoutState((prev) => ({ ...prev, isDebuggerMinimized: true }))
              }
            />
          </div>
        </>
      ) : (
        /* 编辑器独占 100% 高度 */
        <div className="w-full h-full min-h-0 overflow-hidden">
          <CodeEditor
            code={engine.code}
            onChange={engine.setCode}
            currentLine={engine.currentLine}
            diagnosticError={engine.diagnosticError}
            targetJumpLine={targetJumpLine}
            readOnly={readOnly}
          />
        </div>
      )}
    </div>
  );

  // ── 渲染画板展示面板 ──
  const renderCanvasPanel = () => (
    <div
      key="panel-canvas"
      ref={isEditorOnLeft ? rightColRef : leftColRef}
      className={`${isEditorOnLeft ? 'flex-1' : ''} flex flex-col min-h-0 min-w-0 overflow-hidden`}
      style={{ width: `${(1 - layoutState.editorWidthRatio) * 100}%` }}
    >
      {isDebuggerUnderCanvas ? (
        <>
          {/* 画布在上 */}
          <div
            className="w-full min-h-0 overflow-hidden"
            style={{ height: `${(1 - layoutState.debuggerHeightRatio) * 100}%` }}
          >
            {renderCanvas ? (
              renderCanvas(engine.drawCommands, canvasWidth, canvasHeight)
            ) : (
              <DefaultCanvasPlaceholder width={canvasWidth} height={canvasHeight} />
            )}
          </div>

          {/* 画布与调试区分隔条 */}
          <Resizer
            direction="vertical"
            onMouseDown={() => setActiveDrag('subV')}
            onDoubleClick={() =>
              setLayoutState((prev) => ({ ...prev, debuggerHeightRatio: 0.35 }))
            }
            title="上下拖动调整调试面板高度，双击复位"
          />

          {/* 调试区在下 */}
          <div
            className="w-full min-h-0 overflow-hidden"
            style={{ height: `${layoutState.debuggerHeightRatio * 100}%` }}
          >
            <DebuggerPanel
              callStack={engine.callStack}
              maxRecursionDepth={engine.maxDepth}
              dockPosition={layoutState.debuggerDock}
              onDockChange={handleDebuggerDockChange}
              onMinimize={() =>
                setLayoutState((prev) => ({ ...prev, isDebuggerMinimized: true }))
              }
            />
          </div>
        </>
      ) : (
        /* 画布独占 100% 满高！最大视野！ */
        <div className="w-full h-full min-h-0 overflow-hidden">
          {renderCanvas ? (
            renderCanvas(engine.drawCommands, canvasWidth, canvasHeight)
          ) : (
            <DefaultCanvasPlaceholder width={canvasWidth} height={canvasHeight} />
          )}
        </div>
      )}
    </div>
  );

  const isCspMode = engine.effectiveMode === 'csp';

  // ── 渲染根据模式自适应的交互面板（CSP 模式显示控制台，Creative 模式显示 SvgRenderer 画板） ──
  const renderInteractiveRightPanel = () => {
    if (isCspMode) {
      return (
        <div
          key="panel-terminal-csp"
          ref={isEditorOnLeft ? rightColRef : leftColRef}
          className={`${isEditorOnLeft ? 'flex-1' : ''} flex flex-col min-h-0 min-w-0 overflow-hidden`}
          style={{ width: `${(1 - layoutState.editorWidthRatio) * 100}%` }}
        >
          {isDebuggerUnderCanvas ? (
            <>
              {/* 控制台在上 */}
              <div
                className="w-full min-h-0 overflow-hidden"
                style={{ height: `${(1 - layoutState.debuggerHeightRatio) * 100}%` }}
              >
                <Terminal
                  output={engine.output}
                  isWaitingForInput={engine.isWaitingForInput}
                  onSendInput={engine.sendInput}
                  onClear={engine.clearOutput}
                />
              </div>

              {/* 控制台与调试区分隔条 */}
              <Resizer
                direction="vertical"
                onMouseDown={() => setActiveDrag('subV')}
                onDoubleClick={() =>
                  setLayoutState((prev) => ({ ...prev, debuggerHeightRatio: 0.35 }))
                }
                title="上下拖动调整调试面板高度，双击复位"
              />

              {/* 调试区在下 */}
              <div
                className="w-full min-h-0 overflow-hidden"
                style={{ height: `${layoutState.debuggerHeightRatio * 100}%` }}
              >
                <DebuggerPanel
                  callStack={engine.callStack}
                  maxRecursionDepth={engine.maxDepth}
                  dockPosition={layoutState.debuggerDock}
                  onDockChange={handleDebuggerDockChange}
                  onMinimize={() =>
                    setLayoutState((prev) => ({ ...prev, isDebuggerMinimized: true }))
                  }
                />
              </div>
            </>
          ) : (
            /* 控制台独占 100% 满高 (CSP-J 信奥标准终端界面) */
            <div className="w-full h-full min-h-0 overflow-hidden">
              <Terminal
                output={engine.output}
                isWaitingForInput={engine.isWaitingForInput}
                onSendInput={engine.sendInput}
                onClear={engine.clearOutput}
              />
            </div>
          )}
        </div>
      );
    }

    return renderCanvasPanel();
  };

  return (
    <div
      className={`webcpp-container relative flex flex-col w-full h-full space-y-1.5 p-2 rounded-xl overflow-hidden select-none border ${className}`}
      style={{
        backgroundColor: 'var(--wcpp-bg, #1a1a2e)',
        borderColor: 'var(--wcpp-border, #3d3d62)',
        color: 'var(--wcpp-text, #f0edf5)',
      }}
    >
      {/* 拖拽中的全局透明遮罩（确保拖拽到 Monaco 或 Canvas 上时不丢事件） */}
      {activeDrag && (
        <div
          className={`fixed inset-0 z-50 select-none ${
            activeDrag === 'subV' ? 'cursor-row-resize' : 'cursor-col-resize'
          }`}
          style={{ background: 'transparent' }}
        />
      )}

      {/* 顶部操作工具栏 */}
      {showToolbar && (
        <Toolbar
          isRunning={engine.isRunning}
          isPaused={engine.isPaused}
          onRun={() => engine.run()}
          onPause={engine.pause}
          onResume={engine.resume}
          onStep={() => engine.step()}
          onStop={engine.stop}
          onReset={engine.reset}
          maxRecursionDepth={engine.maxDepth}
          onMaxDepthChange={engine.setMaxDepth}
          onSelectExample={handleSelectExample}
          selectedExampleId={selectedExampleId}
          onSwapPanels={handleSwapPanels}
          isEditorOnLeft={isEditorOnLeft}
          mode={engine.mode}
          effectiveMode={engine.effectiveMode}
          onModeChange={engine.setMode}
        />
      )}

      {/* ── 主视窗容器 ── */}
      {isCanvasOnly ? (
        <div className="flex-1 min-h-0">
          {renderCanvas ? (
            renderCanvas(engine.drawCommands, canvasWidth, canvasHeight)
          ) : (
            <DefaultCanvasPlaceholder width={canvasWidth} height={canvasHeight} />
          )}
        </div>
      ) : isTerminalOnly ? (
        <div className="flex-1 min-h-0">
          <Terminal
            output={engine.output}
            isWaitingForInput={engine.isWaitingForInput}
            onSendInput={engine.sendInput}
            onClear={engine.clearOutput}
          />
        </div>
      ) : (
        /* 主分栏容器 */
        <div ref={mainContainerRef} className="flex-1 flex min-h-0 w-full overflow-hidden">
          {/* 左侧分栏 */}
          {isEditorOnLeft ? renderEditorPanel() : renderInteractiveRightPanel()}

          {/* 左右主分隔条 */}
          <Resizer
            direction="horizontal"
            onMouseDown={() => setActiveDrag('mainH')}
            onDoubleClick={() =>
              setLayoutState((prev) => ({ ...prev, editorWidthRatio: 0.40 }))
            }
            title="左右拖动调整主面板比例，双击复位"
          />

          {/* 右侧分栏 */}
          {isEditorOnLeft ? renderInteractiveRightPanel() : renderEditorPanel()}
        </div>
      )}

      {/* ── 底部状态收纳栏 (Status Dock Bar, 28px) ── */}
      <div
        className="flex items-center justify-between px-3 py-1 rounded-lg text-xs select-none shrink-0 font-mono shadow-inner border"
        style={{
          backgroundColor: 'var(--wcpp-header, #20203a)',
          borderColor: 'var(--wcpp-border, #3d3d62)',
          color: 'var(--wcpp-text-muted, #a39db0)',
        }}
      >
        {/* 左侧：胶囊收纳与状态开关 */}
        <div className="flex items-center space-x-2">
          {/* 模式标签 */}
          <div
            className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
            style={{
              borderColor: isCspMode ? 'rgba(96, 165, 250, 0.4)' : 'rgba(94, 224, 193, 0.4)',
              backgroundColor: isCspMode ? 'rgba(59, 130, 246, 0.15)' : 'rgba(94, 224, 193, 0.15)',
              color: isCspMode ? '#93c5fd' : 'var(--wcpp-primary, #5ee0c1)',
            }}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${isCspMode ? 'bg-blue-400' : 'bg-emerald-400'}`}
            />
            <span>{isCspMode ? 'CSP-J 算法模式' : '创意海龟模式'}</span>
          </div>

          {/* 调试区状态按钮 */}
          <button
            onClick={handleToggleDebugger}
            title={
              isDebuggerVisible
                ? '调试面板已展开，点击收起到底栏 (-)'
                : '点击展开调试调用栈与变量观察窗'
            }
            className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition border shadow-sm"
            style={{
              backgroundColor: isDebuggerVisible
                ? 'var(--wcpp-hover, rgba(94, 224, 193, 0.15))'
                : 'transparent',
              borderColor: isDebuggerVisible
                ? 'var(--wcpp-primary, #5ee0c1)'
                : 'var(--wcpp-border, #3d3d62)',
              color: isDebuggerVisible
                ? 'var(--wcpp-primary, #5ee0c1)'
                : 'var(--wcpp-text-muted, #a39db0)',
            }}
          >
            <Bug className="w-3 h-3" style={{ color: 'var(--wcpp-primary, #5ee0c1)' }} />
            <span>调试区</span>
            <span className="text-[10px] opacity-75">
              {(() => {
                const depth = engine.callStack.filter((f) => f.function_name !== '<全局>').length;
                return `(${depth > 0 ? `${depth}层` : '就绪'})`;
              })()}
            </span>
          </button>

          {/* 控制台独立浮窗按钮 */}
          <button
            onClick={handleToggleTerminal}
            title={
              layoutState.floatingTerminal.isOpen
                ? '控制台浮窗已打开，点击关闭/隐藏'
                : '点击弹出 Dev-C++ 交互控制台浮窗'
            }
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition border ${
              engine.isWaitingForInput ? 'animate-pulse' : ''
            }`}
            style={{
              backgroundColor: engine.isWaitingForInput
                ? 'var(--wcpp-hover, rgba(94, 224, 193, 0.25))'
                : layoutState.floatingTerminal.isOpen
                ? 'var(--wcpp-hover, rgba(94, 224, 193, 0.15))'
                : 'transparent',
              borderColor: engine.isWaitingForInput || layoutState.floatingTerminal.isOpen
                ? 'var(--wcpp-primary, #5ee0c1)'
                : 'var(--wcpp-border, #3d3d62)',
              color: engine.isWaitingForInput || layoutState.floatingTerminal.isOpen
                ? 'var(--wcpp-primary, #5ee0c1)'
                : 'var(--wcpp-text-muted, #a39db0)',
            }}
          >
            <TermIcon className="w-3 h-3" style={{ color: 'var(--wcpp-primary, #5ee0c1)' }} />
            <span>控制台 (Dev-C++)</span>
            {engine.isWaitingForInput ? (
              <span
                className="w-1.5 h-1.5 rounded-full animate-ping inline-block"
                style={{ backgroundColor: 'var(--wcpp-primary, #5ee0c1)' }}
              />
            ) : engine.output.length > 0 ? (
              <span
                className="w-1.5 h-1.5 rounded-full inline-block opacity-60"
                style={{ backgroundColor: 'var(--wcpp-text-muted, #a39db0)' }}
              />
            ) : null}
          </button>
        </div>

        {/* 右侧：对调左右与布局复位操作 */}
        <div className="flex items-center space-x-2">
          <button
            onClick={handleSwapPanels}
            title={`左右对调代码区与画板区位置 (当前: ${isEditorOnLeft ? '代码在左、画板在右' : '画板在左、代码在右'})`}
            className="flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[11px] border transition font-medium"
            style={{
              borderColor: 'var(--wcpp-border, #3d3d62)',
              color: 'var(--wcpp-primary, #5ee0c1)',
              backgroundColor: 'transparent',
            }}
          >
            <ArrowLeftRight className="w-3 h-3" style={{ color: 'var(--wcpp-primary, #5ee0c1)' }} />
            <span>{isEditorOnLeft ? '代码在左 ⇄' : '画板在左 ⇄'}</span>
          </button>
          <span className="text-[10px] hidden sm:inline" style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}>
            拖拽自由调整 | 自动保存
          </span>
          <button
            onClick={handleResetLayout}
            title="复位所有分栏、浮窗尺寸与吸附位置至出厂默认"
            className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] transition opacity-70 hover:opacity-100"
            style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}
          >
            <RotateCcw className="w-3 h-3" />
            <span>布局复位</span>
          </button>
        </div>
      </div>

      {/* ── 智能感应 Dev-C++ 控制台独立浮窗 ── */}
      <FloatingWindow
        title="控制台"
        icon={<TermIcon className="w-4 h-4 text-emerald-400" />}
        subtitle={
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            (Dev-C++ 终端模式)
          </span>
        }
        headerExtra={
          <div className="flex items-center space-x-2">
            {engine.isWaitingForInput ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                正在等待键盘输入 (cin/scanf)...
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] text-slate-400 bg-slate-800/60 border border-slate-700/40">
                就绪
              </span>
            )}
            <button
              type="button"
              onClick={engine.clearOutput}
              title="清空终端输出"
              className="p-1 text-slate-400 hover:text-rose-300 hover:bg-slate-800 rounded transition cursor-pointer"
              style={{ backgroundColor: 'transparent', border: 'none', boxShadow: 'none' }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        }
        initialGeometry={layoutState.floatingTerminal.geometry}
        isOpen={layoutState.floatingTerminal.isOpen}
        onClose={() =>
          setLayoutState((prev) => ({
            ...prev,
            floatingTerminal: { ...prev.floatingTerminal, isOpen: false },
          }))
        }
        onMinimize={() =>
          setLayoutState((prev) => ({
            ...prev,
            floatingTerminal: { ...prev.floatingTerminal, isOpen: false },
          }))
        }
        onGeometryChange={(geo: WindowGeometry) =>
          setLayoutState((prev) => ({
            ...prev,
            floatingTerminal: { ...prev.floatingTerminal, geometry: geo },
          }))
        }
      >
        <Terminal
          output={engine.output}
          isWaitingForInput={engine.isWaitingForInput}
          onSendInput={engine.sendInput}
          onClear={engine.clearOutput}
          hideHeader={true}
        />
      </FloatingWindow>

      {/* ── 诊断与报错浮窗 ── */}
      <DiagnosticDialog
        error={engine.diagnosticError}
        formattedError={engine.formattedError}
        onLocateLine={(line, col) => {
          setTargetJumpLine({ line, col, ts: Date.now() });
        }}
        onClose={() => engine.setDiagnosticError(null)}
      />
    </div>
  );
};

// ── 算心CPP (SuanxinCPP) 命名导出与向下兼容别名 ──
export const SuanxinCPPRunner = WebCPPRunner;
export const SuanxinCPPStudio = WebCPPRunner;
export const WebCPPStudio = WebCPPRunner;
export default WebCPPRunner;
