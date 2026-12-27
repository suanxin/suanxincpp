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
}

export const Terminal: React.FC<TerminalProps> = ({
  output,
  isWaitingForInput,
  onSendInput,
  onClear,
  onMinimize,
  onClose,
  hideHeader = false,
}) => {
  const [currentLineInput, setCurrentLineInput] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const hiddenTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const visibleInputRef = useRef<HTMLInputElement | null>(null);

  // 当输出更新或等待输入时，自动滚屏到底部
  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [output, currentLineInput, isWaitingForInput, autoScroll]);

  // 当进入等待输入状态时，自动让可见输入框或隐藏输入框获得焦点
  useEffect(() => {
    if (isWaitingForInput) {
      if (visibleInputRef.current) {
        visibleInputRef.current.focus();
      } else if (hiddenTextareaRef.current) {
        hiddenTextareaRef.current.focus();
      }
    }
  }, [isWaitingForInput]);

  // 点击控制台任意区域，自动让输入框获得焦点（若正在选中文本复制则不抢焦点）
  const handleContainerClick = () => {
    if (window.getSelection() && window.getSelection()!.toString().length > 0) {
      return;
    }
    if (isWaitingForInput && visibleInputRef.current) {
      visibleInputRef.current.focus();
    } else if (hiddenTextareaRef.current) {
      hiddenTextareaRef.current.focus();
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
    if (!isWaitingForInput) {
      // 程序未在等待输入时，按键忽略或只允许清空
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      // 用户按下了 Enter 回车，提交当前整行
      commitInput(currentLineInput);
    }
  };

  // 接收文本变更
  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    // 如果包含换行符（例如直接粘贴了多行数据），立即将换行前的内容提交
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

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      setAutoScroll(true);
    }
  };

  return (
    <div
      onClick={handleContainerClick}
      className={`relative flex flex-col h-full ${
        hideHeader ? '' : 'rounded-lg shadow-md border'
      } overflow-hidden font-mono text-xs cursor-text select-text`}
      style={{
        backgroundColor: 'var(--wcpp-code-bg, #080c14)',
        borderColor: 'var(--wcpp-border, #3d3d62)',
        color: 'var(--wcpp-code-text, #f0edf5)',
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

      {/* 顶栏控制条（仅在独立嵌入模式下显示，浮窗模式由 FloatingWindow 统管顶栏） */}
      {!hideHeader && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center justify-between px-3 py-1.5 border-b shrink-0 select-none cursor-default"
          style={{
            backgroundColor: 'var(--wcpp-header, #20203a)',
            borderColor: 'var(--wcpp-border, #3d3d62)',
            color: 'var(--wcpp-text, #f0edf5)',
          }}
        >
          <div className="flex items-center space-x-2 min-w-0">
            <TermIcon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--wcpp-primary, #5ee0c1)' }} />
            <span className="font-semibold">控制台</span>
            <span className="text-[11px] opacity-70 hidden sm:inline">
              (Dev-C++ 终端模式)
            </span>

            {/* 实时状态指示 */}
            {isWaitingForInput ? (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold animate-pulse shrink-0 border"
                style={{
                  backgroundColor: 'var(--wcpp-hover, rgba(94, 224, 193, 0.2))',
                  borderColor: 'var(--wcpp-primary, #5ee0c1)',
                  color: 'var(--wcpp-primary, #5ee0c1)',
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: 'var(--wcpp-primary, #5ee0c1)' }} />
                正在等待键盘输入 (cin/scanf)...
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] shrink-0 border"
                style={{
                  backgroundColor: 'var(--wcpp-input-bg, rgba(255,255,255,0.06))',
                  borderColor: 'var(--wcpp-border, #3d3d62)',
                  color: 'var(--wcpp-text-muted, #a39db0)',
                }}
              >
                就绪
              </span>
            )}
          </div>

          <div className="flex items-center space-x-1.5 shrink-0">
            <button
              type="button"
              onClick={scrollToBottom}
              title="滚到底部"
              className="p-1 rounded transition opacity-70 hover:opacity-100 hover:text-white hover:bg-slate-800/60 cursor-pointer"
              style={{
                backgroundColor: 'transparent',
                border: 'none',
                boxShadow: 'none',
                color: 'var(--wcpp-text-muted, #a39db0)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                lineHeight: 1,
              }}
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClear}
              title="清空终端"
              className="p-1 rounded transition opacity-70 hover:opacity-100 hover:text-rose-400 hover:bg-slate-800/60 cursor-pointer"
              style={{
                backgroundColor: 'transparent',
                border: 'none',
                boxShadow: 'none',
                color: 'var(--wcpp-text-muted, #a39db0)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                lineHeight: 1,
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            {onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                title="最小化"
                className="p-1 rounded transition opacity-70 hover:opacity-100 hover:text-white hover:bg-slate-800/60 cursor-pointer"
                style={{
                  backgroundColor: 'transparent',
                  border: 'none',
                  boxShadow: 'none',
                  color: 'var(--wcpp-text-muted, #a39db0)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  lineHeight: 1,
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
                className="p-1 rounded transition opacity-70 hover:opacity-100 hover:text-rose-400 hover:bg-slate-800/60 cursor-pointer"
                style={{
                  backgroundColor: 'transparent',
                  border: 'none',
                  boxShadow: 'none',
                  color: 'var(--wcpp-text-muted, #a39db0)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  lineHeight: 1,
                }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 终端主视窗（经典黑框：文字与输入光标浑然一体） */}
      <div
        ref={scrollRef}
        onScroll={() => {
          if (!scrollRef.current) return;
          const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
          const isAtBottom = scrollHeight - (scrollTop + clientHeight) < 25;
          setAutoScroll(isAtBottom);
        }}
        className="flex-1 min-h-0 p-3 overflow-y-auto terminal-scroll leading-relaxed"
        style={{ color: 'var(--wcpp-code-text, #f0edf5)' }}
      >
        {output.length === 0 && !isWaitingForInput && (
          <div className="italic select-none" style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}>
            [控制台就绪] 点击上方「运行」执行程序。若代码中有 cin / scanf，光标将在此处闪烁等待输入。
          </div>
        )}

        {/* 已经输出的历史文本 */}
        <span className="whitespace-pre-wrap break-all font-mono text-[12.5px]">
          {output}
        </span>

        {/* 等待输入中的行内光标与即时打字流 */}
        {isWaitingForInput && (
          <span className="inline font-mono text-[12.5px]">
            {/* 用户正在敲入的文字（高亮显示） */}
            <span className="text-emerald-300 font-semibold bg-emerald-950/40 rounded px-0.5">
              {currentLineInput}
            </span>
            {/* 经典 Dev-C++ 闪烁块状光标 */}
            <span
              className="inline-block w-2 h-4 bg-emerald-400 align-middle ml-0.5 animate-pulse shadow-sm shadow-emerald-400/50"
              style={{ animationDuration: '0.8s' }}
            />
          </span>
        )}
      </div>

      {/* 等待输入时的专属高对比度交互输入条 */}
      {isWaitingForInput && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-2 px-3 py-2 border-t shrink-0 select-none"
          style={{
            backgroundColor: 'var(--wcpp-header, #18182e)',
            borderColor: 'var(--wcpp-primary, #5ee0c1)',
          }}
        >
          <span
            className="font-mono text-xs font-bold shrink-0 flex items-center gap-1"
            style={{ color: 'var(--wcpp-primary, #5ee0c1)' }}
          >
            <span>输入 &gt;</span>
          </span>
          <input
            ref={visibleInputRef}
            type="text"
            value={currentLineInput}
            onChange={(e) => setCurrentLineInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitInput(currentLineInput);
              }
            }}
            placeholder="请在此输入数据，敲击 Enter 或点击发送..."
            className="flex-1 bg-black/40 text-emerald-300 placeholder-slate-500 border rounded px-2 py-1 outline-none font-mono text-xs transition focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400/40"
            style={{
              borderColor: 'var(--wcpp-border, #3d3d62)',
            }}
            autoFocus
          />
          <button
            type="button"
            onClick={() => commitInput(currentLineInput)}
            className="px-2.5 py-1 text-xs font-semibold rounded text-slate-950 transition active:scale-95 shadow-sm cursor-pointer hover:brightness-110"
            style={{
              backgroundColor: 'var(--wcpp-primary, #5ee0c1)',
              border: 'none',
              boxShadow: 'none',
            }}
            title="提交输入内容 (Enter)"
          >
            发送 (Enter)
          </button>
        </div>
      )}
    </div>
  );
};
