/**
 * devPresets.ts
 * Entwicklermodus-Testspielstände (aus SaveSystem.js ausgelagert).
 */
import { TILE_SIZE, ORE_DATA } from './oreConfig.js';

export function createDevPreset(presetType: string): Record<string, any> | null {
    const now = Date.now();

    if (presetType === 'early') {
      // 🟢 Early-Game: Tiefe ~85m, Schieferzone, Tier-2-Upgrades
      const maxDepth = 85;
      const branches = [
        { startGy: 11, endGy: 13, minGx: 13, maxGx: 26 }, // Kohle-Flöz
        { startGy: 25, endGy: 27, minGx: 14, maxGx: 28 }, // Kupfer-Stollen
        { startGy: 43, endGy: 45, minGx: 12, maxGx: 25 }, // Erstes Eisen-Abbaugebiet
        { startGy: 63, endGy: 65, minGx: 15, maxGx: 27 }, // Schiefer-Suchstollen
        { startGy: 79, endGy: 81, minGx: 16, maxGx: 25 }  // Zinn-Kammer am Grund
      ];
      const gridData = generateDestroyedAndExplored(maxDepth, branches);

      return {
        version: 1,
        timestamp: now,
        player: {
          cash: 1000000,
          level: 4,
          xp: 450,
          xpNeeded: 900,
          highestDepthReached: maxDepth,
          gx: 20,
          gy: 0,
          fuel: 70,
          maxFuel: 70,
          fuelEfficiency: 1.12,
          tankTier: 2,
          researchedTankTier: 2,
          batteryTier: 1,
          hull: 90,
          maxHull: 90,
          hullTier: 2,
          researchedHullTier: 2,
          drillPower: 52,
          drillTier: 2,
          researchedDrillTier: 2,
          engineTier: 2,
          researchedEngineTier: 2,
          discoveredOres: ['coal', 'copper', 'iron', 'tin'],
          discoveredProducts: ['bar_coal', 'bar_copper', 'bar_iron', 'steel_beam', 'bronze_ingot', 'iron_tube', 'microprocessor'],
          maxCargo: 18,
          cargoTier: 2,
          researchedCargoTier: 2,
          cargo: ['coal', 'coal', 'copper', 'iron'],
          components: { iron_tube: 2, microprocessor: 1 },
          factoryProducts: { steel_beam: 2, bronze_ingot: 1 },
          sensorTier: 2,
          researchedSensorTier: 2,
          sensorRadius: 2.4,
          freeRescues: 3,
          researchedTnt: 1,
          gadgets: { dynamite: 5, fuel_canister: 3, repair_kit: 3 },
          discoveredSpecialTiles: ['tile_boulder', 'tile_cache', 'tile_lava']
        },
        grid: gridData,
        buildings: [
          { id: 'drone_hangar', isBuilt: true, storedOres: ['coal', 'copper'], accumulatedCash: 350 },
          { id: 'powerplant', isBuilt: false }
        ],
        refinery: {
          tier: 1,
          activeProcesses: [],
          completedItems: [{ id: 'bar_iron', name: 'Eisen-Barren', value: 88, timestamp: now - 5000 }]
        },
        depot: {
          tier: 2,
          capacity: 25,
          ores: { coal: 8, copper: 6, iron: 4, tin: 2 },
          products: { bar_coal: 4, bar_copper: 3, steel_beam: 2 }
        },
        hangar: {
          tier: 1
        },
        mission: {
          id: 'tier2_iron_strike',
          progress: 2,
          isCompleted: false,
          completedMissionIds: ['mine_first_ores', 'mine_coal_depth']
        }
      };
    } else if (presetType === 'mid') {
      // 🟡 Mid-Game: Tiefe ~360m, Granit & Gold, Tier-5-Laser, Fabrik Stufe 3
      const maxDepth = 360;
      const branches = [
        { startGy: 13, endGy: 15, minGx: 12, maxGx: 26 },
        { startGy: 27, endGy: 29, minGx: 10, maxGx: 28 },
        { startGy: 46, endGy: 48, minGx: 11, maxGx: 27 },
        { startGy: 71, endGy: 73, minGx: 9, maxGx: 29 },
        { startGy: 116, endGy: 118, minGx: 8, maxGx: 30 }, // Schiefer-Großstollen
        { startGy: 151, endGy: 153, minGx: 12, maxGx: 29 }, // Silber-Flöz
        { startGy: 206, endGy: 208, minGx: 10, maxGx: 28 }, // Granit-Vortrieb
        { startGy: 236, endGy: 238, minGx: 8, maxGx: 32 }, // Reiche Gold-Kammer
        { startGy: 291, endGy: 293, minGx: 11, maxGx: 29 }, // Tiefe Goldadern
        { startGy: 346, endGy: 348, minGx: 10, maxGx: 30 }  // Smaragd-Halle
      ];
      const gridData = generateDestroyedAndExplored(maxDepth, branches);

      return {
        version: 1,
        timestamp: now,
        player: {
          cash: 1000000,
          level: 8,
          xp: 3400,
          xpNeeded: 5800,
          highestDepthReached: maxDepth,
          gx: 20,
          gy: 0,
          fuel: 235,
          maxFuel: 235,
          fuelEfficiency: 1.48,
          tankTier: 5,
          researchedTankTier: 5,
          batteryTier: 1,
          hull: 365,
          maxHull: 365,
          hullTier: 5,
          researchedHullTier: 5,
          drillPower: 115,
          drillTier: 5,
          researchedDrillTier: 5,
          engineTier: 5,
          researchedEngineTier: 5,
          discoveredOres: ['coal', 'copper', 'iron', 'tin', 'silver', 'gold', 'emerald', 'sapphire'],
          discoveredProducts: [
            'bar_coal', 'bar_copper', 'bar_iron', 'bar_tin', 'bar_silver', 'bar_gold',
            'steel_beam', 'bronze_ingot', 'circuit_board', 'sapphire_glass',
            'iron_tube', 'bronze_gear', 'silver_coil', 'crystal_lens',
            'microprocessor', 'capacitor', 'spectrometer'
          ],
          maxCargo: 38,
          cargoTier: 5,
          researchedCargoTier: 5,
          cargo: ['silver', 'gold', 'emerald'],
          components: {
            iron_tube: 5,
            bronze_gear: 4,
            silver_coil: 3,
            crystal_lens: 1,
            microprocessor: 4,
            capacitor: 3,
            spectrometer: 2
          },
          factoryProducts: {
            steel_beam: 6,
            bronze_ingot: 5,
            circuit_board: 3,
            sapphire_glass: 2
          },
          sensorTier: 5,
          researchedSensorTier: 5,
          sensorRadius: 4.5,
          freeRescues: 1,
          firstRescueUsed: false,
          researchedTnt: 3,
          gadgets: { dynamite: 12, fuel_canister: 6, repair_kit: 6 },
          discoveredSpecialTiles: ['tile_boulder', 'tile_cache', 'tile_lava']
        },
        grid: gridData,
        buildings: [
          { id: 'drone_hangar', isBuilt: true, storedOres: ['iron', 'silver'], accumulatedCash: 1450 },
          { id: 'powerplant', isBuilt: false }
        ],
        refinery: {
          tier: 3,
          activeProcesses: [],
          completedItems: [
            { id: 'bar_gold', name: 'Gold-Barren', value: 345, timestamp: now - 8000 },
            { id: 'circuit_board', name: 'Elektronik-Platine', value: 1150, timestamp: now - 3000 }
          ]
        },
        depot: {
          tier: 5,
          capacity: 350,
          ores: { coal: 35, copper: 28, iron: 22, tin: 18, silver: 14, gold: 10, emerald: 5, sapphire: 3 },
          products: { bar_coal: 12, bar_copper: 10, bar_iron: 8, bar_silver: 6, bar_gold: 5, steel_beam: 5, bronze_ingot: 4, circuit_board: 3 }
        },
        hangar: {
          tier: 4
        },
        mission: {
          id: 'deep_gold_strike',
          progress: 5,
          isCompleted: false,
          completedMissionIds: ['mine_first_ores', 'tier2_iron_strike', 'schist_depth_master']
        }
      };
    } else {
      // 🟣 Late-Game: Hauptschacht bis 2.995m (direkt bis zur 3.000m Balrog-Easter-Egg-Halle)
      const maxDepth = 2995;
      const branches = [
        { startGy: 15, endGy: 17, minGx: 10, maxGx: 28 },
        { startGy: 45, endGy: 47, minGx: 10, maxGx: 28 },
        { startGy: 95, endGy: 97, minGx: 9, maxGx: 30 },
        { startGy: 160, endGy: 162, minGx: 10, maxGx: 30 },
        { startGy: 240, endGy: 242, minGx: 8, maxGx: 32 },
        { startGy: 350, endGy: 352, minGx: 10, maxGx: 30 },
        { startGy: 490, endGy: 492, minGx: 10, maxGx: 30 },
        { startGy: 620, endGy: 622, minGx: 8, maxGx: 32 }, // Obsidian & Rubin
        { startGy: 780, endGy: 782, minGx: 10, maxGx: 30 },
        { startGy: 860, endGy: 862, minGx: 8, maxGx: 32 }, // Diamant-Hauptlager
        { startGy: 980, endGy: 982, minGx: 10, maxGx: 30 },
        { startGy: 1070, endGy: 1072, minGx: 8, maxGx: 32 }, // Titan-Bruchfeld
        { startGy: 1130, endGy: 1133, minGx: 9, maxGx: 31 }  // Tiefenkern-Halle
      ];
      const gridData = generateDestroyedAndExplored(maxDepth, branches);

      return {
        version: 1,
        timestamp: now,
        player: {
          cash: 1000000,
          level: 15,
          xp: 28000,
          xpNeeded: 40000,
          highestDepthReached: maxDepth,
          gx: 20,
          gy: 0,
          fuel: 850,
          maxFuel: 850,
          fuelEfficiency: 2.35,
          tankTier: 9,
          researchedTankTier: 9,
          batteryTier: 1,
          hull: 1265,
          maxHull: 1265,
          hullTier: 9,
          researchedHullTier: 9,
          drillPower: 500,
          drillTier: 9,
          researchedDrillTier: 9,
          engineTier: 9,
          researchedEngineTier: 9,
          discoveredOres: Object.keys(ORE_DATA),
          discoveredProducts: [
            'bar_coal', 'bar_copper', 'bar_iron', 'bar_tin', 'bar_silver', 'bar_gold', 'bar_titanium', 'bar_platinum',
            'steel_beam', 'bronze_ingot', 'circuit_board', 'sapphire_glass', 'polished_gem', 'titan_plate', 'obsidian_matrix', 'fusion_rod',
            'iron_tube', 'bronze_gear', 'silver_coil', 'crystal_lens', 'titan_bolt', 'quantum_core',
            'microprocessor', 'capacitor', 'spectrometer', 'plasma_regulator', 'graviton_core', 'quantum_processor'
          ],
          maxCargo: 132,
          cargoTier: 9,
          researchedCargoTier: 9,
          cargo: ['titanium', 'platinum', 'uranium'],
          components: {
            iron_tube: 12,
            bronze_gear: 10,
            silver_coil: 8,
            crystal_lens: 5,
            titan_bolt: 4,
            quantum_core: 2,
            microprocessor: 8,
            capacitor: 6,
            spectrometer: 5,
            plasma_regulator: 4,
            graviton_core: 3,
            quantum_processor: 2
          },
          factoryProducts: {
            steel_beam: 16,
            bronze_ingot: 12,
            circuit_board: 10,
            sapphire_glass: 8,
            polished_gem: 5,
            titan_plate: 4,
            obsidian_matrix: 2
          },
          sensorTier: 9,
          researchedSensorTier: 9,
          sensorRadius: 9.0,
          freeRescues: 3,
          researchedTnt: 7,
          gadgets: { dynamite: 25, fuel_canister: 10, repair_kit: 10 },
          discoveredSpecialTiles: ['tile_boulder', 'tile_cache', 'tile_lava']
        },
        grid: gridData,
        buildings: [
          { id: 'drone_hangar', isBuilt: true, storedOres: ['gold', 'diamond', 'titanium'], accumulatedCash: 6800 },
          { id: 'powerplant', isBuilt: true },
          { id: 'rocket_base', isBuilt: true }
        ],
        refinery: {
          tier: 5,
          activeProcesses: [],
          completedItems: [
            { id: 'titan_plate', name: 'Titan-Panzerung', value: 9800, timestamp: now - 12000 },
            { id: 'obsidian_matrix', name: 'Obsidian-Superleiter', value: 19500, timestamp: now - 4000 }
          ]
        },
        depot: {
          tier: 8,
          capacity: 1500,
          ores: {
            coal: 95, copper: 75, iron: 65, tin: 45, silver: 40, gold: 35,
            emerald: 28, sapphire: 22, ruby: 18, diamond: 14, titanium: 10, platinum: 7, uranium: 4
          },
          products: {
            bar_coal: 25, bar_copper: 20, bar_iron: 18, bar_silver: 14, bar_gold: 12, bar_titanium: 8, bar_platinum: 5,
            steel_beam: 12, bronze_ingot: 10, circuit_board: 8, sapphire_glass: 6, polished_gem: 4, titan_plate: 3
          }
        },
        hangar: {
          tier: 8
        },
        mission: {
          id: 'deep_core_master',
          progress: 8,
          isCompleted: false,
          completedMissionIds: ['mine_first_ores', 'tier2_iron_strike', 'schist_depth_master', 'deep_gold_strike', 'obsidian_descent']
        }
      };
    }

    if (presetType === 'endgame') {
      // 🔵 Endgame / Alles freigeschaltet: Alle neuen Features, 3 Drohnen, Kraftwerk Mk.III, Repeater, Mars-Startbasis
      const maxDepth = 1400;
      const branches = [
        { startGy: 18, endGy: 20, minGx: 12, maxGx: 28 },
        { startGy: 85, endGy: 88, minGx: 10, maxGx: 30 },
        { startGy: 238, endGy: 244, minGx: 12, maxGx: 28 },
        { startGy: 520, endGy: 525, minGx: 8, maxGx: 32 },
        { startGy: 980, endGy: 985, minGx: 10, maxGx: 30 },
        { startGy: 1385, endGy: 1392, minGx: 12, maxGx: 28 }
      ];
      const gridData = generateDestroyedAndExplored(maxDepth, branches);

      return {
        version: 2,
        timestamp: now,
        planet: 'earth',
        player: {
          cash: 2500000,
          level: 16,
          xp: 45000,
          xpNeeded: 60000,
          highestDepthReached: maxDepth,
          gx: 15,
          gy: -1,
          fuel: 1250,
          maxFuel: 1250,
          fuelEfficiency: 2.8,
          tankTier: 10,
          researchedTankTier: 10,
          batteryTier: 1,
          hull: 1600,
          maxHull: 1600,
          hullTier: 10,
          researchedHullTier: 10,
          drillPower: 720,
          drillTier: 10,
          researchedDrillTier: 10,
          engineTier: 10,
          researchedEngineTier: 10,
          discoveredOres: Object.keys(ORE_DATA),
          discoveredProducts: [
            'bar_coal', 'bar_copper', 'bar_iron', 'bar_tin', 'bar_silver', 'bar_gold', 'bar_titanium', 'bar_platinum',
            'steel_beam', 'bronze_ingot', 'circuit_board', 'sapphire_glass', 'polished_gem', 'titan_plate', 'obsidian_matrix', 'fusion_rod',
            'iron_tube', 'bronze_gear', 'silver_coil', 'crystal_lens', 'titan_bolt', 'quantum_core',
            'microprocessor', 'capacitor', 'spectrometer', 'plasma_regulator', 'graviton_core', 'quantum_processor'
          ],
          maxCargo: 160,
          cargoTier: 10,
          researchedCargoTier: 10,
          cargo: ['gold', 'diamond', 'titanium', 'platinum', 'uranium'],
          components: {
            iron_tube: 20,
            bronze_gear: 18,
            silver_coil: 15,
            crystal_lens: 12,
            titan_bolt: 10,
            quantum_core: 8,
            microprocessor: 14,
            capacitor: 12,
            spectrometer: 10,
            plasma_regulator: 8,
            graviton_core: 6,
            quantum_processor: 6,
            mars_basalt_fiber: 8,
            mars_andesit_plate: 6,
            mars_olivin_lens: 4
          },
          factoryProducts: {
            steel_beam: 20,
            bronze_ingot: 16,
            circuit_board: 14,
            sapphire_glass: 10,
            polished_gem: 8,
            titan_plate: 6,
            obsidian_matrix: 4,
            fusion_rod: 4
          },
          sensorTier: 10,
          researchedSensorTier: 10,
          sensorRadius: 10.0,
          freeRescues: 3,
          researchedTnt: 7,
          researchedEmergency: 1,
          researchedStationFuel: 3,
          researchedStationTube: 3,
          researchedRepeater: 4,
          hasFlownToMars: true,
          waterSamples: 10,
          gadgets: { dynamite: 25, fuel_canister: 6, repair_kit: 6, vein_repeater: 5 },
          discoveredSpecialTiles: ['tile_boulder', 'tile_cache', 'tile_lava', 'tile_gas'],
          customization: {
            paint: 'default',
            unlockedPaints: ['default', 'green', 'blue', 'pink', 'black'],
            lightStyle: 'led',
            callsign: 'VEIN-PRIME',
            tabletTheme: 'orange'
          }
        },
        grid: gridData,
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
            accumulatedCash: 48500,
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
          fuelCoal: 80,
          queue: [],
          finished: [],
          lastTimestamp: now
        },
        depot: {
          tier: 10,
          capacity: 2500,
          ores: {
            coal: 140, copper: 110, iron: 95, tin: 70, silver: 60, gold: 50,
            emerald: 35, sapphire: 30, ruby: 24, diamond: 20, titanium: 16, platinum: 12, uranium: 8, dark_matter: 4
          },
          products: {
            bar_coal: 35, bar_copper: 28, bar_iron: 24, bar_silver: 18, bar_gold: 16, bar_titanium: 12, bar_platinum: 8,
            steel_beam: 16, bronze_ingot: 14, circuit_board: 12, sapphire_glass: 10, polished_gem: 8, titan_plate: 6, obsidian_matrix: 4
          }
        },
        hangar: {
          tier: 10
        },
        tutorial: {
          state: 'done',
          stepIndex: 8,
          baselineCashEarned: 0
        },
        mission: {
          id: 'deep_core_master',
          progress: 12,
          isCompleted: false,
          completedMissionIds: ['mine_first_ores', 'tier2_iron_strike', 'schist_depth_master', 'deep_gold_strike', 'obsidian_descent']
        }
      };
    }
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

