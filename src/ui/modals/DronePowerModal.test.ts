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

import { applyDronePowerModalMixin } from './DronePowerModal.js';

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
});
