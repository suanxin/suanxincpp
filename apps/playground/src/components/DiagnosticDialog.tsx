import React, { useState, useRef, useEffect } from 'react';
import { AlertTriangle, ArrowRight, X } from 'lucide-react';

interface DiagnosticError {
  line: number;
  col: number;
  message: string;
}

interface DiagnosticDialogProps {
  error: DiagnosticError | null;
  formattedError?: string;
  onLocateLine: (line: number, col: number) => void;
  onClose: () => void;
}

export const DiagnosticDialog: React.FC<DiagnosticDialogProps> = ({
  error,
  formattedError,
  onLocateLine,
  onClose,
}) => {
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isInitialized, setIsInitialized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; startX: number; startY: number } | null>(null);

  // 初始化居中偏上位置
  useEffect(() => {
    if (error && !isInitialized) {
      const w = 480;
      const x = Math.max(20, Math.round((window.innerWidth - w) / 2));
      const y = Math.max(60, Math.round(window.innerHeight * 0.12));
      setPosition({ x, y });
      setIsInitialized(true);
    }
  }, [error, isInitialized]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setIsDragging(true);
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startX: position.x,
      startY: position.y,
    };
  };

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!dragStartRef.current) return;
      const dx = e.clientX - dragStartRef.current.mouseX;
      const dy = e.clientY - dragStartRef.current.mouseY;
      setPosition({
        x: Math.max(10, Math.min(window.innerWidth - 300, dragStartRef.current.startX + dx)),
        y: Math.max(10, Math.min(window.innerHeight - 100, dragStartRef.current.startY + dy)),
      });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      dragStartRef.current = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  if (!error) return null;

  return (
    <>
      {isDragging && (
        <div
          className="fixed inset-0 z-50 select-none cursor-move"
          style={{ background: 'transparent' }}
        />
      )}

      <div
        style={{
          position: 'fixed',
          left: `${position.x}px`,
          top: `${position.y}px`,
          width: '480px',
          maxWidth: 'calc(100vw - 32px)',
          zIndex: 45,
        }}
        className="rounded-xl overflow-hidden shadow-2xl border border-rose-500/60 bg-slate-950/95 backdrop-blur-md ring-1 ring-rose-500/30 text-xs font-mono"
      >
        {/* 标题栏 */}
        <div
          onMouseDown={handleMouseDown}
          className="flex items-center justify-between px-3 py-2 bg-rose-950/40 border-b border-rose-500/30 text-rose-200 select-none cursor-move"
        >
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="font-bold text-rose-300">C++ 诊断与运行时报错</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-rose-300 hover:bg-rose-900/40 rounded transition"
            title="关闭提示"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 错误主体内容 */}
        <div className="p-3 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-rose-900/50 text-rose-300 font-semibold border border-rose-700/50">
                <span>第 {error.line} 行</span>
                {error.col > 0 && <span>: 列 {error.col}</span>}
              </div>
              <p className="text-slate-200 text-[12px] leading-relaxed pt-1 font-sans">
                {error.message}
              </p>
            </div>

            <button
              onClick={() => onLocateLine(error.line, error.col)}
              className="flex items-center gap-1 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white font-semibold rounded-md shadow-md transition shrink-0 text-[11px]"
              title="在代码编辑器中高亮并聚焦此行"
            >
              <span>定位代码</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {/* 格式化堆栈或详情 */}
          {formattedError && (
            <div className="p-2 rounded bg-slate-900/80 border border-slate-800 text-slate-400 text-[11px] max-h-32 overflow-y-auto whitespace-pre-wrap leading-relaxed select-text font-mono">
              {formattedError}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
