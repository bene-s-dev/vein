import { describe, it, expect, vi } from 'vitest';

vi.mock('./SoundEffects.js', () => ({
  soundFx: { playError: vi.fn(), playPurchase: vi.fn(), playClick: vi.fn() }
}));

import {
  computeVeinLinkSignal,
  findNearbyStation,
  purchaseExpeditionGadget,
  getPneumaticStationCost,
  getGeothermalStationCost,
  type SubsurfaceStation
} from './VeinLinkSystem.js';

describe('VeinLinkSystem – Funknetz-Mesh & Stationen', () => {
  it('liefert an der Oberfläche volles 4-Balken-Signal für Erde und Mars', () => {
    const earthSig = computeVeinLinkSignal({ player: { gx: 20, gy: 0, cash: 0 }, stations: [], isMars: false });
    expect(earthSig).toMatchObject({ bars: 4, connected: true, sourceLabel: 'VEIN-BASIS', statusText: 'STARK' });

    const marsSig = computeVeinLinkSignal({ player: { gx: 20, gy: -1, cash: 0 }, stations: [], isMars: true });
    expect(marsSig).toMatchObject({ bars: 4, connected: true, sourceLabel: 'ARES-BASIS' });
  });

  it('verliert unterhalb von 65 m ohne Repeater das Signal', () => {
    const sig = computeVeinLinkSignal({ player: { gx: 20, gy: 90, cash: 0 }, stations: [], isMars: false });
    expect(sig.connected).toBe(false);
    expect(sig.bars).toBe(0);
    expect(sig.sourceLabel).toBe('OFFLINE');
  });

  it('propagiert Signal über verbundene Repeater-Ketten und ignoriert isolierte Repeater', () => {
    const stations: SubsurfaceStation[] = [
      { id: 'r1', type: 'repeater', gx: 20, gy: 60 },   // verbunden mit Oberfläche (<= 65m)
      { id: 'r2', type: 'repeater', gx: 20, gy: 120 },  // verbunden mit r1 (60m <= 65m)
      { id: 'r3', type: 'repeater', gx: 20, gy: 400 }   // isoliert (280m > 65m)
    ];

    const nearR2 = computeVeinLinkSignal({ player: { gx: 20, gy: 130, cash: 0, researchedRepeater: 1 }, stations });
    expect(nearR2.connected).toBe(true);
    expect(nearR2.bars).toBe(4);
    expect(nearR2.sourceLabel).toBe('REPEATER #2');
    expect(nearR2.connectedRepeaterCount).toBe(2);

    const nearIsolated = computeVeinLinkSignal({ player: { gx: 20, gy: 400, cash: 0, researchedRepeater: 1 }, stations });
    expect(nearIsolated.connected).toBe(false);
    expect(nearIsolated.bars).toBe(0);
  });

  it('findet die nächste Station innerhalb von maxDist', () => {
    const stations: SubsurfaceStation[] = [
      { id: 's1', type: 'fuel', gx: 20, gy: 50 },
      { id: 's2', type: 'tube', gx: 21, gy: 50 }
    ];
    expect(findNearbyStation(stations, 20.8, 50, 2.4)?.id).toBe('s2');
    expect(findNearbyStation(stations, 30, 50, 2.4)).toBeNull();
  });

  it('prüft Forschung, Laderaum und Geld beim Gadget-Kauf', () => {
    const scene = { events: { emit: vi.fn() }, hud: { update: vi.fn() } };
    const player = { cash: 1000, isCargoFull: false, researchedTnt: 0, gadgets: {} as Record<string, number> };

    // TNT noch nicht erforscht
    expect(purchaseExpeditionGadget(player, scene, 'dynamite')).toBe(false);
    expect(player.cash).toBe(1000);

    // Repeater braucht keine Forschung
    expect(purchaseExpeditionGadget(player, scene, 'vein_repeater')).toBe(true);
    expect(player.gadgets.vein_repeater).toBe(1);
    expect(player.cash).toBe(1000 - 220);

    // Stationskosten nach Tiefenzone
    expect(getPneumaticStationCost(100)).toBe(350);
    expect(getPneumaticStationCost(500)).toBe(1800);
    expect(getGeothermalStationCost(1200)).toBe(11000);
  });

  it('isoliert Repeater-Funksignale und Stationssuche strikt nach Planet (Erde vs. Mars)', () => {
    const stations: SubsurfaceStation[] = [
      { id: 'r_earth', type: 'repeater', gx: 20, gy: 60 }, // legacy ohne planet -> earth
      { id: 'r_mars', type: 'repeater', gx: 20, gy: 60, planet: 'mars' },
      { id: 'f_earth', type: 'fuel', gx: 10, gy: 50, planet: 'earth' },
      { id: 'f_mars', type: 'fuel', gx: 10, gy: 50, planet: 'mars' }
    ];

    // Auf Mars darf ein reiner Erd-Repeater kein Signal geben
    const earthOnlyStations = stations.filter(s => s.id === 'r_earth');
    const marsWithEarthRep = computeVeinLinkSignal({
      player: { gx: 20, gy: 110, cash: 0, researchedRepeater: 1 },
      stations: earthOnlyStations,
      isMars: true,
      currentPlanet: 'mars'
    });
    expect(marsWithEarthRep.connected).toBe(false);

    // Auf Erde darf ein reiner Mars-Repeater kein Signal geben
    const marsOnlyStations = stations.filter(s => s.id === 'r_mars');
    const earthWithMarsRep = computeVeinLinkSignal({
      player: { gx: 20, gy: 110, cash: 0, researchedRepeater: 1 },
      stations: marsOnlyStations,
      isMars: false,
      currentPlanet: 'earth'
    });
    expect(earthWithMarsRep.connected).toBe(false);

    // Mit passendem Mars-Repeater besteht Empfang
    const marsWithMarsRep = computeVeinLinkSignal({
      player: { gx: 20, gy: 110, cash: 0, researchedRepeater: 1 },
      stations,
      isMars: true,
      currentPlanet: 'mars'
    });
    expect(marsWithMarsRep.connected).toBe(true);
    expect(marsWithMarsRep.connectedRepeaterCount).toBe(1);

    // findNearbyStation filtert nach Planet
    expect(findNearbyStation(stations, 10, 50, 2.4, 'earth')?.id).toBe('f_earth');
    expect(findNearbyStation(stations, 10, 50, 2.4, 'mars')?.id).toBe('f_mars');
  });

  it('ignoriert ungebaute Stationen bei findNearbyStation', () => {
    const unbuilt: SubsurfaceStation = { id: 'u1', type: 'fuel', gx: 20, gy: 50, isBuilt: false };
    const built: SubsurfaceStation = { id: 'b1', type: 'fuel', gx: 20.4, gy: 50, isBuilt: true };

    expect(findNearbyStation([unbuilt], 20, 50, 2.4)).toBeNull();
    expect(findNearbyStation([unbuilt, built], 20, 50, 2.4)?.id).toBe('b1');
  });
});
