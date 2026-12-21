/**
 * Haptics.ts
 * Leichtgewichtiges haptisches Feedback (navigator.vibrate) für Mobilgeräte & Android-App.
 * Auf Geräten ohne Vibrations-API (Desktop / iOS Safari) sicherer No-Op.
 */

const STORAGE_KEY = 'vein_haptics_enabled';

class HapticsManager {
  private enabled: boolean;

  constructor() {
    this.enabled = true;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === '0') this.enabled = false;
    } catch (_) {}
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(val: boolean): void {
    this.enabled = !!val;
    try {
      localStorage.setItem(STORAGE_KEY, this.enabled ? '1' : '0');
    } catch (_) {}
  }

  toggle(): boolean {
    this.setEnabled(!this.enabled);
    if (this.enabled) this.tap();
    return this.enabled;
  }

  vibrate(pattern: VibratePattern): void {
    if (!this.enabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {}
  }

  tap(): void { this.vibrate(8); }
  mine(isRare = false): void { this.vibrate(isRare ? [14, 24, 22] : 9); }
  explosion(): void { this.vibrate([30, 25, 45]); }
  lottoLock(): void { this.vibrate(14); }
  levelUp(): void { this.vibrate([18, 40, 24, 40, 35]); }
  error(): void { this.vibrate([20, 30, 20]); }
}

export const haptics = new HapticsManager();
