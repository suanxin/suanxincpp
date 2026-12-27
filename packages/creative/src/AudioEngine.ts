/**
 * 纯前端 Web Audio 合成音频引擎
 * 支持 5 种合成音色、5 种内置游戏音效、和弦与手机端点击解锁，零外部音频文件依赖。
 */

export type MusicTone = 'piano' | 'guzheng' | 'bell' | 'chip' | 'sine';
export type MusicSfx = 'pop' | 'coin' | 'hit' | 'win' | 'fail';

export class CreativeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private tone: MusicTone = 'piano';
  private volume = 0.7; // 0.0 ~ 1.0
  private muted = false;
  private activeNodes: Set<AudioNode> = new Set();
  private audioBufferMap: Map<string, AudioBuffer> = new Map();
  private activeTrackSources: Map<
    string,
    {
      source: AudioBufferSourceNode;
      buffer: AudioBuffer;
      loop: boolean;
      startedAt: number;
      pausedAt: number;
      isPaused: boolean;
    }
  > = new Map();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** 手机端/浏览器安全策略要求在用户点击事件中调用一次以解锁发声 */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  public setTone(name: string): void {
    const normalized = name.trim().toLowerCase();
    if (
      normalized === 'piano' ||
      normalized === 'guzheng' ||
      normalized === 'bell' ||
      normalized === 'chip' ||
      normalized === 'sine'
    ) {
      this.tone = normalized;
    }
  }

  public setVolume(vol0To100: number): void {
    this.volume = Math.max(0, Math.min(100, vol0To100)) / 100;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.01);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.01);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public stopAll(): void {
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // 忽略已结束的节点
      }
    }
    this.activeNodes.clear();
    this.stopTrack();
  }

  /** 加载音频文件（MP3, AAC, OGG, WAV, PCM, MIDI），返回是否成功 */
  public async loadTrack(id: string, url: string): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const lower = url.toLowerCase();
    if (lower.endsWith('.wma')) {
      console.warn(`[SuanxinCPP Audio] 暂不支持 WMA 格式音频 (${url})，请转换为 MP3/WAV/OGG 后使用。`);
      return false;
    }

    try {
      const resp = await fetch(url);
      if (!resp.ok) {
        console.warn(`[SuanxinCPP Audio] 无法加载音频文件: ${url} (HTTP ${resp.status})`);
        return false;
      }
      const ab = await resp.arrayBuffer();

      let buffer: AudioBuffer;
      if (lower.endsWith('.pcm')) {
        buffer = this.decodePCM(ab, ctx);
      } else if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
        buffer = await this.decodeMIDI(ab, ctx);
      } else {
        buffer = await ctx.decodeAudioData(ab);
      }

      this.audioBufferMap.set(id, buffer);
      return true;
    } catch (err: any) {
      console.warn(`[SuanxinCPP Audio] 音频文件解码失败 (${url}):`, err?.message || err);
      return false;
    }
  }

  /** 播放已加载的音频文件 */
  public playTrack(id: string, loop = false): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const buffer = this.audioBufferMap.get(id);
    if (!buffer) {
      console.warn(`[SuanxinCPP Audio] 未找到已加载的音频编号: "${id}"，请先调用 music.load(path, id) 加载。`);
      return;
    }

    // 若当前正在播放，先平滑停止
    const existing = this.activeTrackSources.get(id);
    if (existing && !existing.isPaused) {
      try {
        existing.source.stop();
        existing.source.disconnect();
      } catch {}
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = loop;
    source.connect(this.masterGain);

    const now = ctx.currentTime;
    let offset = 0;
    if (existing && existing.isPaused) {
      offset = existing.pausedAt % buffer.duration;
    }

    source.start(now, offset);
    source.onended = () => {
      const current = this.activeTrackSources.get(id);
      if (current && current.source === source && !current.loop && !current.isPaused) {
        this.activeTrackSources.delete(id);
      }
    };

    this.activeTrackSources.set(id, {
      source,
      buffer,
      loop,
      startedAt: now - offset,
      pausedAt: 0,
      isPaused: false,
    });
  }

  /** 暂停音频播放 */
  public pauseTrack(id?: string): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const pauseSingle = (trackId: string) => {
      const track = this.activeTrackSources.get(trackId);
      if (track && !track.isPaused) {
        const elapsed = ctx.currentTime - track.startedAt;
        try {
          track.source.stop();
          track.source.disconnect();
        } catch {}
        track.pausedAt = elapsed;
        track.isPaused = true;
      }
    };

    if (id) {
      pauseSingle(id);
    } else {
      for (const trackId of this.activeTrackSources.keys()) {
        pauseSingle(trackId);
      }
    }
  }

  /** 停止音频播放并重置进度 */
  public stopTrack(id?: string): void {
    const stopSingle = (trackId: string) => {
      const track = this.activeTrackSources.get(trackId);
      if (track) {
        try {
          track.source.stop();
          track.source.disconnect();
        } catch {}
        this.activeTrackSources.delete(trackId);
      }
    };

    if (id) {
      stopSingle(id);
    } else {
      for (const trackId of Array.from(this.activeTrackSources.keys())) {
        stopSingle(trackId);
      }
    }
  }

  /** 解码纯 16-bit PCM (默认 44.1kHz 单声道) */
  private decodePCM(arrayBuffer: ArrayBuffer, ctx: AudioContext): AudioBuffer {
    const int16 = new Int16Array(arrayBuffer);
    const audioBuf = ctx.createBuffer(1, int16.length, 44100);
    const channelData = audioBuf.getChannelData(0);
    for (let i = 0; i < int16.length; i++) {
      channelData[i] = int16[i] / 32768.0;
    }
    return audioBuf;
  }

  /** 轻量 MIDI 简易离屏合成解码 */
  private async decodeMIDI(arrayBuffer: ArrayBuffer, ctx: AudioContext): Promise<AudioBuffer> {
    const view = new DataView(arrayBuffer);
    let offset = 0;

    const readStr = (len: number) => {
      let s = '';
      for (let i = 0; i < len; i++) s += String.fromCharCode(view.getUint8(offset++));
      return s;
    };

    const header = readStr(4);
    if (header !== 'MThd') {
      return ctx.createBuffer(1, 44100 * 0.1, 44100);
    }

    const headerLen = view.getUint32(offset);
    offset += 4;
    offset += 2; // format
    const trackCount = view.getUint16(offset);
    offset += 2;
    const division = view.getUint16(offset) || 480;
    offset += 2;
    offset += Math.max(0, headerLen - 6);

    interface MidiNoteEvent {
      pitch: number;
      startSec: number;
      durationSec: number;
    }

    const notes: MidiNoteEvent[] = [];
    let tempoUsPerBeat = 500000; // 120 BPM

    for (let t = 0; t < trackCount && offset < view.byteLength; t++) {
      readStr(4); // 读取块类型（同时推进 offset），当前实现不区分块种类
      const chunkLen = view.getUint32(offset);
      offset += 4;
      const endOffset = offset + chunkLen;

      let curTicks = 0;
      let runningStatus = 0;
      const activeNotes: Map<number, number> = new Map();

      const readVlq = () => {
        let val = 0;
        let b = 0;
        do {
          if (offset >= endOffset) break;
          b = view.getUint8(offset++);
          val = (val << 7) | (b & 0x7f);
        } while (b & 0x80);
        return val;
      };

      while (offset < endOffset) {
        const delta = readVlq();
        curTicks += delta;
        if (offset >= endOffset) break;

        let status = view.getUint8(offset);
        if (status >= 0x80) {
          offset++;
          runningStatus = status;
        } else {
          status = runningStatus;
        }

        const eventType = status >> 4;
        if (eventType === 0x9) {
          // Note On
          const pitch = view.getUint8(offset++);
          const velocity = view.getUint8(offset++);
          const timeSec = (curTicks / division) * (tempoUsPerBeat / 1000000);
          if (velocity > 0) {
            activeNotes.set(pitch, timeSec);
          } else if (activeNotes.has(pitch)) {
            const startSec = activeNotes.get(pitch)!;
            activeNotes.delete(pitch);
            notes.push({ pitch, startSec, durationSec: Math.max(0.1, timeSec - startSec) });
          }
        } else if (eventType === 0x8) {
          // Note Off
          const pitch = view.getUint8(offset++);
          offset++; // ignore release velocity
          if (activeNotes.has(pitch)) {
            const timeSec = (curTicks / division) * (tempoUsPerBeat / 1000000);
            const startSec = activeNotes.get(pitch)!;
            activeNotes.delete(pitch);
            notes.push({ pitch, startSec, durationSec: Math.max(0.1, timeSec - startSec) });
          }
        } else if (status === 0xff) {
          // Meta Event
          const metaType = view.getUint8(offset++);
          const metaLen = readVlq();
          if (metaType === 0x51 && metaLen === 3) {
            // Set Tempo
            tempoUsPerBeat = (view.getUint8(offset) << 16) | (view.getUint8(offset + 1) << 8) | view.getUint8(offset + 2);
          }
          offset += metaLen;
        } else if (status === 0xf0 || status === 0xf7) {
          // SysEx
          const len = readVlq();
          offset += len;
        } else if (eventType === 0xc || eventType === 0xd) {
          offset += 1;
        } else {
          offset += 2;
        }
      }
      offset = endOffset;
    }

    if (notes.length === 0) {
      return ctx.createBuffer(1, 44100 * 0.1, 44100);
    }

    let maxEnd = 0.5;
    for (const n of notes) {
      maxEnd = Math.max(maxEnd, n.startSec + n.durationSec);
    }
    maxEnd = Math.min(maxEnd + 0.5, 300); // 限制最多5分钟

    const sampleRate = 44100;
    const offlineCtx = new (window.OfflineAudioContext || (window as any).webkitOfflineAudioContext)(
      2,
      Math.ceil(sampleRate * maxEnd),
      sampleRate
    );

    for (const n of notes) {
      const freq = 440 * Math.pow(2, (n.pitch - 69) / 12);
      this.synthPiano(offlineCtx, offlineCtx.destination, freq, n.startSec, n.durationSec, 0.22);
    }

    return await offlineCtx.startRendering();
  }

  public playNote(freq: number, durationMs = 450, gainScale = 1.0): void {
    if (this.muted || !Number.isFinite(freq) || freq <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const dur = Math.max(0.03, Math.min(durationMs / 1000, 6.0));
    const peak = 0.28 * gainScale;

    if (this.tone === 'guzheng') {
      this.synthGuzheng(ctx, this.masterGain, freq, now, dur, peak);
    } else if (this.tone === 'bell') {
      this.synthBell(ctx, this.masterGain, freq, now, dur, peak);
    } else if (this.tone === 'chip') {
      this.synthOsc(ctx, this.masterGain, 'square', freq, now, dur, peak * 0.55, 0.005);
    } else if (this.tone === 'sine') {
      this.synthOsc(ctx, this.masterGain, 'sine', freq, now, dur, peak, 0.01);
    } else {
      // piano（默认）
      this.synthPiano(ctx, this.masterGain, freq, now, dur, peak);
    }
  }

  public playBeep(freq: number, durationMs = 120): void {
    this.playNote(freq, durationMs, 0.85);
  }

  public playChord(freqs: number[], durationMs = 600): void {
    if (freqs.length === 0) return;
    const scale = 1 / Math.sqrt(freqs.length);
    for (const f of freqs) {
      this.playNote(f, durationMs, scale);
    }
  }

  public playSfx(name: string): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const key = name.trim().toLowerCase();

    if (key === 'pop') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(this.masterGain);
      this.trackOsc(osc, now, now + 0.12);
    } else if (key === 'coin') {
      this.synthOsc(ctx, this.masterGain, 'triangle', 987.77, now, 0.09, 0.25, 0.005);
      this.synthOsc(ctx, this.masterGain, 'triangle', 1318.51, now + 0.08, 0.22, 0.28, 0.005);
    } else if (key === 'hit') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain);
      gain.connect(this.masterGain);
      this.trackOsc(osc, now, now + 0.14);
    } else if (key === 'win') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        this.synthPiano(ctx, this.masterGain!, f, now + idx * 0.09, 0.35, 0.24);
      });
    } else if (key === 'fail') {
      // 柔和的提示音，避免刺耳挫败感
      this.synthOsc(ctx, this.masterGain, 'triangle', 349.23, now, 0.18, 0.2, 0.01);
      this.synthOsc(ctx, this.masterGain, 'triangle', 293.66, now + 0.16, 0.26, 0.18, 0.01);
    }
  }

  /** 根据 HostSyscall 指令直接执行音频动作 */
  public handleCommand(action: string, params: number[], payload: string): boolean {
    if (!action.startsWith('music_')) return false;
    switch (action) {
      case 'music_tone':
        this.setTone(payload);
        return true;
      case 'music_vol':
        if (params.length >= 1) this.setVolume(params[0]);
        return true;
      case 'music_tempo':
        return true;
      case 'music_load':
        try {
          const [path, id] = JSON.parse(payload);
          this.loadTrack(id, path);
        } catch {}
        return true;
      case 'music_track_play':
        this.playTrack(payload, (params[0] ?? 0) > 0.5);
        return true;
      case 'music_pause':
        this.pauseTrack(payload || undefined);
        return true;
      case 'music_stop':
        if (payload) {
          this.stopTrack(payload);
        } else {
          this.stopAll();
        }
        return true;
      case 'music_sfx':
        this.playSfx(payload);
        return true;
      case 'music_beep':
        if (params.length >= 1) this.playBeep(params[0], params[1] ?? 120);
        return true;
      case 'music_note':
        if (params.length >= 1) this.playNote(params[0], params[1] ?? 450);
        return true;
      case 'music_chord':
        if (params.length >= 2) this.playChord(params.slice(1), params[0]);
        return true;
      default:
        return true;
    }
  }

  private trackOsc(osc: OscillatorNode, start: number, stop: number): void {
    this.activeNodes.add(osc);
    osc.onended = () => {
      this.activeNodes.delete(osc);
    };
    osc.start(start);
    osc.stop(stop);
  }

  private synthOsc(
    ctx: BaseAudioContext,
    dest: AudioNode,
    type: OscillatorType,
    freq: number,
    start: number,
    dur: number,
    peak: number,
    attack: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur + 0.05);
    osc.connect(gain);
    gain.connect(dest);
    this.trackOsc(osc, start, start + dur + 0.06);
  }

  private synthPiano(
    ctx: BaseAudioContext,
    dest: AudioNode,
    freq: number,
    start: number,
    dur: number,
    peak: number
  ): void {
    const tail = Math.max(dur, 0.25) + 0.15;
    // 基音（三角波）
    this.synthOsc(ctx, dest, 'triangle', freq, start, tail, peak, 0.008);
    // 二倍泛音（清脆明亮度）
    this.synthOsc(ctx, dest, 'sine', freq * 2, start, tail * 0.55, peak * 0.35, 0.005);
  }

  private synthGuzheng(
    ctx: BaseAudioContext,
    dest: AudioNode,
    freq: number,
    start: number,
    dur: number,
    peak: number
  ): void {
    const tail = Math.max(dur, 0.45) + 0.35;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, start);
    osc2.frequency.setValueAtTime(freq * 1.003, start); // 轻微失谐模拟双弦共振

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.5, start);
    filter.frequency.setValueAtTime(Math.min(freq * 6, 8000), start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.3, 220), start + tail * 0.8);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak * 0.9, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + tail);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    this.trackOsc(osc1, start, start + tail + 0.02);
    this.trackOsc(osc2, start, start + tail + 0.02);
  }

  private synthBell(
    ctx: BaseAudioContext,
    dest: AudioNode,
    freq: number,
    start: number,
    dur: number,
    peak: number
  ): void {
    const tail = Math.max(dur, 0.6) + 0.4;
    this.synthOsc(ctx, dest, 'sine', freq, start, tail, peak * 0.85, 0.004);
    this.synthOsc(ctx, dest, 'sine', freq * 2.756, start, tail * 0.65, peak * 0.35, 0.003);
  }
}

export const sharedAudioEngine = new CreativeAudioEngine();
