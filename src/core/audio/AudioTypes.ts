export type NoiseType = 'brown' | 'pink' | 'white';

export interface SurfaceContext {
  isMars?: boolean;
  isNight?: boolean;
  isRaining?: boolean;
}

/**
 * Shared interface exposed by SoundManager to its modular audio subsystems.
 */
export interface AudioHost {
  readonly ctx: AudioContext | null;
  readonly masterGain: GainNode | null;
  readonly sfxGain: GainNode | null;
  readonly musicMasterGain: GainNode | null;
  readonly initialized: boolean;
  readonly muted: boolean;
  readonly musicMuted: boolean;

  isMenuOpen(): boolean;
  ensureContext(): void;
  createNoiseBufferSource(type?: NoiseType): AudioBufferSourceNode | null;
  _makeSeamlessLoopBuffer(data: Float32Array): void;
  _smoothGainTo(gainParam: AudioParam | null | undefined, target: number, timeConst?: number): void;
}
