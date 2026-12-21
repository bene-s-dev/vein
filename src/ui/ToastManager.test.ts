import { describe, it, expect } from 'vitest';
import { sanitizeToastText, inferToastType, ToastManager } from './ToastManager.js';

describe('ToastManager', () => {
  it('strips system emojis and collapses extra whitespace cleanly', () => {
    expect(sanitizeToastText('💾 Slot 1   erfolgreich geladen!')).toBe('Slot 1 erfolgreich geladen!');
    expect(sanitizeToastText('🧪 Wasserprobe geborgen')).toBe('Wasserprobe geborgen');
  });

  it('infers toast severity from German notification strings', () => {
    expect(inferToastType('Spielstand erfolgreich gespeichert')).toBe('success');
    expect(inferToastType('Fehler: Ungültiger Code')).toBe('warning');
    expect(inferToastType('Neuer Sektor erreicht')).toBe('info');
  });

  it('safely no-ops when called in a non-DOM environment', () => {
    const tm = new ToastManager();
    expect(() => tm.showToast('Hallo', 'info')).not.toThrow();
    expect(tm.toasts.size).toBe(0);
  });
});
