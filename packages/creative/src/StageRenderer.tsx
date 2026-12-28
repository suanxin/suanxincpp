import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { DrawCommand } from '@suanxin/cpp-core';
import { Grid, ZoomIn, ZoomOut, RotateCcw, Volume2, VolumeX, Download } from 'lucide-react';
import { sharedAudioEngine } from './AudioEngine';

export interface CanvasPreset {
  id: string;
  label: string;
  category: 'portrait' | 'landscape' | 'other';
  w: number;
  h: number;
}

export const STAGE_PRESETS: CanvasPreset[] = [
  // 移动端竖屏预设
  { id: 'iphone', label: '390 × 844 (手机视窗 - iPhone)', category: 'portrait', w: 390, h: 844 },
  { id: 'android', label: '412 × 915 (手机视窗 - Android)', category: 'portrait', w: 412, h: 915 },
  { id: 'm-sd', label: '540 × 960 (竖屏 9:16 标清)', category: 'portrait', w: 540, h: 960 },
  { id: 'm-hd', label: '720 × 1280 (竖屏 9:16 高清 HD)', category: 'portrait', w: 720, h: 1280 },
  // 桌面端横屏预设
  { id: 'default', label: '600 × 380 (默认经典)', category: 'landscape', w: 600, h: 380 },
  { id: 'svga', label: '800 × 600 (经典 4:3)', category: 'landscape', w: 800, h: 600 },
  { id: 'qhd', label: '960 × 540 (16:9 标清)', category: 'landscape', w: 960, h: 540 },
  { id: 'hd', label: '1280 × 720 (16:9 720p HD)', category: 'landscape', w: 1280, h: 720 },
  // 正方形预设
  { id: 'square', label: '760 × 760 (1:1 正方 - 几何/艺术)', category: 'other', w: 760, h: 760 },
];

export interface TurtleState {
  x: number;
  y: number;
  heading: number; // 0 = 向右(东), 90 = 向上(北)
  visible: boolean;
  layer: number;
}

export interface StageRendererProps {
  commands: DrawCommand[];
  onClear?: () => void;
  width?: number;
  height?: number;
  hideHeader?: boolean;
  zoomMode?: 'fit' | number;
  assets?: Record<string, string>;
  resolveAssetPath?: (path: string) => string;
  onMouseMove?: (x: number, y: number) => void;
  onMouseDown?: (button: number) => void;
  onMouseUp?: (button: number) => void;
  onKeyDown?: (keyCode: number, keyChar: string) => void;
  onKeyUp?: (keyCode: number, keyChar?: string) => void;
}

