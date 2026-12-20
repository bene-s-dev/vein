/**
 * baseConfig.js
 * Zentrale Balancing-, Gebäude-, Produktions-, Geologen- und Mars-Konfiguration.
 */
import { ORE_DATA } from "../core/GridSystem.js";

export const REFINERY_DURATIONS_SEC = {
  coal: 8.0,          // 8.0s
  copper: 10.0,       // 10.0s (Standard-Start)
  iron: 10.0,         // 10.0s
  tin: 11.0,          // 11.0s
  silver: 14.0,       // 14.0s
  gold: 16.0,         // 16.0s
  emerald: 18.0,      // 18.0s
  sapphire: 20.0,     // 20.0s
  ruby: 22.0,         // 22.0s
  diamond: 25.0,      // 25.0s
  titanium: 28.0,     // 28.0s
  platinum: 30.0,     // 30.0s
  uranium: 34.0,      // 34.0s
  obsidian_gem: 38.0, // 38.0s
  dark_matter: 42.0   // 42.0s (tiefstes Erz)
};

export function getFactorySpeedMultiplier(machineTier = 1) {
  const tier = Math.max(1, Math.min(5, Number(machineTier) || 1));
  const mults = { 1: 1.0, 2: 0.75, 3: 0.55, 4: 0.40, 5: 0.25 };
  return mults[tier] || 1.0;
}

export function getRefinerySmeltDurationMs(oreKey, furnaceTier = 1) {
  const sec = REFINERY_DURATIONS_SEC[oreKey];
  const baseSec = sec || Math.max(1, Math.round((ORE_DATA[oreKey]?.value || 25) * 0.05));
  const mult = getFactorySpeedMultiplier(furnaceTier);
  return Math.max(300, Math.round(baseSec * mult * 1000));
}

export function getFactoryProductDurationMs(prodId, machineTier = 1) {
  const baseSec = FACTORY_PRODUCTS[prodId]?.durationSec || 15;
  const mult = getFactorySpeedMultiplier(machineTier);
  return Math.max(500, Math.round(baseSec * mult * 1000));
}

let lastModalCloseTimestamp = 0;


export const REFINED_ORE_VALUES = {
  coal: 65,
  copper: 110,
  iron: 240,
  tin: 400,
  silver: 720,
  gold: 1250,
  emerald: 2100,
  sapphire: 3400,
  ruby: 5500,
  diamond: 9000,
  titanium: 14000,
  platinum: 21500,
  uranium: 31500,
  obsidian_gem: 46000,
  dark_matter: 78000
};

export function getRefinedOreNetValue(oreKey) {
  const cleanKey = typeof oreKey === 'string' && oreKey.startsWith('bar_') ? oreKey.replace('bar_', '') : oreKey;
  if (REFINED_ORE_VALUES[cleanKey]) {
    return REFINED_ORE_VALUES[cleanKey];
  }
  const val = ORE_DATA[cleanKey]?.value || 10;
  return Math.round(val * 1.85);
}

