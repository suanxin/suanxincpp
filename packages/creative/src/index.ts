/**
 * @suanxin/cpp-creative
 * 统一高分屏离屏分层 Canvas 2D 画布与纯前端合成音频引擎
 */

export * from './StageRenderer';
export { StageRenderer as SvgRenderer, STAGE_PRESETS as SVG_PRESETS } from './StageRenderer';
export type { StageRendererProps as SvgRendererProps } from './StageRenderer';
export * from './AudioEngine';
export * from './PlayerControls';
export * from './SuanxinCPPPlayer';
export * from './SuanxinCPPPlayerStage';
export * from './prelude';
export * from './wasmAsset';
export * from './hooks/useCreativeCPPEngine';
