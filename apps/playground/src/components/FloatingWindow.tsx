import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Minus, Square, Copy, X } from 'lucide-react';
import { WindowGeometry } from '../utils/layoutStorage';

interface FloatingWindowProps {
  title: string;
  icon?: React.ReactNode;
  subtitle?: React.ReactNode;
  headerExtra?: React.ReactNode;
  initialGeometry: WindowGeometry;
  isOpen: boolean;
  onClose: () => void;
  onMinimize: () => void;
  onGeometryChange?: (geometry: WindowGeometry) => void;
  children: React.ReactNode;
}

export const FloatingWindow: React.FC<FloatingWindowProps> = ({
  title,
  icon,
  subtitle,
  headerExtra,
  initialGeometry,
  isOpen,
  onClose,
  onMinimize,
  onGeometryChange,
  children,
}) => {
  const [geometry, setGeometry] = useState<WindowGeometry>(initialGeometry);
  const [isMaximized, setIsMaximized] = useState(false);
  const [preMaxGeometry, setPreMaxGeometry] = useState<WindowGeometry>(initialGeometry);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);

  const dragStartRef = useRef<{ mouseX: number; mouseY: number; startX: number; startY: number } | null>(null);
  const resizeStartRef = useRef<{ mouseX: number; mouseY: number; startW: number; startH: number } | null>(null);
  const geometryRef = useRef<WindowGeometry>(geometry);
  geometryRef.current = geometry;

  // 当 initialGeometry 变动时同步更新
  useEffect(() => {
    setGeometry(initialGeometry);
  }, [initialGeometry.x, initialGeometry.y, initialGeometry.width, initialGeometry.height]);

  // 处理拖拽位移
  const handleTitleMouseDown = (e: React.MouseEvent) => {
    if (isMaximized) return; // 最大化状态下不可拖动
    if ((e.target as HTMLElement).closest('button')) return; // 点击按钮时不触发拖拽

    setIsDragging(true);
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startX: geometry.x,
      startY: geometry.y,
    };
  };

  // 处理右下角拉伸缩放
  const handleResizeMouseDown = (e: React.MouseEvent) => {
    if (isMaximized) return;
    e.stopPropagation();
    e.preventDefault();

    setIsResizing(true);
    resizeStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startW: geometry.width,
      startH: geometry.height,
    };
  };

  // 全局鼠标移动与释放监听
  useEffect(() => {
    if (!isDragging && !isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging && dragStartRef.current) {
        const dx = e.clientX - dragStartRef.current.mouseX;
        const dy = e.clientY - dragStartRef.current.mouseY;
        const maxLeft = Math.max(10, window.innerWidth - geometryRef.current.width - 10);
        const maxTop = Math.max(10, window.innerHeight - geometryRef.current.height - 40);

        const newX = Math.min(Math.max(10, dragStartRef.current.startX + dx), maxLeft);
        const newY = Math.min(Math.max(10, dragStartRef.current.startY + dy), maxTop);

        setGeometry((prev) => ({
          ...prev,
          x: Math.round(newX),
          y: Math.round(newY),
        }));
      } else if (isResizing && resizeStartRef.current) {
        const dw = e.clientX - resizeStartRef.current.mouseX;
        const dh = e.clientY - resizeStartRef.current.mouseY;

        const newW = Math.max(340, Math.min(window.innerWidth - 20, resizeStartRef.current.startW + dw));
        const newH = Math.max(220, Math.min(window.innerHeight - 60, resizeStartRef.current.startH + dh));

        setGeometry((prev) => ({
          ...prev,
          width: Math.round(newW),
          height: Math.round(newH),
        }));
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setIsResizing(false);
      dragStartRef.current = null;
      resizeStartRef.current = null;
      onGeometryChange?.(geometryRef.current);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, isResizing, onGeometryChange]);

  const toggleMaximize = useCallback(() => {
    if (isMaximized) {
      setGeometry(preMaxGeometry);
      setIsMaximized(false);
      onGeometryChange?.(preMaxGeometry);
    } else {
      setPreMaxGeometry(geometry);
      const maxGeo: WindowGeometry = {
        x: 20,
        y: 20,
        width: window.innerWidth - 40,
        height: window.innerHeight - 80,
      };
      setGeometry(maxGeo);
      setIsMaximized(true);
      onGeometryChange?.(maxGeo);
    }
  }, [isMaximized, geometry, preMaxGeometry, onGeometryChange]);

  if (!isOpen) return null;

  return (
    <>
      {/* 拖动或缩放时的全屏透明遮罩（防止丢失鼠标事件） */}
      {(isDragging || isResizing) && (
        <div
          className={`fixed inset-0 z-50 select-none ${
            isDragging ? 'cursor-move' : 'cursor-nwse-resize'
          }`}
          style={{ background: 'transparent' }}
        />
      )}

      {/* 浮窗实体 */}
      <div
        style={{
          position: 'fixed',
          left: `${geometry.x}px`,
          top: `${geometry.y}px`,
          width: `${geometry.width}px`,
          height: `${geometry.height}px`,
          zIndex: 40,
          backgroundColor: 'var(--wcpp-surface, #1a1a2e)',
          borderColor: 'var(--wcpp-border, #3d3d62)',
          color: 'var(--wcpp-text, #f0edf5)',
        }}
        className="flex flex-col rounded-xl overflow-hidden shadow-2xl border backdrop-blur-md transition-shadow ring-1 ring-white/10"
      >
        {/* 标题栏（可拖拽区域） */}
        <div
          onMouseDown={handleTitleMouseDown}
          onDoubleClick={toggleMaximize}
          className="flex items-center justify-between px-3 py-2 border-b select-none cursor-move shrink-0 transition-colors"
          style={{
            backgroundColor: 'var(--wcpp-header, #20203a)',
            borderColor: 'var(--wcpp-border, #3d3d62)',
            color: 'var(--wcpp-text, #f0edf5)',
          }}
        >
          {/* 左侧：图标与标题 */}
          <div className="flex items-center space-x-2 min-w-0 pointer-events-none">
            {icon && <span className="shrink-0" style={{ color: 'var(--wcpp-primary, #5ee0c1)' }}>{icon}</span>}
            <span className="font-semibold text-xs truncate">
              {title}
            </span>
            {subtitle && (
              <span className="text-[11px] truncate opacity-70">
                {subtitle}
              </span>
            )}
          </div>

          {/* 右侧：额外工具与窗口动作按钮 */}
          <div
            className="flex items-center space-x-1 shrink-0 ml-2"
            onMouseDown={(e) => e.stopPropagation()}
          >
            {headerExtra}
            {headerExtra && (
              <div
                className="w-px h-3.5 mx-1 opacity-50"
                style={{ backgroundColor: 'var(--wcpp-border, #3d3d62)' }}
              />
            )}

            {/* 最小化按钮 */}
            <button
              onClick={onMinimize}
              title="最小化到底边栏"
              className="p-1 rounded transition opacity-70 hover:opacity-100"
              style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>

            {/* 最大化 / 还原按钮 */}
            <button
              onClick={toggleMaximize}
              title={isMaximized ? '还原窗口' : '最大化窗口'}
              className="p-1 rounded transition opacity-70 hover:opacity-100"
              style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}
            >
              {isMaximized ? (
                <Copy className="w-3.5 h-3.5 rotate-180" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
            </button>

            {/* 关闭按钮 */}
            <button
              onClick={onClose}
              title="关闭 (Esc)"
              className="p-1 rounded transition opacity-70 hover:opacity-100 hover:text-rose-400"
              style={{ color: 'var(--wcpp-text-muted, #a39db0)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 窗体内容区 */}
        <div className="flex-1 min-h-0 overflow-hidden relative flex flex-col">
          {children}
        </div>

        {/* 右下角调整尺寸抓手（非最大化时显示） */}
        {!isMaximized && (
          <div
            onMouseDown={handleResizeMouseDown}
            title="拖动调整窗口大小"
            className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize z-50 flex items-center justify-center group"
          >
            <div className="w-2 h-2 border-r-2 border-b-2 border-slate-500 group-hover:border-emerald-400 transition-colors" />
          </div>
        )}
      </div>
    </>
  );
};
