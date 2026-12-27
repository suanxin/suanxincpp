import React from 'react';
import type { WebCPPEngine } from '@suanxin/cpp-core';
export interface WebCPPPlayerProps {
    code?: string;
    engine?: WebCPPEngine;
    autoRun?: boolean;
    width?: number;
    height?: number;
    controlsVariant?: 'overlay' | 'inline' | 'compact';
    showControls?: boolean;
    showMiniTerminalToggle?: boolean;
    hideCanvasHeader?: boolean;
    zoomMode?: 'fit' | number;
    wasmUrl?: string;
    workerFactory?: () => Worker;
    className?: string;
    onFinished?: (exitCode: number) => void;
}
export type SuanxinCPPPlayerProps = WebCPPPlayerProps;
export declare const WebCPPPlayer: React.FC<WebCPPPlayerProps>;
export declare const SuanxinCPPPlayer: React.FC<WebCPPPlayerProps>;
export default WebCPPPlayer;
//# sourceMappingURL=SuanxinCPPPlayer.d.ts.map