// Bohrkopf-Stufen & DPS (Entwicklung im Labor -> Montage im Hangar)
export const DRILL_TIERS = [
  { tier: 1, name: 'Stahl-Bohrkopf', stat: '38 DPS', cost: 0, comp: null, mountComps: null, level: 1, desc: 'Solider Bohrkopf für Humus & lockere Erde (ca. 1.2s pro Block).' },
  { tier: 2, name: 'Wolframkarbid-Spitze', stat: '52 DPS', cost: 2200, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }], level: 1, desc: 'Fräst spürbar flüssiger durch Erde (ca. 0.9s) und Schiefer.' },
  { tier: 3, name: 'Gehärteter Meißel Mk.III', stat: '72 DPS', cost: 5800, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 2, desc: 'Schneidet zügig durch Stein und zerbröckelt Fels.' },
  { tier: 4, name: 'Titan-Diamant-Kopf Mk.IV', stat: '98 DPS', cost: 12000, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 2, source: 'Fabrik' }], level: 3, desc: 'Hydraulisch verstärkte Fräse zermalmt harte Granitadern.' },
  { tier: 5, name: 'Hochdruck-Fräse Mk.V', stat: '135 DPS', cost: 22000, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 1, source: 'Fabrik' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 3, desc: 'Panzerung und Zahnkränze fräsen mühelos durch Granit und Basalt.' },
  { tier: 6, name: 'Plasma-Schneidbrenner Mk.VI', stat: '185 DPS', cost: 48000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 4, desc: 'Fokussierter Plasmastrahl schmilzt Obsidian-Gestein.' },
  { tier: 7, name: 'Laser-Kavitationsmeißel Mk.VII', stat: '255 DPS', cost: 98000, comp: null, mountComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 5, desc: 'Höchste Schneidleistung für schwerste Tiefenerze.' },
  { tier: 8, name: 'Antimaterie-Bohrer Mk.VIII', stat: '355 DPS', cost: 210000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 2, source: 'Fabrik' }], level: 6, desc: 'Fräst durch das härteste Urgestein wie Butter.' },
  { tier: 9, name: 'Singularitäts-Fräse Mk.IX', stat: '495 DPS', cost: 415000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 8, desc: 'Erzeugt Mikrogravitations-Kollapse vor dem Bohrkopf.' },
  { tier: 10, name: 'Tachyonen-Disruptor X', stat: '700 DPS', cost: 820000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Zersetzt die Molekularstruktur des Erdkerns in Sekundenbruchteilen.' },
  { tier: 11, name: 'Kryo-Impulsspalter Mk.XI', stat: '1.050 DPS', cost: 1250000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Hochfrequente Thermoschock-Impulse zersprengen sprödes Mars-Tiefengestein effektiv.' },
  { tier: 12, name: 'Vulkanische Hyperfräse Ares', stat: '1.600 DPS', cost: 2100000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Gegenläufige Rotationssegmente mit thermo-pneumatischer Absaugung fräsen durch Andesit-Schilde.' },
  { tier: 13, name: 'Photonischer Puls-Disruptor Mk.XIII', stat: '2.500 DPS', cost: 3500000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Kohärente Multiphasen-Schneidlaser sublimieren massiven Olivin-Mantelfels.' },
  { tier: 14, name: 'Subkrustaler Kernspalter Apex', stat: '3.900 DPS', cost: 5800000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Hochenergetische Molekular-Disruptionswellen durchbrechen die tiefe Karbonat-Kruste.' },
  { tier: 15, name: 'Entropie-Kollaps-Kavitationsbohrer Omega', stat: '6.200 DPS', cost: 9600000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Erzeugt lokale Raumzeit-Singularitäten vor der Spitze für den tiefsten Marskern.' }
];
export const DRILL_DPS = [38, 52, 72, 98, 135, 185, 255, 355, 495, 700, 1050, 1600, 2500, 3900, 6200];
export const DRILL_DATA = DRILL_TIERS;

// Zentrale Depot-Ausbaustufen (10 Tiers mit linear-exponentieller Kapazität)
export const DEPOT_TIERS = [
  { tier: 1, capacity: 10, costCash: 0, label: 'Kompaktes Lagerfach' },
  { tier: 2, capacity: 25, costCash: 850, label: 'Erweitertes Regallager' },
  { tier: 3, capacity: 60, costCash: 2600, costComp: { iron_tube: 1 }, compName: '1x Stahl-Rohr', label: 'Automatisierte Förderbrücke' },
  { tier: 4, capacity: 150, costCash: 6800, costComp: { bronze_gear: 1 }, compName: '1x Bronze-Getriebe', label: 'Schwergut-Containerterminal' },
  { tier: 5, capacity: 350, costCash: 16500, costComp: { bronze_gear: 2 }, compName: '2x Bronze-Getriebe', label: 'Industrie-Großlager' },
  { tier: 6, capacity: 650, costCash: 36000, costComp: { silver_coil: 2 }, compName: '2x Silber-Spule', label: 'Logistik-Zentralverteiler' },
  { tier: 7, capacity: 1000, costCash: 75000, costComp: { crystal_lens: 1 }, compName: '1x Kristall-Linse', label: 'Quanten-Kompressionslager' },
  { tier: 8, capacity: 1500, costCash: 160000, costComp: { crystal_lens: 2 }, compName: '2x Kristall-Linse', label: 'Subraum-Speicherkomplex' },
  { tier: 9, capacity: 2200, costCash: 320000, costComp: { titan_bolt: 2 }, compName: '2x Titan-Bolzen', label: 'Megaspeicher-Matrix' },
  { tier: 10, capacity: 3000, costCash: 620000, costComp: { quantum_core: 2 }, compName: '2x Quanten-Kern', label: 'Interdimensionales Zentrallager' }
];

// Zentrale Hangar-Ausbaustufen (Tank- und Reparaturrate am Oberflächen-Dock)
export const HANGAR_TIERS = [
  {
    tier: 1,
    name: 'Basis-Servicestation',
    fuelSpeed: 6,
    repairSpeed: 12,
    costCash: 0,
    costComps: null,
    desc: 'Standard-Tankanlage mit Basisausleger und manueller Schweißtechnik.'
  },
  {
    tier: 2,
    name: 'Druckluft-Schnellbetankung Mk.II',
    fuelSpeed: 12,
    repairSpeed: 24,
    costCash: 1100,
    costComps: null,
    desc: 'Hochdruckpumpe für doppelte Durchflussrate und verstärkte Schweißleistung.'
  },
  {
    tier: 3,
    name: 'Turbinen-Servicebrücke Mk.III',
    fuelSpeed: 20,
    repairSpeed: 40,
    costCash: 3200,
    costComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }],
    desc: 'Mikroprozessor-gesteuerter Injektor & automatisierter Doppel-Schweißarm.'
  },
  {
    tier: 4,
    name: 'Industrie-Hochdruckdock Mk.IV',
    fuelSpeed: 35,
    repairSpeed: 68,
    costCash: 8000,
    costComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }],
    desc: 'Industrielle Getriebepumpen und Hochspannungs-Schweißkondensatoren.'
  },
  {
    tier: 5,
    name: 'Plasma-Kompressionstankstelle Mk.V',
    fuelSpeed: 55,
    repairSpeed: 110,
    costCash: 19000,
    costComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 2, source: 'Fabrik' }],
    desc: 'Plasmabeschleunigter Kerosinfluss füllt schwere Tanks zügig wieder auf.'
  },
  {
    tier: 6,
    name: 'Nanit-Instandsetzungsdock Mk.VI',
    fuelSpeed: 85,
    repairSpeed: 170,
    costCash: 42000,
    costComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }],
    desc: 'Autonomer Naniten-Schwarm rekonstruiert Hüllenschäden in Sekundenschnelle.'
  },
  {
    tier: 7,
    name: 'Kryo-Quantenservicestation Mk.VII',
    fuelSpeed: 130,
    repairSpeed: 260,
    costCash: 85000,
    costComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }],
    desc: 'Kryogenische Kompression und Spektrometer-gesteuerte Molekularreparatur.'
  },
  {
    tier: 8,
    name: 'Subraum-Resonanzdock Mk.VIII',
    fuelSpeed: 190,
    repairSpeed: 380,
    costCash: 175000,
    costComps: [{ key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }, { key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }],
    desc: 'Gravitationswellen-Transfer füllt auch riesige Tanks in kürzester Zeit.'
  },
  {
    tier: 9,
    name: 'Singularitäts-Dock Mk.IX',
    fuelSpeed: 280,
    repairSpeed: 550,
    costCash: 340000,
    costComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 2, source: 'Fabrik' }],
    desc: 'Hyperraum-Transfertankung und simultane Hüllen-Reparatur.'
  },
  {
    tier: 10,
    name: 'Chrono-Quanten-Zentraldock X',
    fuelSpeed: 420,
    repairSpeed: 800,
    costCash: 650000,
    costComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }],
    desc: 'Ultimative Versorgungsmatrix: Hochenergie-Betankung und augenblickliche Reparatur.'
  }
];

