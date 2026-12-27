// 样式导入（供 Vite 库模式提取输出为 dist/style.css）
import './styles/library.css';

// 核心执行 Hook 与引擎状态类型
export {
  useWebCPPEngine,
  useSuanxinCPPEngine,
} from './hooks/useWebCPPEngine';
export type {
  UseWebCPPEngineOptions,
  UseSuanxinCPPEngineOptions,
  WebCPPEngine,
  SuanxinCPPEngine,
  WebCPPEngineState,
  SuanxinCPPEngineState,
  WebCPPEngineActions,
  SuanxinCPPEngineActions,
  DiagnosticErrorInfo,
} from './hooks/useWebCPPEngine';

// 核心独立 UI 组件 (算心CPP 官方命名与向下兼容别名)
export {
  WebCPPRunner,
  SuanxinCPPRunner,
  SuanxinCPPStudio,
  WebCPPStudio,
} from './components/WebCPPRunner';
export type {
  WebCPPRunnerProps,
  SuanxinCPPRunnerProps,
} from './components/WebCPPRunner';

export {
  WebCPPPlayer,
  SuanxinCPPPlayer,
} from './components/WebCPPPlayer';
export type {
  WebCPPPlayerProps,
  SuanxinCPPPlayerProps,
} from './components/WebCPPPlayer';

export {
  StageRenderer,
  StageRenderer as SvgRenderer,
  STAGE_PRESETS,
  STAGE_PRESETS as SVG_PRESETS,
  CreativeAudioEngine,
  sharedAudioEngine,
} from '@suanxin/cpp-creative';
export type {
  StageRendererProps,
  StageRendererProps as SvgRendererProps,
  TurtleState,
  CanvasPreset,
} from '@suanxin/cpp-creative';

export { Terminal } from './components/Terminal';
export type { TerminalProps } from './components/Terminal';

export { DebuggerPanel } from './components/DebuggerPanel';
export type { DebuggerPanelProps } from './components/DebuggerPanel';

export { CodeEditor } from './components/CodeEditor';
export type { CodeEditorProps } from './components/CodeEditor';
export { Toolbar } from './components/Toolbar';
export { DiagnosticDialog } from './components/DiagnosticDialog';
export { FloatingWindow } from './components/FloatingWindow';

// 通信数据类型（Worker / Commands / Stack / Mode）
export type {
  EngineMode,
  DrawCommand,
  DrawCommandObject,
  CallStackFrame,
  WorkerInMessage,
  WorkerOutMessage,
} from './worker/types';

// 范例代码库与动态加载器
export {
  EXAMPLES,
  EXAMPLE_LIST,
  loadExampleCode,
} from './examples';
export type { ExampleCode } from './examples';

// 通用创意题目自动评测底座探针与遥测 API (PRD 规范契约)
export {
  EngineProbe,
  createEngineProbe,
  createSuanxinEngineProbe,
} from './eval/probe';
export type {
  GeometricTelemetry,
  GeometricBoundingBox,
  WebCPPEngineProbe,
  SuanxinCPPEngineProbe,
} from './eval/probe';

