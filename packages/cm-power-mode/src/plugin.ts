import { ViewPlugin, ViewUpdate, EditorView } from '@codemirror/view';
import { SoundSynthesizer } from './sound/SoundSynthesizer';
import { ParticleCanvas } from './canvas/ParticleCanvas';
import { ComboHUD } from './hud/ComboHUD';
import { PowerModeOptions, SoundEffectType } from './types';

export class PowerModePluginInstance {
  public view: EditorView;
  public sound: SoundSynthesizer | null = null;
  public canvas: ParticleCanvas | null = null;
  public hud: ComboHUD | null = null;
  public lastActionTime = 0;
  public lastKeyDown = '';
  public boundKeyDown: (e: KeyboardEvent) => void;
  public baseCount: number;

  constructor(view: EditorView, options: PowerModeOptions = {}) {
    this.view = view;
    this.baseCount = options.particleCount || 5;

    const theme = options.theme || 'hacker';
    const soundEnabled = options.sound !== false && theme !== 'subtle';
    const particlesEnabled = options.particles !== false;
    const comboEnabled = options.combo !== false && theme !== 'subtle';

    // 默认音效音色推导
    let soundType: SoundEffectType = options.soundType || (
      theme === 'maliang' ? 'pentatonic' :
      theme === 'fireworks' ? 'synth8bit' :
      theme === 'subtle' ? 'none' : 'mechanical'
    );
    if (!soundEnabled) soundType = 'none';

    // 1. 初始化音效引擎
    if (soundType !== 'none') {
      const defaultVol = soundType === 'pentatonic' ? 0.25 : 0.12;
      this.sound = new SoundSynthesizer(soundType, options.soundVolume ?? defaultVol);
    }

    // 2. 初始化粒子 Canvas
    if (particlesEnabled) {
      try {
        this.canvas = new ParticleCanvas(
          view.dom,
          theme,
          options.particleColors,
          options.maxActiveParticles ?? 180
        );
      } catch (e) {
        console.warn('[cm-power-mode] Canvas failed to initialize:', e);
      }
    }

    // 3. 初始化连击 HUD
    if (comboEnabled) {
      this.hud = new ComboHUD(
        view.dom,
        theme,
        options.comboThreshold ?? 5,
        options.comboTimeoutMs ?? 2000
      );
    }

    // 4. 监听键盘捕获特殊按键类型 (Enter, Backspace, Space) 与手势解锁
    this.boundKeyDown = (e: KeyboardEvent) => {
      this.lastKeyDown = e.key;
      this.sound?.unlock();
    };
    view.dom.addEventListener('keydown', this.boundKeyDown, { passive: true });
    view.dom.addEventListener('pointerdown', () => this.sound?.unlock(), { passive: true });
  }

  public update(update: ViewUpdate): void {
    if (!update.docChanged) return;

    // 严格过滤外部/程序化代码重置或初次加载，仅在用户物理输入时触发音效与粒子
    const isUserEvent = update.transactions.some(
      (tr) => tr.isUserEvent('input') || tr.isUserEvent('delete') || tr.isUserEvent('undo') || tr.isUserEvent('redo')
    );
    if (!isUserEvent) return;

    const now = performance.now();
    // 30ms 最小触发节流，防学生长按按键狂刷
    if (now - this.lastActionTime < 30) return;
    this.lastActionTime = now;

    const key = this.lastKeyDown;
    const isEnter = key === 'Enter';

    // 1. 声音回馈
    if (this.sound) {
      this.sound.play(key);
    }

    // 2. 连击计数
    let currentCombo = 1;
    if (this.hud) {
      currentCombo = this.hud.bump();
    }

    // 3. 获取光标屏幕视口绝对坐标（调度至 DOM measuring 阶段，严禁在 ViewUpdate 期间同步读取布局）
    if (this.canvas) {
      const headPos = update.view.state.selection.main.head;
      const burstMultiplier = isEnter ? 1.5 : currentCombo >= 20 ? 1.25 : 1.0;
      const count = isEnter ? this.baseCount * 2 : this.baseCount;

      if (typeof update.view.requestMeasure === 'function') {
        update.view.requestMeasure({
          read: (view) => {
            try {
              return view.coordsAtPos(headPos);
            } catch {
              return null;
            }
          },
          write: (coords) => {
            if (coords && this.canvas) {
              this.canvas.emit(coords.left, coords.bottom, count, burstMultiplier);
            }
          },
        });
      } else {
        requestAnimationFrame(() => {
          if (!this.canvas) return;
          try {
            const coords = this.view.coordsAtPos(headPos);
            if (coords) {
              this.canvas.emit(coords.left, coords.bottom, count, burstMultiplier);
            }
          } catch {
            // ignore
          }
        });
      }
    }
  }

  public destroy(): void {
    this.view.dom.removeEventListener('keydown', this.boundKeyDown);
    if (this.sound) {
      this.sound.destroy();
      this.sound = null;
    }
    if (this.canvas) {
      this.canvas.destroy();
      this.canvas = null;
    }
    if (this.hud) {
      this.hud.destroy();
      this.hud = null;
    }
  }
}

/**
 * CodeMirror 6 极客心流扩展 ViewPlugin 工厂
 */
export function createPowerModePlugin(options: PowerModeOptions = {}): ViewPlugin<PowerModePluginInstance> {
  return ViewPlugin.fromClass(
    class extends PowerModePluginInstance {
      constructor(view: EditorView) {
        super(view, options);
      }
    }
  );
}
