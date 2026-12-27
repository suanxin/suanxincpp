/**
 * suanxinCPP 全局单运行槽位仲裁器 (RunSlotManager)
 * 确保页面内多个互动块同时存在时，新块运行自动抢占并挂起旧块，避免 Wasm 多实例争抢与浏览器卡死。
 */
type PreemptCallback = () => void;
declare class RunSlotManager {
    private currentKey;
    private preemptCb;
    acquire(key: string, onPreempted?: PreemptCallback): void;
    release(key: string): void;
    isHeldBy(key: string): boolean;
}
export declare const runSlotManager: RunSlotManager;
export declare const acquireRunSlot: (key: string, onPreempted?: PreemptCallback) => void;
export declare const releaseRunSlot: (key: string) => void;
export {};
//# sourceMappingURL=slot.d.ts.map