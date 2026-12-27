/**
 * suanxinCPP 全局单运行槽位仲裁器 (RunSlotManager)
 * 确保页面内多个互动块同时存在时，新块运行自动抢占并挂起旧块，避免 Wasm 多实例争抢与浏览器卡死。
 */

type PreemptCallback = () => void;

class RunSlotManager {
  private currentKey: string | null = null;
  private preemptCb: PreemptCallback | null = null;

  acquire(key: string, onPreempted?: PreemptCallback): void {
    if (this.currentKey && this.currentKey !== key && this.preemptCb) {
      try {
        this.preemptCb();
      } catch (err) {
        console.warn('[SuanxinCPPSlot] 抢占旧块异常:', err);
      }
    }
    this.currentKey = key;
    this.preemptCb = onPreempted ?? null;
  }

  release(key: string): void {
    if (this.currentKey === key) {
      this.currentKey = null;
      this.preemptCb = null;
    }
  }

  isHeldBy(key: string): boolean {
    return this.currentKey === key;
  }
}

export const runSlotManager = new RunSlotManager();
export const acquireRunSlot = (key: string, onPreempted?: PreemptCallback) =>
  runSlotManager.acquire(key, onPreempted);
export const releaseRunSlot = (key: string) => runSlotManager.release(key);
