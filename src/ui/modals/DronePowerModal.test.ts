import { describe, it, expect, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../../core/SoundEffects.js', () => ({
  soundFx: {
    playClick: vi.fn(),
    playPurchase: vi.fn(),
    playError: vi.fn()
  }
}));
vi.mock('../IconHelper.js', () => ({
  icon: () => '',
  refreshIcons: vi.fn(),
  COMPONENT_ICONS: {},
  oreIcon: () => '',
  ORE_COLORS: {},
  REFINED_ORE_DATA: {},
  getRefinedOreName: (k: string) => k,
  refinedItemIcon: () => '',
  itemDisplayIcon: () => '',
  drillerVehicleIcon: () => ''
}));
vi.mock('../OreInfoModal.js', () => ({ showOreInfoModal: vi.fn() }));
vi.mock('../FeatureHints.js', () => ({
  showOnceFeatureHint: vi.fn(),
  renderHelpToggleButton: () => '',
  renderHelpDrawer: () => '',
  attachHelpToggles: vi.fn()
}));
vi.mock('../MissionsProgressModal.js', () => ({ INSURANCE_PLANS: [] }));
vi.mock('../MenuShell.js', () => ({
  renderBaseTerminalBar: () => '',
  bindBaseTerminalBar: vi.fn(),
  wrapWithSideRail: (_a: string, b: string) => b,
  showInGameConfirm: vi.fn()
}));

import {
  applyDronePowerModalMixin,
  DRONE_ORE_WEIGHTS,
  pickWeightedDroneOre,
  getDroneOreValueFactor,
  getDroneDeliveryCycleSec
} from './DronePowerModal.js';
import { PURCHASABLE_BUILDING_TIERS } from '../../config/baseConfig.js';
import { ORE_DATA } from '../../config/oreConfig.js';

function createDronePowerHost() {
  class Host {
    scene = { events: { emit: vi.fn() } };
    player: any = {
      cash: 0,
      isOreDiscovered: (k: string) => ['coal', 'copper', 'iron'].includes(k)
    };
    depot: any = { ores: {} };
    refinery: any = { fuelCoal: 0 };
    purchasableBuildings: any[] = [
      { id: 'powerplant', title: 'Kraftwerk', isBuilt: true, tier: 2, powerMode: 'factory' },
      { id: 'drone_hangar', title: 'Drohnen-Hangar', isBuilt: true, tier: 1, storedOres: [], autoTransfer: false, coalTarget: 'depot' }
    ];
    getDepotCapacity() {
      return 2;
    }
    getDepotTotalCount() {
      return Object.values(this.depot.ores as Record<string, number>).reduce((s, v) => s + v, 0);
    }
  }
  applyDronePowerModalMixin(Host);
  return new Host() as any;
}

