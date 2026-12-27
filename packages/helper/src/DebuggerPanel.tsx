import React, { useMemo, useState } from 'react';
import type { CallStackFrame } from '@suanxin/cpp-core';
import { Layers, Variable, Minus, LayoutTemplate, X, Globe, StepForward } from 'lucide-react';
import { DebuggerDockPosition } from './utils/layoutStorage';

const GLOBAL_FRAME_NAME = '<全局>';

type VarChange =
  | { kind: 'added' }
  | { kind: 'changed'; oldValue: string };

interface DiffTracker {
  sessionId: number;
  lastStack: CallStackFrame[];
  hasSnapshot: boolean;
  lastValues: Record<string, string>;
  changes: Record<string, VarChange>;
}

function buildVarSnapshotMap(frames: CallStackFrame[]): Record<string, string> {
  const map: Record<string, string> = {};
  let funcIdx = 0;
  for (const frame of frames) {
    const scopeKey =
      frame.function_name === GLOBAL_FRAME_NAME
        ? GLOBAL_FRAME_NAME
        : `${funcIdx++}:${frame.function_name}`;
    for (const [k, v] of frame.locals) {
      map[`${scopeKey}:${k}`] = v;
    }
  }
  return map;
}

function getValueColor(val: string, isLight: boolean): React.CSSProperties {
  if (val === '<未初始化>' || val === '<越界>' || val === '<已释放>' || val === '<invalid>') {
    return {
      color: isLight ? '#b45309' : '#fb923c',
      fontStyle: 'italic',
      opacity: 0.88,
    };
  }
  if (val === 'true' || val === 'false') {
    return { color: isLight ? '#7c3aed' : '#c084fc' };
  }
  if (val === 'nullptr') {
    return { color: isLight ? '#64748b' : '#94a3b8', fontStyle: 'italic' };
  }
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    return { color: isLight ? '#047857' : '#34d399' };
  }
  if (val.startsWith('[') || val.startsWith('{') || val.startsWith('(')) {
    return { color: isLight ? '#0369a1' : '#7dd3fc' };
  }
  return { color: isLight ? '#b45309' : '#fbbf24' };
}

export interface DebuggerPanelProps {
  callStack: CallStackFrame[];
  maxRecursionDepth: number;
  dockPosition?: DebuggerDockPosition;
  onDockChange?: (pos: DebuggerDockPosition) => void;
  onMinimize?: () => void;
  /** 主题模式（compact 模式下默认跟随宿主明亮/暗色主题） */
  theme?: 'light' | 'dark';
  /** 展示形态：default 为工作台双标签版，compact 为讲义极速试跑精简变量监控版 */
  variant?: 'default' | 'compact';
  /** 当前暂停/执行到的源码行号 */
  currentLine?: number;
  /** 是否处于单步暂停状态 */
  isPaused?: boolean;
  /** 是否已执行结束（用于标注“最终值”） */
  isFinished?: boolean;
  /** 每次新一轮运行/单步/重置递增，用于清空变化高亮基线 */
  runSessionId?: number;
  /** compact 模式关闭按钮回调 */
  onClose?: () => void;
  /** 单步调试态下，允许在变量监控顶栏就近点击「下一步」 */
  canStepNext?: boolean;
  onStepNext?: () => void;
}

