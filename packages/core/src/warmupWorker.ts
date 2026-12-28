/**
 * suanxinCPP 引擎预热
 *
 * wasm 已随 inline Worker 一起打包进 JS，运行时没有网络请求可以预热；
 * 真正值得提前做的是「Worker 实例 + wasm 编译」。这里在浏览器空闲时起一个 Worker
 * 完成 INIT，首个引擎挂载时直接接管它，避开首屏资源竞争又不把延迟留到点运行的瞬间。
 *
 * 两种兜底，防止预热本身变成负担：
 * 1. 浏览器长时间不空闲：requestIdleCallback 带 1.5s 超时，到点照做；
 * 2. 预热出来的 Worker 若 15s 内没被接管：直接丢弃，不空占内存。
 */
import EngineWorker from './worker/engine.worker.ts?worker&inline';
import type { WorkerOutMessage } from './worker/types';
// @ts-ignore - Vite ?url asset import resolved on main thread for inline blob workers
import bundledCoreWasmUrl from './wasm/pkg/suanxincpp_core_bg.wasm?url';

/**
 * Wasm 资源地址。
 *
 * 空字符串表示"使用包内自带的 wasm"：Worker 是以 inline 方式打包的，wasm 二进制已经
 * 编译进 Worker 里，与 JS 绑定永远同版本，不可能出现"新胶水配旧 wasm"的错配。
 *
 * 只有在宿主确实想外挂一份自己的 wasm 时，才给 useSuanxinCPPEngine 传 wasmUrl。
 */
export const SUANXINCPP_WASM_URL = '';

/**
 * 在主线程解析 Core Wasm 的绝对 URL，避免 inline blob/data Worker 内
 * `new URL('...wasm', import.meta.url)` 在相对 base（如 GitHub Pages 子路径）下抛出 Invalid URL。
 */
export function resolveCoreWasmUrl(explicitUrl?: string): string | undefined {
  const candidates = [explicitUrl, SUANXINCPP_WASM_URL, bundledCoreWasmUrl];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (/^(https?:|data:|blob:|file:)/i.test(trimmed)) {
      return trimmed;
    }
    if (
      typeof window !== 'undefined' &&
      window.location &&
      typeof window.location.href === 'string' &&
      !window.location.href.startsWith('blob:')
    ) {
      try {
        return new URL(trimmed, window.location.href).href;
      } catch {
        // Fallback to raw trimmed string
      }
    }
    return trimmed;
  }
  return undefined;
}

/** 预热 Worker 未被接管时的最长存活时间 */
const WARM_IDLE_DISCARD_MS = 15000;
/** 空闲预热兜底：浏览器迟迟不空闲时最多等这么久 */
const IDLE_TIMEOUT_MS = 1500;

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
};

function scheduleIdle(task: () => void): void {
  if (typeof window === 'undefined') return;
  const idleWindow = window as IdleWindow;
  if (typeof idleWindow.requestIdleCallback === 'function') {
    idleWindow.requestIdleCallback(task, { timeout: IDLE_TIMEOUT_MS });
  } else {
    setTimeout(task, IDLE_TIMEOUT_MS);
  }
}

let warmWorker: Worker | null = null;
let discardTimer: ReturnType<typeof setTimeout> | null = null;
let warmPromise: Promise<ArrayBuffer | null> | null = null;

function clearDiscardTimer(): void {
  if (discardTimer !== null) {
    clearTimeout(discardTimer);
    discardTimer = null;
  }
}

/** 丢弃未被接管的预热 Worker */
function discardWarmWorker(worker?: Worker): void {
  clearDiscardTimer();
  const target = worker ?? warmWorker;
  if (!worker || warmWorker === worker) warmWorker = null;
  if (target) target.terminate();
}

/** 预热 Worker：重复调用复用同一个 Promise */
export function warmupSuanxinCPPWasm(): Promise<ArrayBuffer | null> {
  if (warmPromise) return warmPromise;
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return Promise.resolve(null);

  warmPromise = new Promise<ArrayBuffer | null>((resolve) => {
    scheduleIdle(() => {
      let worker: Worker;
      try {
        worker = new EngineWorker();
      } catch (err) {
        console.warn('[SuanxinCPP] 预热 Worker 创建失败，将在首次运行时重新创建:', err);
        resolve(null);
        return;
      }
      warmWorker = worker;

      let settled = false;
      const settle = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (ok) {
          // 预热成功：等引擎来接管，超时未接管则丢弃
          clearDiscardTimer();
          discardTimer = setTimeout(() => discardWarmWorker(worker), WARM_IDLE_DISCARD_MS);
        } else {
          discardWarmWorker(worker);
        }
        resolve(null);
      };

      worker.onmessage = (e: MessageEvent<WorkerOutMessage>) => {
        const type = e.data?.type;
        if (type === 'READY') settle(true);
        else if (type === 'ERROR') settle(false);
      };
      worker.onerror = () => settle(false);

      worker.postMessage({
        type: 'INIT',
        wasmUrl: resolveCoreWasmUrl(SUANXINCPP_WASM_URL),
        mode: 'auto',
        interactive: true,
      });
    });
  });

  return warmPromise;
}

/**
 * 取出已预热的 Worker（取出即从预热池摘除，调用方负责后续生命周期）。
 * 未预热、预热失败或已被取走时返回 null，调用方应自行新建 Worker。
 */
export function takeWarmSuanxinCPPWorker(): Worker | null {
  const worker = warmWorker;
  if (!worker) return null;
  warmWorker = null;
  clearDiscardTimer();
  return worker;
}
