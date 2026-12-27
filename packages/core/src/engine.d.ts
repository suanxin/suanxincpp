/**
 * suanxinCPP 核心引擎与 React Hook 封装
 */
export * from './hooks/useWebCPPEngine';
export { useWebCPPEngine as useSuanxinCPPEngine } from './hooks/useWebCPPEngine';
export type { UseWebCPPEngineOptions as UseSuanxinCPPEngineOptions, WebCPPEngine as SuanxinCPPEngine, WebCPPEngineState as SuanxinCPPEngineState, WebCPPEngineActions as SuanxinCPPEngineActions, } from './hooks/useWebCPPEngine';
export declare const SUANXINCPP_WASM_URL: string;
export declare function warmupSuanxinCPPWasm(): Promise<ArrayBuffer | null>;
//# sourceMappingURL=engine.d.ts.map