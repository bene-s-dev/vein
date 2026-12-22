/**
 * refineryConfig.ts
 * Raffinerie-, Hochofen-, Industrie-Fertigungs- und Mars-Veredelungs-Konfiguration.
 */
import { ORE_DATA } from '../core/GridSystem.js';
import type { OreCountMap } from '../types/game.js';

export interface RefinerySpeedTier {
  tier: number;
  name: string;
  costCash: number;
  speedBonus: number;
  desc: string;
}

export interface RefinerySlotUpgrade {
  slot: number;
  cost: number;
  costCash?: number;
  costComp?: Record<string, number>;
  name: string;
  desc: string;
}

export interface FactoryProduct {
  id: string;
  name: string;
  desc: string;
  iconName: string;
  recipe: OreCountMap;
  fuelCoal: number;
  minTier: number;
  durationSec: number;
  value: number;
  isComponent?: boolean;
  compKey?: string;
}

export interface MarsRefinedOre {
  id: string;
  name: string;
  desc: string;
  iconName: string;
  color: string;
  recipe: OreCountMap;
  durationSec: number;
  value: number;
  productKey: string;
}

export interface MarsFactoryProduct {
  id: string;
  name: string;
  desc: string;
  iconName: string;
  color: string;
  recipe: OreCountMap;
  durationSec: number;
  value: number;
  compKey: string;
}

export const REFINERY_DURATIONS_SEC: Record<string, number> = {
  coal: 8.0,
  copper: 10.0,
  iron: 10.0,
  tin: 11.0,
  silver: 14.0,
  gold: 16.0,
  emerald: 18.0,
  sapphire: 20.0,
  ruby: 22.0,
  diamond: 25.0,
  titanium: 28.0,
  platinum: 30.0,
  uranium: 34.0,
  obsidian_gem: 38.0,
  dark_matter: 42.0
};

export function getFactorySpeedMultiplier(machineTier: number | undefined = 1): number {
  const tier = Math.max(1, Math.min(5, Number(machineTier) || 1));
  const mults: Record<number, number> = { 1: 1.0, 2: 0.75, 3: 0.55, 4: 0.40, 5: 0.25 };
  return mults[tier] || 1.0;
}

export function getRefinerySmeltDurationMs(oreKey: string, furnaceTier = 1): number {
  const sec = REFINERY_DURATIONS_SEC[oreKey];
  const oreRecord = (ORE_DATA as Record<string, { value?: number }>)[oreKey];
  const baseSec = sec || Math.max(1, Math.round((oreRecord?.value || 25) * 0.05));
  const mult = getFactorySpeedMultiplier(furnaceTier);
  return Math.max(300, Math.round(baseSec * mult * 1000));
}

export function getFactoryProductDurationMs(prodId: string, machineTier = 1): number {
  const baseSec = FACTORY_PRODUCTS[prodId]?.durationSec || 15;
  const mult = getFactorySpeedMultiplier(machineTier);
  return Math.max(500, Math.round(baseSec * mult * 1000));
}

export const REFINED_ORE_VALUES: Record<string, number> = {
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

export function getRefinedOreNetValue(oreKey: string): number {
  const cleanKey = typeof oreKey === 'string' && oreKey.startsWith('bar_') ? oreKey.replace('bar_', '') : oreKey;
  if (REFINED_ORE_VALUES[cleanKey]) {
    return REFINED_ORE_VALUES[cleanKey];
  }
  const oreRecord = (ORE_DATA as Record<string, { value?: number }>)[cleanKey];
  const val = oreRecord?.value || 10;
  return Math.round(val * 1.85);
}

export const REFINERY_FURNACE_TIERS: RefinerySpeedTier[] = [
  { tier: 1, name: 'Standard-Hochofen', costCash: 0, speedBonus: 0, desc: 'Solider Schmelzofen für Roherze (Standard-Schmelzzeit: 100%).' },
  { tier: 2, name: 'Heißwind-Gebläse Mk.II', costCash: 1200, speedBonus: 25, desc: '-25% Schmelzzeit für alle Erze im Hochofen.' },
  { tier: 3, name: 'Induktions-Schmelzer Mk.III', costCash: 4200, speedBonus: 45, desc: '-45% Schmelzzeit für alle Erze im Hochofen.' },
  { tier: 4, name: 'Lichtbogen-Ofen Mk.IV', costCash: 12500, speedBonus: 60, desc: '-60% Schmelzzeit für alle Erze im Hochofen.' },
  { tier: 5, name: 'Plasma-Tiegel V', costCash: 36000, speedBonus: 75, desc: '-75% Schmelzzeit für alle Erze im Hochofen.' }
];

export const REFINERY_MACHINE_TIERS: RefinerySpeedTier[] = [
  { tier: 1, name: 'Standard-Maschine', costCash: 0, speedBonus: 0, desc: 'Einfache Bauteile aus Eisen, Kupfer und Zinn (Standard-Fertigungszeit: 100%).' },
  { tier: 2, name: 'Präzisions-Werkbank Mk.II', costCash: 1500, speedBonus: 25, desc: '-25% Fertigungszeit. Schaltet Elektronik-Platinen & Silber-Spulen frei.' },
  { tier: 3, name: 'Kristall-Schleifer Mk.III', costCash: 5000, speedBonus: 45, desc: '-45% Fertigungszeit. Schaltet Saphir-Panzerglas & Kristall-Linsen frei.' },
  { tier: 4, name: 'Tiefsee-Schmiede Mk.IV', costCash: 15000, speedBonus: 60, desc: '-60% Fertigungszeit. Schaltet Titan-Panzerungen & Titan-Bolzen frei.' },
  { tier: 5, name: 'Quanten-Assembler V', costCash: 45000, speedBonus: 75, desc: '-75% Fertigungszeit. Schaltet Obsidian-Superleiter & Quanten-Kerne frei.' }
];

export const REFINERY_SLOT_UPGRADES: { smelt: RefinerySlotUpgrade[]; craft: RefinerySlotUpgrade[] } = {
  smelt: [
    { slot: 2, cost: 4500, name: 'Schmelztiegel II', desc: 'Schaltet einen 2. Schmelzofen frei für paralleles Schmelzen von 2 Erzen.' },
    { slot: 3, cost: 18000, name: 'Schmelztiegel III', desc: 'Schaltet einen 3. Schmelzofen frei für simultanes Schmelzen von 3 Erzen.' }
  ],
  craft: [
    { slot: 2, cost: 7500, name: 'Montage-Straße II', desc: 'Schaltet eine 2. Fertigungslinie frei für parallele Bauteil-Produktion von 2 Produkten.' },
    { slot: 3, cost: 28000, name: 'Montage-Straße III', desc: 'Schaltet eine 3. Fertigungslinie frei für gleichzeitiges Herstellen von 3 Produkten.' }
  ]
};

export const FACTORY_PRODUCTS: Record<string, FactoryProduct> = {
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

export const MARS_REFINED_ORES: Record<string, MarsRefinedOre> = {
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
  },
  bar_mars_ares: {
    id: 'bar_mars_ares',
    name: 'Ares-Kernbarren',
    desc: 'Verdichteter Kernkristall aus den tiefsten Mars-Schichten. Grundbaustein für den Ares-Singularitätskern der Stufe-15-Omega-Technologie.',
    iconName: 'orbit',
    color: '#c084fc',
    recipe: { ares_core: 2 },
    durationSec: 48.0,
    value: 300000,
    productKey: 'bar_mars_ares'
  }
};

export const MARS_FACTORY_PRODUCTS: Record<string, MarsFactoryProduct> = {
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
    desc: 'Hochenergetische Raumzeit-Singularität im Quantenfeld, gespeist aus Ares-Kernbarren. Benötigt für Stufe-15-Omega-Upgrades im Exo-Hangar.',
    iconName: 'zap',
    color: '#c084fc',
    recipe: { bar_mars_ares: 1, bar_mars_karbonat: 2, bar_mars_olivin: 2, bar_mars_andesit: 1 },
    durationSec: 42.0,
    value: 1150000,
    compKey: 'mars_plasma_core'
  }
};

