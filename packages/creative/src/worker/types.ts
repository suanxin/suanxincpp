import type {
  DrawCommand,
  DiagnosticErrorInfo,
  CallStackFrame,
  EngineMode,
} from '@suanxin/cpp-core';

export type { DrawCommand, DiagnosticErrorInfo, CallStackFrame, EngineMode };

export interface TraceLimits {
  maxSteps?: number;
  maxDraws?: number;
  maxOutputChars?: number;
}

export interface TraceTruncationInfo {
  truncated: boolean;
  reason?: 'steps' | 'draws' | 'output';
  message?: string;
}

export interface TraceStepRecord {
  index: number;
  line: number;
  stdout: string;
  draws: DrawCommand[];
  callStack: CallStackFrame[];
}

export interface TraceBundle {
  steps: TraceStepRecord[];
  finalStdout: string;
  finalDraws: DrawCommand[];
  exitCode: number;
  error?: any;
  formattedError?: string;
  truncation: TraceTruncationInfo;
}

export type CreativeWorkerInMessage =
  | {
      type: 'INIT';
      sharedBuffer?: SharedArrayBuffer;
      wasmUrl?: string;
      mode?: EngineMode;
      interactive?: boolean;
      assets?: Record<string, string>;
      forceTraceMode?: boolean;
      traceLimits?: TraceLimits;
    }
  | { type: 'SET_ASSETS'; assets: Record<string, string> }
  | { type: 'COMPILE'; source: string; maxDepth?: number; mode?: EngineMode; interactive?: boolean }
  | { type: 'SET_MODE'; mode: EngineMode }
  | { type: 'SET_INTERACTIVE'; interactive: boolean }
  | { type: 'SET_FORCE_TRACE'; enabled: boolean; limits?: TraceLimits }
  | {
      type: 'RECORD_TRACE';
      source: string;
      mode?: EngineMode;
      maxDepth?: number;
      stdin?: string;
      limits?: TraceLimits;
      runId?: number;
      wasmUrl?: string;
    }
  | { type: 'RUN'; maxStepsPerSlice?: number }
  | { type: 'START_STEP' }
  | { type: 'STEP' }
  | { type: 'STEP_LINE' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'STOP' }
  | { type: 'INPUT'; text: string }
  | { type: 'FEED_INPUT'; text: string }
  | { type: 'SET_MAX_DEPTH'; depth: number }
  | { type: 'MOUSE_MOVE'; x: number; y: number }
  | { type: 'MOUSE_DOWN'; button: number }
  | { type: 'MOUSE_UP'; button: number }
  | { type: 'KEY_DOWN'; keyCode: number; keyChar: string }
  | { type: 'KEY_UP'; keyCode: number; keyChar?: string };

export type CreativeWorkerOutMessage =
  | { type: 'READY' }
  | { type: 'COMPILED'; success: boolean; error?: DiagnosticErrorInfo; formattedError?: string; effectiveMode?: EngineMode }
  | { type: 'EFFECTIVE_MODE'; mode: EngineMode }
  | { type: 'OUTPUT'; text: string }
  | { type: 'DRAW_BATCH'; commands: DrawCommand[] }
  | { type: 'STEP_UPDATE'; line: number; callStack: CallStackFrame[]; status: string }
  | { type: 'TRACE_RECORDED'; runId?: number; bundle: TraceBundle }
  | { type: 'DELAY'; ms: number }
  | { type: 'REQUEST_INPUT' }
  | { type: 'LOAD_ASSET'; kind: 'image' | 'music'; path: string; id: string }
  | { type: 'FINISHED'; exitCode: number }
  | { type: 'ERROR'; error?: any; formattedError?: string };
