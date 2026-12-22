/**
 * geologistConfig.ts
 * Spezial-Bauteile, Geologen-Forschungsaufträge (Erde & Mars) und Varianten-Auflösung.
 */
import type { OreCountMap } from '../types/game.js';
import { ORE_DATA } from './oreConfig.js';

export const MARS_GEOLOGIST_REWARD_MULTIPLIER = 1.5;

export function getMarsGeologistReward(reqs: OreCountMap): number {
  let rawValue = 0;
  for (const [ore, count] of Object.entries(reqs)) {
    if (ore === 'tile_mars_water_sample') continue;
    const oreValue = (ORE_DATA as Record<string, { value?: number }>)[ore]?.value ?? 0;
    rawValue += count * oreValue;
  }
  return Math.round(rawValue * MARS_GEOLOGIST_REWARD_MULTIPLIER);
}

export interface ComponentMeta {
  name: string;
  icon: string;
  color: string;
}

export interface GeologistQuestVariant {
  title: string;
  reqs: OreCountMap;
}

export interface GeologistQuest {
  id: string;
  title: string;
  depthHint: string;
  reqs: OreCountMap;
  variants?: GeologistQuestVariant[];
  rewardComp: { key: string; name: string; iconName: string };
  rewardCash: number;
  rewardXp: number;
  minLevel: number;
}

export interface ResolvedGeologistQuest extends GeologistQuest {
  rewardCompCount: number;
  completionCount: number;
}

export const COMPONENT_DATA: Record<string, ComponentMeta> = {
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

export const GEOLOGIST_QUESTS: GeologistQuest[] = [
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

export function resolveGeologistQuest(
  quest: GeologistQuest,
  player?: { geologistQuestCounts?: Record<string, number> } | null,
  isMars = false
): ResolvedGeologistQuest {
  const count = (!isMars && player?.geologistQuestCounts)
    ? (Number(player.geologistQuestCounts[quest.id]) || 0)
    : 0;
  const variants = (!isMars && Array.isArray(quest.variants) && quest.variants.length > 0)
    ? quest.variants
    : null;
  const variant = variants ? variants[count % variants.length] : null;
  const baseReqs = variant?.reqs || quest.reqs;
  const isBulk = !isMars && count >= 1;
  const reqs: OreCountMap = isBulk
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

export const MARS_GEOLOGIST_QUESTS: GeologistQuest[] = [
  { id: 'mars_sample_basalt', title: 'Basalt-Isotopenanalyse', depthHint: 'Mars-Regolith (5-60m)', reqs: { basalt: 4, tile_mars_water_sample: 1 }, rewardComp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', iconName: 'shield' }, rewardCash: 36000, rewardXp: 6500, minLevel: 10 },
  { id: 'mars_sample_andesit', title: 'Andesit-Kristallvermessung', depthHint: 'Andesit-Schild (60-200m)', reqs: { andesit: 5, tile_mars_water_sample: 1 }, rewardComp: { key: 'mars_andesit_plate', name: 'Silikat-Hochleistungskeramik', iconName: 'layers' }, rewardCash: 93750, rewardXp: 11000, minLevel: 11 },
  { id: 'mars_sample_olivin', title: 'Olivin-Optik-Kartierung', depthHint: 'Olivin-Mantel (200-550m)', reqs: { olivin: 4, andesit: 3 }, rewardComp: { key: 'mars_olivin_lens', name: 'Kristalline Laser-Fokusoptik', iconName: 'aperture' }, rewardCash: 206250, rewardXp: 18000, minLevel: 12 },
  { id: 'mars_sample_carbon', title: 'Karbonat-Fusionsprobe', depthHint: 'Karbonat-Kruste (550-900m)', reqs: { karbonat: 4, olivin: 2, tile_mars_water_sample: 2 }, rewardComp: { key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', iconName: 'atom' }, rewardCash: 375000, rewardXp: 28000, minLevel: 13 },
  { id: 'mars_sample_singularity', title: 'Ares-Singularitätsprobe', depthHint: 'Marskern (900m+)', reqs: { ares_core: 3, karbonat: 5, olivin: 4, tile_mars_water_sample: 2 }, rewardComp: { key: 'mars_plasma_core', name: 'Ares-Singularitätskern', iconName: 'zap' }, rewardCash: 997500, rewardXp: 45000, minLevel: 14 }
];
