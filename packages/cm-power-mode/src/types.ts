export type PowerModeTheme = 'hacker' | 'maliang' | 'fireworks' | 'subtle';

export type SoundEffectType = 'mechanical' | 'pentatonic' | 'synth8bit' | 'none';

export interface PowerModeOptions {
  /**
   * Visual and audio theme preset:
   * - 'hacker': Cyber amber/green terminal sparks, mechanical click audio, sleek HUD.
   * - 'maliang': Chinese traditional ink & mineral colors, pentatonic waterdrop chime audio.
   * - 'fireworks': Multi-color festive firework bursts, 8-bit synth sound.
   * - 'subtle': Low-power quiet spark, no audio, ultra minimal.
   * Default: 'hacker'
   */
  theme?: PowerModeTheme;

  /**
   * Enable Web Audio synthesized procedural sound.
   * Zero external audio files loaded.
   * Default: true
   */
  sound?: boolean;

  /**
   * Sound synthesis timbre type. If omitted, automatically derived from theme.
   */
  soundType?: SoundEffectType;

  /**
   * Sound volume (0.0 to 1.0).
   * Default: 0.1
   */
  soundVolume?: number;

  /**
   * Enable particle canvas explosion effects on typing.
   * Default: true
   */
  particles?: boolean;

  /**
   * Base particle count emitted per keystroke.
   * Default: 5
   */
  particleCount?: number;

  /**
   * Custom particle colors. If omitted, theme default palette is used.
   */
  particleColors?: string[];

  /**
   * Enable Combo streak counter HUD.
   * Default: true
   */
  combo?: boolean;

  /**
   * Combo streak threshold to start showing the HUD.
   * Default: 5
   */
  comboThreshold?: number;

  /**
   * Combo timeout in milliseconds before streak resets.
   * Default: 2000 ms
   */
  comboTimeoutMs?: number;

  /**
   * Maximum capacity of pre-allocated static particle pool (Zero-GC).
   * Default: 180
   */
  maxActiveParticles?: number;

  /**
   * LocalStorage key to persist user preferences (e.g. mute toggle).
   * Default: 'suanxin_power_mode_pref'
   */
  storageKey?: string;
}

export interface UserPowerModePreferences {
  soundEnabled: boolean;
  particlesEnabled: boolean;
  volume: number;
}