describe('DronePowerModal – Kraftwerk-Boosts & Drohnen-Logistik', () => {
  it('berechnet Kraftwerk-Geschwindigkeitsmultiplikatoren korrekt nach Modus und Stufe', () => {
    const host = createDronePowerHost();
    expect(host.getPowerPlantFactorySpeedMult()).toBe(1.45);
    expect(host.getPowerPlantDroneSpeedMult()).toBe(1.0);

    host.purchasableBuildings[0].powerMode = 'drones';
    host.purchasableBuildings[0].tier = 3;
    expect(host.getPowerPlantFactorySpeedMult()).toBe(1.0);
    expect(host.getPowerPlantDroneSpeedMult()).toBe(1.60);

    host.purchasableBuildings[0].isBuilt = false;
    expect(host.getPowerPlantDroneSpeedMult()).toBe(1.0);
  });

  it('liefert Kohle direkt in die Brennkammer wenn coalTarget === factory', () => {
    const host = createDronePowerHost();
    const hangar = host.getDroneHangarBuilding();
    hangar.coalTarget = 'factory';

    expect(host.deliverDroneOre(hangar, 'coal', 10)).toBe('factory');
    expect(host.refinery.fuelCoal).toBe(1);
    expect(hangar.storedOres).toHaveLength(0);
  });

  it('nutzt Auto-Transfer ins Depot und fällt bei vollem Depot auf Silo bzw. full zurück', () => {
    const host = createDronePowerHost();
    const hangar = host.getDroneHangarBuilding();
    hangar.autoTransfer = true;

    expect(host.deliverDroneOre(hangar, 'iron', 1)).toBe('depot');
    expect(host.deliverDroneOre(hangar, 'iron', 1)).toBe('depot');
    // Depot Kapazität 2 erreicht -> Fallback Silo (maxCapacity 1)
    expect(host.deliverDroneOre(hangar, 'iron', 1)).toBe('silo');
    expect(host.deliverDroneOre(hangar, 'iron', 1)).toBe('full');
    expect(host.depot.ores.iron).toBe(2);
    expect(hangar.storedOres).toEqual(['iron']);
  });


  it('nutzt für Erd-Drohnen die planetenexpliziten Erd-Depot-Helfer statt Mars-Kapazität', () => {
    const host = createDronePowerHost();
    host.currentPlanet = 'mars';
    let earthCapacity = 2;
    host.depot = { ores: {} };
    // Aktives (Mars-)Depot ist voll, Erd-Depot hat Platz.
    host.getDepotCapacity = () => 0;
    host.getDepotTotalCount = () => 0;
    host.getDepotCapacityFor = (planet: string) => (planet === 'earth' ? earthCapacity : 0);
    host.getDepotTotalCountFor = (planet: string) => (
      planet === 'earth'
        ? Object.values(host.depot.ores as Record<string, number>).reduce((sum, value) => sum + value, 0)
        : 999
    );
    const hangar = host.getDroneHangarBuilding();
    hangar.autoTransfer = true;

    expect(host.deliverDroneOre(hangar, 'iron', 1)).toBe('depot');
    expect(host.deliverDroneOre(hangar, 'copper', 1)).toBe('depot');
    expect(host.deliverDroneOre(hangar, 'coal', 1)).toBe('silo');
    expect(host.depot.ores).toEqual({ iron: 1, copper: 1 });
    expect(hangar.storedOres).toEqual(['coal']);

    // Auch der manuelle "Ins Depot"-Button nutzt die Erd-Kapazität, nicht die volle Mars-Kapazität.
    earthCapacity = 3;
    hangar.storedOres = ['coal', 'copper', 'tin'];
    hangar.autoTransfer = false;
    const modalBody = { querySelectorAll: () => [] };
    const depositBtn: any = { onclick: null };
    const origDocument = (globalThis as any).document;
    (globalThis as any).document = {
      getElementById: (id: string) => {
        if (id === 'modal-body') return modalBody;
        if (id === 'btn-drone-to-depot') return depositBtn;
        return null;
      }
    };
    host.openModal = vi.fn();
    host.getAvailableCompCount = () => 0;
    host.consumeComponent = () => {};
    host.player.components = {};
    try {
      host.openDroneModal();
      expect(typeof depositBtn.onclick).toBe('function');
      depositBtn.onclick();
    } finally {
      (globalThis as any).document = origDocument;
    }

    expect(host.depot.ores).toEqual({ iron: 1, copper: 1, coal: 1 });
    expect(hangar.storedOres).toEqual(['copper', 'tin']);
  });

  it('filtert wählbare Drohnen-Erze nach entdeckten Erzen (Spoiler-Schutz)', () => {
    const host = createDronePowerHost();
    const hangar = host.getDroneHangarBuilding();
    expect(host.getSelectableDroneOres(hangar)).toEqual(['coal', 'copper', 'iron']);
  });

  it('gewichtet häufige Erze bei pickWeightedDroneOre deutlich stärker als seltene (iron >> titanium)', () => {
    const pool = ['iron', 'titanium'];
    const samples = 1000;
    let ironCount = 0;
    let titaniumCount = 0;
    for (let i = 0; i < samples; i++) {
      const ore = pickWeightedDroneOre(pool, i / samples);
      if (ore === 'iron') ironCount++;
      else if (ore === 'titanium') titaniumCount++;
    }
    expect(ironCount).toBeGreaterThan(titaniumCount * 10);
    expect(titaniumCount).toBeGreaterThan(0);
    expect(pickWeightedDroneOre([])).toBe('coal');
  });

  it('normalisiert den Wertfaktor auf Basis €120 (positive Werte linear, Fallback 1)', () => {
    expect(getDroneOreValueFactor(null)).toBe(1);
    expect(getDroneOreValueFactor(undefined)).toBe(1);
    expect(getDroneOreValueFactor('unknown_ore')).toBe(1);
    expect(getDroneOreValueFactor('coal')).toBeCloseTo(25 / 120, 6);
    expect(getDroneOreValueFactor('copper')).toBeCloseTo(55 / 120, 6);
    expect(getDroneOreValueFactor('iron')).toBe(1);
    expect(getDroneOreValueFactor('tin')).toBeCloseTo(210 / 120, 6);
    expect(getDroneOreValueFactor('gold')).toBeCloseTo(650 / 120, 6);
    expect(getDroneOreValueFactor('diamond')).toBeCloseTo(40, 6);
    expect(getDroneOreValueFactor('titanium')).toBeCloseTo(62.5, 6);
  });

  it('berechnet die Flugdauer aus Basisintervall, Erzwert und Kraftwerk-Boost (Minimum 4.5s)', () => {
    expect(getDroneDeliveryCycleSec(18, null, 1)).toBe(18);
    expect(getDroneDeliveryCycleSec(18, 'coal', 1)).toBe(4.5); // roh 3.75s -> Mindestdauer
    expect(getDroneDeliveryCycleSec(18, 'copper', 1)).toBeCloseTo(18 * 55 / 120, 6);
    expect(getDroneDeliveryCycleSec(18, 'iron', 1)).toBe(18);
    expect(getDroneDeliveryCycleSec(18, 'iron', 1.25)).toBeCloseTo(18 / 1.25, 6);
    expect(getDroneDeliveryCycleSec(11, 'titanium', 1)).toBeCloseTo(11 * 62.5, 6);
    expect(getDroneDeliveryCycleSec(11, 'titanium', 1.6)).toBeCloseTo((11 * 62.5) / 1.6, 6);
    expect(getDroneDeliveryCycleSec(2, 'coal', 1)).toBe(4.5);
  });

  it('hält den wertnormierten €/s-Erwartungswert für alle Hangarstufen, Erze und Boosts (4,5s-Mindestdauer beachten)', () => {
    const speedMults = [1, 1.25, 1.4, 1.6];
    for (const tier of PURCHASABLE_BUILDING_TIERS.drone_hangar) {
      for (const speedMult of speedMults) {
        const expectedEvPerSec = (120 * speedMult) / tier.intervalSec;
        for (const ore of tier.ores) {
          const value = ORE_DATA[ore].value;
          const rawCycle = (tier.intervalSec * (value / 120)) / speedMult;
          const cycle = getDroneDeliveryCycleSec(tier.intervalSec, ore, speedMult);
          const label = `${ore} T${tier.tier} x${speedMult}`;
          if (rawCycle >= 4.5) {
            expect(cycle, label).toBeCloseTo(rawCycle, 6);
            expect(value / cycle, label).toBeCloseTo(expectedEvPerSec, 6);
          } else {
            expect(cycle, label).toBe(4.5);
            expect(value / cycle, label).toBeLessThan(expectedEvPerSec);
          }
        }
      }
    }
  });

  it('richtet die Flugdauer in updateDroneFleet nach dem geförderten Erz statt nach einem Ziel-Multiplikator', () => {
    const host = createDronePowerHost();
    host.player.isOreDiscovered = () => true;
    const hangar = host.getDroneHangarBuilding();
    hangar.tier = 3;
    hangar.targetOre = 'titanium';
    host.purchasableBuildings[0].powerMode = 'grid'; // kein Drohnen-Boost

    host.updateDroneFleet(hangar, 0.1);
    const t3Interval = PURCHASABLE_BUILDING_TIERS.drone_hangar[2].intervalSec;
    expect(host.droneUnits).toHaveLength(3);
    expect(host.droneUnits.every((u: any) => u.carryingOre === 'titanium')).toBe(true);
    expect(host.droneUnits[0].duration).toBeCloseTo(
      getDroneDeliveryCycleSec(t3Interval, 'titanium', 1),
      5
    );
  });

  it('bietet eine glatte echte €/s-Erwartungswert-Progression über Drohnen-Hangar T1 < T2 < T3 (T3/T2 < 6×)', () => {
    const expectedEuroPerSec = (tierIdx: number) => {
      const tier = PURCHASABLE_BUILDING_TIERS.drone_hangar[tierIdx];
      const totalWeight = tier.ores.reduce((sum, ore) => sum + (DRONE_ORE_WEIGHTS[ore] ?? 5), 0);
      // Wahrer Erwartungswert: Σ (Gewicht/Gesamtgewicht) * (Erzwert / Flugdauer),
      // nicht Durchschnittswert / Durchschnittszeit.
      const evPerDrone = tier.ores.reduce((sum, ore) => {
        const w = DRONE_ORE_WEIGHTS[ore] ?? 5;
        const value = ORE_DATA[ore].value;
        const cycle = getDroneDeliveryCycleSec(tier.intervalSec, ore, 1);
        return sum + (w / totalWeight) * (value / cycle);
      }, 0);
      return tier.drones * evPerDrone;
    };

    const t1 = expectedEuroPerSec(0);
    const t2 = expectedEuroPerSec(1);
    const t3 = expectedEuroPerSec(2);

    expect(t1).toBeGreaterThan(4);
    expect(t2).toBeGreaterThan(t1);
    expect(t3).toBeGreaterThan(t2);
    expect(t3 / t2).toBeLessThan(6);
  });
});
