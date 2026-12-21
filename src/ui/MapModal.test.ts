import { describe, it, expect, vi } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), play: vi.fn() }
}));
vi.mock('./IconHelper.js', () => ({
  icon: (name: string) => `<i data-icon="${name}"></i>`,
  refreshIcons: vi.fn()
}));
vi.mock('../core/BaseSystem.js', () => ({
  closeActiveModal: vi.fn()
}));
vi.mock('./MenuShell.js', () => ({
  renderPdaBar: vi.fn(() => ''),
  bindPdaBar: vi.fn(),
  wrapTabletShell: vi.fn(() => ''),
  armModalGhostClickGuard: vi.fn()
}));

import { MapModal, clampMapZoom, calculatePoiDistanceMeters } from './MapModal.js';

describe('MapModal helpers & navigation state', () => {
  it('clamps zoom within [0.25, 3.5]', () => {
    expect(clampMapZoom(0.05)).toBe(0.25);
    expect(clampMapZoom(1.5)).toBe(1.5);
    expect(clampMapZoom(10)).toBe(3.5);
  });

  it('calculates POI distance in meters from grid delta', () => {
    expect(calculatePoiDistanceMeters(20, 0, 20, 0)).toBe(0);
    expect(calculatePoiDistanceMeters(20, 0, 23, 4)).toBe(8); // hypot(3,4)=5, round(5*1.5)=8
    expect(calculatePoiDistanceMeters(0, 0, 0, 10)).toBe(15);
  });

  it('zoomAt preserves world coordinates under the zoom pivot', () => {
    const hud = { setNavigationWaypoint: vi.fn(), clearNavigationWaypoint: vi.fn() };
    const map = new MapModal({}, { gx: 20, gy: 10 }, {}, hud);
    map.zoom = 1.0;
    map.panX = 100;
    map.panY = 50;

    // Pivot at (200, 150) with factor 2.0 => zoom becomes 2.0
    // newPanX = 200 - (200 - 100) * 2 = 0; newPanY = 150 - (150 - 50) * 2 = -50
    map.zoomAt(200, 150, 2.0);
    expect(map.zoom).toBe(2.0);
    expect(map.panX).toBe(0);
    expect(map.panY).toBe(-50);
  });

  it('manages selected POI, active waypoint, and floating action HTML', () => {
    const hud = { setNavigationWaypoint: vi.fn(), clearNavigationWaypoint: vi.fn() };
    const map = new MapModal({}, { gx: 20, gy: 0 }, {}, hud);

    expect(map.getFloatingActionsHtml()).toBe('');

    const poi = { gx: 20, gy: 10, name: 'Tankanlage', type: 'fuel' };
    map.selectPOI(poi);
    expect(map.getFloatingActionsHtml()).toContain('Ziel setzen (15m)');

    map.setWaypoint(poi);
    expect(map.activeWaypoint).toEqual(poi);
    expect(hud.setNavigationWaypoint).toHaveBeenCalledWith(poi);
    expect(map.getFloatingActionsHtml()).toContain('Ziel löschen');

    map.clearWaypoint();
    expect(map.activeWaypoint).toBeNull();
    expect(map.selectedPOI).toBeNull();
    expect(hud.clearNavigationWaypoint).toHaveBeenCalledTimes(1);
  });
});