export const MARS_FACTORY_MACHINE_TIERS: RefinerySpeedTier[] = [
  { tier: 1, name: 'Ares-Lichtbogenofen Mk.I', costCash: 0, speedBonus: 0, desc: 'Standard-Veredelung auf dem Mars (100% Dauer).' },
  { tier: 2, name: 'Hochvakuum-Schmelzer Mk.II', costCash: 250000, speedBonus: 25, desc: '-25% Herstellungszeit für alle Mars-Barren und Synthese-Bauteile.' },
  { tier: 3, name: 'Subpolarer Induktions-Ofen Mk.III', costCash: 650000, speedBonus: 45, desc: '-45% Herstellungszeit für alle Mars-Barren und Synthese-Bauteile.' },
  { tier: 4, name: 'Singularitäts-Konverter Mk.IV', costCash: 1500000, speedBonus: 60, desc: '-60% Herstellungszeit für alle Mars-Barren und Synthese-Bauteile.' },
  { tier: 5, name: 'Olympus-Mega-Assembler V', costCash: 3500000, speedBonus: 75, desc: '-75% Herstellungszeit für alle Mars-Barren und Synthese-Bauteile.' }
];

export const MARS_FACTORY_SLOT_UPGRADES: { smelt: RefinerySlotUpgrade[]; craft: RefinerySlotUpgrade[] } = {
  smelt: [
    {
      slot: 2,
      cost: 180000,
      costCash: 180000,
      costComp: { mars_basalt_fiber: 2 },
      name: 'Ares-Lichtbogenofen II',
      desc: 'Schaltet einen 2. Mars-Veredelungsofen frei für paralleles Veredeln von 2 Mars-Erzen.'
    },
    {
      slot: 3,
      cost: 650000,
      costCash: 650000,
      costComp: { mars_andesit_plate: 2 },
      name: 'Ares-Lichtbogenofen III',
      desc: 'Schaltet einen 3. Mars-Veredelungsofen frei für simultanes Veredeln von 3 Mars-Erzen.'
    }
  ],
  craft: [
    {
      slot: 2,
      cost: 280000,
      costCash: 280000,
      costComp: { mars_basalt_fiber: 2 },
      name: 'Ares-Syntheselinie II',
      desc: 'Schaltet eine 2. Mars-Syntheselinie frei für parallele Bauteil-Fertigung.'
    },
    {
      slot: 3,
      cost: 950000,
      costCash: 950000,
      costComp: { mars_olivin_lens: 2 },
      name: 'Ares-Syntheselinie III',
      desc: 'Schaltet eine 3. Mars-Syntheselinie frei für gleichzeitige Synthese von 3 Bauteilen.'
    }
  ]
};

export function getMarsFactorySpeedMultiplier(machineTier: number | undefined = 1): number {
  const tier = Math.max(1, Math.min(5, Number(machineTier) || 1));
  const mults: Record<number, number> = { 1: 1.0, 2: 0.75, 3: 0.55, 4: 0.40, 5: 0.25 };
  return mults[tier] || 1.0;
}

export const MARS_BLUEPRINT_RESEARCH_COSTS: Record<number, number> = {
  11: 420000,
  12: 770000,
  13: 1400000,
  14: 2500000,
  15: 4500000
};
