export interface DrawCommandObject {
    CreateCanvas?: {
        width: number;
        height: number;
    };
    Background?: {
        r: number;
        g: number;
        b: number;
    };
    Fill?: {
        r: number;
        g: number;
        b: number;
    };
    NoFill?: null;
    Stroke?: {
        r: number;
        g: number;
        b: number;
    };
    StrokeWeight?: {
        weight: number;
    };
    NoStroke?: null;
    Line?: {
        x1: number;
        y1: number;
        x2: number;
        y2: number;
    };
    Rect?: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
    Circle?: {
        x: number;
        y: number;
        radius: number;
    };
    Sector?: {
        x: number;
        y: number;
        radius: number;
        start_angle: number;
        sweep_angle: number;
    };
    Ellipse?: {
        x: number;
        y: number;
        rx: number;
        ry: number;
    };
    Point?: {
        x: number;
        y: number;
    };
    Bezier?: {
        x1: number;
        y1: number;
        cx1: number;
        cy1: number;
        cx2: number;
        cy2: number;
        x2: number;
        y2: number;
    };
    QuadraticBezier?: {
        x1: number;
        y1: number;
        cx: number;
        cy: number;
        x2: number;
        y2: number;
    };
    Text?: {
        content: string;
        x: number;
        y: number;
    };
    Polygon?: {
        points: [number, number][];
    };
    Clear?: null;
    AddLayer?: {
        id: number;
        z_index: number;
    };
    SetLayer?: {
        id: number;
    };
    SetLayerZIndex?: {
        id: number;
        z_index: number;
    };
    SetTurtleLayer?: {
        id: number;
    };
    ClearLayer?: {
        id: number;
    };
    ClearAll?: null;
    TurtleState?: {
        x: number;
        y: number;
        heading: number;
        visible: boolean;
        layer: number;
    };
    HostSyscall?: {
        action: string;
        params: number[];
        payload: string;
    };
}
export type DrawCommand = DrawCommandObject | 'NoFill' | 'NoStroke' | 'Clear' | 'ClearAll';
export interface CallStackFrame {
    function_name: string;
    line: number;
    locals: [string, string][];
}
export type EngineMode = 'auto' | 'csp' | 'creative';
export type WorkerInMessage = {
    type: 'INIT';
    sharedBuffer?: SharedArrayBuffer;
    wasmUrl?: string;
    mode?: EngineMode;
    interactive?: boolean;
} | {
    type: 'COMPILE';
    source: string;
    maxDepth?: number;
    mode?: EngineMode;
    interactive?: boolean;
} | {
    type: 'SET_MODE';
    mode: EngineMode;
} | {
    type: 'SET_INTERACTIVE';
    interactive: boolean;
} | {
    type: 'RUN';
    maxSteps?: number;
} | {
    type: 'START_STEP';
} | {
    type: 'STEP';
} | {
    type: 'STEP_LINE';
} | {
    type: 'PAUSE';
} | {
    type: 'RESUME';
} | {
    type: 'STOP';
} | {
    type: 'INPUT';
    text: string;
} | {
    type: 'SET_MAX_DEPTH';
    depth: number;
} | {
    type: 'MOUSE_MOVE';
    x: number;
    y: number;
} | {
    type: 'MOUSE_DOWN';
    button: number;
} | {
    type: 'MOUSE_UP';
    button: number;
} | {
    type: 'KEY_DOWN';
    keyCode: number;
    keyChar: string;
} | {
    type: 'KEY_UP';
    keyCode: number;
};
export type WorkerOutMessage = {
    type: 'READY';
} | {
    type: 'COMPILED';
    success: boolean;
    error?: any;
    formattedError?: string;
    effectiveMode?: EngineMode;
} | {
    type: 'OUTPUT';
    text: string;
} | {
    type: 'DRAW_BATCH';
    commands: DrawCommand[];
} | {
    type: 'STEP_UPDATE';
    line: number;
    callStack: CallStackFrame[];
    status: string;
} | {
    type: 'DELAY';
    ms: number;
} | {
    type: 'REQUEST_INPUT';
} | {
    type: 'FINISHED';
    exitCode: number;
} | {
    type: 'ERROR';
    error?: any;
    formattedError?: string;
};
//# sourceMappingURL=types.d.ts.map