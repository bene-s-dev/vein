import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  showOnceFeatureHint,
  renderHelpToggleButton,
  renderHelpDrawer,
  SEEN_HINTS_STORAGE_KEY,
  FEATURE_HINT_TEXTS
} from './FeatureHints.js';

describe('FeatureHints', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); }
    };
  });

  it('shows each feature hint at most once and persists seen keys in localStorage', () => {
    const showToast = vi.fn();
    const scene = { hud: { showToast } };

    expect(showOnceFeatureHint('fossil', scene)).toBe(true);
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith(FEATURE_HINT_TEXTS.fossil, 'info', 4800);

    // Second trigger is suppressed
    expect(showOnceFeatureHint('fossil', scene)).toBe(false);
    expect(showToast).toHaveBeenCalledTimes(1);

    // Different feature still triggers once
    expect(showOnceFeatureHint('lava', scene)).toBe(true);
    expect(showToast).toHaveBeenCalledTimes(2);

    const stored = JSON.parse(localStorage.getItem(SEEN_HINTS_STORAGE_KEY) || '[]');
    expect(stored).toContain('fossil');
    expect(stored).toContain('lava');
  });

  it('renders a compact hidden help drawer and matching toggle button', () => {
    const btnHtml = renderHelpToggleButton('help-refinery');
    const drawerHtml = renderHelpDrawer('help-refinery', ['Zeile 1', 'Zeile 2', 'Zeile 3']);

    expect(btnHtml).toContain('data-help-target="help-refinery"');
    expect(drawerHtml).toContain('id="help-refinery"');
    expect(drawerHtml).toContain('hidden');
    expect(drawerHtml).toContain('Zeile 3');
  });
});
