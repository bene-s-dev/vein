/**
 * buildingsConfig.ts
 * Bohrer-, Depot-, Hangar-, Zusatzgebäude-, Repeater- & Expeditions-Konfiguration.
 */
import type { DrillTier, ComponentRequirement, OreCountMap } from '../types/game.js';

export interface DepotTier {
  tier: number;
  capacity: number;
  costCash: number;
  costComp?: OreCountMap;
  compName?: string;
  label: string;
}

export interface HangarTier {
  tier: number;
  name: string;
  fuelSpeed: number;
  repairSpeed: number;
  costCash: number;
  costComps: ComponentRequirement[] | null;
  desc: string;
}

export interface RepeaterTier {
  tier: number;
  name: string;
  range: number;
  stat: string;
  cost: number;
  level: number;
  comp: { key: string; name: string; count: number } | null;
  desc: string;
}

export interface ExpeditionItem {
  key: string;
  category: 'station' | 'gadget';
  stationType?: 'tube' | 'fuel';
  name: string;
  badge: string;
  desc: string;
  price: number;
  icon: string;
  minDepth?: number;
  maxDepth?: number;
  reqResearch?: { track: string; tier: number; label: string };
}

export interface ExpeditionPlayerLike {
  researchedRepeater?: number;
  researchedTnt?: number;
  researchedEmergency?: number;
  researchedStationFuel?: number;
  researchedStationTube?: number;
  tankTier?: number;
  hullTier?: number;
  gadgets?: Record<string, number>;
}