// Kaufbare Zusatzgebäude: Ausbaustufen 1 bis 3
export const PURCHASABLE_BUILDING_TIERS = {
  drone_hangar: [
    {
      tier: 1,
      name: 'Standard-Hangar',
      drones: 1,
      intervalSec: 18,
      capacity: 12,
      oresDesc: 'Kohle, Kupfer, Eisen, Zinn',
      ores: ['coal', 'copper', 'iron', 'tin'],
      costCash: 3800,
      costComp: { iron_tube: 4, bronze_gear: 2, microprocessor: 1 },
      desc: '1 autonome Bergbau-Drohne fördert periodisch Basis-Erze an die Oberfläche.'
    },
    {
      tier: 2,
      name: 'Drohnen-Geschwader Mk.II',
      drones: 2,
      intervalSec: 12,
      capacity: 24,
      oresDesc: '+ Silber, Gold',
      ores: ['coal', 'copper', 'iron', 'tin', 'silver', 'gold'],
      costCash: 12500,
      costComp: { iron_tube: 6, bronze_gear: 4, microprocessor: 2, capacitor: 2 },
      desc: '2 Drohnen im Dauerflug: Schnellere Schürfzyklen (12s), doppeltes Silo (24 Erze) und Silber & Gold im Suchraster.'
    },
    {
      tier: 3,
      name: 'Quanten-Drohnenmatrix Mk.III',
      drones: 3,
      intervalSec: 8,
      capacity: 40,
      oresDesc: 'Eisen, Zinn, Silber, Gold, Edelsteine, Titan',
      ores: ['iron', 'tin', 'silver', 'gold', 'emerald', 'sapphire', 'ruby', 'diamond', 'titanium'],
      costCash: 38000,
      costComp: { silver_coil: 4, crystal_lens: 3, spectrometer: 2, titan_bolt: 2 },
      desc: '3 Quanten-Drohnen mit Tiefensensoren: Höchstgeschwindigkeit (8s), Großraumsilo (40 Erze) & Fokus auf wertvolle Tiefenerze und Edelsteine.'
    }
  ],
  powerplant: [
    {
      tier: 1,
      name: 'Geothermie-Turbine I',
      cashPerTick: 90,
      fuelMult: 2.0,
      repairMult: 1.5,
      costCash: 6500,
      costComp: { bronze_gear: 2, silver_coil: 2, capacitor: 1 },
      desc: 'Generiert +€90 alle 8s und versorgt den Hangar mit Starkstrom (2.0x Tank- & 1.5x Reparatur-Speed).'
    },
    {
      tier: 2,
      name: 'Magma-Konvektionsgenerator II',
      cashPerTick: 320,
      fuelMult: 2.5,
      repairMult: 2.0,
      costCash: 24000,
      costComp: { silver_coil: 4, crystal_lens: 2, plasma_regulator: 1, titan_bolt: 1 },
      desc: 'Erhöhter Stromertrag (+€320 alle 8s) und beschleunigte Hangarversorgung (2.5x Tank- & 2.0x Reparatur-Speed).'
    },
    {
      tier: 3,
      name: 'Quanten-Fusionskraftwerk III',
      cashPerTick: 1100,
      fuelMult: 3.5,
      repairMult: 3.0,
      costCash: 68000,
      costComp: { titan_bolt: 2, quantum_core: 1, graviton_core: 1, spectrometer: 2 },
      desc: 'Ultimative Fusionsenergie: +€1.100 alle 8s passiv und maximale Hangar-Ladeleistung (3.5x Tank- & 3.0x Reparatur-Speed).'
    }
  ],
  rocket_base: [
    {
      tier: 1,
      name: 'Interplanetare Startbasis',
      costCash: 1500000,
      costComp: { quantum_core: 4, titan_bolt: 4, graviton_core: 2, quantum_processor: 2 },
      desc: 'Orbitaler Starttisch und Trägerrakete für bemannte Expeditionen zum roten Planeten Mars.'
    }
  ]
};

// Expeditions-Ausrüstung, Untertage-Stationen & Notfall-Verbrauchsgüter
export const REPEATER_TIERS = [
  { tier: 1, name: 'Standard-Repeater Mk.I', range: 65, stat: '65 m', cost: 0, level: 1, comp: null, desc: 'Standard-Funkverstärker mit 65 m Radius im Schacht.' },
  { tier: 2, name: 'Richtfunk-Verstärker Mk.II', range: 110, stat: '110 m', cost: 1400, level: 1, comp: { key: 'iron_tube', name: 'Stahl-Rohr', count: 1 }, desc: 'Erhöht die Reichweite aller VEIN-Link & ARES-Link Repeater auf 110 m.' },
  { tier: 3, name: 'Subraum-Transceiver Mk.III', range: 175, stat: '175 m', cost: 5200, level: 2, comp: { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1 }, desc: 'Durchdringt tiefe Gesteinsschichten mit 175 m Funkradius pro Repeater.' },
  { tier: 4, name: 'Quanten-Mesh-Relais Mk.IV', range: 260, stat: '260 m', cost: 16500, level: 3, comp: { key: 'crystal_lens', name: 'Kristall-Linse', count: 1 }, desc: 'Maximale Tiefen-Funkabdeckung mit 260 m Radius pro Repeater.' }
];

export function getRepeaterRange(player) {
  const tier = Math.max(1, Math.min(REPEATER_TIERS.length, Number(player?.researchedRepeater) || 1));
  return REPEATER_TIERS[tier - 1].range;
}

export const EXPEDITION_ITEMS = [
  // 1. Einheitliche Untertage-Erzförderung (maximale Bautiefe wächst mit Labor-Forschung)
  {
    key: 'tube_s1',
    category: 'station',
    stationType: 'tube',
    name: 'Untertage-Erzförderung',
    badge: 'Förderschacht',
    desc: 'Schickt Erze direkt ins Depot (+20 Depot-Kapazität). Maximale Bautiefe steigt durch Labor-Forschung (180 m → 950 m → alle Schichten).',
    price: 650,
    icon: 'conveyor-belt',
    minDepth: 5,
    maxDepth: 99999,
    reqResearch: { track: 'station_tube', tier: 1, label: 'Förderschacht Stufe 1' }
  },

  // 2. Einheitliche Untertage-Tankanlage (maximale Bautiefe wächst mit Labor-Forschung)
  {
    key: 'fuel_s1',
    category: 'station',
    stationType: 'fuel',
    name: 'Untertage-Tankanlage',
    badge: 'Tankanlage',
    desc: 'Auftank-Station direkt im Schacht. Maximale Bautiefe steigt durch Labor-Forschung (180 m → 950 m → alle Schichten).',
    price: 650,
    icon: 'fuel',
    minDepth: 5,
    maxDepth: 99999,
    reqResearch: { track: 'station_fuel', tier: 1, label: 'Tankanlage Stufe 1' }
  },

  // 3. Notfall-Ausrüstung & Verbrauchsgüter
  {
    key: 'vein_repeater',
    category: 'gadget',
    name: 'VEIN-Link Repeater',
    badge: 'Funknetz',
    desc: 'Verstärkt das Funksignal im Schacht (Reichweite im Labor ausbaubar). Sichert den Tablet-Empfang in tieferen Schichten.',
    price: 220,
    icon: 'router'
  },
  {
    key: 'dynamite',
    category: 'gadget',
    name: 'Dynamit-Sprengsatz',
    badge: 'Sprengladung',
    desc: 'Platziert TNT im Fels. Kann mehrfach gelegt und per Touch-Aktionsbutton gezündet werden.',
    reqResearch: { track: 'tnt', tier: 1, label: 'Sprengtechnik Stufe 1' },
    price: 350,
    icon: 'bomb'
  },
  {
    key: 'fuel_canister',
    category: 'gadget',
    name: 'Notfall-Treibstoffkanister',
    badge: 'Reserve-Tank',
    desc: 'Füllt unter Tage sofort Treibstoff im Cockpit nach (belegt 1 Platz im Inventar).',
    reqResearch: { track: 'emergency_gear', tier: 1, label: 'Notfallset Stufe 1' },
    price: 160,
    icon: 'fuel'
  },
  {
    key: 'repair_kit',
    category: 'gadget',
    name: 'Feld-Reparatur-Kit',
    badge: 'Feld-Reparatur',
    desc: 'Repariert im Notfall sofort die Panzerung direkt im Schacht (belegt 1 Platz im Inventar).',
    reqResearch: { track: 'emergency_gear', tier: 1, label: 'Notfallset Stufe 1' },
    price: 240,
    icon: 'wrench'
  }
];