export const DebuggerPanel: React.FC<DebuggerPanelProps> = ({
  callStack,
  maxRecursionDepth,
  dockPosition = 'canvas-bottom',
  onDockChange,
  onMinimize,
  theme,
  variant = 'default',
  currentLine = 0,
  isPaused = false,
  isFinished = false,
  runSessionId = 0,
  onClose,
  canStepNext = false,
  onStepNext,
}) => {
  const isCompact = variant === 'compact';
  const isLight = (theme ?? (isCompact ? 'light' : 'dark')) === 'light';

  const [activeTab, setActiveTab] = useState<'stack' | 'variables'>(
    isCompact ? 'variables' : 'stack'
  );
  const [selectedFrameIndex, setSelectedFrameIndex] = useState<number | null>(null);

  // 分离全局变量帧与真实函数调用栈帧
  const { globalFrame, funcFrames } = useMemo(() => {
    let global: CallStackFrame | null = null;
    const funcs: CallStackFrame[] = [];
    for (const f of callStack) {
      if (f.function_name === GLOBAL_FRAME_NAME) {
        global = f;
      } else {
        funcs.push(f);
      }
    }
    return { globalFrame: global, funcFrames: funcs };
  }, [callStack]);

  // 跟踪上一步变量快照，精确高亮本步新增/修改的变量
  const [tracker, setTracker] = useState<DiffTracker>(() => ({
    sessionId: runSessionId,
    lastStack: callStack,
    hasSnapshot: callStack.length > 0,
    lastValues: buildVarSnapshotMap(callStack),
    changes: {},
  }));

  if (tracker.sessionId !== runSessionId) {
    const initValues = buildVarSnapshotMap(callStack);
    setTracker({
      sessionId: runSessionId,
      lastStack: callStack,
      hasSnapshot: callStack.length > 0,
      lastValues: initValues,
      changes: {},
    });
    if (selectedFrameIndex !== null) {
      setSelectedFrameIndex(null);
    }
  } else if (tracker.lastStack !== callStack) {
    const nextValues = buildVarSnapshotMap(callStack);
    const changes: Record<string, VarChange> = {};
    if (tracker.hasSnapshot && callStack.length > 0) {
      for (const [k, v] of Object.entries(nextValues)) {
        if (!(k in tracker.lastValues)) {
          changes[k] = { kind: 'added' };
        } else if (tracker.lastValues[k] !== v) {
          changes[k] = { kind: 'changed', oldValue: tracker.lastValues[k] };
        }
      }
    }
    setTracker({
      sessionId: runSessionId,
      lastStack: callStack,
      hasSnapshot: callStack.length > 0 ? true : tracker.hasSnapshot,
      lastValues: callStack.length > 0 ? nextValues : {},
      changes,
    });
    if (selectedFrameIndex !== null) {
      setSelectedFrameIndex(null);
    }
  }

  // 当前检视的函数帧（默认最顶层正在执行的函数）
  const activeFuncIdx =
    selectedFrameIndex !== null && selectedFrameIndex >= 0 && selectedFrameIndex < funcFrames.length
      ? selectedFrameIndex
      : funcFrames.length - 1;
  const inspectedFrame = activeFuncIdx >= 0 ? funcFrames[activeFuncIdx] : null;
  const hasMultiFrames = funcFrames.length > 1;

  // 若栈帧降回 <= 1 层，compact 模式下自动切回变量页避免停在无意义的调用栈页
  const effectiveTab = isCompact && !hasMultiFrames ? 'variables' : activeTab;

  // ── Compact 模式：专为讲义「极速试跑」上下同屏设计的清爽变量监控窗 ──
  if (isCompact) {
    const surfaceBg = isLight ? '#ffffff' : '#080c14';
    const headerBg = isLight ? '#f8fafc' : '#0f172a';
    const borderCol = isLight ? '#e2e8f0' : '#1e293b';
    const textMain = isLight ? '#0f172a' : '#e2e8f0';
    const textMuted = isLight ? '#64748b' : '#94a3b8';
    const primaryCol = isLight ? '#007a62' : '#5ee0c1';
    const changedBg = isLight ? 'rgba(245, 158, 11, 0.14)' : 'rgba(245, 158, 11, 0.18)';
    const addedBg = isLight ? 'rgba(16, 185, 129, 0.11)' : 'rgba(16, 185, 129, 0.16)';

    const renderVarRows = (
      vars: [string, string][],
      scopeKey: string
    ) => (
      <table
        className="w-full text-left border-collapse font-mono text-[12px]"
        style={{ width: '100%', borderCollapse: 'collapse' }}
      >
        <tbody>
          {vars.map(([name, val]) => {
            const change = tracker.changes[`${scopeKey}:${name}`];
            const rowBg =
              change?.kind === 'changed'
                ? changedBg
                : change?.kind === 'added'
                  ? addedBg
                  : 'transparent';
            return (
              <tr
                key={`${scopeKey}:${name}`}
                style={{
                  backgroundColor: rowBg,
                  borderBottom: `1px solid ${borderCol}`,
                  transition: 'background-color 0.2s ease',
                }}
              >
                <td
                  style={{
                    width: '1%',
                    minWidth: '88px',
                    maxWidth: '220px',
                    padding: '5px 18px 5px 10px',
                    fontWeight: 600,
                    color: primaryCol,
                    verticalAlign: 'top',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                  title={name}
                >
                  <span>{name}</span>
                  {change?.kind === 'added' && (
                    <span
                      style={{
                        marginLeft: '5px',
                        padding: '0 4px',
                        borderRadius: '3px',
                        fontSize: '9px',
                        fontWeight: 700,
                        backgroundColor: isLight ? 'rgba(16, 185, 129, 0.18)' : 'rgba(16, 185, 129, 0.25)',
                        color: isLight ? '#047857' : '#6ee7b7',
                      }}
                    >
                      新
                    </span>
                  )}
                </td>
                <td
                  style={{
                    width: 'auto',
                    padding: '5px 10px',
                    verticalAlign: 'top',
                    wordBreak: 'break-word',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  <span style={{ ...getValueColor(val, isLight), fontWeight: change ? 700 : 500 }}>
                    {val}
                  </span>
                  {change?.kind === 'changed' && change.oldValue.length <= 18 && (
                    <span
                      style={{
                        marginLeft: '6px',
                        fontSize: '10px',
                        color: textMuted,
                        textDecoration: 'line-through',
                        opacity: 0.78,
                      }}
                      title={`上一步的值: ${change.oldValue}`}
                    >
                      {change.oldValue}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );

    const hasAnyLocal = !!(inspectedFrame && inspectedFrame.locals.length > 0);
    const hasAnyGlobal = !!(globalFrame && globalFrame.locals.length > 0);
    const inspectedScopeKey = inspectedFrame
      ? `${activeFuncIdx}:${inspectedFrame.function_name}`
      : '';

    return (
      <div
        className="flex flex-col h-full font-mono select-text transition-colors duration-200"
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          width: '100%',
          backgroundColor: surfaceBg,
          color: textMain,
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        {/* 精简头部 */}
        <div
          className="flex items-center justify-between px-3 py-1.5 border-b shrink-0 select-none"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '5px 10px',
            backgroundColor: headerBg,
            borderBottom: `1px solid ${borderCol}`,
            color: textMain,
            fontSize: '12px',
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <Variable size={13} style={{ color: primaryCol, flexShrink: 0 }} />
            <span style={{ fontWeight: 600, fontSize: '12px' }}>变量监控</span>
            {inspectedFrame && (
              <span
                className="truncate"
                style={{
                  fontSize: '11px',
                  color: textMuted,
                  padding: '0 6px',
                  borderRadius: '999px',
                  backgroundColor: isLight ? '#eef2f6' : 'rgba(255,255,255,0.06)',
                  border: `1px solid ${borderCol}`,
                }}
              >
                {inspectedFrame.function_name}()
                {isPaused && currentLine > 0
                  ? ` · 将执行第 ${currentLine} 行`
                  : isFinished
                    ? ' · 最终值'
                    : inspectedFrame.line > 0
                      ? ` · 行 ${inspectedFrame.line}`
                      : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canStepNext && onStepNext && (
              <button
                type="button"
                onClick={onStepNext}
                title="执行下一条语句 (F10)"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  padding: '2px 8px',
                  fontSize: '11px',
                  fontWeight: 600,
                  borderRadius: '5px',
                  backgroundColor: isLight ? '#0284c7' : '#0369a1',
                  color: '#ffffff',
                  border: '1px solid #0284c7',
                  cursor: 'pointer',
                  lineHeight: 1.4,
                }}
              >
                <StepForward size={11} />
                <span>下一步</span>
              </button>
            )}
            {hasMultiFrames && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  borderRadius: '5px',
                  padding: '1px',
                  border: `1px solid ${borderCol}`,
                  backgroundColor: surfaceBg,
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveTab('variables')}
                  style={{
                    padding: '1px 6px',
                    fontSize: '10px',
                    fontWeight: 600,
                    borderRadius: '4px',
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor:
                      effectiveTab === 'variables'
                        ? isLight ? '#007a62' : '#334155'
                        : 'transparent',
                    color:
                      effectiveTab === 'variables'
                        ? isLight ? '#ffffff' : '#6ee7b7'
                        : textMuted,
                  }}
                >
                  变量
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('stack')}
                  style={{
                    padding: '1px 6px',
                    fontSize: '10px',
                    fontWeight: 600,
                    borderRadius: '4px',
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor:
                      effectiveTab === 'stack'
                        ? isLight ? '#007a62' : '#334155'
                        : 'transparent',
                    color:
                      effectiveTab === 'stack'
                        ? isLight ? '#ffffff' : '#6ee7b7'
                        : textMuted,
                  }}
                >
                  调用栈 ({funcFrames.length})
                </button>
              </div>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                title="收起变量监控"
                style={{
                  backgroundColor: 'transparent',
                  border: 'none',
                  color: textMuted,
                  cursor: 'pointer',
                  padding: '2px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* 内容区 */}
        <div
          style={{
            flex: '1 1 0%',
            minHeight: 0,
            overflowY: 'auto',
            boxSizing: 'border-box',
          }}
        >
          {effectiveTab === 'stack' && hasMultiFrames ? (
            <div style={{ padding: '6px 8px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
              {[...funcFrames].reverse().map((frame, revIdx) => {
                const realIdx = funcFrames.length - 1 - revIdx;
                const isTop = revIdx === 0;
                const isSelected = realIdx === activeFuncIdx;
                return (
                  <button
                    key={realIdx}
                    type="button"
                    onClick={() => {
                      setSelectedFrameIndex(realIdx);
                      setActiveTab('variables');
                    }}
                    style={{
                      textAlign: 'left',
                      width: '100%',
                      padding: '6px 8px',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      border: `1px solid ${isSelected ? primaryCol : borderCol}`,
                      backgroundColor: isSelected
                        ? isLight ? 'rgba(0, 122, 98, 0.07)' : 'rgba(94, 224, 193, 0.12)'
                        : headerBg,
                      color: textMain,
                      fontFamily: 'inherit',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 600 }}>
                      <span style={{ color: isTop ? primaryCol : textMain }}>
                        #{realIdx + 1} {frame.function_name}()
                      </span>
                      <span style={{ color: textMuted, fontWeight: 400 }}>
                        行 {frame.line}
                      </span>
                    </div>
                    {frame.locals.length > 0 && (
                      <div style={{ marginTop: '3px', fontSize: '11px', color: textMuted, display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {frame.locals.slice(0, 6).map(([k, v], i) => (
                          <span key={i}>
                            <span style={{ color: primaryCol }}>{k}</span>={v}
                          </span>
                        ))}
                        {frame.locals.length > 6 && <span>…共 {frame.locals.length} 个</span>}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ) : !hasAnyLocal && !hasAnyGlobal ? (
            <div
              style={{
                padding: '12px',
                fontSize: '12px',
                fontStyle: 'italic',
                color: textMuted,
              }}
            >
              {funcFrames.length === 0
                ? '点击上方「单步」或「慢速跟随」，这里将实时显示每个变量的当前值。'
                : '当前作用域暂未声明变量，继续单步执行即可观察变化。'}
            </div>
          ) : (
            <div>
              {hasAnyLocal && inspectedFrame && (
                <div>
                  {hasAnyGlobal && (
                    <div
                      style={{
                        padding: '3px 10px',
                        fontSize: '10px',
                        fontWeight: 600,
                        color: textMuted,
                        backgroundColor: headerBg,
                        borderBottom: `1px solid ${borderCol}`,
                      }}
                    >
                      局部变量 · {inspectedFrame.function_name}() ({inspectedFrame.locals.length})
                    </div>
                  )}
                  {renderVarRows(inspectedFrame.locals, inspectedScopeKey)}
                </div>
              )}

              {hasAnyGlobal && globalFrame && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 10px',
                      fontSize: '10px',
                      fontWeight: 600,
                      color: textMuted,
                      backgroundColor: headerBg,
                      borderBottom: `1px solid ${borderCol}`,
                    }}
                  >
                    <Globe size={11} style={{ color: primaryCol }} />
                    <span>全局变量 ({globalFrame.locals.length})</span>
                  </div>
                  {renderVarRows(globalFrame.locals, GLOBAL_FRAME_NAME)}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Default 模式：完整工作台 (SuanxinCPPRunner) 兼容保留，同时补全全局变量与准确深度 ──
  const topFrame = funcFrames.length > 0 ? funcFrames[funcFrames.length - 1] : null;
  const topScopeKey = topFrame ? `${funcFrames.length - 1}:${topFrame.function_name}` : '';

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
            <span>递归调用栈 ({funcFrames.length})</span>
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
                backgroundColor: funcFrames.length > maxRecursionDepth * 0.8
                  ? 'rgba(239, 68, 68, 0.2)'
                  : 'var(--wcpp-header, #20203a)',
                color: funcFrames.length > maxRecursionDepth * 0.8
                  ? '#ef4444'
                  : 'var(--wcpp-primary, #5ee0c1)',
                border: '1px solid var(--wcpp-border, #3d3d62)',
              }}
            >
              {funcFrames.length} / {maxRecursionDepth}
            </span>
          </div>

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
            {funcFrames.length === 0 ? (
              <div className="italic p-2" style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}>
                当前调用栈为空。启动执行或单步调试时将显示层级调用链。
              </div>
            ) : (
              [...funcFrames].reverse().map((frame, idx) => {
                const isTop = idx === 0;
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
                          #{funcFrames.length - idx}
                        </span>
                        <span style={{ color: isTop ? 'var(--wcpp-primary, #5ee0c1)' : 'var(--wcpp-text, #f0edf5)' }}>
                          {frame.function_name}()
                        </span>
                      </div>
                      <span className="text-[10px]" style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}>
                        行 {frame.line}
                      </span>
                    </div>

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
          <div className="space-y-3">
            {(!topFrame || topFrame.locals.length === 0) && (!globalFrame || globalFrame.locals.length === 0) ? (
              <div className="italic p-2" style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}>
                当前作用域内暂无局部变量或全局变量。
              </div>
            ) : (
              <>
                {topFrame && topFrame.locals.length > 0 && (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b text-[11px]" style={{ borderColor: 'var(--wcpp-border, #3d3d62)', color: 'var(--wcpp-text-muted, #a39db0)' }}>
                        <th className="py-1 px-2 font-medium">变量名 ({topFrame.function_name})</th>
                        <th className="py-1 px-2 font-medium">当前值</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--wcpp-border, #3d3d62)' }}>
                      {topFrame.locals.map(([k, v], i) => {
                        const change = tracker.changes[`${topScopeKey}:${k}`];
                        return (
                          <tr
                            key={i}
                            style={{
                              backgroundColor: change?.kind === 'changed'
                                ? 'rgba(245, 158, 11, 0.14)'
                                : change?.kind === 'added'
                                  ? 'rgba(16, 185, 129, 0.12)'
                                  : 'transparent',
                            }}
                          >
                            <td className="py-1.5 px-2 font-semibold" style={{ color: 'var(--wcpp-primary, #5ee0c1)' }}>{k}</td>
                            <td className="py-1.5 px-2 break-all" style={getValueColor(v, false)}>{v}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}

                {globalFrame && globalFrame.locals.length > 0 && (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b text-[11px]" style={{ borderColor: 'var(--wcpp-border, #3d3d62)', color: 'var(--wcpp-text-muted, #a39db0)' }}>
                        <th className="py-1 px-2 font-medium">全局变量</th>
                        <th className="py-1 px-2 font-medium">当前值</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--wcpp-border, #3d3d62)' }}>
                      {globalFrame.locals.map(([k, v], i) => {
                        const change = tracker.changes[`${GLOBAL_FRAME_NAME}:${k}`];
                        return (
                          <tr
                            key={i}
                            style={{
                              backgroundColor: change?.kind === 'changed'
                                ? 'rgba(245, 158, 11, 0.14)'
                                : change?.kind === 'added'
                                  ? 'rgba(16, 185, 129, 0.12)'
                                  : 'transparent',
                            }}
                          >
                            <td className="py-1.5 px-2 font-semibold" style={{ color: 'var(--wcpp-primary, #5ee0c1)' }}>{k}</td>
                            <td className="py-1.5 px-2 break-all" style={getValueColor(v, false)}>{v}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
