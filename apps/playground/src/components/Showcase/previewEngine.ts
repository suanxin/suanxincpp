import type { DrawCommand } from '../../worker/types';
import PreviewWorker from './preview.worker.ts?worker&inline';
// @ts-ignore - Vite ?url asset import resolved on main thread for inline blob workers
import bundledCreativeWasmUrl from '../../../../../packages/creative/src/wasm/pkg/suanxincpp_creative_bg.wasm?url';

export interface ShowcasePreview {
  kind: 'canvas' | 'console';
  dataUrl?: string;
  lines?: string[];
  hasError?: boolean;
}

interface PendingJob {
  id: string;
  source: string;
  defaultInput?: string;
  resolve: (preview: ShowcasePreview) => void;
}

const previewCache = new Map<string, ShowcasePreview>();
const inflightMap = new Map<string, Promise<ShowcasePreview>>();
const jobQueue: PendingJob[] = [];

let sharedWorker: Worker | null = null;
let isProcessing = false;
let nextRequestId = 1;

function resolvePreviewWasmUrl(): string | undefined {
  const raw = bundledCreativeWasmUrl;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^(https?:|data:|blob:|file:)/i.test(trimmed)) return trimmed;
  if (
    typeof window !== 'undefined' &&
    window.location &&
    typeof window.location.href === 'string' &&
    !window.location.href.startsWith('blob:')
  ) {
    try {
      return new URL(trimmed, window.location.href).href;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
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

interface OffscreenLayer {
  id: number;
  zIndex: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  hasPainted: boolean;
}

/**
 * 将引擎输出的 DrawCommand[] 在离屏 Canvas 上光栅化为缩略图。
 * 若动画在末尾清空了动态图层（如滚珠轴承 / 倒计时），自动保留最后一个有内容的画帧。
 */
function renderDrawCommandsToDataUrl(commands: DrawCommand[]): string | null {
  if (typeof document === 'undefined' || !commands || commands.length === 0) return null;

  let canvasW = 600;
  let canvasH = 380;
  for (const cmd of commands) {
    if (typeof cmd !== 'string' && cmd.HostSyscall?.action === 'canvas' && cmd.HostSyscall.params.length >= 2) {
      canvasW = Math.max(1, Math.round(cmd.HostSyscall.params[0]));
      canvasH = Math.max(1, Math.round(cmd.HostSyscall.params[1]));
      break;
    }
  }

  // 缩略图输出尺寸上限（16:9 卡片清晰显示且极省内存）
  const maxDim = 480;
  const scale = Math.min(1, maxDim / Math.max(canvasW, canvasH));
  const outW = Math.max(1, Math.round(canvasW * scale));
  const outH = Math.max(1, Math.round(canvasH * scale));

  const layers = new Map<number, OffscreenLayer>();
  let activeLayerId = 1;
  const style = {
    fillColor: '#3b82f6',
    isNoFill: false,
    strokeColor: '#ffffff',
    strokeWeight: 2,
    lastStrokeWeight: 2,
  };

  let totalPaintedShapes = 0;
  let hasBackground = false;
  let lastGoodSnapshot: HTMLCanvasElement | null = null;

  const getOrCreateLayer = (id: number, zIndex?: number): OffscreenLayer => {
    const existing = layers.get(id);
    if (existing) {
      if (zIndex !== undefined) existing.zIndex = zIndex;
      return existing;
    }
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const layer: OffscreenLayer = {
      id,
      zIndex: zIndex !== undefined ? zIndex : id * 10,
      canvas: c,
      ctx,
      hasPainted: false,
    };
    layers.set(id, layer);
    return layer;
  };

  const compositeInto = (target: HTMLCanvasElement) => {
    const ctx = target.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, outW, outH);
    const sorted = Array.from(layers.values()).sort((a, b) => a.zIndex - b.zIndex);
    for (const l of sorted) {
      ctx.drawImage(l.canvas, 0, 0, outW, outH);
    }
  };

  const captureSnapshot = () => {
    if (totalPaintedShapes <= 0 && !hasBackground) return;
    if (!lastGoodSnapshot) {
      lastGoodSnapshot = document.createElement('canvas');
      lastGoodSnapshot.width = outW;
      lastGoodSnapshot.height = outH;
    }
    compositeInto(lastGoodSnapshot);
  };

  let shapesSinceLastClear = 0;

  for (const cmd of commands) {
    if (typeof cmd === 'string') {
      if (cmd === 'NoFill') style.isNoFill = true;
      else if (cmd === 'NoStroke') style.strokeWeight = 0;
      else if (cmd === 'Clear' || cmd === 'ClearAll') {
        if (shapesSinceLastClear > 0) captureSnapshot();
        layers.clear();
        shapesSinceLastClear = 0;
      }
      continue;
    }

    if (cmd.Clear !== undefined || cmd.ClearAll !== undefined) {
      if (shapesSinceLastClear > 0) captureSnapshot();
      layers.clear();
      shapesSinceLastClear = 0;
      continue;
    }

    const hs = cmd.HostSyscall;
    if (!hs) continue;
    const { action, params, payload } = hs;

    if (action === 'canvas' || action === 'turtle_state' || action.startsWith('music_') || action.startsWith('image_')) {
      continue;
    }
    if (action === 'layer' && params.length >= 1) {
      activeLayerId = Math.round(params[0]);
      getOrCreateLayer(activeLayerId, params.length >= 2 ? Math.round(params[1]) : undefined);
      continue;
    }
    if (action === 'clear') {
      if (shapesSinceLastClear > 0) captureSnapshot();
      if (params.length >= 1) {
        const target = layers.get(Math.round(params[0]));
        if (target) {
          target.ctx.save();
          target.ctx.setTransform(1, 0, 0, 1, 0, 0);
          target.ctx.clearRect(0, 0, outW, outH);
          target.ctx.restore();
          target.hasPainted = false;
        }
      } else {
        layers.clear();
      }
      shapesSinceLastClear = 0;
      continue;
    }
    if (action === 'color') {
      const c = resolveColor(params, payload);
      style.strokeColor = c;
      style.fillColor = c;
      style.isNoFill = false;
      if (style.strokeWeight <= 0) style.strokeWeight = Math.max(1, style.lastStrokeWeight);
      continue;
    }
    if (action === 'stroke') {
      style.strokeColor = resolveColor(params, payload);
      if (style.strokeWeight <= 0) style.strokeWeight = Math.max(1, style.lastStrokeWeight);
      continue;
    }
    if (action === 'noStroke') {
      style.strokeWeight = 0;
      continue;
    }
    if (action === 'fill') {
      style.isNoFill = false;
      style.fillColor = resolveColor(params, payload);
      continue;
    }
    if (action === 'noFill') {
      style.isNoFill = true;
      continue;
    }
    if (action === 'width' && params.length >= 1) {
      const sw = Math.max(0, params[0]);
      style.strokeWeight = sw;
      if (sw > 0) style.lastStrokeWeight = sw;
      continue;
    }

    const layer = getOrCreateLayer(activeLayerId);
    const ctx = layer.ctx;

    if (action === 'bg') {
      ctx.fillStyle = resolveColor(params, payload);
      ctx.fillRect(0, 0, canvasW, canvasH);
      hasBackground = true;
      layer.hasPainted = true;
    } else if (action === 'line' && params.length >= 4) {
      if (style.strokeWeight > 0) {
        ctx.strokeStyle = style.strokeColor;
        ctx.lineWidth = style.strokeWeight;
        ctx.beginPath();
        ctx.moveTo(params[0], params[1]);
        ctx.lineTo(params[2], params[3]);
        ctx.stroke();
        totalPaintedShapes++;
        shapesSinceLastClear++;
        layer.hasPainted = true;
      }
    } else if (action === 'dot' && params.length >= 3) {
      ctx.fillStyle = style.strokeWeight > 0 ? style.strokeColor : style.fillColor;
      ctx.beginPath();
      ctx.arc(params[0], params[1], Math.max(0.5, params[2]), 0, Math.PI * 2);
      ctx.fill();
      totalPaintedShapes++;
      shapesSinceLastClear++;
      layer.hasPainted = true;
    } else if (action === 'rect' && params.length >= 4) {
      const [rx, ry, rw, rh] = params;
      if (!style.isNoFill) {
        ctx.fillStyle = style.fillColor;
        ctx.fillRect(rx, ry, rw, rh);
      }
      if (style.strokeWeight > 0) {
        ctx.strokeStyle = style.strokeColor;
        ctx.lineWidth = style.strokeWeight;
        ctx.strokeRect(rx, ry, rw, rh);
      }
      totalPaintedShapes++;
      shapesSinceLastClear++;
      layer.hasPainted = true;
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
      totalPaintedShapes++;
      shapesSinceLastClear++;
      layer.hasPainted = true;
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
      totalPaintedShapes++;
      shapesSinceLastClear++;
      layer.hasPainted = true;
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
      totalPaintedShapes++;
      shapesSinceLastClear++;
      layer.hasPainted = true;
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
      totalPaintedShapes++;
      shapesSinceLastClear++;
      layer.hasPainted = true;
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
      totalPaintedShapes++;
      shapesSinceLastClear++;
      layer.hasPainted = true;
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
      totalPaintedShapes++;
      shapesSinceLastClear++;
      layer.hasPainted = true;
    } else if (action === 'text' && params.length >= 2) {
      const fontSize = params.length >= 3 ? Math.max(8, params[2]) : 16;
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      ctx.fillStyle = !style.isNoFill ? style.fillColor : style.strokeColor;
      ctx.textBaseline = 'middle';
      ctx.fillText(payload || '', params[0], params[1]);
      totalPaintedShapes++;
      shapesSinceLastClear++;
      layer.hasPainted = true;
    }
  }

  if (totalPaintedShapes <= 0 && !hasBackground) {
    return null;
  }

  let outputCanvas: HTMLCanvasElement;
  if (shapesSinceLastClear > 0 || !lastGoodSnapshot) {
    outputCanvas = document.createElement('canvas');
    outputCanvas.width = outW;
    outputCanvas.height = outH;
    compositeInto(outputCanvas);
  } else {
    outputCanvas = lastGoodSnapshot;
  }

  try {
    return outputCanvas.toDataURL('image/webp', 0.85);
  } catch {
    return outputCanvas.toDataURL('image/png');
  }
}

function getWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new PreviewWorker();
  }
  return sharedWorker;
}

