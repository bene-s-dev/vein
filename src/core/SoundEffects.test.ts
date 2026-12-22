import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SoundManager, soundFx } from './SoundEffects.js';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(key: string) { return store.has(key) ? store.get(key)! : null; },
    key(index: number) { return Array.from(store.keys())[index] ?? null; },
    removeItem(key: string) { store.delete(key); },
    setItem(key: string, value: string) { store.set(key, String(value)); }
  };
}

describe('SoundManager', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true
    });
  });

  it('exports singleton soundFx as a SoundManager instance', () => {
    expect(soundFx).toBeInstanceOf(SoundManager);
  });

  it('initializes with default volumes and unmuted state', () => {
    const sm = new SoundManager();
    expect(sm.sfxVolume).toBe(1);
    expect(sm.musicVolume).toBe(1);
    expect(sm.soundMuted).toBe(false);
    expect(sm.musicMuted).toBe(false);
    expect(sm.muted).toBe(false);
    expect(sm.initialized).toBe(false);
  });

  it('loads persisted volume and mute settings from localStorage with clamping', () => {
    localStorage.setItem('vein_sfx_vol', '1.8');
    localStorage.setItem('vein_music_vol', '-0.4');
    localStorage.setItem('vein_sound_muted', '1');
    localStorage.setItem('vein_music_muted', '1');

    const sm = new SoundManager();
    expect(sm.sfxVolume).toBe(1);
    expect(sm.musicVolume).toBe(0);
    expect(sm.soundMuted).toBe(true);
    expect(sm.musicMuted).toBe(true);
  });

  it('clamps setSfxVolume and setMusicVolume into [0, 1] and syncs mute flags', () => {
    const sm = new SoundManager();

    expect(sm.setSfxVolume(1.5)).toBe(1);
    expect(sm.soundMuted).toBe(false);
    expect(localStorage.getItem('vein_sfx_vol')).toBe('1');

    expect(sm.setSfxVolume(-0.25)).toBe(0);
    expect(sm.soundMuted).toBe(true);
    expect(localStorage.getItem('vein_sound_muted')).toBe('1');

    expect(sm.setSfxVolume('0.45')).toBeCloseTo(0.45);
    expect(sm.soundMuted).toBe(false);

    expect(sm.setSfxVolume('not-a-number')).toBe(0);
    expect(sm.soundMuted).toBe(true);

    expect(sm.setMusicVolume(2.2)).toBe(1);
    expect(sm.musicMuted).toBe(false);
    expect(localStorage.getItem('vein_music_vol')).toBe('1');

    expect(sm.setMusicVolume(0.0005)).toBeCloseTo(0.0005);
    expect(sm.musicMuted).toBe(true);
    expect(localStorage.getItem('vein_music_muted')).toBe('1');

    expect(sm.setMusicVolume(-3)).toBe(0);
    expect(sm.musicMuted).toBe(true);
  });

  it('toggles sound and music mute states and persists them', () => {
    const sm = new SoundManager();

    expect(sm.toggleSoundMute()).toBe(true);
    expect(sm.soundMuted).toBe(true);
    expect(sm.muted).toBe(true);
    expect(localStorage.getItem('vein_sound_muted')).toBe('1');

    expect(sm.toggleMute()).toBe(false);
    expect(sm.soundMuted).toBe(false);
    expect(localStorage.getItem('vein_sound_muted')).toBe('0');

    expect(sm.toggleMusicMute()).toBe(true);
    expect(sm.musicMuted).toBe(true);
    expect(localStorage.getItem('vein_music_muted')).toBe('1');

    expect(sm.toggleMusicMute()).toBe(false);
    expect(sm.musicMuted).toBe(false);
    expect(localStorage.getItem('vein_music_muted')).toBe('0');
  });

  it('safely no-ops all SFX, loops, and music calls when AudioContext is unavailable', () => {
    const sm = new SoundManager();

    expect(() => {
      sm.init();
      sm.ensureContext();
      expect(sm.initialized).toBe(false);
      expect(sm.ctx).toBeNull();
      expect(sm.createNoiseBufferSource('brown')).toBeNull();
      expect(sm._getNoiseBuffer('pink')).toBeNull();

      // Vehicle loops
      sm.startDrive();
      sm.stopDrive();
      sm.stopDrive(true);
      sm.startJetpack();
      sm.playJetpack();
      sm.stopJetpack(true);
      sm.startDrilling();
      sm.playDrillTick();
      sm.stopDrilling(true);
      sm.stopDrill(true);
      sm.startRefuel();
      sm.stopRefuel();
      sm.startOverclockCharge(5);
      sm.stopOverclockCharge();
      sm.stopAllLoops();

      // Gameplay SFX
      sm.playTileDestroy();
      sm.playOreCollect(4);
      sm.playGemCollect(2);
      sm.playClick();
      sm.playSeismicPing();
      sm.playCashCascade(5);
      sm.playPurchase();
      sm.playUpgrade();
      sm.playSmelt();
      sm.playFurnace();
      sm.playMetalClack();
      sm.playCoalFeed();
      sm.playError();
      sm.playCargoFull();
      sm.playDamage();
      sm.playCockpitAlarm();
      sm.playWeldSparks();
      sm.playRefuelComplete();

      // Space & Event SFX
      sm.playExplosion();
      sm.playCountdownBeep(3);
      sm.speakCountdownWord('Ignition!');
      sm.stopCountdownSpeech();
      sm.playRocketLaunch();
      sm.playSpaceWhoosh();
      sm.playAtmosphericReentry();
      sm.playRocketTouchdown();
      sm.playItemUse();
      sm.playArtifactFind();
      sm.playPneumaticDeposit();
      sm.playGeothermalRefuel();

      // Ambient music
      sm.startSoundtrack();
      sm.updateSoundtrack(15, { isMars: true, isNight: false, isRaining: true });
    }).not.toThrow();
  });

  it('deaktiviert Audio nach erstem Init-Fehler und schließt teilweise erzeugte AudioContexts', () => {
    let created = 0;
    const close = vi.fn(() => Promise.resolve());
    class FailingAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      constructor() { created++; }
      createDynamicsCompressor() { throw new Error('boom'); }
      close = close;
    }
    vi.stubGlobal('window', { AudioContext: FailingAudioContext });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const sm = new SoundManager();
      sm.init();
      sm.init();
      sm.ensureContext();
      sm.ensureContext();
      expect(created).toBe(1);
      expect(close).toHaveBeenCalledTimes(1);
      expect(sm.initFailed).toBe(true);
      expect(sm.initialized).toBe(false);
      expect(sm.ctx).toBeNull();
    } finally {
      warnSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('konstruiert SoundManager auch bei blockiertem localStorage', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem() { throw new Error('SecurityError'); },
        setItem() { throw new Error('SecurityError'); },
        removeItem() { throw new Error('SecurityError'); }
      },
      configurable: true,
      writable: true
    });
    expect(() => new SoundManager()).not.toThrow();
  });

  it('keeps loop active compatibility getters/setters synchronized', () => {
    const sm = new SoundManager();

    sm._jetpackRunning = true;
    expect(sm._jetpackActive).toBe(true);
    sm._jetpackActive = false;
    expect(sm._jetpackRunning).toBe(false);

    sm._refuelRunning = true;
    expect(sm._refuelActive).toBe(true);

    sm._drillRunning = true;
    expect(sm._drillActive).toBe(true);

    sm._driveRunning = true;
    expect(sm._driveActive).toBe(true);
  });
});
