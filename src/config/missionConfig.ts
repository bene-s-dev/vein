/**
 * missionConfig.ts
 * Statische Auftrags-Pools für Erde & Mars (aus MissionSystem ausgelagert).
 */
import mailTexts from '../data/mailTexts.json';

export type MissionType = 'COLLECT_ORE' | 'REACH_DEPTH' | 'REFINE_ORE' | 'CRAFT_COMPONENT';

export interface MissionRewardComp {
  key: string;
  name: string;
  count?: number;
}

export interface MissionDefinition {
  id: string;
  title: string;
  desc: string;
  type: MissionType;
  targetOre?: string;
  targetItem?: string;
  requiredOre?: string;
  minMachineTier?: number;
  targetCount?: number;
  targetDepth?: number;
  rewardCash: number;
  rewardXp: number;
  rewardComp?: MissionRewardComp;
  minLevel?: number;
}

export const MISSION_POOL: MissionDefinition[] = [
  // --- STUFE 1 (Humus-Zone: 0 - 50m) ---
  {
    id: 'coal_crisis',
    title: 'Kohle für das Kraftwerk',
    desc: 'Die Oberflächengeneratoren benötigen dringend Brennstoff. Baue 5 Einheiten Kohle ab.',
    type: 'COLLECT_ORE',
    targetOre: 'coal',
    targetCount: 5,
    rewardCash: 140,
    rewardXp: 100,
    minLevel: 1
  },
  {
    id: 'copper_wires',
    title: 'Kupferkabel-Produktion',
    desc: 'Für die Fabrik-Schaltkreise werden 4 Einheiten Kupfererz benötigt.',
    type: 'COLLECT_ORE',
    targetOre: 'copper',
    targetCount: 4,
    rewardCash: 190,
    rewardXp: 140,
    minLevel: 1
  },
  {
    id: 'depth_pioneer_1',
    title: 'Tiefenbohrung I: 25 Meter',
    desc: 'Dringe durch die Humusschicht bis auf eine Tiefe von 25 Metern vor.',
    type: 'REACH_DEPTH',
    targetDepth: 25,
    rewardCash: 260,
    rewardXp: 180,
    rewardComp: { key: 'iron_tube', name: 'Stahl-Rohr', count: 1 },
    minLevel: 1
  },
  {
    id: 'iron_plating',
    title: 'Panzerung aus Eisen',
    desc: 'Die Werkstatt benötigt 4 Einheiten Eisenerz zur Rumpf-Verstärkung.',
    type: 'COLLECT_ORE',
    targetOre: 'iron',
    targetCount: 4,
    rewardCash: 360,
    rewardXp: 260,
    minLevel: 1
  },
  {
    id: 'coal_reserve',
    title: 'Kohlevorrat der Bergleute',
    desc: 'Sichere das Treibstofflager an der Oberfläche mit 8 Einheiten Kohle.',
    type: 'COLLECT_ORE',
    targetOre: 'coal',
    targetCount: 8,
    rewardCash: 220,
    rewardXp: 160,
    minLevel: 1
  },
  {
    id: 'copper_spool',
    title: 'Spulenfertigung',
    desc: 'Fördere 6 Einheiten Kupfererz für elektromagnetische Generatoren.',
    type: 'COLLECT_ORE',
    targetOre: 'copper',
    targetCount: 6,
    rewardCash: 280,
    rewardXp: 200,
    minLevel: 1
  },
  {
    id: 'depth_humus_master',
    title: 'Schachtvortrieb: 45 Meter',
    desc: 'Erkunde die tiefsten Schichten des Humus und erreiche 45 Meter Tiefe.',
    type: 'REACH_DEPTH',
    targetDepth: 45,
    rewardCash: 340,
    rewardXp: 240,
    minLevel: 1
  },

  // --- STUFE 2 (Schiefer-Zone: 30 - 150m) ---
  {
    id: 'depth_pioneer_2',
    title: 'Tiefenbohrung II: 65 Meter',
    desc: 'Stoße in die Schieferschichten vor und erreiche eine Tiefe von 65 Metern.',
    type: 'REACH_DEPTH',
    targetDepth: 65,
    rewardCash: 520,
    rewardXp: 350,
    rewardComp: { key: 'iron_tube', name: 'Stahl-Rohr', count: 1 },
    minLevel: 2
  },
  {
    id: 'tin_smelt',
    title: 'Zinn für Legierungen',
    desc: 'Fördere 4 Einheiten Zinnerz für hochwertige Legierungen.',
    type: 'COLLECT_ORE',
    targetOre: 'tin',
    targetCount: 4,
    rewardCash: 580,
    rewardXp: 400,
    minLevel: 2
  },
  {
    id: 'iron_expansion',
    title: 'Industrieller Eisenbedarf',
    desc: 'Baue 6 Einheiten Eisenerz in den Schieferwänden ab.',
    type: 'COLLECT_ORE',
    targetOre: 'iron',
    targetCount: 6,
    rewardCash: 680,
    rewardXp: 450,
    minLevel: 2
  },
  {
    id: 'depth_slate_deep',
    title: 'Schiefer-Klüfte: 110 Meter',
    desc: 'Dringe tief in das Schiefergestein vor und erreiche 110 Meter Schachttiefe.',
    type: 'REACH_DEPTH',
    targetDepth: 110,
    rewardCash: 780,
    rewardXp: 480,
    rewardComp: { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1 },
    minLevel: 2
  },
  {
    id: 'tin_bronze_supply',
    title: 'Bronze-Gussvorrat',
    desc: 'Fördere 6 Einheiten Zinnerz für Getriebe- und Rumpfbauteile.',
    type: 'COLLECT_ORE',
    targetOre: 'tin',
    targetCount: 6,
    rewardCash: 850,
    rewardXp: 520,
    minLevel: 2
  },

  // --- STUFE 3 (Granit-Zone: 130 - 350m) ---
  {
    id: 'depth_pioneer_3',
    title: 'Tiefenbohrung III: 150 Meter',
    desc: 'Erreiche die dichte Granitschicht in mindestens 150 Metern Tiefe.',
    type: 'REACH_DEPTH',
    targetDepth: 150,
    rewardCash: 1400,
    rewardXp: 550,
    rewardComp: { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1 },
    minLevel: 2
  },
  {
    id: 'silver_vein',
    title: 'Silber-Raffination',
    desc: 'Baue 3 Einheiten reines Silbererz im Granit ab.',
    type: 'COLLECT_ORE',
    targetOre: 'silver',
    targetCount: 3,
    rewardCash: 1500,
    rewardXp: 600,
    minLevel: 3
  },
  {
    id: 'gold_rush',
    title: 'Goldrausch in der Tiefe',
    desc: 'Fördere 3 Einheiten reines Gold für das Forschungslabor.',
    type: 'COLLECT_ORE',
    targetOre: 'gold',
    targetCount: 3,
    rewardCash: 2200,
    rewardXp: 800,
    minLevel: 3
  },
  {
    id: 'depth_granite_abyss',
    title: 'Granit-Kernbohrung: 250 Meter',
    desc: 'Stoße tief in die massiven Granitadern auf 250 Meter vor.',
    type: 'REACH_DEPTH',
    targetDepth: 250,
    rewardCash: 2400,
    rewardXp: 900,
    rewardComp: { key: 'silver_coil', name: 'Silber-Spule', count: 1 },
    minLevel: 3
  },
  {
    id: 'silver_conductors',
    title: 'Silberne Leiterbahnen',
    desc: 'Gewinne 5 Einheiten Silbererz für hochempfindliche Sensorantennen.',
    type: 'COLLECT_ORE',
    targetOre: 'silver',
    targetCount: 5,
    rewardCash: 2600,
    rewardXp: 950,
    minLevel: 3
  },
  {
    id: 'depth_pioneer_4',
    title: 'Tiefenbohrung IV: 350 Meter',
    desc: 'Stoße durch den Granit vor und erreiche eine Tiefe von 350 Metern.',
    type: 'REACH_DEPTH',
    targetDepth: 350,
    rewardCash: 2800,
    rewardXp: 1000,
    rewardComp: { key: 'silver_coil', name: 'Silber-Spule', count: 1 },
    minLevel: 3
  },

  // --- STUFE 4 (Granit-Tiefen & Übergang: 300 - 500m) ---
  {
    id: 'emerald_optics',
    title: 'Smaragd-Laserlinsen',
    desc: 'Fördere 2 Smaragde zur Kalibrierung des Laser-Sensors.',
    type: 'COLLECT_ORE',
    targetOre: 'emerald',
    targetCount: 2,
    rewardCash: 3200,
    rewardXp: 1200,
    minLevel: 4
  },
  {
    id: 'depth_basalt_ridge',
    title: 'Granit-Kluft: 450 Meter',
    desc: 'Meistere den enormen Gesteinsdruck und erreiche 450 Meter Tiefe.',
    type: 'REACH_DEPTH',
    targetDepth: 450,
    rewardCash: 3900,
    rewardXp: 1450,
    minLevel: 4
  },
  {
    id: 'depth_pioneer_5',
    title: 'Tiefenbohrung V: 550 Meter',
    desc: 'Dringe bis in die Obsidian-Schichten auf 550 Meter vor.',
    type: 'REACH_DEPTH',
    targetDepth: 550,
    rewardCash: 4500,
    rewardXp: 1600,
    rewardComp: { key: 'crystal_lens', name: 'Kristall-Linse', count: 1 },
    minLevel: 4
  },

  // --- STUFE 5 (Obsidian-Zone: 480 - 950m) ---
  {
    id: 'sapphire_crystals',
    title: 'Tiefblaue Saphire',
    desc: 'Fördere 3 seltene Saphire aus den vulkanischen Schichten.',
    type: 'COLLECT_ORE',
    targetOre: 'sapphire',
    targetCount: 3,
    rewardCash: 5200,
    rewardXp: 1800,
    minLevel: 5
  },
  {
    id: 'ruby_thermals',
    title: 'Glutrote Rubine',
    desc: 'Berge 3 flammende Rubine zur Hitzeschild-Reflexion.',
    type: 'COLLECT_ORE',
    targetOre: 'ruby',
    targetCount: 3,
    rewardCash: 6500,
    rewardXp: 2200,
    minLevel: 5
  },
  {
    id: 'depth_obsidian_depths',
    title: 'Obsidian-Schlucht: 700 Meter',
    desc: 'Bohre dich durch extrem harte Glasschichten bis auf 700 Meter Tiefe vor.',
    type: 'REACH_DEPTH',
    targetDepth: 700,
    rewardCash: 5800,
    rewardXp: 2200,
    rewardComp: { key: 'titan_bolt', name: 'Titan-Bolzen', count: 1 },
    minLevel: 5
  },
  {
    id: 'diamond_core',
    title: 'Der Diamant-Fund',
    desc: 'Bringe mindestens 2 Rohdiamanten aus den Tiefen an die Oberfläche.',
    type: 'COLLECT_ORE',
    targetOre: 'diamond',
    targetCount: 2,
    rewardCash: 7500,
    rewardXp: 2600,
    minLevel: 5
  },
  {
    id: 'depth_pioneer_6',
    title: 'Tiefenbohrung VI: 850 Meter',
    desc: 'Erreiche die magmatische Schwelle in 850 Metern Tiefe.',
    type: 'REACH_DEPTH',
    targetDepth: 850,
    rewardCash: 7500,
    rewardXp: 2600,
    rewardComp: { key: 'titan_bolt', name: 'Titan-Bolzen', count: 1 },
    minLevel: 5
  },

  // --- STUFE 6 (Magma-Zone: 950 - 1300m) ---
  {
    id: 'depth_magma_sea',
    title: 'Magma-Schwelle: 1.000 Meter',
    desc: 'Erreiche den Meilenstein von 1.000 Metern Tiefe im glutflüssigen Gestein!',
    type: 'REACH_DEPTH',
    targetDepth: 1000,
    rewardCash: 9800,
    rewardXp: 3500,
    rewardComp: { key: 'titan_bolt', name: 'Titan-Bolzen', count: 1 },
    minLevel: 6
  },
  {
    id: 'titan_armor_plates',
    title: 'Titan für die Hülle',
    desc: 'Fördere 3 Einheiten Titanerz zur Verstärkung des Bohrers gegen Gebirgsdruck.',
    type: 'COLLECT_ORE',
    targetOre: 'titanium',
    targetCount: 3,
    rewardCash: 11000,
    rewardXp: 3800,
    minLevel: 6
  },
  {
    id: 'depth_pioneer_7',
    title: 'Tiefenbohrung VII: 1.200 Meter',
    desc: 'Dringe tief in den Glutmantel vor und erreiche 1.200 Meter.',
    type: 'REACH_DEPTH',
    targetDepth: 1200,
    rewardCash: 12500,
    rewardXp: 4200,
    rewardComp: { key: 'titan_bolt', name: 'Titan-Bolzen', count: 1 },
    minLevel: 6
  },

  // --- STUFE 7 (Kavitations-Zone: 1200 - 1700m) ---
  {
    id: 'platinum_vein',
    title: 'Platin-Konduktoren',
    desc: 'Fördere 3 Einheiten Platin für supraleitende Triebwerksspulen.',
    type: 'COLLECT_ORE',
    targetOre: 'platinum',
    targetCount: 3,
    rewardCash: 15000,
    rewardXp: 5000,
    minLevel: 7
  },
  {
    id: 'uranium_energy',
    title: 'Spaltbares Tiefen-Uran',
    desc: 'Sichere 2 Einheiten Uranerz für die Fusionsreaktoren der Station.',
    type: 'COLLECT_ORE',
    targetOre: 'uranium',
    targetCount: 2,
    rewardCash: 19000,
    rewardXp: 6500,
    minLevel: 7
  },
  {
    id: 'depth_cavitation',
    title: 'Kavitations-Abgrund: 1.500 Meter',
    desc: 'Erkunde gigantische Kristallhohlräume in 1.500 Metern Tiefe.',
    type: 'REACH_DEPTH',
    targetDepth: 1500,
    rewardCash: 16500,
    rewardXp: 5500,
    rewardComp: { key: 'titan_bolt', name: 'Titan-Bolzen', count: 1 },
    minLevel: 7
  },
  {
    id: 'obsidian_harvest',
    title: 'Vulkanisches Glas',
    desc: 'Fördere 4 seltene Obsidian-Kerne aus erstarrten Lavakanälen.',
    type: 'COLLECT_ORE',
    targetOre: 'obsidian_gem',
    targetCount: 4,
    rewardCash: 21000,
    rewardXp: 7000,
    minLevel: 7
  },

  // --- STUFE 8 (Urgestein-Zone: 1600 - 2000m) ---
  {
    id: 'depth_pioneer_8',
    title: 'Tiefenbohrung VIII: 1.800 Meter',
    desc: 'Dringe tief in den Urgestein-Sockel vor und erreiche 1.800 Meter Tiefe.',
    type: 'REACH_DEPTH',
    targetDepth: 1800,
    rewardCash: 24000,
    rewardXp: 8000,
    minLevel: 8
  },
  {
    id: 'depth_bedrock_base',
    title: 'Urgestein-Meister: 1.950 Meter',
    desc: 'Stoße bis in die tiefsten Urgestein-Schichten auf 1.950 Meter vor!',
    type: 'REACH_DEPTH',
    targetDepth: 1950,
    rewardCash: 28000,
    rewardXp: 9500,
    rewardComp: { key: 'quantum_core', name: 'Quanten-Kern', count: 1 },
    minLevel: 8
  },

  // --- STUFE 9 & 10 (Erdkern & Planetenherz: 2000 - 2200m) ---
  {
    id: 'depth_mantle_core',
    title: 'Der flüssige Erdkern: 2.050 Meter',
    desc: 'Halte fluktuierenden Gravitationsfeldern stand und erreiche 2.050 Meter Tiefe.',
    type: 'REACH_DEPTH',
    targetDepth: 2050,
    rewardCash: 38000,
    rewardXp: 14000,
    minLevel: 9
  },
  {
    id: 'darkmatter_particles',
    title: 'Singularitäts-Partikel',
    desc: 'Berge 2 Einheiten Dunkle Materie am Rande des Gravitationskollapses.',
    type: 'COLLECT_ORE',
    targetOre: 'dark_matter',
    targetCount: 2,
    rewardCash: 52000,
    rewardXp: 22000,
    minLevel: 9
  },
  {
    id: 'depth_core_abyss',
    title: 'Reise zum Planetenkern: 2.200 Meter',
    desc: 'Meistere die ultimative Herausforderung und stoße bis auf 2.200 Meter Tiefe vor!',
    type: 'REACH_DEPTH',
    targetDepth: 2200,
    rewardCash: 65000,
    rewardXp: 30000,
    rewardComp: { key: 'quantum_core', name: 'Quanten-Kern', count: 1 },
    minLevel: 10
  },

  // --- VEREDELUNG & FERTIGUNG (Erde, Stufe 1 - 10) ---
  {
    id: 'refine_copper_bars',
    title: 'Kupfer-Barren für das Stromnetz',
    desc: 'Veredle 3 Kupfer-Barren im Hochofen der Fabrik für neue Basis-Leitungen.',
    type: 'REFINE_ORE',
    targetItem: 'bar_copper',
    requiredOre: 'copper',
    targetCount: 3,
    rewardCash: 280,
    rewardXp: 190,
    minLevel: 1
  },
  {
    id: 'refine_iron_bars',
    title: 'Eisen-Barren gießen',
    desc: 'Schmilz 3 Eisen-Barren im Hochofen für die Werkstoff-Reserve der Basis.',
    type: 'REFINE_ORE',
    targetItem: 'bar_iron',
    requiredOre: 'iron',
    targetCount: 3,
    rewardCash: 440,
    rewardXp: 290,
    minLevel: 1
  },
  {
    id: 'craft_iron_tubes',
    title: 'Stahl-Rohre fertigen',
    desc: 'Fertige 2 Stahl-Rohre in der Fabrik-Industriemaschine für Schachtverstrebungen.',
    type: 'CRAFT_COMPONENT',
    targetItem: 'iron_tube',
    requiredOre: 'iron',
    minMachineTier: 1,
    targetCount: 2,
    rewardCash: 720,
    rewardXp: 440,
    minLevel: 2
  },
  {
    id: 'refine_tin_bars',
    title: 'Zinn-Barren-Charge',
    desc: 'Veredle 3 Zinn-Barren im Hochofen als Grundlage für Präzisions-Legierungen.',
    type: 'REFINE_ORE',
    targetItem: 'bar_tin',
    requiredOre: 'tin',
    targetCount: 3,
    rewardCash: 760,
    rewardXp: 470,
    minLevel: 2
  },
  {
    id: 'craft_bronze_gears',
    title: 'Bronze-Getriebe montieren',
    desc: 'Fertige 2 Bronze-Getriebe in der Fabrik für die Antriebswartung.',
    type: 'CRAFT_COMPONENT',
    targetItem: 'bronze_gear',
    requiredOre: 'tin',
    minMachineTier: 1,
    targetCount: 2,
    rewardCash: 1050,
    rewardXp: 580,
    minLevel: 2
  },
  {
    id: 'refine_silver_bars',
    title: 'Reinsilber-Barren',
    desc: 'Schmilz 3 Silber-Barren im Hochofen für hochleitfähige Spulen.',
    type: 'REFINE_ORE',
    targetItem: 'bar_silver',
    requiredOre: 'silver',
    targetCount: 3,
    rewardCash: 2100,
    rewardXp: 780,
    minLevel: 3
  },
  {
    id: 'craft_silver_coils',
    title: 'Silber-Spulen wickeln',
    desc: 'Fertige 2 Silber-Spulen in der Industriemaschine für die Tiefensensorik.',
    type: 'CRAFT_COMPONENT',
    targetItem: 'silver_coil',
    requiredOre: 'silver',
    minMachineTier: 2,
    targetCount: 2,
    rewardCash: 2900,
    rewardXp: 1050,
    minLevel: 3
  },
  {
    id: 'refine_gold_bars',
    title: 'Gold-Barren-Reserve',
    desc: 'Veredle 3 Gold-Barren im Hochofen für die Elektronik-Kontakte der Station.',
    type: 'REFINE_ORE',
    targetItem: 'bar_gold',
    requiredOre: 'gold',
    targetCount: 3,
    rewardCash: 3400,
    rewardXp: 1250,
    minLevel: 4
  },
  {
    id: 'craft_crystal_lenses',
    title: 'Kristall-Linsen schleifen',
    desc: 'Fertige 2 Kristall-Linsen in der Industriemaschine für Hochleistungs-Optiken.',
    type: 'CRAFT_COMPONENT',
    targetItem: 'crystal_lens',
    requiredOre: 'emerald',
    minMachineTier: 3,
    targetCount: 2,
    rewardCash: 6200,
    rewardXp: 2100,
    minLevel: 5
  },
  {
    id: 'refine_diamonds',
    title: 'Diamant-Schliff',
    desc: 'Veredle 2 geschliffene Diamanten im Hochofen für Tiefen-Bohrkronen.',
    type: 'REFINE_ORE',
    targetItem: 'bar_diamond',
    requiredOre: 'diamond',
    targetCount: 2,
    rewardCash: 8800,
    rewardXp: 2900,
    minLevel: 5
  },
  {
    id: 'craft_titan_bolts',
    title: 'Titan-Bolzen schmieden',
    desc: 'Fertige 2 Titan-Bolzen in der Fabrik für hochdruckfeste Rumpf-Verbindungen.',
    type: 'CRAFT_COMPONENT',
    targetItem: 'titan_bolt',
    requiredOre: 'titanium',
    minMachineTier: 4,
    targetCount: 2,
    rewardCash: 16500,
    rewardXp: 5400,
    minLevel: 7
  },
  {
    id: 'craft_quantum_core',
    title: 'Quanten-Kern-Synthese',
    desc: 'Fertige 1 Quanten-Kern in der voll ausgebauten Fabrik für die Raumfahrt-Stufe.',
    type: 'CRAFT_COMPONENT',
    targetItem: 'quantum_core',
    requiredOre: 'dark_matter',
    minMachineTier: 5,
    targetCount: 1,
    rewardCash: 58000,
    rewardXp: 24000,
    minLevel: 9
  }
];

