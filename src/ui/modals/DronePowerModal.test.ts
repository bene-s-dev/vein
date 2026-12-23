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
  getTargetOreIntervalMultiplier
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

  it('skaliert getTargetOreIntervalMultiplier für seltene Ziel-Erze korrekt', () => {
    expect(getTargetOreIntervalMultiplier(null)).toBe(1.0);
    expect(getTargetOreIntervalMultiplier(undefined)).toBe(1.0);
    expect(getTargetOreIntervalMultiplier('auto')).toBe(1.0);
    expect(getTargetOreIntervalMultiplier('coal')).toBe(1.0);
    expect(getTargetOreIntervalMultiplier('tin')).toBe(1.0);
    expect(getTargetOreIntervalMultiplier('silver')).toBe(1.35);
    expect(getTargetOreIntervalMultiplier('gold')).toBe(1.35);
    expect(getTargetOreIntervalMultiplier('emerald')).toBe(2.0);
    expect(getTargetOreIntervalMultiplier('sapphire')).toBe(2.0);
    expect(getTargetOreIntervalMultiplier('ruby')).toBe(2.0);
    expect(getTargetOreIntervalMultiplier('diamond')).toBe(2.6);
    expect(getTargetOreIntervalMultiplier('titanium')).toBe(3.0);
  });

  it('wendet Ziel-Erz-Zyklusmultiplikator in updateDroneFleet an', () => {
    const host = createDronePowerHost();
    host.player.isOreDiscovered = () => true;
    const hangar = host.getDroneHangarBuilding();
    hangar.tier = 3;
    hangar.targetOre = 'titanium';
    host.purchasableBuildings[0].powerMode = 'grid'; // kein Drohnen-Boost

    host.updateDroneFleet(hangar, 0.1);
    const t3Interval = PURCHASABLE_BUILDING_TIERS.drone_hangar[2].intervalSec;
    expect(host.droneUnits).toHaveLength(3);
    expect(host.droneUnits[0].duration).toBeCloseTo(t3Interval * 3.0, 5);
  });

  it('bietet eine glatte gewichtete €/s-Progression über Drohnen-Hangar T1 < T2 < T3 (T3/T2 < 6×)', () => {
    const expectedEuroPerSec = (tierIdx: number) => {
      const tier = PURCHASABLE_BUILDING_TIERS.drone_hangar[tierIdx];
      let totalWeight = 0;
      let weightedValue = 0;
      for (const ore of tier.ores) {
        const w = DRONE_ORE_WEIGHTS[ore] ?? 5;
        totalWeight += w;
        weightedValue += w * ORE_DATA[ore].value;
      }
      const avgOreValue = weightedValue / totalWeight;
      return (tier.drones * avgOreValue) / tier.intervalSec;
    };

    const t1 = expectedEuroPerSec(0);
    const t2 = expectedEuroPerSec(1);
    const t3 = expectedEuroPerSec(2);

    expect(t1).toBeGreaterThan(4);
    expect(t2).toBeGreaterThan(t1);
    expect(t3).toBeGreaterThan(t2);
    expect(t3 / t2).toBeLessThan(6);
  });

  it('erlaubt das An- und Abwählen einzelner Erze und schützt das letzte aktive Erz', () => {
    const host = createDronePowerHost();
    host.player.isOreDiscovered = () => true;
    const hangar = host.getDroneHangarBuilding();
    hangar.tier = 1; // coal, copper, iron, tin

    expect(host.getActiveDroneOres(hangar)).toEqual(['coal', 'copper', 'iron', 'tin']);

    // Kohle & Kupfer abwählen
    expect(host.toggleDroneOre(hangar, 'coal')).toBe(true);
    expect(host.toggleDroneOre(hangar, 'copper')).toBe(true);
    expect(host.getActiveDroneOres(hangar)).toEqual(['iron', 'tin']);

    // Nur aktive Erze werden gezogen
    for (let i = 0; i < 20; i++) {
      expect(['iron', 'tin']).toContain(host.pickDroneOre(hangar));
    }

    // Eisen abwählen -> nur noch Zinn übrig
    expect(host.toggleDroneOre(hangar, 'iron')).toBe(true);
    expect(host.getActiveDroneOres(hangar)).toEqual(['tin']);
    expect(host.pickDroneOre(hangar)).toBe('tin');

    // Letztes aktives Erz darf nicht abgewählt werden
    expect(host.toggleDroneOre(hangar, 'tin')).toBe(false);
    expect(host.getActiveDroneOres(hangar)).toEqual(['tin']);

    // Kohle wieder anwählen
    expect(host.toggleDroneOre(hangar, 'coal')).toBe(true);
    expect(host.getActiveDroneOres(hangar)).toEqual(['coal', 'tin']);
  });

  it('konfiguriert Erz-Filter, Ablage, Kohle-Ziel und Zykluszeit pro Drohne unabhängig', () => {
    const host = createDronePowerHost();
    host.player.isOreDiscovered = () => true;
    const hangar = host.getDroneHangarBuilding();
    hangar.tier = 3;
    host.purchasableBuildings[0].powerMode = 'grid';

    // Drohne #1: nur Eisen (1.0× Zyklus) + Kohle-Direktleitung Fabrik-Ofen
    const allT3 = host.getSelectableDroneOres(hangar);
    for (const ore of allT3) {
      if (ore !== 'iron') host.toggleDroneOre(hangar, ore, 0);
    }
    host.setDroneCoalTarget(hangar, 'factory', 0);
    host.setDroneAutoTransfer(hangar, false, 0);

    // Drohne #2: nur Titan (3.0× Zyklus) -> Auto ins Depot
    for (const ore of allT3) {
      if (ore !== 'titanium') host.toggleDroneOre(hangar, ore, 1);
    }
    host.setDroneAutoTransfer(hangar, true, 1);
    host.setDroneCoalTarget(hangar, 'depot', 1);

    // Drohne #3: alle Erze -> Silo
    host.setDroneAllOres(hangar, 2);
    host.setDroneAutoTransfer(hangar, false, 2);
    host.setDroneCoalTarget(hangar, 'depot', 2);

    expect(host.getActiveDroneOres(hangar, 0)).toEqual(['iron']);
    expect(host.getActiveDroneOres(hangar, 1)).toEqual(['titanium']);
    expect(host.getActiveDroneOres(hangar, 2)).toEqual(allT3);

    // Unterschiedliche Zykluszeiten pro Drohne
    host.updateDroneFleet(hangar, 0.1);
    const t3Interval = PURCHASABLE_BUILDING_TIERS.drone_hangar[2].intervalSec;
    expect(host.droneUnits).toHaveLength(3);
    expect(host.droneUnits[0].duration).toBeCloseTo(t3Interval * 1.0, 5);
    expect(host.droneUnits[1].duration).toBeCloseTo(t3Interval * 3.0, 5);
    expect(host.droneUnits[2].duration).toBeCloseTo(t3Interval * 1.0, 5);

    // Unterschiedliche Lieferziele pro Drohne
    expect(host.deliverDroneOre(hangar, 'coal', 10, 0)).toBe('factory');
    expect(host.refinery.fuelCoal).toBe(1);

    expect(host.deliverDroneOre(hangar, 'titanium', 10, 1)).toBe('depot');
    expect(host.depot.ores.titanium).toBe(1);

    expect(host.deliverDroneOre(hangar, 'coal', 10, 2)).toBe('silo');
    expect(hangar.storedOres).toEqual(['coal']);
  });
});
