import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal as TermIcon, Trash2, ArrowDown, Minus, X } from 'lucide-react';

export interface TerminalProps {
  output: string;
  isWaitingForInput: boolean;
  onSendInput: (text: string) => void;
  onClear: () => void;
  onMinimize?: () => void;
  onClose?: () => void;
  hideHeader?: boolean;
  borderless?: boolean;
  theme?: 'light' | 'dark';
}

export const Terminal: React.FC<TerminalProps> = ({
  output,
  isWaitingForInput,
  onSendInput,
  onClear,
  onMinimize,
  onClose,
  hideHeader = false,
  borderless = false,
  theme: controlledTheme,
}) => {
  const [currentLineInput, setCurrentLineInput] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const hiddenTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // 主题模式解析：默认明亮 (light)
  const isLight = (controlledTheme ?? (() => {
    try {
      const saved = localStorage.getItem('suanxincpp-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light';
  })()) === 'light';

  // 当输出更新或等待输入时，自动滚屏到底部
  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [output, currentLineInput, isWaitingForInput, autoScroll]);

  // 当进入等待输入状态时，自动让隐藏输入框获得焦点，支持直接在控制台打字回车
  useEffect(() => {
    if (isWaitingForInput && hiddenTextareaRef.current) {
      hiddenTextareaRef.current.focus({ preventScroll: true });
    }
  }, [isWaitingForInput]);

  // 点击控制台任意区域，自动让隐藏输入框获得焦点（若正在选中文本复制则不抢焦点）
  const handleContainerClick = () => {
    if (window.getSelection() && window.getSelection()!.toString().length > 0) {
      return;
    }
    if (hiddenTextareaRef.current) {
      hiddenTextareaRef.current.focus({ preventScroll: true });
    }
  };

  // 提交当前输入行或多行粘贴内容
  const commitInput = useCallback((text: string) => {
    const textToSend = text.endsWith('\n') ? text : text + '\n';
    onSendInput(textToSend);
    setCurrentLineInput('');
    if (hiddenTextareaRef.current) {
      hiddenTextareaRef.current.value = '';
    }
  }, [onSendInput]);

  // 键盘输入拦截（Enter 换行即提交）
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!isWaitingForInput) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      commitInput(currentLineInput);
    }
  };

  // 接收文本变更
  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    if (val.includes('\n')) {
      commitInput(val);
    } else {
      setCurrentLineInput(val);
    }
  };

  // 处理直接在终端中粘贴多行数据
  const handlePaste = (e: React.ClipboardEvent) => {
    if (!isWaitingForInput) return;
    const pasted = e.clipboardData.getData('text');
    if (pasted) {
      e.preventDefault();
      commitInput(pasted);
    }
  };

  // 手动滚到底部
  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      setAutoScroll(true);
    }
  };

  return (
    <div
      onClick={handleContainerClick}
      className={`flex flex-col h-full overflow-hidden font-mono select-text transition-colors duration-200 ${
        borderless ? '' : 'border rounded-lg shadow-sm'
      }`}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
        backgroundColor: isLight ? '#ffffff' : 'var(--suanxincpp-code-bg, var(--wcpp-code-bg, #080c14))',
        borderColor: borderless ? 'transparent' : isLight ? '#e2e8f0' : 'var(--suanxincpp-border, var(--wcpp-border, #3d3d62))',
        color: isLight ? '#0f172a' : 'var(--suanxincpp-code-text, var(--wcpp-code-text, #f0edf5))',
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {/* 隐藏的真实输入框（负责吸收键盘焦点、输入法及粘贴事件） */}
      <textarea
        ref={hiddenTextareaRef}
        value={currentLineInput}
        onChange={handleTextareaChange}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '1px',
          height: '1px',
          opacity: 0,
          padding: 0,
          margin: 0,
          border: 'none',
          outline: 'none',
          resize: 'none',
        }}
        tabIndex={-1}
        aria-hidden="true"
      />

      {/* 顶栏控制条 */}
      {!hideHeader && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center justify-between px-3 py-1.5 border-b shrink-0 select-none cursor-default"
          style={{
            backgroundColor: isLight ? '#f8fafc' : 'var(--suanxincpp-header, var(--wcpp-header, #20203a))',
            borderColor: isLight ? '#e2e8f0' : 'var(--suanxincpp-border, var(--wcpp-border, #3d3d62))',
            color: isLight ? '#334155' : 'var(--suanxincpp-text, var(--wcpp-text, #f0edf5))',
          }}
        >
          <div className="flex items-center space-x-2 min-w-0">
            <TermIcon className="w-3.5 h-3.5 shrink-0" style={{ color: isLight ? '#007a62' : 'var(--suanxincpp-primary, var(--wcpp-primary, #5ee0c1))' }} />
            <span className="font-semibold text-xs">控制台</span>
            <span className="text-[11px] opacity-70 hidden sm:inline">
              (终端交互)
            </span>

            {/* 实时状态指示 */}
            {isWaitingForInput ? (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold animate-pulse shrink-0 border"
                style={{
                  backgroundColor: isLight ? 'rgba(0, 122, 98, 0.1)' : 'var(--suanxincpp-hover, rgba(94, 224, 193, 0.2))',
                  borderColor: isLight ? '#007a62' : 'var(--suanxincpp-primary, #5ee0c1)',
                  color: isLight ? '#007a62' : 'var(--suanxincpp-primary, #5ee0c1)',
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: isLight ? '#007a62' : 'var(--suanxincpp-primary, #5ee0c1)' }} />
                等待输入 (cin)
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] shrink-0 border"
                style={{
                  backgroundColor: isLight ? '#f1f5f9' : 'rgba(255,255,255,0.06)',
                  borderColor: isLight ? '#cbd5e1' : 'var(--suanxincpp-border, #3d3d62)',
                  color: isLight ? '#64748b' : 'var(--suanxincpp-text-muted, #a39db0)',
                }}
              >
                就绪
              </span>
            )}
          </div>

          <div className="flex items-center space-x-1 shrink-0">
            <button
              type="button"
              onClick={scrollToBottom}
              title="滚到底部"
              className="p-1 rounded transition opacity-70 hover:opacity-100 cursor-pointer"
              style={{
                backgroundColor: 'transparent',
                border: 'none',
                color: isLight ? '#475569' : 'var(--suanxincpp-text-muted, #a39db0)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClear}
              title="清空控制台"
              className="p-1 rounded transition opacity-70 hover:opacity-100 hover:text-rose-500 cursor-pointer"
              style={{
                backgroundColor: 'transparent',
                border: 'none',
                color: isLight ? '#475569' : 'var(--suanxincpp-text-muted, #a39db0)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            {onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                title="最小化"
                className="p-1 rounded transition opacity-70 hover:opacity-100 cursor-pointer"
                style={{
                  backgroundColor: 'transparent',
                  border: 'none',
                  color: isLight ? '#475569' : 'var(--suanxincpp-text-muted, #a39db0)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                title="关闭"
                className="p-1 rounded transition opacity-70 hover:opacity-100 hover:text-rose-500 cursor-pointer"
                style={{
                  backgroundColor: 'transparent',
                  border: 'none',
                  color: isLight ? '#475569' : 'var(--suanxincpp-text-muted, #a39db0)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 终端主视窗 */}
      <div
        ref={scrollRef}
        onScroll={() => {
          if (!scrollRef.current) return;
          const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
          const isAtBottom = scrollHeight - (scrollTop + clientHeight) < 25;
          setAutoScroll(isAtBottom);
        }}
        className="flex-1 min-h-0 p-3 overflow-y-auto terminal-scroll leading-relaxed"
        style={{
          flex: '1 1 0%',
          minHeight: 0,
          height: '100%',
          padding: '12px',
          overflowY: 'auto',
          boxSizing: 'border-box',
          color: isLight ? '#0f172a' : 'var(--suanxincpp-code-text, #f0edf5)',
          backgroundColor: isLight ? '#ffffff' : 'transparent',
        }}
      >
        {output.length === 0 && !isWaitingForInput && (
          <div className="italic select-none" style={{ color: isLight ? '#94a3b8' : 'var(--suanxincpp-text-muted, #a39db0)' }}>
            [控制台就绪] 点击上方「运行」执行程序。若代码中有 cin / scanf，可直接在此打字并按 Enter 输入。
          </div>
        )}

        {/* 已经输出的历史文本 */}
        <span className="whitespace-pre-wrap break-all font-mono text-[12.5px]">
          {output}
        </span>

        {/* 等待输入中的行内光标与即时打字流 */}
        {isWaitingForInput && (
          <span className="inline font-mono text-[12.5px]">
            <span
              className="font-semibold rounded px-0.5"
              style={{
                backgroundColor: isLight ? 'rgba(0, 122, 98, 0.12)' : 'rgba(16, 185, 129, 0.25)',
                color: isLight ? '#007a62' : '#6ee7b7',
              }}
            >
              {currentLineInput}
            </span>
            <span
              className="inline-block w-2 h-4 align-middle ml-0.5 animate-pulse"
              style={{
                backgroundColor: isLight ? '#007a62' : '#34d399',
                animationDuration: '0.8s',
              }}
            />
            {currentLineInput.length === 0 && (
              <span
                className="ml-1.5 text-[11px] italic select-none"
                style={{ color: isLight ? '#64748b' : '#94a3b8' }}
              >
                (请直接输入数据并按 Enter)
              </span>
            )}
          </span>
        )}
      </div>
    </div>
  );
};

export default Terminal;
