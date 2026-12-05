/**
 * Haptics.js
 * Leichtgewichtiges haptisches Feedback (navigator.vibrate) für Mobilgeräte & spätere Android-APK.
 * Auf Geräten ohne Vibrations-API (Desktop / iOS Safari) sicherer No-Op.
 */

const STORAGE_KEY = 'vein_haptics_enabled';

class HapticsManager {
  constructor() {
    this.enabled = true;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === '0') this.enabled = false;
    } catch (_) {}
  }

  isEnabled() {
    return this.enabled;
  }

  setEnabled(val) {
    this.enabled = !!val;
    try {
      localStorage.setItem(STORAGE_KEY, this.enabled ? '1' : '0');
    } catch (_) {}
  }

  toggle() {
    this.setEnabled(!this.enabled);
    if (this.enabled) this.tap();
    return this.enabled;
  }

  vibrate(pattern) {
    if (!this.enabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {}
  }

  tap()        { this.vibrate(8); }
  mine(isRare) { this.vibrate(isRare ? [14, 24, 22] : 9); }
  explosion()  { this.vibrate([30, 25, 45]); }
  lottoLock()  { this.vibrate(14); }
  levelUp()    { this.vibrate([18, 40, 24, 40, 35]); }
  error()      { this.vibrate([20, 30, 20]); }
}

export const haptics = new HapticsManager();
