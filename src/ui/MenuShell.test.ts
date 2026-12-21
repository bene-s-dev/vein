import { describe, it, expect, vi } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn() }
}));
vi.mock('./IconHelper.js', () => ({
  icon: (name: string) => `<i data-icon="${name}"></i>`,
  refreshIcons: vi.fn(),
  drillerVehicleIcon: () => '<svg></svg>'
}));

import { isPlayerOnSurface, getGeothermalTemperature, renderTabletSignalBars } from './MenuShell.js';

describe('MenuShell – Oberfläche, Geothermie & Signal-Balken', () => {
  it('erkennt Oberflächenposition korrekt', () => {
    expect(isPlayerOnSurface({ player: { gy: 0 } })).toBe(true);
    expect(isPlayerOnSurface({ player: { gy: -1 } })).toBe(true);
    expect(isPlayerOnSurface({ player: { gy: 12 } })).toBe(false);
    expect(isPlayerOnSurface(null)).toBe(true);
  });

  it('berechnet geothermische Temperaturen für Erde & Mars inkl. Tag/Nacht & Farbstufen', () => {
    const earthDay = getGeothermalTemperature({ currentPlanet: 'earth', surfaceTheme: 'day', player: { gy: 0 } });
    const earthNight = getGeothermalTemperature({ currentPlanet: 'earth', surfaceTheme: 'night', player: { gy: 0 } });
    const earthDeep = getGeothermalTemperature({ currentPlanet: 'earth', surfaceTheme: 'day', player: { gy: 1200 } });
    const marsSurface = getGeothermalTemperature({ currentPlanet: 'mars', surfaceTheme: 'night', player: { gy: 0 } });

    expect(earthDay.tempC).toBe(16);
    expect(earthNight.tempC).toBe(9);
    expect(earthDeep.tempC).toBeGreaterThan(220);
    expect(earthDeep.color).toBe('#f87171');
    expect(marsSurface.tempC).toBe(-88);
    expect(marsSurface.color).toBe('#38bdf8');
  });

  it('rendert Signalbalken mit korrekter Qualitätsklasse', () => {
    expect(renderTabletSignalBars(4)).toContain('active-good');
    expect(renderTabletSignalBars(2)).toContain('active-warn');
    expect(renderTabletSignalBars(1)).toContain('active-crit');
  });
});
