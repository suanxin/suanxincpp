import React from 'react';
export interface PlayerControlsProps {
    isRunning: boolean;
    isPaused: boolean;
    onRun: () => void;
    onPause: () => void;
    onResume: () => void;
    onStop?: () => void;
    onReset: () => void;
    onStep?: () => void;
    onToggleFullscreen?: () => void;
    isFullscreen?: boolean;
    variant?: 'overlay' | 'inline' | 'compact';
    className?: string;
}
export declare const PlayerControls: React.FC<PlayerControlsProps>;
//# sourceMappingURL=PlayerControls.d.ts.map