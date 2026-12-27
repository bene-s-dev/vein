/**
 * devPresets.ts
 * Entwicklermodus-Testspielstand: Vollausbau (alles erreicht auf Erde & Mars).
 */
import { ORE_DATA } from './oreConfig.js';

export function createDevPreset(presetType: string): Record<string, any> | null {
  if (presetType !== 'maxed' && presetType !== 'alien_hunt') return null;
  const isAlienHunt = presetType === 'alien_hunt';

  const now = Date.now();

  const earthDepth = 3000;
  const earthBranches = [
    { startGy: 18, endGy: 20, minGx: 12, maxGx: 28 },
    { startGy: 85, endGy: 88, minGx: 10, maxGx: 30 },
    { startGy: 238, endGy: 244, minGx: 12, maxGx: 28 },
    { startGy: 520, endGy: 525, minGx: 8, maxGx: 32 },
    { startGy: 980, endGy: 985, minGx: 10, maxGx: 30 },
    { startGy: 1450, endGy: 1456, minGx: 10, maxGx: 30 },
    { startGy: 2200, endGy: 2206, minGx: 10, maxGx: 30 },
    { startGy: 2985, endGy: 2992, minGx: 12, maxGx: 28 }
  ];
  const earthGrid = generateDestroyedAndExplored(earthDepth, earthBranches);

  const marsDepth = 1500;
  const marsBranches = [
    { startGy: 20, endGy: 22, minGx: 12, maxGx: 28 },
    { startGy: 150, endGy: 154, minGx: 10, maxGx: 30 },
    { startGy: 510, endGy: 515, minGx: 10, maxGx: 30 },
    ...(isAlienHunt ? [{ startGy: 680, endGy: 680, minGx: 20, maxGx: 62 }] : []),
    { startGy: 1000, endGy: 1005, minGx: 10, maxGx: 30 },
    { startGy: 1485, endGy: 1492, minGx: 12, maxGx: 28 }
  ];
  const marsGrid = generateDestroyedAndExplored(marsDepth, marsBranches);

  return {
    version: 2,
    timestamp: now,
    planet: isAlienHunt ? 'mars' : 'earth',
    player: {
      cash: 25000000,
      level: 20,
      xp: 90000,
      xpNeeded: 100000,
      highestDepthReached: earthDepth,
      highestMarsDepthReached: marsDepth,
      gx: isAlienHunt ? 62 : 15,
      gy: isAlienHunt ? 680 : -1,
      fuel: 2600,
      maxFuel: 2600,
      fuelEfficiency: 3.5,
      tankTier: 15,
      researchedTankTier: 15,
      batteryTier: 1,
      hull: 3500,
      maxHull: 3500,
      hullTier: 15,
      researchedHullTier: 15,
      drillPower: 1800,
      drillTier: 15,
      researchedDrillTier: 15,
      engineTier: 15,
      researchedEngineTier: 15,
      discoveredOres: Object.keys(ORE_DATA),
      discoveredProducts: [
        'bar_coal', 'bar_copper', 'bar_iron', 'bar_tin', 'bar_silver', 'bar_gold', 'bar_titanium', 'bar_platinum',
        'steel_beam', 'bronze_ingot', 'circuit_board', 'sapphire_glass', 'polished_gem', 'titan_plate', 'obsidian_matrix', 'fusion_rod',
        'iron_tube', 'bronze_gear', 'silver_coil', 'crystal_lens', 'titan_bolt', 'quantum_core',
        'microprocessor', 'capacitor', 'spectrometer', 'plasma_regulator', 'graviton_core', 'quantum_processor',
        'mars_bar_regolith', 'mars_bar_basalt', 'mars_bar_andesit', 'mars_bar_olivin', 'mars_bar_karbonat', 'mars_bar_ares_core',
        'mars_basalt_fiber', 'mars_andesit_plate', 'mars_olivin_lens', 'mars_carbon_core'
      ],
      maxCargo: 320,
      cargoTier: 15,
      researchedCargoTier: 15,
      cargo: [],
      components: {
        iron_tube: 50,
        bronze_gear: 50,
        silver_coil: 50,
        crystal_lens: 50,
        titan_bolt: 50,
        quantum_core: 50,
        microprocessor: 50,
        capacitor: 50,
        spectrometer: 50,
        plasma_regulator: 50,
        graviton_core: 50,
        quantum_processor: 50,
        mars_basalt_fiber: 50,
        mars_andesit_plate: 50,
        mars_olivin_lens: 50,
        mars_carbon_core: 50,
        mars_plasma_core: 50
      },
      factoryProducts: {
        steel_beam: 30,
        bronze_ingot: 30,
        circuit_board: 25,
        sapphire_glass: 20,
        polished_gem: 15,
        titan_plate: 15,
        obsidian_matrix: 10,
        fusion_rod: 10
      },
      sensorTier: 15,
      researchedSensorTier: 15,
      sensorRadius: 14.0,
      freeRescues: 3,
      researchedTnt: 5,
      researchedEmergency: 1,
      researchedStationFuel: 3,
      researchedStationTube: 3,
      researchedRepeater: 4,
      hasFlownToMars: true,
      alienBlueprintFound: !isAlienHunt,
      alienBlueprintResearched: !isAlienHunt,
      alienDrillerUnlocked: !isAlienHunt,
      alienDrillerActive: !isAlienHunt,
      xenoLaserTier: isAlienHunt ? 1 : 3,
      researchedXenoLaserTier: isAlienHunt ? 1 : 3,
      waterSamples: 25,
      stats: {
        waterSamplesFound: 25
      },
      marsResearch: {
        vacuumThermo: 3,
        seismicSonar: 3,
        cryoThermal: 3,
        shuttleCargo: 3
      },
      gadgets: {
        dynamite: 25,
        fuel_canister: 10,
        repair_kit: 10,
        vein_repeater: 10
      },
      discoveredSpecialTiles: ['tile_boulder', 'tile_cache', 'tile_lava', 'tile_gas'],
      customization: {
        paint: 'default',
        unlockedPaints: ['default', 'green', 'blue', 'pink', 'black'],
        lightStyle: 'led',
        callsign: 'VEIN-MAX',
        tabletTheme: 'orange'
      }
    },
    grid: {
      destroyedTiles: earthGrid.destroyedTiles,
      exploredTiles: earthGrid.exploredTiles,
      exploredStamps: earthGrid.exploredStamps,
      marsDestroyedTiles: marsGrid.destroyedTiles,
      marsExploredTiles: marsGrid.exploredTiles
    },
    buildings: [
      {
        id: 'drone_hangar',
        tier: 3,
        isBuilt: true,
        storedOres: ['gold', 'diamond', 'titanium', 'platinum'],
        accumulatedCash: 0,
        targetOre: 'coal',
        autoTransfer: true,
        coalTarget: 'factory'
      },
      {
        id: 'powerplant',
        tier: 3,
        isBuilt: true,
        storedOres: [],
        accumulatedCash: 120000,
        powerMode: 'factory'
      },
      {
        id: 'rocket_base',
        tier: 1,
        isBuilt: true,
        storedOres: [],
        accumulatedCash: 0
      }
    ],
    subsurfaceStations: [
      { id: 'rep_dev_1', type: 'repeater', name: 'VEIN-Link Repeater', gx: 19, gy: 120, depth: 120, usedItem: 'vein_repeater', isBuilt: true },
      { id: 'rep_dev_2', type: 'repeater', name: 'VEIN-Link Repeater', gx: 19, gy: 320, depth: 320, usedItem: 'vein_repeater', isBuilt: true },
      { id: 'fuel_dev_1', type: 'fuel', name: 'Tankanlage', gx: 17, gy: 240, depth: 240, isBuilt: true },
      { id: 'tube_dev_1', type: 'pneumatic', name: 'Förder-Schacht', gx: 22, gy: 240, depth: 240, isBuilt: true }
    ],
    refinery: {
      machineTier: 6,
      smeltSlots: 3,
      craftSlots: 3,
      fuelCoal: 100,
      queue: [],
      finished: [],
      lastTimestamp: now
    },
    depot: {
      tier: 10,
      capacity: 2500,
      ores: {
        coal: 200, copper: 160, iron: 140, tin: 100, silver: 90, gold: 80,
        emerald: 60, sapphire: 50, ruby: 45, diamond: 40, titanium: 35, platinum: 30, uranium: 25, dark_matter: 15
      },
      products: {
        bar_coal: 40, bar_copper: 35, bar_iron: 30, bar_silver: 25, bar_gold: 20, bar_titanium: 15, bar_platinum: 12,
        steel_beam: 20, bronze_ingot: 18, circuit_board: 15, sapphire_glass: 12, polished_gem: 10, titan_plate: 10, obsidian_matrix: 8, fusion_rod: 6
      }
    },
    hangar: {
      tier: 10
    },
    mars: {
      marsDepotBuilt: true,
      marsDepotTier: 3,
      marsFactoryBuilt: true,
      marsLabBuilt: true,
      marsBiodomeBuilt: true,
      marsHangarTier: 3,
      earthDepotWaterSamples: 10,
      marsDepotWaterSamples: 15,
      earthDepotOres: {},
      marsDepotOres: {
        regolith: 120,
        basalt: 100,
        andesit: 80,
        olivin: 60,
        karbonat: 40,
        ares_core: 25
      },
      marsDepotProducts: {
        mars_bar_regolith: 20,
        mars_bar_basalt: 18,
        mars_bar_andesit: 15,
        mars_bar_olivin: 12,
        mars_bar_karbonat: 10,
        mars_bar_ares_core: 8
      },
      marsFactory: {
        machineTier: 5,
        smeltSlots: 3,
        craftSlots: 3,
        fuelCoal: 0,
        queue: [],
        finished: [],
        output: {},
        lastTimestamp: now
      }
    },
    tutorial: {
      state: 'done',
      stepIndex: 8,
      baselineCashEarned: 0
    },
    mission: {
      id: 'deep_core_master',
      progress: 12,
      isCompleted: true,
      completedMissionIds: ['mine_first_ores', 'tier2_iron_strike', 'schist_depth_master', 'deep_gold_strike', 'obsidian_descent', 'deep_core_master']
    }
  };
}

