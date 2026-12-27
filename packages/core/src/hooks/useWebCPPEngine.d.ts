import { DrawCommand, CallStackFrame } from '../worker/types';
export interface UseWebCPPEngineOptions {
    initialCode?: string;
    defaultInput?: string;
    maxRecursionDepth?: number;
    autoRun?: boolean;
    wasmUrl?: string;
    workerFactory?: () => Worker;
    mode?: 'auto' | 'csp' | 'creative';
    interactive?: boolean;
    onOutput?: (text: string) => void;
    onError?: (err: string) => void;
    onFinished?: (exitCode: number) => void;
    onRequestInput?: () => void;
}
export interface DiagnosticErrorInfo {
    line: number;
    col: number;
    message: string;
}
export interface WebCPPEngineState {
    code: string;
    output: string;
    drawCommands: DrawCommand[];
    currentLine: number;
    callStack: CallStackFrame[];
    isRunning: boolean;
    isPaused: boolean;
    isWaitingForInput: boolean;
    maxDepth: number;
    mode: 'auto' | 'csp' | 'creative';
    effectiveMode: 'auto' | 'csp' | 'creative';
    diagnosticError: DiagnosticErrorInfo | null;
    formattedError: string;
}
export interface WebCPPEngineActions {
    setCode: (code: string) => void;
    setMaxDepth: (depth: number) => void;
    setMode: (mode: 'auto' | 'csp' | 'creative') => void;
    run: (sourceOverride?: string) => void;
    pause: () => void;
    resume: () => void;
    step: (sourceOverride?: string) => void;
    stepLine: (sourceOverride?: string) => void;
    stop: () => void;
    reset: () => void;
    sendInput: (text: string) => void;
    clearOutput: () => void;
    clearCanvas: () => void;
    setDiagnosticError: (err: DiagnosticErrorInfo | null) => void;
    feedMouseMove: (x: number, y: number) => void;
    feedMouseDown: (button: number) => void;
    feedMouseUp: (button: number) => void;
    feedKeyDown: (keyCode: number, keyChar: string) => void;
    feedKeyUp: (keyCode: number) => void;
}
export type WebCPPEngine = WebCPPEngineState & WebCPPEngineActions;
export type UseSuanxinCPPEngineOptions = UseWebCPPEngineOptions;
export type SuanxinCPPEngineState = WebCPPEngineState;
export type SuanxinCPPEngineActions = WebCPPEngineActions;
export type SuanxinCPPEngine = WebCPPEngine;
export declare function useWebCPPEngine(options?: UseWebCPPEngineOptions): WebCPPEngine;
export declare const useSuanxinCPPEngine: typeof useWebCPPEngine;
//# sourceMappingURL=useWebCPPEngine.d.ts.map