/**
 * 算心CPP (SuanxinCPP) 通用创意题目自动评测探针与遥测 SDK
 */

export interface GeometricBoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  aspectRatio: number; // 宽 / 高 比例
}

export interface GeometricTelemetry {
  isClosed: boolean;         // 轨迹是否回到起点闭合
  displacement: number;     // 终点距起点的直线位移距离
  windingNumber: number;    // 拓扑卷绕圈数 (带符号)
  absTurnAngleSum: number;  // 累计转向绝对值角度和
  totalCommands: number;    // 绘图指令总数
  totalLineCount: number;   // 绘制线段总数
  uniqueEdgeCount: number;  // 消重后的几何边数
  overlapRatio: number;     // 重复重叠描边系数 (1.0 = 无重复)
  boundingBox: GeometricBoundingBox;
}

export interface WebCPPEngineProbe {
  /** 获取当前绘图几何特征与不变量分析结果 */
  getGeometricTelemetry(): GeometricTelemetry;

  /** 读取指定变量名在 C++ 运行时的数值 */
  readVariables(names: string[]): Record<string, number | string | boolean>;

  /** 无头步进若干帧 (供小游戏自动化断言) */
  stepFrames(frameCount: number): Promise<void>;

  /** 注入模拟键盘/鼠标交互事件 */
  injectMockEvent(
    type: 'keydown' | 'keyup' | 'click' | 'mousedown' | 'mousemove',
    payload?: Record<string, unknown>
  ): void;
}

export type SuanxinCPPEngineProbe = WebCPPEngineProbe;

/**
 * 通用无头评测探针实现类
 */
export class EngineProbe implements WebCPPEngineProbe {
  private engine: any;

  constructor(engine: any) {
    this.engine = engine;
  }

  /** 获取当前绘图几何特征与不变量分析结果 */
  getGeometricTelemetry(): GeometricTelemetry {
    if (this.engine && typeof this.engine.get_geometric_telemetry === 'function') {
      const telem = this.engine.get_geometric_telemetry();
      if (telem) {
        return telem as GeometricTelemetry;
      }
    }
    return {
      isClosed: false,
      displacement: 0,
      windingNumber: 0,
      absTurnAngleSum: 0,
      totalCommands: 0,
      totalLineCount: 0,
      uniqueEdgeCount: 0,
      overlapRatio: 1.0,
      boundingBox: {
        minX: 0,
        minY: 0,
        maxX: 0,
        maxY: 0,
        width: 0,
        height: 0,
        aspectRatio: 1.0,
      },
    };
  }

  /** 读取指定变量名在 C++ 运行时的数值 */
  readVariables(names: string[]): Record<string, number | string | boolean> {
    if (this.engine && typeof this.engine.read_variables === 'function') {
      return (this.engine.read_variables(names) || {}) as Record<
        string,
        number | string | boolean
      >;
    }
    return {};
  }

  /** 无头步进若干帧 (供小游戏自动化断言) */
  async stepFrames(frameCount: number): Promise<void> {
    if (this.engine && typeof this.engine.step_frames === 'function') {
      this.engine.step_frames(frameCount);
    }
  }

  /** 注入模拟键盘/鼠标交互事件 */
  injectMockEvent(
    type: 'keydown' | 'keyup' | 'click' | 'mousedown' | 'mousemove',
    payload: Record<string, unknown> = {}
  ): void {
    if (this.engine && typeof this.engine.inject_mock_event === 'function') {
      this.engine.inject_mock_event(type, payload);
    }
  }
}

/** 创建评测探针工厂方法 */
export function createEngineProbe(engine: any): WebCPPEngineProbe {
  return new EngineProbe(engine);
}

export const createSuanxinEngineProbe = createEngineProbe;