export const DRILL_TIERS: DrillTier[] = [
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
export const DRILL_DPS: readonly number[] = [38, 52, 72, 98, 135, 185, 255, 355, 495, 700, 1050, 1600, 2500, 3900, 6200];
export const DRILL_DATA = DRILL_TIERS;

export const DEPOT_TIERS: DepotTier[] = [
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

export const MARS_DEPOT_TIERS: DepotTier[] = [
  { tier: 1, capacity: 250, costCash: 0, costComp: {}, label: 'Mars-Druckdepot I' },
  { tier: 2, capacity: 600, costCash: 450000, costComp: {}, label: 'Hermetisches Mars-Depot II' },
  { tier: 3, capacity: 1200, costCash: 1100000, costComp: { mars_basalt_fiber: 2 }, label: 'Druckstabiles Depot III' },
  { tier: 4, capacity: 2200, costCash: 2500000, costComp: { mars_andesit_plate: 2 }, label: 'Kryo-Lagerdepot IV' },
  { tier: 5, capacity: 4000, costCash: 5500000, costComp: { mars_olivin_lens: 2 }, label: 'Optisches Archiv V' }
];

export const TUBE_STATION_CAPACITY_BONUS = 20;
export const TUBE_STATION_MAX_BONUS_STATIONS = 2;
export const MAX_TUBE_CAPACITY_BONUS = TUBE_STATION_CAPACITY_BONUS * TUBE_STATION_MAX_BONUS_STATIONS;
export const STATION_DISMANTLE_REFUND_RATE = 0.5;

export function getTubeStationCapacityBonus(stationCount: number): number {
  const count = Math.max(0, Math.floor(Number(stationCount) || 0));
  return Math.min(count, TUBE_STATION_MAX_BONUS_STATIONS) * TUBE_STATION_CAPACITY_BONUS;
}

/** Dismantling a subsurface station refunds 50% of its purchase price. */
export function getStationDismantleRefund(purchasePrice: number): number {
  const price = Number(purchasePrice);
  if (!Number.isFinite(price) || price <= 0) return 0;
  return Math.round(price * STATION_DISMANTLE_REFUND_RATE);
}

export const HANGAR_TIERS: HangarTier[] = [
  { tier: 1, name: 'Basis-Servicestation', fuelSpeed: 6, repairSpeed: 12, costCash: 0, costComps: null, desc: 'Standard-Tankanlage mit Basisausleger und manueller Schweißtechnik.' },
  { tier: 2, name: 'Druckluft-Schnellbetankung Mk.II', fuelSpeed: 12, repairSpeed: 24, costCash: 1100, costComps: null, desc: 'Hochdruckpumpe für doppelte Durchflussrate und verstärkte Schweißleistung.' },
  { tier: 3, name: 'Turbinen-Servicebrücke Mk.III', fuelSpeed: 20, repairSpeed: 40, costCash: 3200, costComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }], desc: 'Mikroprozessor-gesteuerter Injektor & automatisierter Doppel-Schweißarm.' },
  { tier: 4, name: 'Industrie-Hochdruckdock Mk.IV', fuelSpeed: 35, repairSpeed: 68, costCash: 8000, costComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], desc: 'Industrielle Getriebepumpen und Hochspannungs-Schweißkondensatoren.' },
  { tier: 5, name: 'Plasma-Kompressionstankstelle Mk.V', fuelSpeed: 55, repairSpeed: 110, costCash: 19000, costComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 2, source: 'Fabrik' }], desc: 'Plasmabeschleunigter Kerosinfluss füllt schwere Tanks zügig wieder auf.' },
  { tier: 6, name: 'Nanit-Instandsetzungsdock Mk.VI', fuelSpeed: 85, repairSpeed: 170, costCash: 42000, costComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], desc: 'Autonomer Naniten-Schwarm rekonstruiert Hüllenschäden in Sekundenschnelle.' },
  { tier: 7, name: 'Kryo-Quantenservicestation Mk.VII', fuelSpeed: 130, repairSpeed: 260, costCash: 85000, costComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], desc: 'Kryogenische Kompression und Spektrometer-gesteuerte Molekularreparatur.' },
  { tier: 8, name: 'Subraum-Resonanzdock Mk.VIII', fuelSpeed: 190, repairSpeed: 380, costCash: 175000, costComps: [{ key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }, { key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }], desc: 'Gravitationswellen-Transfer füllt auch riesige Tanks in kürzester Zeit.' },
  { tier: 9, name: 'Singularitäts-Dock Mk.IX', fuelSpeed: 280, repairSpeed: 550, costCash: 340000, costComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 2, source: 'Fabrik' }], desc: 'Hyperraum-Transfertankung und simultane Hüllen-Reparatur.' },
  { tier: 10, name: 'Chrono-Quanten-Zentraldock X', fuelSpeed: 1800, repairSpeed: 2800, costCash: 650000, costComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], desc: 'Ultimative Versorgungsmatrix: Hochenergie-Betankung und augenblickliche Reparatur.' }
];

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
      intervalSec: 13,
      capacity: 24,
      oresDesc: '+ Silber, Gold',
      ores: ['coal', 'copper', 'iron', 'tin', 'silver', 'gold'],
      costCash: 16500,
      costComp: { iron_tube: 6, bronze_gear: 4, microprocessor: 2, capacitor: 2 },
      desc: '2 Drohnen im Dauerflug: Schnellere Schürfzyklen (13s), doppeltes Silo (24 Erze) und Silber & Gold im Suchraster.'
    },
    {
      tier: 3,
      name: 'Quanten-Drohnenmatrix Mk.III',
      drones: 3,
      intervalSec: 11,
      capacity: 40,
      oresDesc: '+ Edelsteine, Titan (alle Basis-Erze inkl. Kohle)',
      ores: ['coal', 'copper', 'iron', 'tin', 'silver', 'gold', 'emerald', 'sapphire', 'ruby', 'diamond', 'titanium'],
      costCash: 85000,
      costComp: { silver_coil: 4, crystal_lens: 3, spectrometer: 2, titan_bolt: 3 },
      desc: '3 Quanten-Drohnen mit Tiefensensoren: Höchstgeschwindigkeit (11s), Großraumsilo (40 Erze) & Fokus auf wertvolle Tiefenerze und Edelsteine.'
    }
  ],
  powerplant: [
    {
      tier: 1,
      name: 'Geothermie-Turbine I',
      cashPerTick: 90,
      fuelMult: 1.0,
      repairMult: 1.0,
      costCash: 6500,
      costComp: { bronze_gear: 2, silver_coil: 2, capacitor: 1 },
      desc: 'Generiert +€90 alle 8s oder verstärkt wahlweise Fabrik oder Drohnen.'
    },
    {
      tier: 2,
      name: 'Magma-Konvektionsgenerator II',
      cashPerTick: 320,
      fuelMult: 1.0,
      repairMult: 1.0,
      costCash: 24000,
      costComp: { silver_coil: 4, crystal_lens: 2, plasma_regulator: 1 },
      desc: 'Erhöhter Stromertrag (+€320 alle 8s) sowie stärkerer Fabrik- oder Drohnen-Boost.'
    },
    {
      tier: 3,
      name: 'Quanten-Fusionskraftwerk III',
      cashPerTick: 1100,
      fuelMult: 1.0,
      repairMult: 1.0,
      costCash: 68000,
      costComp: { titan_bolt: 2, quantum_core: 1, graviton_core: 1, spectrometer: 2 },
      desc: 'Ultimative Fusionsenergie: +€1.100 alle 8s passiv und maximaler Fabrik- oder Drohnen-Boost.'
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

export const REPEATER_TIERS: RepeaterTier[] = [
  { tier: 1, name: 'Standard-Repeater Mk.I', range: 65, stat: '65 m', cost: 0, level: 1, comp: null, desc: 'Standard-Funkverstärker mit 65 m Radius im Schacht.' },
  { tier: 2, name: 'Richtfunk-Verstärker Mk.II', range: 110, stat: '110 m', cost: 1400, level: 1, comp: { key: 'iron_tube', name: 'Stahl-Rohr', count: 1 }, desc: 'Erhöht die Reichweite aller VEIN-Link & ARES-Link Repeater auf 110 m.' },
  { tier: 3, name: 'Subraum-Transceiver Mk.III', range: 175, stat: '175 m', cost: 5200, level: 2, comp: { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1 }, desc: 'Durchdringt tiefe Gesteinsschichten mit 175 m Funkradius pro Repeater.' },
  { tier: 4, name: 'Quanten-Mesh-Relais Mk.IV', range: 260, stat: '260 m', cost: 16500, level: 3, comp: { key: 'crystal_lens', name: 'Kristall-Linse', count: 1 }, desc: 'Maximale Tiefen-Funkabdeckung mit 260 m Radius pro Repeater.' }
];

export function getRepeaterRange(player?: ExpeditionPlayerLike | null): number {
  const tier = Math.max(1, Math.min(REPEATER_TIERS.length, Number(player?.researchedRepeater) || 1));
  return REPEATER_TIERS[tier - 1].range;
}

export const EXPEDITION_ITEMS: ExpeditionItem[] = [
  {
    key: 'tube_s1',
    category: 'station',
    stationType: 'tube',
    name: 'Untertage-Erzförderung',
    badge: 'Förderschacht',
    desc: 'Schickt Erze direkt ins Depot (+20 Depot-Kapazität, max. +40 pro Planet). Maximale Bautiefe steigt durch Labor-Forschung (180 m → 950 m → alle Schichten). Beim Abbau werden 50 % des Kaufpreises erstattet.',
    price: 650,
    icon: 'conveyor-belt',
    minDepth: 5,
    maxDepth: 99999,
    reqResearch: { track: 'station_tube', tier: 1, label: 'Förderschacht Stufe 1' }
  },
  {
    key: 'fuel_s1',
    category: 'station',
    stationType: 'fuel',
    name: 'Untertage-Tankanlage',
    badge: 'Tankanlage',
    desc: 'Auftank-Station direkt im Schacht. Maximale Bautiefe steigt durch Labor-Forschung (180 m → 950 m → alle Schichten). Beim Abbau werden 50 % des Kaufpreises erstattet.',
    price: 650,
    icon: 'fuel',
    minDepth: 5,
    maxDepth: 99999,
    reqResearch: { track: 'station_fuel', tier: 1, label: 'Tankanlage Stufe 1' }
  },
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

export const TNT_ROMAN: readonly string[] = ['', 'I', 'II', 'III', 'IV', 'V'];

export interface XenoLaserTier {
  tier: number;
  rows: number;
  halfWidth: number;
  name: string;
  researchCostCash: number;
  researchComps: Array<{ key: string; name: string; count: number }>;
  researchWater: number;
  mountCostCash: number;
  mountComps: Array<{ key: string; name: string; count: number }>;
  mountWater: number;
}

export const XENO_LASER_TIERS: readonly XenoLaserTier[] = [
  {
    tier: 1,
    rows: 3,
    halfWidth: 1,
    name: '3-Reihen-Laserarray (Basis)',
    researchCostCash: 0,
    researchComps: [],
    researchWater: 0,
    mountCostCash: 0,
    mountComps: [],
    mountWater: 0
  },
  {
    tier: 2,
    rows: 5,
    halfWidth: 2,
    name: '5-Reihen-Breitbandlaser Mk.II',
    researchCostCash: 0,
    researchComps: [],
    researchWater: 0,
    mountCostCash: 18000000,
    mountComps: [
      { key: 'quantum_core', name: 'Quanten-Kern', count: 8 },
      { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 6 },
      { key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 6 }
    ],
    mountWater: 6
  },
  {
    tier: 3,
    rows: 7,
    halfWidth: 3,
    name: '7-Reihen-Hyperfräse Omega',
    researchCostCash: 0,
    researchComps: [],
    researchWater: 0,
    mountCostCash: 55000000,
    mountComps: [
      { key: 'quantum_core', name: 'Quanten-Kern', count: 16 },
      { key: 'graviton_core', name: 'Gravitations-Modulator', count: 12 },
      { key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 14 }
    ],
    mountWater: 12
  }
];

/** Liefert den planetenspezifischen Anzeigenamen für Ausrüstungs-Items (Erde vs. Mars). */
export function getPlanetGadgetDisplayName(
  key: string,
  fallbackName: string,
  isMars: boolean,
  tntTier?: number
): string {
  const safeTier = tntTier ? Math.max(1, Math.min(5, Math.floor(tntTier))) : 0;
  if (isMars) {
    if (key === 'vein_repeater') return 'ARES-Link Repeater';
    if (key === 'dynamite') return safeTier ? `Ares-TNT Mk.${TNT_ROMAN[safeTier]}` : 'Ares-TNT';
    if (key === 'fuel_canister') return 'Mars-Notfalltreibstoff';
    if (key === 'repair_kit') return 'Mars-Hüllenreparatur';
    if (key.startsWith('tube_')) return 'Mars-Fördermodul';
    if (key.startsWith('fuel_')) return 'Mars-Tankmodul';
  } else if (key === 'dynamite' && safeTier) {
    return `${fallbackName} Mk.${TNT_ROMAN[safeTier]}`;
  }
  return fallbackName;
}

export function getTntBlastSizeForTier(tier: number): number {
  const t = Math.max(1, Math.min(5, Math.floor(Number(tier)) || 1));
  return 1 + 2 * t; // Tier 1 -> 3x3, Tier 2 -> 5x5, Tier 3 -> 7x7, Tier 4 -> 9x9, Tier 5 -> 11x11
}

export function getDynamiteTierKey(tier: number): string {
  const t = Math.max(1, Math.min(5, Math.floor(Number(tier)) || 1));
  return `dynamite_${t}`;
}

export function getDynamiteTierCounts(
  gadgets: Record<string, number> | null | undefined,
  fallbackTier = 1
): Record<number, number> {
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  if (!gadgets) return counts;
  let tieredSum = 0;
  for (let t = 1; t <= 5; t++) {
    const val = Math.max(0, Math.floor(Number(gadgets[`dynamite_${t}`]) || 0));
    counts[t] = val;
    tieredSum += val;
  }
  const legacyTotal = Math.max(0, Math.floor(Number(gadgets.dynamite) || 0));
  if (tieredSum === 0 && legacyTotal > 0) {
    const ft = Math.max(1, Math.min(5, Math.floor(Number(fallbackTier)) || 1));
    counts[ft] = legacyTotal;
  }
  return counts;
}

export function syncDynamiteTotal(gadgets: Record<string, number>): number {
  let total = 0;
  for (let t = 1; t <= 5; t++) {
    const k = `dynamite_${t}`;
    const v = Math.max(0, Math.floor(Number(gadgets[k]) || 0));
    gadgets[k] = v;
    total += v;
  }
  gadgets.dynamite = total;
  return total;
}

export function addTieredDynamite(gadgets: Record<string, number>, tier: number, count = 1, legacyFallbackTier = 1): number {
  const counts = getDynamiteTierCounts(gadgets, legacyFallbackTier);
  for (let t = 1; t <= 5; t++) {
    gadgets[`dynamite_${t}`] = counts[t];
  }
  const key = getDynamiteTierKey(tier);
  gadgets[key] = (gadgets[key] || 0) + Math.max(0, Math.floor(count));
  return syncDynamiteTotal(gadgets);
}

export function consumeHighestTierDynamite(gadgets: Record<string, number> | null | undefined, legacyFallbackTier = 1): number | null {
  if (!gadgets) return null;
  const counts = getDynamiteTierCounts(gadgets, legacyFallbackTier);
  for (let t = 1; t <= 5; t++) {
    gadgets[`dynamite_${t}`] = counts[t];
  }
  for (let t = 5; t >= 1; t--) {
    if (counts[t] > 0) {
      gadgets[`dynamite_${t}`] = counts[t] - 1;
      syncDynamiteTotal(gadgets);
      return t;
    }
  }
  syncDynamiteTotal(gadgets);
  return null;
}

export function formatDynamiteStockSummary(gadgets: Record<string, number> | null | undefined, fallbackTier = 1): string {
  const counts = getDynamiteTierCounts(gadgets, fallbackTier);
  const parts: string[] = [];
  for (let t = 1; t <= 5; t++) {
    if (counts[t] > 0) {
      parts.push(`${counts[t]}× Mk.${TNT_ROMAN[t]}`);
    }
  }
  return parts.join(' · ');
}

export function getExpeditionItemPrice(
  player: ExpeditionPlayerLike | null | undefined,
  item: ExpeditionItem | null | undefined,
  isMars = false
): number {
  if (!item) return 0;
  let basePrice = item.price || 0;
  if (player) {
    if (item.key === 'dynamite') {
      const tntTier = Math.max(1, Math.min(5, player.researchedTnt || 1));
      basePrice = Math.round((item.price || 350) * Math.pow(2.1, tntTier - 1));
    } else if (item.key === 'fuel_canister') {
      basePrice = (item.price || 160) + Math.max(0, (player.tankTier || 1) - 1) * 140;
    } else if (item.key === 'repair_kit') {
      basePrice = (item.price || 240) + Math.max(0, (player.hullTier || 1) - 1) * 180;
    }
  }
  if (!isMars) return basePrice;
  if (item.key === 'vein_repeater') return 8500;
  if (item.key.startsWith('tube_')) return 35000;
  if (item.key.startsWith('fuel_')) return 28000;
  return Math.round((basePrice * 12) / 100) * 100;
}

export function isExpeditionItemResearched(player: ExpeditionPlayerLike | null | undefined, item: ExpeditionItem | null | undefined): boolean {
  if (!item || !item.reqResearch) return true;
  if (!player) return false;
  const req = item.reqResearch;
  if (req.track === 'tnt') return (player.researchedTnt || 0) >= req.tier;
  if (req.track === 'emergency_gear') return (player.researchedEmergency || 0) >= req.tier;
  if (req.track === 'station_fuel') return (player.researchedStationFuel || 0) >= req.tier;
  if (req.track === 'station_tube') return (player.researchedStationTube || 0) >= req.tier;
  return true;
}

export function getStationMaxDepth(player: ExpeditionPlayerLike | null | undefined, type: string): number {
  const isTube = (type === 'tube' || type === 'pneumatic');
  const tier = isTube ? (player?.researchedStationTube || 0) : (player?.researchedStationFuel || 0);
  if (tier >= 3) return 99999;
  if (tier >= 2) return 950;
  if (tier >= 1) return 180;
  return 0;
}

export function getAvailableStationCount(
  player: ExpeditionPlayerLike | null | undefined,
  type: string,
  depthMeters?: number | null
): number {
  const g = player?.gadgets || {};
  const isTube = (type === 'tube' || type === 'pneumatic');
  const totalCount = isTube
    ? ((g.tube_s1 || 0) + (g.tube_s2 || 0) + (g.tube_s3 || 0))
    : ((g.fuel_s1 || 0) + (g.fuel_s2 || 0) + (g.fuel_s3 || 0));

  if (depthMeters == null || depthMeters <= 0) {
    return totalCount;
  }

  const maxAllowed = getStationMaxDepth(player, type);
  if (depthMeters <= maxAllowed) return totalCount;

  if (isTube) {
    if (depthMeters <= 950) return (g.tube_s2 || 0) + (g.tube_s3 || 0);
    return (g.tube_s3 || 0);
  } else {
    if (depthMeters <= 950) return (g.fuel_s2 || 0) + (g.fuel_s3 || 0);
    return (g.fuel_s3 || 0);
  }
}

export function getUsableStationKey(
  player: ExpeditionPlayerLike | null | undefined,
  type: string,
  depthMeters: number
): string | null {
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
