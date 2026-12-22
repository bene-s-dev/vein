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
});