export const MARS_MISSION_POOL: MissionDefinition[] = [
  // --- MARS STUFE 10 (Basalt-Ebene: 0 - 180m) ---
  { id: 'mars_depth_60', title: 'Erste Mars-Sondierung: 60 m', desc: 'Bohre deinen ersten Erkundungsschacht in den roten Regolith bis 60 Meter Tiefe.', type: 'REACH_DEPTH', targetDepth: 60, rewardCash: 120000, rewardXp: 4000, rewardComp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 1 }, minLevel: 10 },
  { id: 'mars_contract_basalt', title: 'Basalt für die Ares-Basis', desc: 'Fördere 6 Einheiten Basalt als strukturelles Basismaterial.', type: 'COLLECT_ORE', targetOre: 'basalt', targetCount: 6, rewardCash: 180000, rewardXp: 5500, minLevel: 10 },
  { id: 'mars_contract_basalt_2', title: 'Sturm-Schutzwälle', desc: 'Ein Staubsturm zieht auf – liefere 12 Einheiten Basalt für die äußeren Schutzwälle.', type: 'COLLECT_ORE', targetOre: 'basalt', targetCount: 12, rewardCash: 240000, rewardXp: 7000, minLevel: 10 },
  { id: 'mars_depth_150', title: 'Mars-Tiefenbohrung: 150 m', desc: 'Erkunde den marsischen Untergrund bis 150 Meter Tiefe.', type: 'REACH_DEPTH', targetDepth: 150, rewardCash: 320000, rewardXp: 8500, minLevel: 10 },

  // --- MARS STUFE 11 (Andesit-Kruste: 180 - 380m) ---
  { id: 'mars_contract_andesit', title: 'Andesit für Hitzeschilde', desc: 'Sichere 6 Einheiten Andesit für die Druckschleusen der Kolonie.', type: 'COLLECT_ORE', targetOre: 'andesit', targetCount: 6, rewardCash: 450000, rewardXp: 11000, minLevel: 11 },
  { id: 'mars_depth_300', title: 'Tiefenkälte-Zone: 300 m', desc: 'Durchbrich die gefrorene Kruste und erreiche 300 Meter Tiefe.', type: 'REACH_DEPTH', targetDepth: 300, rewardCash: 560000, rewardXp: 13500, rewardComp: { key: 'mars_andesit_plate', name: 'Silikat-Hochleistungskeramik', count: 1 }, minLevel: 11 },
  { id: 'mars_contract_andesit_2', title: 'Druckkuppel-Verstärkung', desc: 'Die Forschungsstation wächst: Liefere 12 Einheiten Andesit für neue Kuppeln.', type: 'COLLECT_ORE', targetOre: 'andesit', targetCount: 12, rewardCash: 680000, rewardXp: 15500, minLevel: 11 },

  // --- MARS STUFE 12 (Olivin-Schicht: 380 - 600m) ---
  { id: 'mars_contract_olivin', title: 'Olivin-Optik sichern', desc: 'Fördere 5 Einheiten Olivin für Laseroptiken und Sensoren.', type: 'COLLECT_ORE', targetOre: 'olivin', targetCount: 5, rewardCash: 820000, rewardXp: 18000, minLevel: 12 },
  { id: 'mars_depth_450', title: 'Mars-Tiefenbohrung: 450 m', desc: 'Erreiche 450 Meter in den marsischen Gesteinsschichten.', type: 'REACH_DEPTH', targetDepth: 450, rewardCash: 1150000, rewardXp: 24000, rewardComp: { key: 'mars_olivin_lens', name: 'Kristalline Laser-Fokusoptik', count: 1 }, minLevel: 12 },
  { id: 'mars_contract_olivin_2', title: 'Orbitale Relais-Linsen', desc: 'Für klaren Funk zur Erde werden 10 Einheiten reines Olivin benötigt.', type: 'COLLECT_ORE', targetOre: 'olivin', targetCount: 10, rewardCash: 1300000, rewardXp: 27000, minLevel: 12 },

  // --- MARS STUFE 13 (Karbonat-Mantel: 600 - 850m) ---
  { id: 'mars_contract_carbon', title: 'Karbonat für den Fusionskern', desc: 'Liefere 5 Einheiten Karbonat als Substrat für die Mars-Fabrik.', type: 'COLLECT_ORE', targetOre: 'karbonat', targetCount: 5, rewardCash: 1550000, rewardXp: 32000, minLevel: 13 },
  { id: 'mars_depth_650', title: 'Tektonische Tiefen: 650 m', desc: 'Stoße bis auf 650 Meter in den tiefen Marsmantel vor.', type: 'REACH_DEPTH', targetDepth: 650, rewardCash: 1750000, rewardXp: 36000, rewardComp: { key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 1 }, minLevel: 13 },
  { id: 'mars_contract_carbon_2', title: 'Kolonie-Energieversorgung', desc: 'Sichere 10 Einheiten Karbonat für den Hauptreaktor der Ares-Kolonie.', type: 'COLLECT_ORE', targetOre: 'karbonat', targetCount: 10, rewardCash: 1950000, rewardXp: 40000, minLevel: 13 },

  // --- MARS STUFE 14 & 15 (Ares-Kern: 850 - 1200m+) ---
  { id: 'mars_depth_900', title: 'Schwelle zum Marskern: 900 m', desc: 'Erreiche die extremen Tiefen bei 900 Meter unter der Marsoberfläche.', type: 'REACH_DEPTH', targetDepth: 900, rewardCash: 2250000, rewardXp: 42000, rewardComp: { key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 1 }, minLevel: 14 },
  { id: 'mars_contract_ares_core', title: 'Ares-Kernkristalle bergen', desc: 'Fördere 3 Einheiten Ares-Kernkristall aus dem tiefsten Marskern (900m+).', type: 'COLLECT_ORE', targetOre: 'ares_core', targetCount: 3, rewardCash: 2500000, rewardXp: 45000, minLevel: 14 },
  { id: 'mars_contract_ares_core_2', title: 'Singularitäts-Forschung', desc: 'Die Ares-Zentrale fordert 6 weitere Ares-Kernkristalle für die Antriebsforschung.', type: 'COLLECT_ORE', targetOre: 'ares_core', targetCount: 6, rewardCash: 3400000, rewardXp: 58000, minLevel: 14 },
  { id: 'mars_depth_1200', title: 'Herz des Roten Planeten: 1.200 m', desc: 'Meistere die ultimative Mars-Expedition und erreiche 1.200 Meter Tiefe!', type: 'REACH_DEPTH', targetDepth: 1200, rewardCash: 4500000, rewardXp: 75000, rewardComp: { key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 1 }, minLevel: 15 },
  { id: 'mars_contract_ares_core_3', title: 'Finale Mars-Quote', desc: 'Liefere 10 Ares-Kernkristalle für den Abschluss der interplanetaren Phase.', type: 'COLLECT_ORE', targetOre: 'ares_core', targetCount: 10, rewardCash: 6000000, rewardXp: 95000, minLevel: 15 },

  // --- MARS VEREDELUNG & SYNTHESE (Stufe 10 - 15) ---
  { id: 'mars_refine_basalt', title: 'Basalt-Keramikbarren gießen', desc: 'Veredle 3 Basalt-Keramikbarren in der Mars-Fabrik für die Druckschleusen.', type: 'REFINE_ORE', targetItem: 'bar_mars_basalt', requiredOre: 'basalt', targetCount: 3, rewardCash: 220000, rewardXp: 6500, minLevel: 10 },
  { id: 'mars_craft_basalt_fiber', title: 'Basaltfaser-Gewebe weben', desc: 'Synthetisiere 2 Basaltfaser-Gewebe in der Mars-Fabrik für Strahlungsschilde.', type: 'CRAFT_COMPONENT', targetItem: 'mars_basalt_fiber', requiredOre: 'basalt', targetCount: 2, rewardCash: 340000, rewardXp: 9000, minLevel: 10 },
  { id: 'mars_refine_andesit', title: 'Andesit-Legierung schmelzen', desc: 'Veredle 3 Andesit-Legierungen in der Mars-Fabrik für Hitzeschild-Segmente.', type: 'REFINE_ORE', targetItem: 'bar_mars_andesit', requiredOre: 'andesit', targetCount: 3, rewardCash: 540000, rewardXp: 13000, minLevel: 11 },
  { id: 'mars_craft_andesit_plate', title: 'Silikat-Keramik brennen', desc: 'Synthetisiere 2 Silikat-Hochleistungskeramik-Platten in der Mars-Fabrik.', type: 'CRAFT_COMPONENT', targetItem: 'mars_andesit_plate', requiredOre: 'andesit', targetCount: 2, rewardCash: 740000, rewardXp: 16500, minLevel: 11 },
  { id: 'mars_refine_olivin', title: 'Olivin-Kristallbarren ziehen', desc: 'Veredle 3 Olivin-Kristallbarren in der Mars-Fabrik für Laser-Optiken.', type: 'REFINE_ORE', targetItem: 'bar_mars_olivin', requiredOre: 'olivin', targetCount: 3, rewardCash: 980000, rewardXp: 21000, minLevel: 12 },
  { id: 'mars_craft_olivin_lens', title: 'Laser-Fokusoptik fertigen', desc: 'Synthetisiere 2 Kristalline Laser-Fokusoptiken in der Mars-Fabrik.', type: 'CRAFT_COMPONENT', targetItem: 'mars_olivin_lens', requiredOre: 'olivin', targetCount: 2, rewardCash: 1350000, rewardXp: 28000, minLevel: 12 },
  { id: 'mars_craft_carbon_core', title: 'Fusionszelle montieren', desc: 'Synthetisiere 1 Synthetische Fusionszelle in der Mars-Fabrik für den Kolonie-Reaktor.', type: 'CRAFT_COMPONENT', targetItem: 'mars_carbon_core', requiredOre: 'karbonat', targetCount: 1, rewardCash: 1850000, rewardXp: 38000, minLevel: 13 },
  { id: 'mars_refine_ares_bars', title: 'Ares-Kernbarren verdichten', desc: 'Veredle 2 Ares-Kernbarren in der Mars-Fabrik für die Singularitäts-Stufe.', type: 'REFINE_ORE', targetItem: 'bar_mars_ares', requiredOre: 'ares_core', targetCount: 2, rewardCash: 2900000, rewardXp: 50000, minLevel: 14 }
];

// Nur Text-Overrides (title & desc) aus src/data/mailTexts.json anwenden –
// alle Balancing-Werte (targetCount, targetDepth, rewardCash, rewardXp, minLevel) bleiben fest im Code!
const mailTextMap = mailTexts as unknown as {
  earthMissions?: Record<string, { title?: string; desc?: string }>;
  marsMissions?: Record<string, { title?: string; desc?: string }>;
};
MISSION_POOL.forEach((m) => {
  const ov = mailTextMap?.earthMissions?.[m.id];
  if (ov?.title) m.title = ov.title;
  if (ov?.desc) m.desc = ov.desc;
});
MARS_MISSION_POOL.forEach((m) => {
  const ov = mailTextMap?.marsMissions?.[m.id];
  if (ov?.title) m.title = ov.title;
  if (ov?.desc) m.desc = ov.desc;
});

