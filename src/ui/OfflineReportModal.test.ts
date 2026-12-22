import { describe, it, expect, vi } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: {
    playPurchase: vi.fn(),
    playClick: vi.fn(),
    stopAllLoops: vi.fn()
  }
}));

vi.mock('../core/GridSystem.js', () => ({
  ORE_DATA: {}
}));

vi.mock('../core/BaseSystem.js', () => ({
  notifyModalClosed: vi.fn()
}));

vi.mock('./IconHelper.js', () => ({
  icon: (name: string) => `<i data-icon="${name}"></i>`,
  refreshIcons: vi.fn(),
  oreIcon: (type: string) => `<i data-ore="${type}"></i>`
}));

vi.mock('./ToastManager.js', () => ({
  toastManager: { toasts: new Set() }
}));

import {
  formatOfflineDuration,
  buildOfflineReportItems,
  buildOfflineReportSummary
} from './OfflineReportModal.js';

describe('OfflineReportModal pure helpers', () => {
  describe('formatOfflineDuration', () => {
    it('clamps sub-minute, zero, negative, and NaN values to 1 Min.', () => {
      expect(formatOfflineDuration(0)).toBe('1 Min.');
      expect(formatOfflineDuration(30)).toBe('1 Min.');
      expect(formatOfflineDuration(-120)).toBe('1 Min.');
      expect(formatOfflineDuration(Number.NaN)).toBe('1 Min.');
    });

    it('formats minutes under an hour', () => {
      expect(formatOfflineDuration(60)).toBe('1 Min.');
      expect(formatOfflineDuration(15 * 60)).toBe('15 Min.');
      expect(formatOfflineDuration(59 * 60 + 45)).toBe('59 Min.');
    });

    it('formats exact hours without trailing minutes', () => {
      expect(formatOfflineDuration(3600)).toBe('1 Std.');
      expect(formatOfflineDuration(4 * 3600)).toBe('4 Std.');
    });

    it('formats hours and remaining minutes', () => {
      expect(formatOfflineDuration(3660)).toBe('1 Std. 1 Min.');
      expect(formatOfflineDuration(2 * 3600 + 35 * 60)).toBe('2 Std. 35 Min.');
    });
  });

  describe('buildOfflineReportItems & buildOfflineReportSummary', () => {
    it('returns empty items and null summary for null or zero-gain reports', () => {
      expect(buildOfflineReportItems(null)).toEqual([]);
      expect(buildOfflineReportSummary(null)).toBeNull();
      expect(
        buildOfflineReportSummary({
          offlineSec: 600,
          ppCash: 0,
          earthFinished: 0,
          marsFinished: 0,
          droneOresAdded: 0
        })
      ).toBeNull();
    });

    it('includes only positive categories in deterministic order', () => {
      const summary = buildOfflineReportSummary({
        offlineSec: 90 * 60,
        ppCash: 12500,
        earthFinished: 3,
        marsFinished: 0,
        droneOresAdded: 42
      });

      expect(summary).not.toBeNull();
      expect(summary?.durationLabel).toBe('1 Std. 30 Min.');
      expect(summary?.items.map(i => i.id)).toEqual([
        'ppCash',
        'earthFinished',
        'droneOresAdded'
      ]);
      expect(summary?.items[0].valueText).toContain('+€');
      expect(summary?.items[1].valueText).toBe('3× abholbereit');
      expect(summary?.items[2].valueText).toBe('+42 Erze im Depot');
    });

    it('includes Mars industry items when present', () => {
      const items = buildOfflineReportItems({
        offlineSec: 7200,
        marsFinished: 2
      });

      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        id: 'marsFinished',
        iconName: 'orbit',
        valueText: '2× abholbereit'
      });
    });
  });

  it('ignoriert nicht-numerische/feindliche Berichtswerte, statt sie zu interpolieren', () => {
    const xss = '<img src=x onerror=alert(1)>';
    const items = buildOfflineReportItems({
      offlineSec: xss as any,
      ppCash: xss as any,
      earthFinished: xss as any,
      marsFinished: xss as any,
      droneOresAdded: 5
    });
    expect(items.map(i => i.id)).toEqual(['droneOresAdded']);
    expect(items[0].valueText).toBe('+5 Erze im Depot');
    expect(buildOfflineReportSummary({ offlineSec: xss as any, ppCash: 100 })?.durationLabel).toBe('1 Min.');
  });
});