export function getExpeditionItemPrice(player, item) {
  if (!item) return 0;
  if (!player) return item.price || 0;
  if (item.key === 'dynamite') {
    const tntTier = Math.max(1, Math.min(5, player.researchedTnt || 1));
    return Math.round((item.price || 350) * Math.pow(2.1, tntTier - 1));
  }
  if (item.key === 'fuel_canister') {
    return (item.price || 160) + Math.max(0, (player.tankTier || 1) - 1) * 140;
  }
  if (item.key === 'repair_kit') {
    return (item.price || 240) + Math.max(0, (player.hullTier || 1) - 1) * 180;
  }
  return item.price || 0;
}

export function isExpeditionItemResearched(player, item) {
  if (!item || !item.reqResearch) return true;
  if (!player) return false;
  const req = item.reqResearch;
  if (req.track === 'tnt') return (player.researchedTnt || 0) >= req.tier;
  if (req.track === 'emergency_gear') return (player.researchedEmergency || 0) >= req.tier;
  if (req.track === 'station_fuel') return (player.researchedStationFuel || 0) >= req.tier;
  if (req.track === 'station_tube') return (player.researchedStationTube || 0) >= req.tier;
  return true;
}

export function getStationMaxDepth(player, type) {
  const isTube = (type === 'tube' || type === 'pneumatic');
  const tier = isTube ? (player?.researchedStationTube || 0) : (player?.researchedStationFuel || 0);
  if (tier >= 3) return 99999;
  if (tier >= 2) return 950;
  if (tier >= 1) return 180;
  return 0;
}

export function getAvailableStationCount(player, type, depthMeters) {
  const g = player?.gadgets || {};
  const isTube = (type === 'tube' || type === 'pneumatic');
  const totalCount = isTube
    ? ((g.tube_s1 || 0) + (g.tube_s2 || 0) + (g.tube_s3 || 0))
    : ((g.fuel_s1 || 0) + (g.fuel_s2 || 0) + (g.fuel_s3 || 0));

  if (depthMeters == null || depthMeters <= 0) {
    return totalCount;
  }

  // Einheitliche Stationen nutzen die erforschte maximale Bautiefe (inkl. Rückwärtskompatibilität für Alt-Items)
  const maxAllowed = getStationMaxDepth(player, type);
  if (depthMeters <= maxAllowed) return totalCount;

  // Fallback für Alt-Spielstände mit expliziten s2/s3-Items
  if (isTube) {
    if (depthMeters <= 950) return (g.tube_s2 || 0) + (g.tube_s3 || 0);
    return (g.tube_s3 || 0);
  } else {
    if (depthMeters <= 950) return (g.fuel_s2 || 0) + (g.fuel_s3 || 0);
    return (g.fuel_s3 || 0);
  }
}

export function getUsableStationKey(player, type, depthMeters) {
  const g = player?.gadgets || {};
  const isTube = (type === 'tube' || type === 'pneumatic');
  const maxAllowed = getStationMaxDepth(player, type);
  if (isTube) {
    if (depthMeters <= maxAllowed) {
      if ((g.tube_s1 || 0) > 0) return 'tube_s1';
      if ((g.tube_s2 || 0) > 0) return 'tube_s2';
      if ((g.tube_s3 || 0) > 0) return 'tube_s3';
    } else if (depthMeters <= 950) {
      if ((g.tube_s2 || 0) > 0) return 'tube_s2';
      if ((g.tube_s3 || 0) > 0) return 'tube_s3';
    } else {
      if ((g.tube_s3 || 0) > 0) return 'tube_s3';
    }
    return null;
  } else {
    if (depthMeters <= maxAllowed) {
      if ((g.fuel_s1 || 0) > 0) return 'fuel_s1';
      if ((g.fuel_s2 || 0) > 0) return 'fuel_s2';
      if ((g.fuel_s3 || 0) > 0) return 'fuel_s3';
    } else if (depthMeters <= 950) {
      if ((g.fuel_s2 || 0) > 0) return 'fuel_s2';
      if ((g.fuel_s3 || 0) > 0) return 'fuel_s3';
    } else {
      if ((g.fuel_s3 || 0) > 0) return 'fuel_s3';
    }
    return null;
  }
}

// Spezial-Upgrade-Bauteile (Auftragsbelohnungen & Montagebauteile)
export const COMPONENT_DATA = {
  // Fabrik-Montagebauteile (Mechanik & Struktur)
  iron_tube: { name: 'Stahl-Rohr', icon: 'cylinder', color: '#94a3b8' },
  bronze_gear: { name: 'Bronze-Getriebe', icon: 'settings', color: '#d97706' },
  silver_coil: { name: 'Silber-Spule', icon: 'rotate-ccw', color: '#e2e8f0' },
  crystal_lens: { name: 'Kristall-Linse', icon: 'aperture', color: '#a78bfa' },
  titan_bolt: { name: 'Titan-Bolzen', icon: 'bolt', color: '#FA9549' },
  quantum_core: { name: 'Quanten-Kern', icon: 'orbit', color: '#34d399' },
  // Forscher- / Geologen-Elektronik & High-Tech-Bauteile
  microprocessor: { name: 'Mikroprozessor', icon: 'cpu', color: '#60a5fa' },
  capacitor: { name: 'Druck-Kondensator', icon: 'battery-charging', color: '#fbbf24' },
  spectrometer: { name: 'Sensor-Spektrometer', icon: 'activity', color: '#c084fc' },
  plasma_regulator: { name: 'Plasma-Injektor', icon: 'flame', color: '#f87171' },
  graviton_core: { name: 'Gravitations-Modulator', icon: 'compass', color: '#FA9549' },
  quantum_processor: { name: 'Quanten-Prozessor', icon: 'atom', color: '#a78bfa' },
  // Mars-Fabrik Synthesebauteile (Exo-Werkstatt)
  mars_basalt_fiber: { name: 'Basaltfaser-Gewebe', icon: 'shield', color: '#94a3b8' },
  mars_andesit_plate: { name: 'Silikat-Hochleistungskeramik', icon: 'layers', color: '#38bdf8' },
  mars_olivin_lens: { name: 'Kristalline Laser-Fokusoptik', icon: 'aperture', color: '#84cc16' },
  mars_carbon_core: { name: 'Synthetische Fusionszelle', icon: 'atom', color: '#f59e0b' },
  mars_plasma_core: { name: 'Ares-Singularitätskern', icon: 'zap', color: '#c084fc' },
  // Abwärtskompatibilität für alte Spielstände
  hydraulic_part: { name: 'Hydraulik-Zylinder', icon: 'cog', color: '#FA9549' },
  titan_alloy: { name: 'Titan-Legierung', icon: 'shield-check', color: '#60a5fa' },
  laser_lens: { name: 'Kristall-Fokuslinse', icon: 'disc', color: '#c084fc' },
  quantum_chip: { name: 'Quanten-Steuerkern', icon: 'atom', color: '#34d399' }
};