interface OffscreenLayer {
  id: number;
  zIndex: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

interface DrawStyleState {
  fillColor: string;
  isNoFill: boolean;
  strokeColor: string;
  strokeWeight: number;
  lastStrokeWeight: number;
}

const DEFAULT_STYLE: DrawStyleState = {
  fillColor: '#3b82f6',
  isNoFill: false,
  strokeColor: '#ffffff',
  strokeWeight: 2,
  lastStrokeWeight: 2,
};

// 单张物理画布总像素安全上限（约 2048 × 2048），防止手机端（特别是 iOS Safari）多图层内存溢出
const MAX_PHYSICAL_PIXELS = 4_194_304;

function computeSafeDpr(w: number, h: number): number {
  const raw = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const capped = Math.min(raw, 2);
  const maxByArea = Math.sqrt(MAX_PHYSICAL_PIXELS / Math.max(1, w * h));
  return Math.max(1, Math.min(capped, maxByArea));
}

function resolveColor(params?: number[], payload?: string): string {
  if (payload && payload.trim().length > 0) return payload.trim();
  if (params && params.length >= 4) {
    const r = Math.round(params[0]);
    const g = Math.round(params[1]);
    const b = Math.round(params[2]);
    const a = params[3] > 1 ? Math.max(0, Math.min(1, params[3] / 255)) : Math.max(0, Math.min(1, params[3]));
    return a < 0.999 ? `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})` : `rgb(${r}, ${g}, ${b})`;
  }
  if (params && params.length >= 3) {
    return `rgb(${Math.round(params[0])}, ${Math.round(params[1])}, ${Math.round(params[2])})`;
  }
  if (params && params.length >= 1) {
    const g = Math.round(params[0]);
    return `rgb(${g}, ${g}, ${g})`;
  }
  return '#ffffff';
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}

function drawTurtleIcon(ctx: CanvasRenderingContext2D, turtle: TurtleState): void {
  if (!turtle.visible) return;
  ctx.save();
  ctx.translate(turtle.x, turtle.y);
  // heading: 0=右, 90=上 -> Canvas 顺时针旋转取负弧度
  ctx.rotate((-turtle.heading * Math.PI) / 180);

  // 小尾巴（朝左后方）
  ctx.beginPath();
  ctx.moveTo(-7.5, -1.6);
  ctx.lineTo(-11.5, 0);
  ctx.lineTo(-7.5, 1.6);
  ctx.closePath();
  ctx.fillStyle = '#6ee7b7';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#064e3b';
  ctx.stroke();

  // 四只小脚 / 鳍（前脚略向前倾，后脚略向后倾）
  const legs: Array<[number, number, number, number, number]> = [
    [4, -7.2, 3.2, 2.0, -0.45],
    [4, 7.2, 3.2, 2.0, 0.45],
    [-5.5, -6.5, 2.8, 1.9, 0.4],
    [-5.5, 6.5, 2.8, 1.9, -0.4],
  ];
  for (const [lx, ly, rx, ry, rot] of legs) {
    ctx.beginPath();
    ctx.ellipse(lx, ly, rx, ry, rot, 0, Math.PI * 2);
    ctx.fillStyle = '#6ee7b7';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#064e3b';
    ctx.stroke();
  }

  // 小海龟头部（朝 +x 前进方向）
  ctx.beginPath();
  ctx.arc(9.8, 0, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = '#6ee7b7';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#064e3b';
  ctx.stroke();

  // 龟壳主体
  ctx.beginPath();
  ctx.ellipse(-0.5, 0, 8, 6.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#10b981';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#064e3b';
  ctx.stroke();

  // 龟壳花纹（中心六边形盾片与放射线）
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = -0.5 + Math.cos(a) * 3.8;
    const py = Math.sin(a) * 3.1;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = '#047857';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(-0.5 + Math.cos(a) * 3.8, Math.sin(a) * 3.1);
    ctx.lineTo(-0.5 + Math.cos(a) * 7.6, Math.sin(a) * 6.1);
    ctx.stroke();
  }

  // 两只小眼睛，明确指示前方
  ctx.fillStyle = '#022c22';
  ctx.beginPath();
  ctx.arc(11.3, -1.7, 1.0, 0, Math.PI * 2);
  ctx.arc(11.3, 1.7, 1.0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export const StageRenderer: React.FC<StageRendererProps> = ({
  commands,
  onClear: _onClear,
  width = 600,
  height = 380,
  hideHeader = false,
  zoomMode: propZoomMode,
  assets,
  resolveAssetPath,
  onMouseMove,
  onMouseDown,
  onMouseUp,
  onKeyDown,
  onKeyUp,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const resolvePath = useCallback(
    (rawPath: string) => {
      const trimmed = rawPath.trim().replace(/^(\.\/|\.\\)/, '');
      if (assets?.[trimmed]) return assets[trimmed];
      const basename = trimmed.split(/[\\/]/).pop() || '';
      if (assets?.[basename]) return assets[basename];
      if (resolveAssetPath) return resolveAssetPath(rawPath);
      return rawPath;
    },
    [assets, resolveAssetPath]
  );

  const [showGrid, setShowGrid] = useState(true);
  const [muted, setMuted] = useState(() => sharedAudioEngine.isMuted());
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: width, h: height });

  useEffect(() => {
    setCanvasSize({ w: width, h: height });
  }, [width, height]);

  const [zoomMode, setZoomMode] = useState<'fit' | number>(() =>
    propZoomMode !== undefined ? propZoomMode : 'fit'
  );
  const [fitScale, setFitScale] = useState<number>(1);

  useEffect(() => {
    if (propZoomMode !== undefined) {
      setZoomMode(propZoomMode);
    }
  }, [propZoomMode]);

  // 离屏分层与增量执行状态
  const layersRef = useRef<Map<number, OffscreenLayer>>(new Map());
  const activeLayerIdRef = useRef<number>(1);
  const styleRef = useRef<DrawStyleState>({ ...DEFAULT_STYLE });
  const turtleRef = useRef<TurtleState>({
    x: width / 2,
    y: height / 2,
    heading: 0,
    visible: false,
    layer: 2,
  });
  const lastExecutedIndexRef = useRef<number>(0);
  const lastAudioIndexRef = useRef<number>(0);
  const sizeRef = useRef<{ w: number; h: number; dpr: number }>({
    w: width,
    h: height,
    dpr: computeSafeDpr(width, height),
  });

  // 监听容器尺寸，自适应缩放比
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let rafId: number | null = null;
    const calcScale = () => {
      if (!container || container.clientWidth <= 0 || container.clientHeight <= 0) return;
      const pad = hideHeader ? 0 : 28;
      const availW = Math.max(container.clientWidth - pad, 30);
      const availH = Math.max(container.clientHeight - pad, 30);
      const scale = Math.min(availW / canvasSize.w, availH / canvasSize.h);
      if (!Number.isFinite(scale) || scale <= 0) return;
      const snapped = !hideHeader && scale >= 0.96 && scale <= 1.04 ? 1.0 : Math.round(scale * 1000) / 1000;
      setFitScale((prev) => (Math.abs(prev - snapped) < 0.005 ? prev : snapped));
    };

    calcScale();
    const observer = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(calcScale);
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [canvasSize, hideHeader]);

  const currentScale = zoomMode === 'fit' ? fitScale : zoomMode;
  const displayWidth = Math.round(canvasSize.w * currentScale);
  const displayHeight = Math.round(canvasSize.h * currentScale);

  const getOrCreateLayer = useCallback((id: number, zIndex?: number): OffscreenLayer => {
    const existing = layersRef.current.get(id);
    if (existing) {
      if (zIndex !== undefined) existing.zIndex = zIndex;
      return existing;
    }
    const { w, h, dpr } = sizeRef.current;
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(w * dpr));
    off.height = Math.max(1, Math.round(h * dpr));
    const ctx = off.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.imageSmoothingEnabled = true;
    const layer: OffscreenLayer = {
      id,
      zIndex: zIndex !== undefined ? zIndex : id * 10,
      canvas: off,
      ctx,
    };
    layersRef.current.set(id, layer);
    return layer;
  }, []);

  const resetAllLayers = useCallback((w: number, h: number) => {
    layersRef.current.clear();
    activeLayerIdRef.current = 1;
    styleRef.current = { ...DEFAULT_STYLE };
    turtleRef.current = {
      x: w / 2,
      y: h / 2,
      heading: 0,
      visible: false,
      layer: 2,
    };
  }, []);

  const compositeMainCanvas = useCallback(() => {
    const main = mainCanvasRef.current;
    if (!main) return;
    const ctx = main.getContext('2d');
    if (!ctx) return;

    const { w, h, dpr } = sizeRef.current;
    const targetPW = Math.max(1, Math.round(w * dpr));
    const targetPH = Math.max(1, Math.round(h * dpr));
    if (main.width !== targetPW || main.height !== targetPH) {
      main.width = targetPW;
      main.height = targetPH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, h);

    const sorted = Array.from(layersRef.current.values()).sort((a, b) => a.zIndex - b.zIndex);
    for (const layer of sorted) {
      ctx.drawImage(layer.canvas, 0, 0, w, h);
    }

    drawTurtleIcon(ctx, turtleRef.current);
  }, []);

  const executeSlice = useCallback(
    (slice: DrawCommand[], startIndex: number, playAudio: boolean) => {
      const { w, h } = sizeRef.current;

      for (let i = 0; i < slice.length; i++) {
        const cmd = slice[i];
        const globalIdx = startIndex + i;

        if (typeof cmd === 'string') {
          if (cmd === 'NoFill') styleRef.current.isNoFill = true;
          else if (cmd === 'NoStroke') styleRef.current.strokeWeight = 0;
          else if (cmd === 'Clear' || cmd === 'ClearAll') {
            layersRef.current.clear();
          }
          continue;
        }

        if (cmd.Clear !== undefined || cmd.ClearAll !== undefined) {
          layersRef.current.clear();
          continue;
        }

        if (cmd.HostSyscall) {
          const { action, params, payload } = cmd.HostSyscall;

          // 音频指令：仅在新到达时触发一次，画布缩放重绘时不重复播放
          if (action.startsWith('music_')) {
            if (playAudio && globalIdx >= lastAudioIndexRef.current) {
              if (action === 'music_load') {
                try {
                  const [rawPath, id] = JSON.parse(payload);
                  const resolvedUrl = resolvePath(rawPath);
                  sharedAudioEngine.handleCommand(action, params, JSON.stringify([resolvedUrl, id]));
                } catch {
                  sharedAudioEngine.handleCommand(action, params, payload);
                }
              } else {
                sharedAudioEngine.handleCommand(action, params, payload);
              }
              lastAudioIndexRef.current = globalIdx + 1;
            }
            continue;
          }

          if (action === 'image_load') {
            try {
              const [rawPath, id] = JSON.parse(payload);
              const url = resolvePath(rawPath);
              let img = imageCacheRef.current.get(id);
              if (!img || img.src !== url) {
                img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => {
                  compositeMainCanvas();
                };
                img.src = url;
                imageCacheRef.current.set(id, img);
              }
            } catch {}
            continue;
          }

          if (action === 'canvas' && params.length >= 2) {
            const newW = Math.max(1, Math.round(params[0]));
            const newH = Math.max(1, Math.round(params[1]));
            if (newW !== sizeRef.current.w || newH !== sizeRef.current.h) {
              setCanvasSize({ w: newW, h: newH });
            }
            continue;
          }

          if (action === 'layer' && params.length >= 1) {
            const id = Math.round(params[0]);
            activeLayerIdRef.current = id;
            const z = params.length >= 2 ? Math.round(params[1]) : undefined;
            getOrCreateLayer(id, z);
            continue;
          }

          if (action === 'clear') {
            if (params.length >= 1) {
              const id = Math.round(params[0]);
              const target = layersRef.current.get(id);
              if (target) {
                target.ctx.clearRect(0, 0, w, h);
              }
            } else {
              layersRef.current.clear();
            }
            continue;
          }

          if (action === 'turtle_state' && params.length >= 3) {
            turtleRef.current = {
              x: params[0],
              y: params[1],
              heading: params[2],
              visible: params.length > 3 ? params[3] > 0.5 : turtleRef.current.visible,
              layer: params.length > 4 ? Math.round(params[4]) : turtleRef.current.layer,
            };
            continue;
          }

          if (action === 'color') {
            const c = resolveColor(params, payload);
            styleRef.current.strokeColor = c;
            styleRef.current.fillColor = c;
            styleRef.current.isNoFill = false;
            if (styleRef.current.strokeWeight <= 0) {
              styleRef.current.strokeWeight = Math.max(1, styleRef.current.lastStrokeWeight);
            }
            continue;
          }

          if (action === 'stroke') {
            styleRef.current.strokeColor = resolveColor(params, payload);
            if (styleRef.current.strokeWeight <= 0) {
              styleRef.current.strokeWeight = Math.max(1, styleRef.current.lastStrokeWeight);
            }
            continue;
          }

          if (action === 'noStroke') {
            styleRef.current.strokeWeight = 0;
            continue;
          }

          if (action === 'fill') {
            styleRef.current.isNoFill = false;
            styleRef.current.fillColor = resolveColor(params, payload);
            continue;
          }

          if (action === 'noFill') {
            styleRef.current.isNoFill = true;
            continue;
          }

          if (action === 'width' && params.length >= 1) {
            const sw = Math.max(0, params[0]);
            styleRef.current.strokeWeight = sw;
            if (sw > 0) styleRef.current.lastStrokeWeight = sw;
            continue;
          }

          // ── 以下均为实际落笔绘制动作，按需创建当前图层 ──
          const layer = getOrCreateLayer(activeLayerIdRef.current);
          const ctx = layer.ctx;
          const style = styleRef.current;

          if (action === 'image_draw' && params.length >= 3) {
            const [sx, sy, dw, dh, angle] = params;
            const img = imageCacheRef.current.get(payload);
            if (img && img.complete && img.naturalWidth > 0) {
              const targetW = dw > 0 ? dw : img.naturalWidth;
              const targetH = dh > 0 ? dh : img.naturalHeight;
              if (angle && Math.abs(angle) > 0.001) {
                ctx.save();
                ctx.translate(sx, sy);
                ctx.rotate((-angle * Math.PI) / 180);
                ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
                ctx.restore();
              } else {
                ctx.drawImage(img, sx - targetW / 2, sy - targetH / 2, targetW, targetH);
              }
            }
            continue;
          }

          if (action === 'bg') {
            ctx.fillStyle = resolveColor(params, payload);
            ctx.fillRect(0, 0, w, h);
          } else if (action === 'line' && params.length >= 4) {
            if (style.strokeWeight > 0) {
              ctx.strokeStyle = style.strokeColor;
              ctx.lineWidth = style.strokeWeight;
              ctx.beginPath();
              ctx.moveTo(params[0], params[1]);
              ctx.lineTo(params[2], params[3]);
              ctx.stroke();
            }
          } else if (action === 'dot' && params.length >= 3) {
            ctx.fillStyle = style.strokeWeight > 0 ? style.strokeColor : style.fillColor;
            ctx.beginPath();
            ctx.arc(params[0], params[1], Math.max(0.5, params[2]), 0, Math.PI * 2);
            ctx.fill();
          } else if (action === 'rect' && params.length >= 4) {
            const [rx, ry, rw, rh] = params;
            const radius = params.length >= 5 ? params[4] : 0;
            if (radius > 0) {
              traceRoundedRect(ctx, rx, ry, rw, rh, radius);
              if (!style.isNoFill) {
                ctx.fillStyle = style.fillColor;
                ctx.fill();
              }
              if (style.strokeWeight > 0) {
                ctx.strokeStyle = style.strokeColor;
                ctx.lineWidth = style.strokeWeight;
                ctx.stroke();
              }
            } else {
              if (!style.isNoFill) {
                ctx.fillStyle = style.fillColor;
                ctx.fillRect(rx, ry, rw, rh);
              }
              if (style.strokeWeight > 0) {
                ctx.strokeStyle = style.strokeColor;
                ctx.lineWidth = style.strokeWeight;
                ctx.strokeRect(rx, ry, rw, rh);
              }
            }
          } else if (action === 'circle' && params.length >= 3) {
            ctx.beginPath();
            ctx.arc(params[0], params[1], Math.max(0, params[2]), 0, Math.PI * 2);
            if (!style.isNoFill) {
              ctx.fillStyle = style.fillColor;
              ctx.fill();
            }
            if (style.strokeWeight > 0) {
              ctx.strokeStyle = style.strokeColor;
              ctx.lineWidth = style.strokeWeight;
              ctx.stroke();
            }
          } else if (action === 'ellipse' && params.length >= 4) {
            ctx.beginPath();
            ctx.ellipse(params[0], params[1], Math.max(0, params[2]), Math.max(0, params[3]), 0, 0, Math.PI * 2);
            if (!style.isNoFill) {
              ctx.fillStyle = style.fillColor;
              ctx.fill();
            }
            if (style.strokeWeight > 0) {
              ctx.strokeStyle = style.strokeColor;
              ctx.lineWidth = style.strokeWeight;
              ctx.stroke();
            }
          } else if (action === 'arc' && params.length >= 5) {
            const [cx, cy, r, startDeg, sweepDeg] = params;
            const a1 = (startDeg * Math.PI) / 180;
            const a2 = ((startDeg + sweepDeg) * Math.PI) / 180;
            const ccw = sweepDeg < 0;
            ctx.beginPath();
            if (!style.isNoFill) {
              ctx.moveTo(cx, cy);
              ctx.arc(cx, cy, Math.max(0, r), a1, a2, ccw);
              ctx.closePath();
              ctx.fillStyle = style.fillColor;
              ctx.fill();
            } else {
              ctx.arc(cx, cy, Math.max(0, r), a1, a2, ccw);
            }
            if (style.strokeWeight > 0) {
              ctx.strokeStyle = style.strokeColor;
              ctx.lineWidth = style.strokeWeight;
              ctx.stroke();
            }
          } else if (action === 'qbezier' && params.length >= 6) {
            ctx.beginPath();
            ctx.moveTo(params[0], params[1]);
            ctx.quadraticCurveTo(params[2], params[3], params[4], params[5]);
            if (!style.isNoFill) {
              ctx.fillStyle = style.fillColor;
              ctx.fill();
            }
            if (style.strokeWeight > 0) {
              ctx.strokeStyle = style.strokeColor;
              ctx.lineWidth = style.strokeWeight;
              ctx.stroke();
            }
          } else if (action === 'bezier' && params.length >= 8) {
            ctx.beginPath();
            ctx.moveTo(params[0], params[1]);
            ctx.bezierCurveTo(params[2], params[3], params[4], params[5], params[6], params[7]);
            if (!style.isNoFill) {
              ctx.fillStyle = style.fillColor;
              ctx.fill();
            }
            if (style.strokeWeight > 0) {
              ctx.strokeStyle = style.strokeColor;
              ctx.lineWidth = style.strokeWeight;
              ctx.stroke();
            }
          } else if (action === 'polygon' && params.length >= 6) {
            ctx.beginPath();
            ctx.moveTo(params[0], params[1]);
            for (let k = 2; k + 1 < params.length; k += 2) {
              ctx.lineTo(params[k], params[k + 1]);
            }
            ctx.closePath();
            if (!style.isNoFill) {
              ctx.fillStyle = style.fillColor;
              ctx.fill();
            }
            if (style.strokeWeight > 0) {
              ctx.strokeStyle = style.strokeColor;
              ctx.lineWidth = style.strokeWeight;
              ctx.stroke();
            }
          } else if (action === 'text' && params.length >= 2) {
            const [tx, ty] = params;
            const fontSize = params.length >= 3 ? Math.max(8, params[2]) : 16;
            const content = payload || '';
            ctx.font = `${fontSize}px "JetBrains Mono", system-ui, -apple-system, sans-serif`;
            ctx.textBaseline = 'middle';
            ctx.fillStyle = style.isNoFill ? style.strokeColor : style.fillColor;
            ctx.fillText(content, tx, ty);
          }
        }
      }
    },
    [getOrCreateLayer, resolvePath, compositeMainCanvas]
  );

  // 增量执行新指令并合成主画布
  useEffect(() => {
    const isFreshReset =
      commands.length === 0 ||
      (commands.length === 1 &&
        (commands[0] === 'Clear' ||
          (typeof commands[0] === 'object' && commands[0] !== null && 'Clear' in commands[0])));

    if (isFreshReset || commands.length < lastExecutedIndexRef.current) {
      resetAllLayers(sizeRef.current.w, sizeRef.current.h);
      lastExecutedIndexRef.current = 0;
      lastAudioIndexRef.current = 0;
      if (isFreshReset) {
        sharedAudioEngine.stopAll();
        lastExecutedIndexRef.current = commands.length;
        compositeMainCanvas();
        return;
      }
    }

    const start = lastExecutedIndexRef.current;
    if (start < commands.length) {
      executeSlice(commands.slice(start), start, true);
      lastExecutedIndexRef.current = commands.length;
    }
    compositeMainCanvas();
  }, [commands, executeSlice, resetAllLayers, compositeMainCanvas]);

  // 画布尺寸变动时重建离屏画布并重放画面（不重放音频）
  useEffect(() => {
    const dpr = computeSafeDpr(canvasSize.w, canvasSize.h);
    sizeRef.current = { w: canvasSize.w, h: canvasSize.h, dpr };
    resetAllLayers(canvasSize.w, canvasSize.h);
    if (commands.length > 0) {
      executeSlice(commands, 0, false);
    }
    lastExecutedIndexRef.current = commands.length;
    compositeMainCanvas();
  }, [canvasSize, commands, executeSlice, resetAllLayers, compositeMainCanvas]);

  // 统一鼠标与手机触控坐标映射（Pointer Events）
  const mapPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0, Math.min(canvasSize.w, ((e.clientX - rect.left) * canvasSize.w) / rect.width));
    const y = Math.max(0, Math.min(canvasSize.h, ((e.clientY - rect.top) * canvasSize.h) / rect.height));
    return { x, y };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = mapPointer(e);
    if (!pt) return;
    setPointerPos({ x: Math.round(pt.x), y: Math.round(pt.y) });
    onMouseMove?.(pt.x, pt.y);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    sharedAudioEngine.unlock();
    containerRef.current?.focus({ preventScroll: true });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unsupported
    }
    const pt = mapPointer(e);
    if (pt) {
      setPointerPos({ x: Math.round(pt.x), y: Math.round(pt.y) });
      onMouseMove?.(pt.x, pt.y);
    }
    onMouseDown?.(e.button);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    onMouseUp?.(e.button);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    sharedAudioEngine.unlock();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    onKeyDown?.(e.keyCode, e.key);
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyUp?.(e.keyCode, e.key);
  };

  const handleToggleMute = () => {
    sharedAudioEngine.unlock();
    const next = !muted;
    setMuted(next);
    sharedAudioEngine.setMuted(next);
  };

  const handleExportPng = () => {
    const main = mainCanvasRef.current;
    if (!main) return;
    const url = main.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `suanxincpp-${Date.now()}.png`;
    a.click();
  };

  const handleSelectPreset = (val: string) => {
    const found = STAGE_PRESETS.find((p) => `${p.w}x${p.h}` === val);
    if (found) {
      setCanvasSize({ w: found.w, h: found.h });
      setZoomMode('fit');
    }
  };

  const zoomPercent = Math.round(currentScale * 100);

  return (
    <div
      className={`relative flex flex-col w-full h-full min-h-0 min-w-0 overflow-hidden select-none ${
        hideHeader ? 'bg-transparent border-0' : 'bg-slate-900 border border-slate-800 rounded-lg shadow-md'
      }`}
    >
      {!hideHeader && (
        <div className="flex items-center justify-between px-3 py-1.5 bg-slate-800/90 border-b border-slate-700/60 text-xs text-slate-300 shrink-0 select-none">
          <div className="flex items-center space-x-2 min-w-0">
            <span className="font-semibold text-emerald-400 shrink-0">创意舞台</span>

            <div className="flex items-center gap-1 bg-slate-950/80 border border-slate-700/80 rounded px-1.5 py-0.5">
              <select
                value={
                  STAGE_PRESETS.some((p) => p.w === canvasSize.w && p.h === canvasSize.h)
                    ? `${canvasSize.w}x${canvasSize.h}`
                    : 'custom'
                }
                onChange={(e) => handleSelectPreset(e.target.value)}
                className="bg-transparent text-emerald-300 font-mono text-[11px] outline-none cursor-pointer"
                title="切换画布尺寸"
              >
                <optgroup label="手机竖屏" className="bg-slate-900 text-slate-400">
                  {STAGE_PRESETS.filter((p) => p.category === 'portrait').map((p) => (
                    <option key={p.id} value={`${p.w}x${p.h}`} className="bg-slate-900 text-slate-200">
                      {p.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="电脑横屏" className="bg-slate-900 text-slate-400">
                  {STAGE_PRESETS.filter((p) => p.category === 'landscape').map((p) => (
                    <option key={p.id} value={`${p.w}x${p.h}`} className="bg-slate-900 text-slate-200">
                      {p.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="正方形" className="bg-slate-900 text-slate-400">
                  {STAGE_PRESETS.filter((p) => p.category === 'other').map((p) => (
                    <option key={p.id} value={`${p.w}x${p.h}`} className="bg-slate-900 text-slate-200">
                      {p.label}
                    </option>
                  ))}
                </optgroup>
                {!STAGE_PRESETS.some((p) => p.w === canvasSize.w && p.h === canvasSize.h) && (
                  <option value="custom" className="bg-slate-900 text-slate-400">
                    {canvasSize.w} × {canvasSize.h}
                  </option>
                )}
              </select>
            </div>

            {pointerPos && (
              <span className="font-mono text-cyan-300 bg-slate-950/80 px-1.5 py-0.5 rounded border border-cyan-800/40 text-[11px] hidden md:inline">
                X: {pointerPos.x}, Y: {pointerPos.y}
              </span>
            )}
          </div>

          <div className="flex items-center space-x-1.5">
            <div className="flex items-center bg-slate-950/70 border border-slate-700/60 rounded px-1 py-0.5 space-x-1">
              <button
                onClick={() => setZoomMode(Math.max(0.25, Math.round((currentScale - 0.15) * 100) / 100))}
                title="缩小"
                className="p-0.5 hover:text-emerald-300 hover:bg-slate-800 rounded transition"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setZoomMode('fit')}
                title="自适应窗口"
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition ${
                  zoomMode === 'fit'
                    ? 'bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {zoomMode === 'fit' ? `适应 ${zoomPercent}%` : `${zoomPercent}%`}
              </button>
              <button
                onClick={() => setZoomMode(Math.min(3.0, Math.round((currentScale + 0.15) * 100) / 100))}
                title="放大"
                className="p-0.5 hover:text-emerald-300 hover:bg-slate-800 rounded transition"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setZoomMode(1.0)}
                title="原始 100%"
                className="p-0.5 text-slate-400 hover:text-cyan-300 hover:bg-slate-800 rounded transition"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>

            <button
              onClick={handleToggleMute}
              title={muted ? '开启声音' : '静音'}
              className={`p-1 rounded border transition ${
                muted
                  ? 'text-slate-500 border-transparent hover:text-slate-300'
                  : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={() => setShowGrid(!showGrid)}
              title="切换参考网格"
              className={`p-1 rounded border transition ${
                showGrid
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={handleExportPng}
              title="导出高清图片 (PNG)"
              className="p-1 text-slate-400 hover:text-cyan-300 hover:bg-slate-800 rounded transition"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        className={`relative flex-1 w-full min-h-0 min-w-0 outline-none ${
          zoomMode === 'fit' ? 'overflow-hidden' : 'overflow-auto'
        } ${hideHeader ? 'bg-transparent p-0' : 'bg-slate-950/80 p-3'} flex select-none`}
      >
        <div
          className={`relative shrink-0 ${
            hideHeader ? 'border-0 shadow-none' : 'rounded border border-slate-700/80 shadow-2xl'
          } bg-slate-950 m-auto`}
          style={{
            width: `${displayWidth}px`,
            height: `${displayHeight}px`,
          }}
        >
          <canvas
            ref={mainCanvasRef}
            onPointerMove={handlePointerMove}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => setPointerPos(null)}
            className="w-full h-full block rounded"
            style={{ touchAction: 'none' }}
          />

          {showGrid && (
            <div
              className="absolute inset-0 pointer-events-none rounded"
              style={{
                backgroundImage: `
                  linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px),
                  linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)
                `,
                backgroundSize: `${Math.max(10, Math.round(40 * currentScale))}px ${Math.max(
                  10,
                  Math.round(40 * currentScale)
                )}px`,
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default StageRenderer;
