/**
 * @suanxin/cpp-helper
 * 教学互动四大组件套件（Demo, Lab, Challenge, Anim, Block）
 */
import './style.css';

export * from './suanxinCPPMeta';
export * from './suanxinCPPJudge';
export * from './SuanxinCPPBlock';
export * from './SuanxinCPPInlineBlock';
export * from './SuanxinCPPLabStage';
export * from './SuanxinCPPChallenge';
export * from './SuanxinCPPPlayerStage';
export * from './SuanxinCPPRunner';
export * from './CodeEditor';
export * from './Terminal';

// 便于上层宿主统一通过 @suanxin/cpp-helper 消费 core 能力
export {
  useSuanxinCPPEngine,
  SUANXINCPP_WASM_URL,
  acquireRunSlot,
  releaseRunSlot,
  warmupSuanxinCPPWasm,
  SUANXINCPP_PRELUDE_HEADER,
  injectPrelude,
} from '@suanxin/cpp-core';
export type {
  SuanxinCPPEngine,
  UseSuanxinCPPEngineOptions,
  DrawCommand,
  DrawCommandObject,
  CallStackFrame,
  WorkerInMessage,
  WorkerOutMessage,
} from '@suanxin/cpp-core';
