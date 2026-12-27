export type DebuggerDockPosition =
  | 'canvas-bottom' // 吸附在画布下方
  | 'editor-bottom' // 吸附在代码区下方
  | 'column-right'  // 作为独立右分栏
  | 'minimized';    // 最小化收起到底栏

export interface WindowGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutState {
  version: number;
  // 主分栏左右比例 (0.2 ~ 0.8)
  editorWidthRatio: number;
  // 左右主面板排列顺序: ['editor', 'canvas'] 或 ['canvas', 'editor']
  panelOrder: ['editor', 'canvas'] | ['canvas', 'editor'];
  // 调试区吸附位置
  debuggerDock: DebuggerDockPosition;
  // 调试区高度占比 (占其所在分栏高度的比例 0.2 ~ 0.8)
  debuggerHeightRatio: number;
  // 是否已最小化
  isDebuggerMinimized: boolean;
  // 控制台浮窗状态与位置尺寸
  floatingTerminal: {
    isOpen: boolean;
    geometry: WindowGeometry;
  };
}

const STORAGE_KEY = 'webcpp_layout_state_v2';

export const DEFAULT_LAYOUT_STATE: LayoutState = {
  version: 2,
  editorWidthRatio: 0.40,
  panelOrder: ['editor', 'canvas'],
  debuggerDock: 'canvas-bottom',
  debuggerHeightRatio: 0.35,
  isDebuggerMinimized: true, // 默认收起到底栏，让画布享有最大面积！
  floatingTerminal: {
    isOpen: false,
    geometry: {
      x: 80,
      y: 80,
      width: 580,
      height: 380,
    },
  },
};

/**
 * 从 localStorage 读取布局配置，具备容错与默认值合并机制
 */
export function loadLayoutState(): LayoutState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LAYOUT_STATE };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 2) {
      return { ...DEFAULT_LAYOUT_STATE };
    }

    return {
      version: 2,
      editorWidthRatio:
        typeof parsed.editorWidthRatio === 'number' &&
        parsed.editorWidthRatio >= 0.15 &&
        parsed.editorWidthRatio <= 0.85
          ? parsed.editorWidthRatio
          : DEFAULT_LAYOUT_STATE.editorWidthRatio,
      panelOrder:
        Array.isArray(parsed.panelOrder) &&
        parsed.panelOrder.length === 2 &&
        (parsed.panelOrder[0] === 'editor' || parsed.panelOrder[0] === 'canvas')
          ? parsed.panelOrder
          : DEFAULT_LAYOUT_STATE.panelOrder,
      debuggerDock: [
        'canvas-bottom',
        'editor-bottom',
        'column-right',
        'minimized',
      ].includes(parsed.debuggerDock)
        ? parsed.debuggerDock
        : DEFAULT_LAYOUT_STATE.debuggerDock,
      debuggerHeightRatio:
        typeof parsed.debuggerHeightRatio === 'number' &&
        parsed.debuggerHeightRatio >= 0.15 &&
        parsed.debuggerHeightRatio <= 0.85
          ? parsed.debuggerHeightRatio
          : DEFAULT_LAYOUT_STATE.debuggerHeightRatio,
      isDebuggerMinimized:
        typeof parsed.isDebuggerMinimized === 'boolean'
          ? parsed.isDebuggerMinimized
          : DEFAULT_LAYOUT_STATE.isDebuggerMinimized,
      floatingTerminal: {
        isOpen:
          typeof parsed.floatingTerminal?.isOpen === 'boolean'
            ? parsed.floatingTerminal.isOpen
            : DEFAULT_LAYOUT_STATE.floatingTerminal.isOpen,
        geometry: {
          x: typeof parsed.floatingTerminal?.geometry?.x === 'number'
            ? parsed.floatingTerminal.geometry.x
            : DEFAULT_LAYOUT_STATE.floatingTerminal.geometry.x,
          y: typeof parsed.floatingTerminal?.geometry?.y === 'number'
            ? parsed.floatingTerminal.geometry.y
            : DEFAULT_LAYOUT_STATE.floatingTerminal.geometry.y,
          width: Math.max(
            320,
            typeof parsed.floatingTerminal?.geometry?.width === 'number'
              ? parsed.floatingTerminal.geometry.width
              : DEFAULT_LAYOUT_STATE.floatingTerminal.geometry.width
          ),
          height: Math.max(
            220,
            typeof parsed.floatingTerminal?.geometry?.height === 'number'
              ? parsed.floatingTerminal.geometry.height
              : DEFAULT_LAYOUT_STATE.floatingTerminal.geometry.height
          ),
        },
      },
    };
  } catch (err) {
    console.warn('Failed to load layout state from localStorage:', err);
    return { ...DEFAULT_LAYOUT_STATE };
  }
}

/**
 * 安全保存布局配置到 localStorage
 */
export function saveLayoutState(state: LayoutState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Failed to save layout state to localStorage:', err);
  }
}

/**
 * 清除已保存的布局配置，复位为初始状态
 */
export function resetLayoutState(): LayoutState {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to clear layout state from localStorage:', err);
  }
  return { ...DEFAULT_LAYOUT_STATE };
}
