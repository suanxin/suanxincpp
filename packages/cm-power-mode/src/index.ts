import { Extension } from '@codemirror/state';
import { createPowerModePlugin } from './plugin';
import { PowerModeOptions } from './types';

/**
 * CodeMirror 6 极客心流扩展主入口
 *
 * @example
 * ```ts
 * import { EditorState } from '@codemirror/state';
 * import { cpp } from '@codemirror/lang-cpp';
 * import { powerMode } from '@suanxin/cm-power-mode';
 *
 * const state = EditorState.create({
 *   extensions: [
 *     cpp(),
 *     powerMode({
 *       theme: 'hacker', // 'hacker' | 'maliang' | 'fireworks' | 'subtle'
 *       sound: true,
 *       particles: true,
 *       combo: true,
 *     })
 *   ]
 * });
 * ```
 */
export function powerMode(options: PowerModeOptions = {}): Extension {
  return createPowerModePlugin(options);
}

export * from './types';
export { SoundSynthesizer } from './sound/SoundSynthesizer';
export { ParticleCanvas } from './canvas/ParticleCanvas';
export { ParticlePool } from './canvas/ParticlePool';
export { ComboHUD } from './hud/ComboHUD';
export { createPowerModePlugin } from './plugin';