// Steinsammler- / Geologen-Aufträge (Tiefenstufen 0-2000m+, mit rotierenden Varianten pro Bauteil)
export const GEOLOGIST_QUESTS = [
  {
    id: 'geologist_microprocessor',
    title: 'Humus-Mineralogie I',
    depthHint: 'Tiefe 0-45m (Humus)',
    reqs: { coal: 3, iron: 2 },
    variants: [
      { title: 'Humus-Mineralogie I', reqs: { coal: 3, iron: 2 } },
      { title: 'Leitfähigkeits-Studie', reqs: { copper: 4, coal: 2 } },
      { title: 'Oberkrusten-Profil', reqs: { coal: 2, copper: 2, iron: 2 } }
    ],
    rewardComp: { key: 'microprocessor', name: 'Mikroprozessor', iconName: 'cpu' },
    rewardCash: 190,
    rewardXp: 140,
    minLevel: 1
  },
  {
    id: 'geologist_capacitor',
    title: 'Schiefer-Mineralogie II',
    depthHint: 'Tiefe 30-150m (Schiefer)',
    reqs: { copper: 3, tin: 3 },
    variants: [
      { title: 'Schiefer-Mineralogie II', reqs: { copper: 3, tin: 3 } },
      { title: 'Lötlegierungs-Analyse', reqs: { iron: 4, tin: 2 } },
      { title: 'Schiefer-Mischprobe', reqs: { copper: 2, iron: 2, tin: 2 } }
    ],
    rewardComp: { key: 'capacitor', name: 'Druck-Kondensator', iconName: 'battery-charging' },
    rewardCash: 500,
    rewardXp: 300,
    minLevel: 1
  },
  {
    id: 'geologist_spectrometer',
    title: 'Tiefengranit-Kristallographie III',
    depthHint: 'Tiefe 130-350m (Granit)',
    reqs: { silver: 3, gold: 2 },
    variants: [
      { title: 'Tiefengranit-Kristallographie III', reqs: { silver: 3, gold: 2 } },
      { title: 'Edelmetall-Spektroskopie', reqs: { tin: 4, silver: 2, gold: 1 } },
      { title: 'Granit-Adervergleich', reqs: { silver: 2, gold: 3 } }
    ],
    rewardComp: { key: 'spectrometer', name: 'Sensor-Spektrometer', iconName: 'activity' },
    rewardCash: 1500,
    rewardXp: 650,
    minLevel: 2
  },
  {
    id: 'geologist_plasma_regulator',
    title: 'Vulkanische Obsidian-Petrologie IV',
    depthHint: 'Tiefe 340-800m (Obsidian)',
    reqs: { emerald: 2, sapphire: 2 },
    variants: [
      { title: 'Vulkanische Obsidian-Petrologie IV', reqs: { emerald: 2, sapphire: 2 } },
      { title: 'Kristall-Thermodynamik', reqs: { gold: 3, emerald: 2, sapphire: 1 } },
      { title: 'Tiefenkristall-Brechungsindex', reqs: { silver: 3, emerald: 1, sapphire: 2 } }
    ],
    rewardComp: { key: 'plasma_regulator', name: 'Plasma-Injektor', iconName: 'flame' },
    rewardCash: 3500,
    rewardXp: 1300,
    minLevel: 3
  },
  {
    id: 'geologist_graviton_core',
    title: 'Basalt-Geophysik & Tiefenseismik V',
    depthHint: 'Tiefe 850m+ (Urgestein)',
    reqs: { titanium: 2, diamond: 1 },
    variants: [
      { title: 'Basalt-Geophysik & Tiefenseismik V', reqs: { titanium: 2, diamond: 1 } },
      { title: 'Hochdruck-Dichtemessung', reqs: { ruby: 2, diamond: 2 } },
      { title: 'Urgestein-Metallurgie', reqs: { sapphire: 2, titanium: 2 } }
    ],
    rewardComp: { key: 'graviton_core', name: 'Gravitations-Modulator', iconName: 'compass' },
    rewardCash: 11000,
    rewardXp: 2200,
    minLevel: 5
  },
  {
    id: 'geologist_quantum_processor',
    title: 'Isotopen-Geochemie & Erdkern-Geologie VI',
    depthHint: 'Tiefe 1.500m+ (Erdkern)',
    reqs: { uranium: 2, platinum: 1 },
    variants: [
      { title: 'Isotopen-Geochemie & Erdkern-Geologie VI', reqs: { uranium: 2, platinum: 1 } },
      { title: 'Strahlungs-Kalibrierung', reqs: { platinum: 2, titanium: 2 } },
      { title: 'Kern-Isotopenreihe', reqs: { uranium: 2, diamond: 2 } }
    ],
    rewardComp: { key: 'quantum_processor', name: 'Quanten-Prozessor', iconName: 'atom' },
    rewardCash: 28000,
    rewardXp: 4200,
    minLevel: 7
  },
  {
    id: 'geologist_amethyst_bonus',
    title: 'Mantelgesteins-Kristallisation VII',
    depthHint: 'Tiefe 900-1.300m (Granit/Obsidian)',
    reqs: { ruby: 2, diamond: 2 },
    variants: [
      { title: 'Mantelgesteins-Kristallisation VII', reqs: { ruby: 2, diamond: 2 } },
      { title: 'Edelstein-Druckanalyse', reqs: { emerald: 3, ruby: 2, diamond: 1 } }
    ],
    rewardComp: { key: 'graviton_core', name: 'Gravitations-Modulator', iconName: 'compass' },
    rewardCash: 12000,
    rewardXp: 3200,
    minLevel: 6
  },
  {
    id: 'geologist_darkmatter_bonus',
    title: 'Planetares Gravitationsfeld & Tiefen-Astrophysik VIII',
    depthHint: 'Tiefe 1.700m+ (Erdkern)',
    reqs: { dark_matter: 1, platinum: 2 },
    variants: [
      { title: 'Planetares Gravitationsfeld & Tiefen-Astrophysik VIII', reqs: { dark_matter: 1, platinum: 2 } },
      { title: 'Singularitäts-Feldmessung', reqs: { dark_matter: 1, uranium: 2 } }
    ],
    rewardComp: { key: 'quantum_processor', name: 'Quanten-Prozessor', iconName: 'atom' },
    rewardCash: 42000,
    rewardXp: 8000,
    minLevel: 9
  }
];

export function resolveGeologistQuest(quest, player, isMars = false) {
  if (!quest) return quest;
  const count = (!isMars && player?.geologistQuestCounts)
    ? (Number(player.geologistQuestCounts[quest.id]) || 0)
    : 0;
  const variants = (!isMars && Array.isArray(quest.variants) && quest.variants.length > 0)
    ? quest.variants
    : null;
  const variant = variants ? variants[count % variants.length] : null;
  const baseReqs = variant?.reqs || quest.reqs;
  const isBulk = !isMars && count >= 1;
  const reqs = isBulk
    ? Object.fromEntries(
        Object.entries(baseReqs).map(([ore, qty]) => [ore, Math.max(qty + 1, Math.round(qty * 1.5))])
      )
    : baseReqs;
  return {
    ...quest,
    title: variant?.title || quest.title,
    reqs,
    rewardCash: isBulk ? Math.round((quest.rewardCash || 0) * 1.5) : quest.rewardCash,
    rewardXp: isBulk ? Math.round((quest.rewardXp || 0) * 1.5) : quest.rewardXp,
    rewardCompCount: isBulk ? 2 : 1,
    completionCount: count
  };
}