function pumpQueue() {
  if (isProcessing || jobQueue.length === 0) return;
  const job = jobQueue.shift()!;
  isProcessing = true;

  const worker = getWorker();
  const requestId = nextRequestId++;
  const wasmUrl = resolvePreviewWasmUrl();

  let settled = false;
  const finish = (preview: ShowcasePreview) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    worker.removeEventListener('message', onMessage);
    worker.removeEventListener('error', onError);
    previewCache.set(job.id, preview);
    inflightMap.delete(job.id);
    job.resolve(preview);
    isProcessing = false;
    pumpQueue();
  };

  const timer = setTimeout(() => {
    if (sharedWorker) {
      sharedWorker.terminate();
      sharedWorker = null;
    }
    finish({ kind: 'console', lines: ['(预览渲染超时，点击播放查看)'], hasError: false });
  }, 5000);

  const onMessage = (e: MessageEvent<any>) => {
    const msg = e.data;
    if (!msg || msg.type !== 'PREVIEW_RESULT' || msg.requestId !== requestId) return;
    const dataUrl = renderDrawCommandsToDataUrl(msg.draws);
    if (dataUrl) {
      finish({ kind: 'canvas', dataUrl });
    } else {
      const rawLines = String(msg.stdout || '')
        .split(/\r?\n/)
        .map((l: string) => l.trimEnd())
        .filter((l: string) => l.length > 0)
        .slice(0, 7);
      finish({
        kind: 'console',
        lines: rawLines.length > 0 ? rawLines : ['// 点击运行查看控制台输出'],
        hasError: Boolean(msg.hasError),
      });
    }
  };

  const onError = () => {
    finish({ kind: 'console', lines: ['// 点击播放运行示例'], hasError: false });
  };

  worker.addEventListener('message', onMessage);
  worker.addEventListener('error', onError);
  worker.postMessage({
    type: 'RENDER_PREVIEW',
    requestId,
    source: job.source,
    defaultInput: job.defaultInput,
    wasmUrl,
  });
}

export function getCachedShowcasePreview(id: string): ShowcasePreview | undefined {
  return previewCache.get(id);
}

export function requestShowcasePreview(
  id: string,
  source: string,
  defaultInput?: string
): Promise<ShowcasePreview> {
  const cached = previewCache.get(id);
  if (cached) return Promise.resolve(cached);

  const inflight = inflightMap.get(id);
  if (inflight) return inflight;

  const promise = new Promise<ShowcasePreview>((resolve) => {
    jobQueue.push({ id, source, defaultInput, resolve });
    pumpQueue();
  });
  inflightMap.set(id, promise);
  return promise;
}
