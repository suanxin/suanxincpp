import initWasm, { CreativeWasmEngine } from '../../../../../packages/creative/src/wasm/pkg/suanxincpp_creative.js';
import type { DrawCommand } from '../../worker/types';

interface PreviewRequest {
  type: 'RENDER_PREVIEW';
  requestId: number;
  source: string;
  defaultInput?: string;
  wasmUrl?: string;
}

let wasmReady: Promise<void> | null = null;
let collectedDraws: DrawCommand[] = [];
let collectedStdout = '';
let delayCalls = 0;

function appendDraws(drawsJson?: string) {
  if (!drawsJson || drawsJson.length <= 2) return;
  try {
    const parsed = JSON.parse(drawsJson);
    if (Array.isArray(parsed) && parsed.length > 0) {
      for (let i = 0; i < parsed.length; i++) {
        collectedDraws.push(parsed[i]);
      }
    }
  } catch {
    // ignore malformed batch
  }
}

// 预览模式不睡眠，直接收集每帧绘制指令与标准输出
const previewDelayHook = (
  _ms: number,
  stdout?: string,
  drawsJson?: string
) => {
  delayCalls++;
  if (stdout) collectedStdout += stdout;
  appendDraws(drawsJson);
};
(self as any).sxc_host_delay = previewDelayHook;
(self as any).webcpp_host_delay = previewDelayHook;

// 预览模式下若遇到交互输入且 stdin 已耗尽，立即返回空串避免挂起
const previewInputHook = () => '';
(self as any).sxc_host_request_input = previewInputHook;
(self as any).webcpp_host_request_input = previewInputHook;

const previewLoadAssetHook = () => JSON.stringify({ w: 100, h: 100, success: false });
(self as any).sxc_host_load_asset = previewLoadAssetHook;

async function ensureWasm(wasmUrl?: string): Promise<void> {
  if (!wasmReady) {
    wasmReady = (async () => {
      if (wasmUrl) {
        await initWasm({ module_or_path: wasmUrl });
      } else {
        await initWasm();
      }
    })().catch((err) => {
      wasmReady = null;
      throw err;
    });
  }
  return wasmReady;
}

self.onmessage = async (e: MessageEvent<PreviewRequest>) => {
  const msg = e.data;
  if (!msg || msg.type !== 'RENDER_PREVIEW') return;

  try {
    await ensureWasm(msg.wasmUrl);
    collectedDraws = [];
    collectedStdout = '';
    delayCalls = 0;

    const engine = new CreativeWasmEngine(1000, 'auto');
    const compileRes = engine.compile(msg.source, 'auto');
    if (!compileRes.success) {
      self.postMessage({
        type: 'PREVIEW_RESULT',
        requestId: msg.requestId,
        draws: [],
        stdout: compileRes.formatted_error || compileRes.error?.message || '',
        hasError: true,
      });
      engine.free();
      return;
    }

    if (msg.defaultInput) {
      engine.feed_input(msg.defaultInput + '\n');
    } else {
      engine.feed_input('3 5\n10 20\n');
    }

    const SLICE_STEPS = 8_000;
    const MAX_SLICES = 50; // 最多 400,000 步，兼顾复杂分形/弦图与无限动画首屏截帧
    let hasError = false;
    let errorText = '';

    for (let s = 0; s < MAX_SLICES; s++) {
      const res = engine.run_slice(SLICE_STEPS);
      const out = engine.get_stdout();
      if (out) collectedStdout += out;
      const draws = engine.get_draw_commands();
      if (Array.isArray(draws) && draws.length > 0) {
        for (let i = 0; i < draws.length; i++) {
          collectedDraws.push(draws[i]);
        }
      }

      if (res.status === 'finished') {
        break;
      }
      if (res.status === 'error') {
        hasError = true;
        errorText = res.formatted_error || res.error?.message || '';
        break;
      }
      if (res.status === 'needs_input') {
        break;
      }
      // 连续动画循环在收集到足够带延时画帧后提前收口，避免无限循环空转超时
      if (delayCalls >= 25 && collectedDraws.length >= 25) {
        break;
      }
    }

    engine.free();

    const finalStdout = errorText
      ? (collectedStdout ? `${collectedStdout}\n${errorText}` : errorText)
      : collectedStdout;

    self.postMessage({
      type: 'PREVIEW_RESULT',
      requestId: msg.requestId,
      draws: collectedDraws,
      stdout: finalStdout,
      hasError,
    });
  } catch (err: any) {
    self.postMessage({
      type: 'PREVIEW_RESULT',
      requestId: msg.requestId,
      draws: [],
      stdout: String(err?.message || err || 'Preview error'),
      hasError: true,
    });
  }
};