export function generateDestroyedAndExplored(maxDepth: number, branches: Array<{ startGy: number; endGy: number; minGx: number; maxGx: number }>): { destroyedTiles: string[]; exploredTiles: string[]; exploredStamps: Array<{ x: number; y: number; r: number }> } {
  const destroyed = new Set<string>();
  const explored = new Set<string>();

  // 1. Senkrechter Hauptschacht: gx 19 und 20 von der Oberfläche bis maxDepth
  for (let gy = 1; gy <= maxDepth; gy++) {
    destroyed.add(`19,${gy}`);
    destroyed.add(`20,${gy}`);
    for (let dx = -3; dx <= 3; dx++) {
      explored.add(`${19 + dx},${gy}`);
    }
  }

  // 2. Abzweigende Abbau-Stollen und Kammern
  branches.forEach((b) => {
    const { startGy, endGy, minGx, maxGx } = b;
    for (let gy = startGy; gy <= endGy && gy <= maxDepth; gy++) {
      for (let gx = minGx; gx <= maxGx; gx++) {
        destroyed.add(`${gx},${gy}`);
        for (let dx = -2; dx <= 2; dx++) {
          for (let dy = -2; dy <= 2; dy++) {
            explored.add(`${gx + dx},${gy + dy}`);
          }
        }
      }
    }
  });

  return {
    destroyedTiles: Array.from(destroyed),
    exploredTiles: Array.from(explored),
    exploredStamps: []
  };
}