export const MARS_GEOLOGIST_QUESTS = [
  { id: 'mars_sample_basalt', title: 'Basalt-Isotopenanalyse', depthHint: 'Mars-Regolith (5-60m)', reqs: { basalt: 4, tile_mars_water_sample: 1 }, rewardComp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', iconName: 'shield' }, rewardCash: 250000, rewardXp: 6500, minLevel: 10 },
  { id: 'mars_sample_andesit', title: 'Andesit-Kristallvermessung', depthHint: 'Andesit-Schild (60-200m)', reqs: { andesit: 5, tile_mars_water_sample: 1 }, rewardComp: { key: 'mars_andesit_plate', name: 'Silikat-Hochleistungskeramik', iconName: 'layers' }, rewardCash: 550000, rewardXp: 11000, minLevel: 11 },
  { id: 'mars_sample_olivin', title: 'Olivin-Optik-Kartierung', depthHint: 'Olivin-Mantel (200-550m)', reqs: { olivin: 4, andesit: 3 }, rewardComp: { key: 'mars_olivin_lens', name: 'Kristalline Laser-Fokusoptik', iconName: 'aperture' }, rewardCash: 1050000, rewardXp: 18000, minLevel: 12 },
  { id: 'mars_sample_carbon', title: 'Karbonat-Fusionsprobe', depthHint: 'Karbonat-Kruste (550-900m)', reqs: { karbonat: 4, olivin: 2, tile_mars_water_sample: 2 }, rewardComp: { key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', iconName: 'atom' }, rewardCash: 1650000, rewardXp: 28000, minLevel: 13 },
  { id: 'mars_sample_singularity', title: 'Ares-Singularitätsprobe', depthHint: 'Marskern (900m+)', reqs: { ares_core: 3, karbonat: 5, olivin: 4, tile_mars_water_sample: 2 }, rewardComp: { key: 'mars_plasma_core', name: 'Ares-Singularitätskern', iconName: 'zap' }, rewardCash: 2500000, rewardXp: 45000, minLevel: 14 }
];

export const MARS_DEPOT_TIERS = [
  { tier: 1, capacity: 250, costCash: 0, costComp: {}, label: 'Mars-Druckdepot I' },
  { tier: 2, capacity: 600, costCash: 450000, costComp: {}, label: 'Hermetisches Mars-Depot II' },
  { tier: 3, capacity: 1200, costCash: 1100000, costComp: { mars_basalt_fiber: 2 }, label: 'Druckstabiles Depot III' },
  { tier: 4, capacity: 2200, costCash: 2500000, costComp: { mars_andesit_plate: 2 }, label: 'Kryo-Lagerdepot IV' },
  { tier: 5, capacity: 4000, costCash: 5500000, costComp: { mars_olivin_lens: 2 }, label: 'Optisches Archiv V' }
];

// Fabrik-Maschinen Ausbaustufen (Schaltet Fertigung mit tieferen Erzen frei & beschleunigt die Herstellungszeit deutlich um bis zu -75%)
export const REFINERY_FURNACE_TIERS = [
  { tier: 1, name: 'Standard-Hochofen', costCash: 0, speedBonus: 0, desc: 'Solider Schmelzofen für Roherze (Standard-Schmelzzeit: 100%).' },
  { tier: 2, name: 'Heißwind-Gebläse Mk.II', costCash: 1200, speedBonus: 25, desc: '-25% Schmelzzeit für alle Erze im Hochofen.' },
  { tier: 3, name: 'Induktions-Schmelzer Mk.III', costCash: 4200, speedBonus: 45, desc: '-45% Schmelzzeit für alle Erze im Hochofen.' },
  { tier: 4, name: 'Lichtbogen-Ofen Mk.IV', costCash: 12500, speedBonus: 60, desc: '-60% Schmelzzeit für alle Erze im Hochofen.' },
  { tier: 5, name: 'Plasma-Tiegel V', costCash: 36000, speedBonus: 75, desc: '-75% Schmelzzeit für alle Erze im Hochofen.' }
];

export const REFINERY_MACHINE_TIERS = [
  { tier: 1, name: 'Standard-Maschine', costCash: 0, speedBonus: 0, desc: 'Einfache Bauteile aus Eisen, Kupfer und Zinn (Standard-Fertigungszeit: 100%).' },
  { tier: 2, name: 'Präzisions-Werkbank Mk.II', costCash: 1500, speedBonus: 25, desc: '-25% Fertigungszeit. Schaltet Elektronik-Platinen & Silber-Spulen frei.' },
  { tier: 3, name: 'Kristall-Schleifer Mk.III', costCash: 5000, speedBonus: 45, desc: '-45% Fertigungszeit. Schaltet Saphir-Panzerglas & Kristall-Linsen frei.' },
  { tier: 4, name: 'Tiefsee-Schmiede Mk.IV', costCash: 15000, speedBonus: 60, desc: '-60% Fertigungszeit. Schaltet Titan-Panzerungen & Titan-Bolzen frei.' },
  { tier: 5, name: 'Quanten-Assembler V', costCash: 45000, speedBonus: 75, desc: '-75% Fertigungszeit. Schaltet Obsidian-Superleiter & Quanten-Kerne frei.' }
];

// Fabrik-Produktions-Slots (Bis zu 2 zusätzliche parallele Produktions-Slots für Schmelzofen & Industriemaschine)
export const REFINERY_SLOT_UPGRADES = {
  smelt: [
    { slot: 2, cost: 4500, name: 'Schmelztiegel II', desc: 'Schaltet einen 2. Schmelzofen frei für paralleles Schmelzen von 2 Erzen.' },
    { slot: 3, cost: 18000, name: 'Schmelztiegel III', desc: 'Schaltet einen 3. Schmelzofen frei für simultanes Schmelzen von 3 Erzen.' }
  ],
  craft: [
    { slot: 2, cost: 7500, name: 'Montage-Straße II', desc: 'Schaltet eine 2. Fertigungslinie frei für parallele Bauteil-Produktion von 2 Produkten.' },
    { slot: 3, cost: 28000, name: 'Montage-Straße III', desc: 'Schaltet eine 3. Fertigungslinie frei für gleichzeitiges Herstellen von 3 Produkten.' }
  ]
};

// Fabrik-Produkte (Industrielle Werkstoffe mit hohem Börsenwert & Montagebauteile)
// Jedes Handelsgut benötigt zusätzlich 2x Kohle als Prozesshitze/Brennstoff
export const FACTORY_PRODUCTS = {
  // ── 1. Industrielle Handelsgüter (Börsen-Verkauf mit ca. +28% Marge über Barrenwert) ──
  steel_beam: {
    id: 'steel_beam',
    name: 'Stahlträger',
    desc: 'Schwerer Baustahl für Schachtgerüste und Industrie. Aus 2x Eisen-Barren + 2x Kohle-Briketts geschmiedet.',
    iconName: 'circle-pile',
    recipe: { bar_iron: 2, bar_coal: 2 },
    fuelCoal: 2,
    minTier: 1,
    durationSec: 10.0,
    value: 840
  },
  bronze_ingot: {
    id: 'bronze_ingot',
    name: 'Bronze-Barren',
    desc: 'Korrosionsfreie Legierung für Schiffbau und Maschinenbau. Gegossen aus 2x Kupfer-Barren + 1x Zinn-Barren.',
    iconName: 'layers',
    recipe: { bar_copper: 2, bar_tin: 1 },
    fuelCoal: 2,
    minTier: 1,
    durationSec: 12.0,
    value: 860
  },
  circuit_board: {
    id: 'circuit_board',
    name: 'Elektronik-Platine',
    desc: 'Hochintegrierte Leiterplatte mit Zinn-Lötbahnen und Gold-Kontakten.',
    iconName: 'cpu',
    recipe: { bar_copper: 2, bar_tin: 1, bar_gold: 1 },
    fuelCoal: 2,
    minTier: 2,
    durationSec: 16.0,
    value: 2450
  },
  sapphire_glass: {
    id: 'sapphire_glass',
    name: 'Saphir-Panzerglas',
    desc: 'Kratzfestes und hochdruckstabiles Panzerglas aus Saphirkristallen und Feinsilber.',
    iconName: 'shield',
    recipe: { bar_sapphire: 2, bar_silver: 1 },
    fuelCoal: 2,
    minTier: 3,
    durationSec: 22.0,
    value: 9700
  },
  polished_gem: {
    id: 'polished_gem',
    name: 'Schmuck-Diamant',
    desc: 'Präzisionsgeschliffener Dreifach-Edelstein aus Smaragd, Rubin und Diamant.',
    iconName: 'gem',
    recipe: { bar_emerald: 1, bar_ruby: 1, bar_diamond: 1 },
    fuelCoal: 2,
    minTier: 3,
    durationSec: 24.0,
    value: 21300
  },
  titan_plate: {
    id: 'titan_plate',
    name: 'Titan-Panzerung',
    desc: 'Hitzebeständige Panzerplatte mit Diamant-Partikelbeschichtung für Tiefsee- und Hochdruckrümpfe.',
    iconName: 'shield-check',
    recipe: { bar_titanium: 2, bar_diamond: 1 },
    fuelCoal: 2,
    minTier: 4,
    durationSec: 30.0,
    value: 47500
  },
  obsidian_matrix: {
    id: 'obsidian_matrix',
    name: 'Obsidian-Superleiter',
    desc: 'Hochdichte vulkanische Kristallmatrix mit Platin-Leiterbahnen für extremste Energiedichten.',
    iconName: 'disc',
    recipe: { bar_obsidian_gem: 1, bar_platinum: 2 },
    fuelCoal: 2,
    minTier: 5,
    durationSec: 38.0,
    value: 114000
  },
  fusion_rod: {
    id: 'fusion_rod',
    name: 'Quanten-Brennstab',
    desc: 'Hochenergetischer Nuklear-Brennstab aus radioaktivem Uran und stabilisierter Dunkelmaterie.',
    iconName: 'zap',
    recipe: { bar_uranium: 2, bar_dark_matter: 1 },
    fuelCoal: 2,
    minTier: 5,
    durationSec: 45.0,
    value: 180000
  },

  // ── 2. Montage-Bauteile (für Hangar-Fahrzeug-Upgrades) ──
  iron_tube: {
    id: 'iron_tube',
    name: 'Stahl-Rohr',
    desc: 'Nahtlos gezogenes Hochdruckrohr für Tier-2-Module. Aus 2x Eisen-Barren + 1x Kupfer-Barren gefertigt.',
    iconName: 'pipe',
    recipe: { bar_iron: 2, bar_copper: 1 },
    fuelCoal: 0,
    minTier: 1,
    durationSec: 10.0,
    value: 0,
    isComponent: true,
    compKey: 'iron_tube'
  },
  bronze_gear: {
    id: 'bronze_gear',
    name: 'Bronze-Getriebe',
    desc: 'Präzisionszahnrad für Tier-3-Mechanik. Gefertigt aus 2x Zinn-Barren + 1x Eisen-Barren.',
    iconName: 'settings',
    recipe: { bar_tin: 2, bar_iron: 1 },
    fuelCoal: 0,
    minTier: 1,
    durationSec: 12.0,
    value: 0,
    isComponent: true,
    compKey: 'bronze_gear'
  },
  silver_coil: {
    id: 'silver_coil',
    name: 'Silber-Spule',
    desc: 'Induktionsspule für Tier-4-5-Elektronik. Feines Silber mit isolierendem Feingold gewickelt.',
    iconName: 'rotate-ccw',
    recipe: { bar_silver: 2, bar_gold: 1 },
    fuelCoal: 0,
    minTier: 2,
    durationSec: 16.0,
    value: 0,
    isComponent: true,
    compKey: 'silver_coil'
  },
  crystal_lens: {
    id: 'crystal_lens',
    name: 'Kristall-Linse',
    desc: 'Prismatische Zweifarben-Linse für Tier-6-7-Sensorik. Aus 1x Saphir + 1x Smaragd geschliffen.',
    iconName: 'aperture',
    recipe: { bar_sapphire: 1, bar_emerald: 1 },
    fuelCoal: 0,
    minTier: 3,
    durationSec: 24.0,
    value: 0,
    isComponent: true,
    compKey: 'crystal_lens'
  },
  titan_bolt: {
    id: 'titan_bolt',
    name: 'Titan-Bolzen',
    desc: 'Extrem zugfester Gewindebolzen für Tier-8-9-Chassis. Aus 2x Titan-Barren + 1x Platin-Barren legiert.',
    iconName: 'bolt',
    recipe: { bar_titanium: 2, bar_platinum: 1 },
    fuelCoal: 0,
    minTier: 4,
    durationSec: 30.0,
    value: 0,
    isComponent: true,
    compKey: 'titan_bolt'
  },
  quantum_core: {
    id: 'quantum_core',
    name: 'Quanten-Kern',
    desc: 'Subatomarer Gravitationskern für Tier-10-Technologie. Aus 1x Uran-Brennstab + 1x Obsidian-Kristall synthetisiert.',
    iconName: 'orbit',
    recipe: { bar_uranium: 1, bar_obsidian_gem: 1 },
    fuelCoal: 0,
    minTier: 5,
    durationSec: 40.0,
    value: 0,
    isComponent: true,
    compKey: 'quantum_core'
  }
};

// =========================================================
// MARS-VEREDELUNGSWERK: 1. ROHSTOFF-RAFFINATION (ERZE -> BARREN)
// =========================================================
export const MARS_REFINED_ORES = {
  bar_mars_basalt: {
    id: 'bar_mars_basalt',
    name: 'Veredelter Basaltblock',
    desc: 'Im Lichtbogenofen gehärteter Basalt-Strukturblock. Unerlässlich für hitzebeständige Faser- und Trägermaterialien.',
    iconName: 'box',
    color: '#94a3b8',
    recipe: { basalt: 2 },
    durationSec: 10.0,
    value: 17500,
    productKey: 'bar_mars_basalt'
  },
  bar_mars_andesit: {
    id: 'bar_mars_andesit',
    name: 'Andesit-Kristallbarren',
    desc: 'Hochverdichteter Schmelzbarren aus vulkanischem Andesit. Basis für druckfeste Keramiken und Hitzeschilde.',
    iconName: 'layers',
    color: '#38bdf8',
    recipe: { andesit: 2 },
    durationSec: 15.0,
    value: 36500,
    productKey: 'bar_mars_andesit'
  },
  bar_mars_olivin: {
    id: 'bar_mars_olivin',
    name: 'Geschliffenes Olivin-Prisma',
    desc: 'Präzise geschliffener Kristallkern aus magnesiumreichem Olivin für Laseroptiken und Resonanzsensoren.',
    iconName: 'aperture',
    color: '#84cc16',
    recipe: { olivin: 2 },
    durationSec: 22.0,
    value: 72500,
    productKey: 'bar_mars_olivin'
  },
  bar_mars_karbonat: {
    id: 'bar_mars_karbonat',
    name: 'Reines Karbonat-Substrat',
    desc: 'Synthetisch gereinigtes Fusions-Karbonat. Speichert gewaltige Energiemengen für Fusions- und Singularitätsmodule.',
    iconName: 'atom',
    color: '#f59e0b',
    recipe: { karbonat: 2 },
    durationSec: 30.0,
    value: 145000,
    productKey: 'bar_mars_karbonat'
  }
};

// =========================================================
// MARS-VEREDELUNGSWERK: 2. BAUTEIL-SYNTHESE (BARREN -> BAUTEILE)
// =========================================================
export const MARS_FACTORY_PRODUCTS = {
  mars_basalt_fiber: {
    id: 'mars_basalt_fiber',
    name: 'Basaltfaser-Gewebe',
    desc: 'Hitze- und druckbeständiges Fasergewebe aus 2x veredeltem Basalt. Benötigt für Stufe-11-Upgrades im Exo-Hangar.',
    iconName: 'shield',
    color: '#94a3b8',
    recipe: { bar_mars_basalt: 2 },
    durationSec: 14.0,
    value: 55000,
    compKey: 'mars_basalt_fiber'
  },
  mars_andesit_plate: {
    id: 'mars_andesit_plate',
    name: 'Silikat-Hochleistungskeramik',
    desc: 'Hochverdichtete Strukturkeramik aus Andesit- und Basaltbarren. Benötigt für Stufe-12-Upgrades im Exo-Hangar.',
    iconName: 'layers',
    color: '#38bdf8',
    recipe: { bar_mars_andesit: 2, bar_mars_basalt: 1 },
    durationSec: 18.0,
    value: 140000,
    compKey: 'mars_andesit_plate'
  },
  mars_olivin_lens: {
    id: 'mars_olivin_lens',
    name: 'Kristalline Laser-Fokusoptik',
    desc: 'Präzisionsgeschliffene Optik aus Olivin-Prismen und Andesit. Benötigt für Stufe-13-Upgrades im Exo-Hangar.',
    iconName: 'aperture',
    color: '#84cc16',
    recipe: { bar_mars_olivin: 2, bar_mars_andesit: 1 },
    durationSec: 24.0,
    value: 280000,
    compKey: 'mars_olivin_lens'
  },
  mars_carbon_core: {
    id: 'mars_carbon_core',
    name: 'Synthetische Fusionszelle',
    desc: 'Hochenergetische Fusionsbatterie aus Karbonat-Substraten und Olivin. Benötigt für Stufe-14-Upgrades im Exo-Hangar.',
    iconName: 'atom',
    color: '#f59e0b',
    recipe: { bar_mars_karbonat: 2, bar_mars_olivin: 1 },
    durationSec: 32.0,
    value: 515000,
    compKey: 'mars_carbon_core'
  },
  mars_plasma_core: {
    id: 'mars_plasma_core',
    name: 'Ares-Singularitätskern',
    desc: 'Hochenergetische Raumzeit-Singularität im Quantenfeld. Benötigt für Stufe-15-Omega-Upgrades im Exo-Hangar.',
    iconName: 'zap',
    color: '#c084fc',
    recipe: { bar_mars_karbonat: 2, bar_mars_olivin: 2, bar_mars_andesit: 1 },
    durationSec: 42.0,
    value: 730000,
    compKey: 'mars_plasma_core'
  }
};

// =========================================================
// MARS-VEREDELUNGSWERK: MASCHINEN-AUSBAUSTUFEN (TEMPO-BOOST)
// =========================================================
export const MARS_FACTORY_MACHINE_TIERS = [
  { tier: 1, name: 'Ares-Lichtbogenofen Mk.I', costCash: 0, speedBonus: 0, desc: 'Standard-Veredelung auf dem Mars (100% Dauer).' },
  { tier: 2, name: 'Hochvakuum-Schmelzer Mk.II', costCash: 250000, speedBonus: 25, desc: '-25% Herstellungszeit für alle Mars-Barren und Synthese-Bauteile.' },
  { tier: 3, name: 'Subpolarer Induktions-Ofen Mk.III', costCash: 650000, speedBonus: 45, desc: '-45% Herstellungszeit für alle Mars-Barren und Synthese-Bauteile.' },
  { tier: 4, name: 'Singularitäts-Konverter Mk.IV', costCash: 1500000, speedBonus: 60, desc: '-60% Herstellungszeit für alle Mars-Barren und Synthese-Bauteile.' },
  { tier: 5, name: 'Olympus-Mega-Assembler V', costCash: 3500000, speedBonus: 75, desc: '-75% Herstellungszeit für alle Mars-Barren und Synthese-Bauteile.' }
];

export function getMarsFactorySpeedMultiplier(machineTier = 1) {
  const tier = Math.max(1, Math.min(5, Number(machineTier) || 1));
  const mults = { 1: 1.0, 2: 0.75, 3: 0.55, 4: 0.40, 5: 0.25 };
  return mults[tier] || 1.0;
}

// =========================================================
// ARES-FORSCHUNGSLABOR: BAUPLAN-KOSTEN (STUFEN 11-15 IN CASH)
// =========================================================
export const MARS_BLUEPRINT_RESEARCH_COSTS = {
  11: 420000,
  12: 770000,
  13: 1400000,
  14: 2500000,
  15: 4500000
};
