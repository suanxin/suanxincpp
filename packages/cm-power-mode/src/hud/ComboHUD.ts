import { PowerModeTheme } from '../types';

/**
 * 极客 / 马良 连击成就浮动面板 (Combo HUD)
 * 零外部 CSS 依赖，纯防御性行内样式挂载
 */
export class ComboHUD {
  private container: HTMLElement;
  private badge: HTMLDivElement;
  private countSpan: HTMLSpanElement;
  private labelSpan: HTMLSpanElement;
  private theme: PowerModeTheme;
  private threshold: number;
  private timeoutMs: number;
  private combo = 0;
  private resetTimer: number | null = null;
  private isVisible = false;

  constructor(
    container: HTMLElement,
    theme: PowerModeTheme = 'hacker',
    threshold = 5,
    timeoutMs = 2000
  ) {
    this.container = container;
    this.theme = theme;
    this.threshold = threshold;
    this.timeoutMs = timeoutMs;

    this.badge = document.createElement('div');
    this.badge.style.position = 'absolute';
    this.badge.style.top = '12px';
    this.badge.style.right = '16px';
    this.badge.style.zIndex = '20';
    this.badge.style.pointerEvents = 'none';
    this.badge.style.opacity = '0';
    this.badge.style.transform = 'scale(0.85)';
    this.badge.style.transition = 'opacity 0.15s ease-out, transform 0.15s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
    this.badge.style.display = 'flex';
    this.badge.style.alignItems = 'baseline';
    this.badge.style.gap = '6px';
    this.badge.style.padding = '4px 10px';
    this.badge.style.borderRadius = '6px';
    this.badge.style.fontFamily = 'monospace, ui-monospace, sans-serif';
    this.badge.style.fontWeight = 'bold';
    this.badge.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.3)';
    this.badge.style.userSelect = 'none';

    this.labelSpan = document.createElement('span');
    this.labelSpan.style.fontSize = '11px';
    this.labelSpan.style.letterSpacing = '1px';
    this.labelSpan.style.opacity = '0.85';

    this.countSpan = document.createElement('span');
    this.countSpan.style.fontSize = '18px';
    this.countSpan.style.lineHeight = '1';

    this.badge.appendChild(this.labelSpan);
    this.badge.appendChild(this.countSpan);

    this.applyThemeStyle();

    if (getComputedStyle(container).position === 'static') {
      container.style.position = 'relative';
    }
    container.appendChild(this.badge);
  }

  public setTheme(theme: PowerModeTheme): void {
    this.theme = theme;
    this.applyThemeStyle();
  }

  private applyThemeStyle(): void {
    if (this.theme === 'maliang') {
      this.badge.style.background = 'linear-gradient(135deg, rgba(217, 56, 58, 0.92), rgba(160, 30, 40, 0.95))';
      this.badge.style.color = '#fff6ea';
      this.badge.style.border = '1px solid rgba(232, 168, 56, 0.6)';
      this.labelSpan.textContent = '神笔灵韵';
    } else if (this.theme === 'fireworks') {
      this.badge.style.background = 'linear-gradient(135deg, #ff0055, #9900ff)';
      this.badge.style.color = '#ffffff';
      this.badge.style.border = '1px solid #ffcc00';
      this.labelSpan.textContent = 'FEVER';
    } else {
      // 默认 hacker / subtle
      this.badge.style.background = 'rgba(10, 20, 28, 0.88)';
      this.badge.style.color = '#00ff66';
      this.badge.style.border = '1px solid rgba(0, 255, 102, 0.4)';
      this.badge.style.backdropFilter = 'blur(6px)';
      this.labelSpan.textContent = 'COMBO';
    }
  }

  /**
   * 击键时步进连击数
   */
  public bump(): number {
    this.combo++;

    if (this.resetTimer !== null) {
      window.clearTimeout(this.resetTimer);
    }
    this.resetTimer = window.setTimeout(() => {
      this.reset();
    }, this.timeoutMs);

    if (this.combo >= this.threshold) {
      this.countSpan.textContent = `x${this.combo}`;
      if (!this.isVisible) {
        this.badge.style.opacity = '1';
        this.isVisible = true;
      }

      // 里程碑弹性震颤动画 (10, 20, 50, 100...)
      const isMilestone = this.combo % 10 === 0 || this.combo === 5;
      const targetScale = isMilestone ? '1.25' : '1.05';
      this.badge.style.transform = `scale(${targetScale})`;
      setTimeout(() => {
        if (this.isVisible) {
          this.badge.style.transform = 'scale(1.0)';
        }
      }, 90);
    }

    return this.combo;
  }

  public reset(): void {
    this.combo = 0;
    this.isVisible = false;
    this.badge.style.opacity = '0';
    this.badge.style.transform = 'scale(0.85)';
    if (this.resetTimer !== null) {
      window.clearTimeout(this.resetTimer);
      this.resetTimer = null;
    }
  }

  public destroy(): void {
    if (this.resetTimer !== null) {
      window.clearTimeout(this.resetTimer);
      this.resetTimer = null;
    }
    if (this.badge.parentNode) {
      this.badge.parentNode.removeChild(this.badge);
    }
  }
}
