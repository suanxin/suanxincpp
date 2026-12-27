import React, { useState } from 'react';
import { CallStackFrame } from '../worker/types';
import { Layers, Variable, Minus, LayoutTemplate } from 'lucide-react';
import { DebuggerDockPosition } from '../utils/layoutStorage';

export interface DebuggerPanelProps {
  callStack: CallStackFrame[];
  maxRecursionDepth: number;
  dockPosition?: DebuggerDockPosition;
  onDockChange?: (pos: DebuggerDockPosition) => void;
  onMinimize?: () => void;
}

export const DebuggerPanel: React.FC<DebuggerPanelProps> = ({
  callStack,
  maxRecursionDepth,
  dockPosition = 'canvas-bottom',
  onDockChange,
  onMinimize,
}) => {
  const [activeTab, setActiveTab] = useState<'stack' | 'variables'>('stack');

  // 当前最顶层栈帧的局部变量
  const topFrame = callStack.length > 0 ? callStack[callStack.length - 1] : null;

  return (
    <div
      className="flex flex-col h-full rounded-lg overflow-hidden shadow-md text-xs font-mono border"
      style={{
        backgroundColor: 'var(--wcpp-surface, #1a1a2e)',
        borderColor: 'var(--wcpp-border, #3d3d62)',
        color: 'var(--wcpp-text, #f0edf5)',
      }}
    >
      {/* 选项卡头部 */}
      <div
        className="flex items-center justify-between px-3 py-1.5 border-b select-none"
        style={{
          backgroundColor: 'var(--wcpp-header, #20203a)',
          borderColor: 'var(--wcpp-border, #3d3d62)',
        }}
      >
        <div className="flex items-center space-x-1">
          <button
            onClick={() => setActiveTab('stack')}
            className="flex items-center space-x-1 px-2.5 py-1 rounded transition"
            style={{
              backgroundColor: activeTab === 'stack' ? 'var(--wcpp-hover, rgba(94, 224, 193, 0.15))' : 'transparent',
              color: activeTab === 'stack' ? 'var(--wcpp-primary, #5ee0c1)' : 'var(--wcpp-text-muted, #a39db0)',
              fontWeight: activeTab === 'stack' ? 600 : 'normal',
            }}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>递归调用栈 ({callStack.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('variables')}
            className="flex items-center space-x-1 px-2.5 py-1 rounded transition"
            style={{
              backgroundColor: activeTab === 'variables' ? 'var(--wcpp-hover, rgba(94, 224, 193, 0.15))' : 'transparent',
              color: activeTab === 'variables' ? 'var(--wcpp-primary, #5ee0c1)' : 'var(--wcpp-text-muted, #a39db0)',
              fontWeight: activeTab === 'variables' ? 600 : 'normal',
            }}
          >
            <Variable className="w-3.5 h-3.5" />
            <span>变量观察窗</span>
          </button>
        </div>

        {/* 右侧动作区：吸附切换、深度提示、最小化 */}
        <div className="flex items-center space-x-2">
          {/* 吸附位置切换 */}
          {onDockChange && (
            <button
              onClick={() => {
                const nextPos: DebuggerDockPosition =
                  dockPosition === 'canvas-bottom' ? 'editor-bottom' : 'canvas-bottom';
                onDockChange(nextPos);
              }}
              title={
                dockPosition === 'canvas-bottom'
                  ? '当前在画布下方，点击切换吸附到「代码编辑区」下方'
                  : '当前在代码区下方，点击切换吸附到「画布区」下方'
              }
              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] border transition"
              style={{
                borderColor: 'var(--wcpp-border, #3d3d62)',
                color: 'var(--wcpp-text-muted, #a39db0)',
                backgroundColor: 'transparent',
              }}
            >
              <LayoutTemplate className="w-3 h-3" style={{ color: 'var(--wcpp-primary, #5ee0c1)' }} />
              <span className="hidden sm:inline">
                {dockPosition === 'canvas-bottom' ? '移至代码下方' : '移至画布下方'}
              </span>
            </button>
          )}

          {/* 递归深度提示 */}
          <div className="flex items-center space-x-1" style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}>
            <span>深度:</span>
            <span
              className="px-1.5 py-0.5 rounded font-bold"
              style={{
                backgroundColor: callStack.length > maxRecursionDepth * 0.8
                  ? 'rgba(239, 68, 68, 0.2)'
                  : 'var(--wcpp-header, #20203a)',
                color: callStack.length > maxRecursionDepth * 0.8
                  ? '#ef4444'
                  : 'var(--wcpp-primary, #5ee0c1)',
                border: '1px solid var(--wcpp-border, #3d3d62)',
              }}
            >
              {callStack.length} / {maxRecursionDepth}
            </span>
          </div>

          {/* 最小化按钮 */}
          {onMinimize && (
            <button
              onClick={onMinimize}
              title="最小化收起到状态底栏 (-)"
              className="p-1 rounded transition opacity-70 hover:opacity-100"
              style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 选项卡内容 */}
      <div className="flex-1 p-2.5 overflow-y-auto">
        {activeTab === 'stack' && (
          <div className="space-y-1.5">
            {callStack.length === 0 ? (
              <div className="italic p-2" style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}>
                当前调用栈为空。启动执行或单步调试时将显示层级调用链。
              </div>
            ) : (
              // 栈底在下，栈顶在上倒序渲染
              [...callStack].reverse().map((frame, idx) => {
                const depthFromTop = idx;
                const isTop = depthFromTop === 0;
                return (
                  <div
                    key={idx}
                    className="p-2 rounded border transition"
                    style={{
                      backgroundColor: isTop
                        ? 'var(--wcpp-hover, rgba(94, 224, 193, 0.15))'
                        : 'var(--wcpp-header, #20203a)',
                      borderColor: isTop
                        ? 'var(--wcpp-primary, #5ee0c1)'
                        : 'var(--wcpp-border, #3d3d62)',
                      color: 'var(--wcpp-text, #f0edf5)',
                    }}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-[10px]" style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}>
                          #{callStack.length - idx}
                        </span>
                        <span style={{ color: isTop ? 'var(--wcpp-primary, #5ee0c1)' : 'var(--wcpp-text, #f0edf5)' }}>
                          {frame.function_name}()
                        </span>
                      </div>
                      <span className="text-[10px]" style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}>
                        行 {frame.line}
                      </span>
                    </div>

                    {/* 参数与局部变量列表 */}
                    {frame.locals.length > 0 && (
                      <div
                        className="mt-1 pt-1 flex flex-wrap gap-2 text-[11px] border-t"
                        style={{ borderColor: 'var(--wcpp-border, #3d3d62)' }}
                      >
                        {frame.locals.map(([k, v], i) => (
                          <span key={i} style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}>
                            <span style={{ color: 'var(--wcpp-primary, #5ee0c1)' }}>{k}</span> = <span className="text-amber-400">{v}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'variables' && (
          <div>
            {!topFrame || topFrame.locals.length === 0 ? (
              <div className="italic p-2" style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}>
                当前作用域内暂无局部变量。
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b text-[11px]" style={{ borderColor: 'var(--wcpp-border, #3d3d62)', color: 'var(--wcpp-text-muted, #a39db0)' }}>
                    <th className="py-1 px-2 font-medium">变量名</th>
                    <th className="py-1 px-2 font-medium">当前值</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--wcpp-border, #3d3d62)' }}>
                  {topFrame.locals.map(([k, v], i) => (
                    <tr key={i} className="hover:bg-black/5 dark:hover:bg-white/5">
                      <td className="py-1.5 px-2 font-semibold" style={{ color: 'var(--wcpp-primary, #5ee0c1)' }}>{k}</td>
                      <td className="py-1.5 px-2 text-amber-400">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
