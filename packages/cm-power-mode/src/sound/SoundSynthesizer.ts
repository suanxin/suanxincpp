import { SoundEffectType } from '../types';

/**
 * 纯前端 Web Audio API 程序化音效合成器
 * 0 音频资源文件、0 毫秒网络延迟、0 内存解码负担
 */
export class SoundSynthesizer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume: number;
  private soundType: SoundEffectType;
  private lastPlayTime = 0;
  private pentatonicIndex = 0;

  // 五声音阶（升至 C5~A6 高灵敏听觉频段：宫 C5, 商 D5, 角 E5, 徵 G5, 羽 A5 及高八度）
  // 500Hz~1800Hz 是人耳最敏感频段，能强力穿透塑料键盘敲击的低频杂音
  private readonly PENTATONIC_FREQS = [
    523.25, 587.33, 659.25, 783.99, 880.0,
    1046.5, 1174.66, 1318.51, 1567.98, 1760.0,
  ];

  constructor(soundType: SoundEffectType = 'mechanical', volume = 0.15) {
    this.soundType = soundType;
    this.volume = Math.max(0, Math.min(1, volume));
    this.setupUnlockListeners();
  }

  /**
   * 注册页面首次用户手势（点击/击键/触摸），合法解锁浏览器 AudioContext
   */
  private setupUnlockListeners(): void {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      this.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
    window.addEventListener('touchstart', unlock, { passive: true, once: true });
  }

  public unlock(): void {
    if (!this.initContext() || !this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private initContext(): boolean {
    if (this.ctx && this.masterGain) return true;
    try {
      const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxClass) return false;
      this.ctx = new AudioCtxClass();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  public setSoundType(type: SoundEffectType): void {
    this.soundType = type;
  }

  /**
   * 触发按键音效（内置节流防连续狂按爆音）
   */
  public play(key?: string): void {
    if (this.soundType === 'none' || this.volume <= 0) return;

    const now = performance.now();
    // 最小间隔 35ms，防长按爆音
    if (now - this.lastPlayTime < 35) return;
    this.lastPlayTime = now;

    if (!this.initContext() || !this.ctx || !this.masterGain) return;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
      return;
    }

    const audioNow = this.ctx.currentTime;
    const isEnter = key === 'Enter';
    const isSpace = key === ' ';

    switch (this.soundType) {
      case 'mechanical':
        this.playMechanicalClick(audioNow, isEnter, isSpace);
        break;
      case 'pentatonic':
        this.playPentatonicChime(audioNow, isEnter);
        break;
      case 'synth8bit':
        this.playSynth8Bit(audioNow, isEnter);
        break;
    }
  }

  /**
   * 机械键盘轴体音（青轴清脆 Click + 轴心触底 Thump）
   */
  private playMechanicalClick(t: number, isEnter: boolean, isSpace: boolean): void {
    if (!this.ctx || !this.masterGain) return;

    // 1. 高频 Click（簧片弹片音：极速衰减的尖锐微脉冲）
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';

    const baseFreq = isEnter ? 1200 : isSpace ? 1400 : 1800 + Math.random() * 400;
    clickOsc.frequency.setValueAtTime(baseFreq, t);

    clickGain.gain.setValueAtTime(0.35, t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);

    clickOsc.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(t);
    clickOsc.stop(t + 0.025);

    // 2. 低频 Thump（轴心与键帽触底沉音）
    const thumpOsc = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thumpOsc.type = 'sine';

    const thumpFreq = isEnter ? 95 : isSpace ? 110 : 140 + Math.random() * 30;
    thumpOsc.frequency.setValueAtTime(thumpFreq, t);

    thumpGain.gain.setValueAtTime(0.4, t);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.038);

    thumpOsc.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thumpOsc.start(t);
    thumpOsc.stop(t + 0.04);
  }

  /**
   * 国风五声音阶水滴琴音（宫商角徵羽）
   * 采用双振荡器声学架构（高频晶莹叮声 + 基频水滴余韵），产生极具穿透力且悦耳清脆的声音，
   * 彻底解决被薄膜/机械键盘物理敲击声遮盖的问题。
   */
  private playPentatonicChime(t: number, isEnter: boolean): void {
    if (!this.ctx || !this.masterGain) return;

    // 依序步进音阶，或者根据 Enter 触发高八度羽音
    let freq: number;
    if (isEnter) {
      freq = this.PENTATONIC_FREQS[this.PENTATONIC_FREQS.length - 1]; // 最高音羽
    } else {
      freq = this.PENTATONIC_FREQS[this.pentatonicIndex];
      this.pentatonicIndex = (this.pentatonicIndex + 1) % this.PENTATONIC_FREQS.length;
    }

    const decayDuration = isEnter ? 0.22 : 0.15; // 延长至 150ms~220ms 余音

    // ────── 振荡器 1：晶莹瞬态「叮」音（三角波，2倍泛音，破开键盘敲击杂音） ──────
    const pingOsc = this.ctx.createOscillator();
    const pingGain = this.ctx.createGain();
    pingOsc.type = 'triangle';
    pingOsc.frequency.setValueAtTime(freq * 2, t);

    pingGain.gain.setValueAtTime(0.7, t);
    pingGain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

    pingOsc.connect(pingGain);
    pingGain.connect(this.masterGain);
    pingOsc.start(t);
    pingOsc.stop(t + 0.04);

    // ────── 振荡器 2：水滴琴韵本体（正弦波，带水珠微滴下俯调 chirp + 悠长余韵） ──────
    const bodyOsc = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    bodyOsc.type = 'sine';

    // 水滴声典型轻微下弯音 (freq * 1.08 -> freq)
    bodyOsc.frequency.setValueAtTime(freq * 1.08, t);
    bodyOsc.frequency.exponentialRampToValueAtTime(freq, t + 0.03);

    // 强劲初始增益 (0.85)，优雅指数衰减
    bodyGain.gain.setValueAtTime(0.85, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + decayDuration);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.masterGain);
    bodyOsc.start(t);
    bodyOsc.stop(t + decayDuration + 0.01);
  }

  /**
   * 复古 8-Bit 方波音效
   */
  private playSynth8Bit(t: number, isEnter: boolean): void {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';

    const startFreq = isEnter ? 440 : 330 + Math.random() * 150;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.linearRampToValueAtTime(startFreq * 1.5, t + 0.03);

    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  public destroy(): void {
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // ignore
      }
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
