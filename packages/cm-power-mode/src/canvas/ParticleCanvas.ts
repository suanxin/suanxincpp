import { ParticlePool } from './ParticlePool';
import { PowerModeTheme } from '../types';

export class ParticleCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private pool: ParticlePool;
  private isRunning = false;
  private rafId: number | null = null;
  private lastTime = 0;
  private resizeObserver: ResizeObserver | null = null;
  private palette: string[];
  private container: HTMLElement;

  private static THEME_PALETTES: Record<PowerModeTheme, string[]> = {
    // 极客：终端绿、赛博青、琥珀金、光标白
    hacker: ['#00ff66', '#00e5ff', '#ffb700', '#76ff03', '#ffffff'],
    // 马良：胭脂红、花青蓝、石绿、藤黄、水墨浓黑
    maliang: ['#d9383a', '#20609b', '#1f7a55', '#e8a838', '#1a1a1a'],
    // 经典烟花：艳丽多色
    fireworks: ['#ff0055', '#ff9900', '#ffee00', '#00ffcc', '#9900ff'],
    // 低调节能：微光白青
    subtle: ['#00e5ff', '#ffffff', '#80d8ff'],
  };

  constructor(
    container: HTMLElement,
    theme: PowerModeTheme = 'hacker',
    customPalette?: string[],
    maxParticles = 180
  ) {
    this.container = container;
    this.palette = customPalette && customPalette.length > 0
      ? customPalette
      : ParticleCanvas.THEME_PALETTES[theme] || ParticleCanvas.THEME_PALETTES.hacker;

    this.pool = new ParticlePool(maxParticles);

    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'absolute';
    this.canvas.style.top = '0';
    this.canvas.style.left = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.zIndex = '15';
    this.canvas.setAttribute('aria-hidden', 'true');

    const ctx = this.canvas.getContext('2d', { alpha: true });
    if (!ctx) {
      throw new Error('Canvas 2D context is not supported in this browser.');
    }
    this.ctx = ctx;

    // 挂载 Canvas 到编辑器容器
    if (getComputedStyle(container).position === 'static') {
      container.style.position = 'relative';
    }
    container.appendChild(this.canvas);

    this.syncCanvasSize();

    // 监听容器大小变化自适应
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.syncCanvasSize();
      });
      this.resizeObserver.observe(container);
    }
  }

  public setTheme(theme: PowerModeTheme, customPalette?: string[]): void {
    this.palette = customPalette && customPalette.length > 0
      ? customPalette
      : ParticleCanvas.THEME_PALETTES[theme] || ParticleCanvas.THEME_PALETTES.hacker;
  }

  private syncCanvasSize(): void {
    const rect = this.container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2); // 限制老机房高分屏最高 2x 缩放防掉帧
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * 在编辑器内部坐标处喷射微粒
   */
  public emit(clientX: number, clientY: number, count = 5, burstMultiplier = 1.0): void {
    const containerRect = this.container.getBoundingClientRect();
    // 换算为相对于容器的局部坐标
    const relX = clientX - containerRect.left;
    const relY = clientY - containerRect.top;

    // 边界保护：若光标滚动出可视区则不喷射
    if (relX < -50 || relX > containerRect.width + 50 || relY < -50 || relY > containerRect.height + 50) {
      return;
    }

    this.pool.spawn(relX, relY, count, this.palette.length, burstMultiplier);

    // 若当前处于休眠状态，唤醒 RAF 动画管线
    if (!this.isRunning) {
      this.isRunning = true;
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.renderLoop);
    }
  }

  /**
   * 核心渲染循环：仅在有活跃粒子时运作，粒子清零后立即休眠（CPU 占用精准归 0）
   */
  private renderLoop = (timestamp: number): void => {
    if (!this.isRunning) return;

    const dt = Math.min((timestamp - this.lastTime) / 1000, 0.05); // 限幅防切后台后暴走
    this.lastTime = timestamp;

    const rect = this.container.getBoundingClientRect();
    this.ctx.clearRect(0, 0, rect.width, rect.height);

    const activeCount = this.pool.updateAndDraw(dt, this.ctx, this.palette);

    if (activeCount > 0) {
      this.rafId = requestAnimationFrame(this.renderLoop);
    } else {
      // 粒子全部消散，彻底停止 RAF 进入休眠
      this.isRunning = false;
      this.rafId = null;
      this.ctx.clearRect(0, 0, rect.width, rect.height);
    }
  };

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.isRunning = false;
    this.pool.clear();

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
  }
}
