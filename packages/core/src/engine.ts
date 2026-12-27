/**
 * suanxinCPP 核心引擎与 React Hook 封装
 */

export * from './hooks/useWebCPPEngine';
export { useWebCPPEngine as useSuanxinCPPEngine } from './hooks/useWebCPPEngine';
export type {
  UseWebCPPEngineOptions as UseSuanxinCPPEngineOptions,
  WebCPPEngine as SuanxinCPPEngine,
  WebCPPEngineState as SuanxinCPPEngineState,
  WebCPPEngineActions as SuanxinCPPEngineActions,
} from './hooks/useWebCPPEngine';

export { SUANXINCPP_WASM_URL, warmupSuanxinCPPWasm } from './warmupWorker';
