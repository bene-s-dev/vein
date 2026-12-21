import { ORE_DATA } from '../core/GridSystem.js';
import { soundFx } from '../core/SoundEffects.js';
import { icon, refreshIcons, oreIcon, itemDisplayIcon } from './IconHelper.js';
import { closeActiveModal } from '../core/BaseSystem.js';
import { renderPdaBar, bindPdaBar, wrapTabletShell, armModalGhostClickGuard } from './MenuShell.js';
import { SPECIAL_TILE_DATA, showGoodsInfoModal } from './OreInfoModal.js';

export interface GeologicalLayer {
  id: string;
  name: string;
  depthRange: string;
  minDepth: number;
  baseHardness: string;
  hardnessMultiplier: string;
  color: string;
  ores: string[];
  report: string;
}

export interface BookProduct {
  id: string;
  name: string;
  category: 'bar' | 'goods' | 'component' | 'research';
  categoryLabel: string;
  value: number;
  usage?: string;
  req: string;
  desc: string;
}

export interface DiscoveryStats {
  allOresCount: number;
  discoveredOresCount: number;
  totalLayersCount: number;
  unlockedLayersCount: number;
  totalProductsCount: number;
  discoveredProductsCount: number;
  totalDiscoverables: number;
  totalDiscovered: number;
  progressPercent: number;
}

export const ORE_DESCRIPTIONS: Record<string, string> = {
  coal: 'Fossiler Kohlenstoff aus den oberen Schichten. Solide Einnahmequelle für den Einstieg und elementarer Brennstoff für Schmelzöfen.',
  copper: 'Weiches, rötliches Leitmetall. Leicht abzubauen und ideal für die ersten Basis-Upgrades und Bronze-Legierungen.',
  iron: 'Essentielles Baumetall aus der Schieferschicht. Hohe Festigkeit und unverzichtbar für Werkstatt-Umbauten und Stahlträger.',
  tin: 'Silbrig glänzendes Metall. Zusammen mit Kupfer der Grundstein zur Schmelze hochwertiger Bronze-Barren.',
  silver: 'Edles Glanzmetall mit exzellenter Leitfähigkeit. Tief im dichten Granitgestein für Präzisionselektronik verborgen.',
  gold: 'Schweres, hochkarätiges Edelmetall. Äußerst wertvoll an der Börse und für High-Tech Leiterplatinen.',
  emerald: 'Leuchtend grüner Beryllkristall. Entsteht unter gewaltigem Druck in der vulkanischen Obsidian-Zone.',
  sapphire: 'Tiefblauer Korund-Kristall mit enormer Härte. Sehr begehrt bei Forschern und Sammlern.',
  ruby: 'Feuerroter Chrom-Kristall mit starker Lichtbrechung. Erzielt absolute Spitzenpreise auf dem Markt.',
  diamond: 'Härtester natürlicher Kohlenstoffkristall. Unverzichtbar für Schmuckdiamanten und schwerste Bohrspitzen.',
  titanium: 'Ultraleichtes und extrem zähes Raumfahrt-Metall. Widersteht dem extremen Druck tiefster Schachtkerne.',
  platinum: 'Sehr dichtes, korrosionsbeständiges Edelmetall mit unvergleichlich hohem Marktwert.',
  uranium: 'Schweres radioaktives Isotop mit energetischem Glimmen. Treibt künftige Fusions-Generatoren an.',
  obsidian_gem: 'Vulkanisches Glas mit kosmischem Kern. Bildet sich erst nahe dem geschmolzenen Planetenkern.',
  dark_matter: 'Rätselhafte Energiepartikel aus den tiefsten Schichten der Erde. Höchster Marktwert im gesamten Minensektor.',
  basalt: 'Vulkanisches Magmagestein der oberen Marskruste mit feinkörnigen Pyroxen- und Plagioklas-Kristallen.',
  andesit: 'Kieselsäurereicheres Tiefengestein mit intermediärem Siliziumgehalt und Feldspat-Einsprenglingen.',
  olivin: 'Markant grünes, magnesium- und eisenreiches Mineral aus tonnenschweren Schichten der Mars-Margin-Unit.',
  karbonat: 'Sedimentäre Evaporit- und Kalziumkarbonat-Ablagerungen früherer Marsseen und hydrothermaler Quellen.'
};

export const GEOLOGICAL_LAYERS: GeologicalLayer[] = [
  {
    id: 'humus',
    name: 'Humus',
    depthRange: '0 – 50 m',
    minDepth: 0,
    baseHardness: '48 HP',
    hardnessMultiplier: '1.0x (Basis)',
    color: '#d97706',
    ores: ['coal', 'copper', 'iron'],
    report: 'Die oberste Erdschicht aus weichem Humus und Lehm. Jeder Einsteigerbohrer dringt hier mühelos vor. Ausgezeichnete Fundstelle für Kohle, frühe Kupferadern und ab 18m Tiefe die ersten Eisenerzvorkommen.'
  },
  {
    id: 'schist',
    name: 'Schiefer',
    depthRange: '50 – 180 m',
    minDepth: 50,
    baseHardness: '160 HP',
    hardnessMultiplier: '3.3x zäher',
    color: '#64748b',
    ores: ['iron', 'tin', 'silver'],
    report: 'Dicht gelagertes Schiefergestein unter spürbarem Gebirgsdruck. Die Bohrkopf-Reibung steigt markant an. Liefert fundamentale Eisen- und Zinnerze (ab 65m) sowie im unteren Bereich erste Silberadern (ab 130m).'
  },
  {
    id: 'granite',
    name: 'Granit',
    depthRange: '180 – 480 m',
    minDepth: 180,
    baseHardness: '320 HP',
    hardnessMultiplier: '6.7x zäher',
    color: '#FA9549',
    ores: ['silver', 'gold', 'emerald'],
    report: 'Massives magmatisches Tiefengestein. Einfache Bohrer blockieren hier regelmäßig. Verlangt aufgerüstete Triebwerke und gehärtete Spitzen. Belohnt Expeditionen mit Silber, reinem Gold (ab 220m) und seltenen Smaragden (ab 340m).'
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    depthRange: '480 – 950 m',
    minDepth: 480,
    baseHardness: '600 HP',
    hardnessMultiplier: '12.5x zäher',
    color: '#a855f7',
    ores: ['sapphire', 'ruby', 'diamond'],
    report: 'Vulkanisches Glas und ultra-dichter Basalt unter titanischen Drücken. Hier entstehen die edelsten kristallinen Schätze der Erde: Tiefblaue Saphire (ab 480m), Rubine (ab 650m) und kostbare Diamanten (ab 850m).'
  },
  {
    id: 'core',
    name: 'Urgestein',
    depthRange: '> 950 m',
    minDepth: 950,
    baseHardness: '1100 – 1800 HP',
    hardnessMultiplier: '23x – 37x zäher',
    color: '#ef4444',
    ores: ['titanium', 'platinum', 'uranium', 'obsidian_gem', 'dark_matter'],
    report: 'Die geologische Kernzone des Planeten. Glühende Hitze, tektonische Strahlung und unbegreifliche Gesteinsdichte. Beherbergt Titan (ab 1050m), Platin (ab 1250m), Uran (ab 1400m), Obsidian-Kerne (ab 1550m) und exotische Dunkelmaterie (ab 1700m).'
  }
];

export const MARS_GEOLOGICAL_LAYERS: GeologicalLayer[] = [
  {
    id: 'mars_basalt',
    name: 'Obere Kruste',
    depthRange: '0 – 60 m',
    minDepth: 0,
    baseHardness: '190 HP',
    hardnessMultiplier: '1.0x (Mars-Basis)',
    color: '#94a3b8',
    ores: ['basalt'],
    report: 'Die poröse obere Kruste des Mars aus verwittertem Vulkangestein und Basalt-Regolith. Bildet das Fundament für erste Schachtbohrungen und liefert elementaren Basalt.'
  },
  {
    id: 'mars_andesit',
    name: 'Mittlere Kruste',
    depthRange: '60 – 200 m',
    minDepth: 60,
    baseHardness: '520 HP',
    hardnessMultiplier: '2.7x zäher',
    color: '#38bdf8',
    ores: ['basalt', 'andesit'],
    report: 'Zäheres intermediäres Tiefengestein mit erhöhtem Siliziumgehalt. Quarzreiche Schollen erfordern verstärkte Bohrspitzen und beherbergen Andesit-Vorkommen.'
  },
  {
    id: 'mars_olivin',
    name: 'Tiefer Mantel',
    depthRange: '200 – 600 m',
    minDepth: 200,
    baseHardness: '1200 HP',
    hardnessMultiplier: '6.3x zäher',
    color: '#84cc16',
    ores: ['andesit', 'olivin'],
    report: 'Massiver Tiefenmantel unter hohem lithostatischem Druck. Hier lagern dichte Schichten der Margin Unit mit wertvollen Vorkommen von grünem Olivin-Kristallgestein.'
  },
  {
    id: 'mars_sediment',
    name: 'Kernzone',
    depthRange: '> 600 m',
    minDepth: 600,
    baseHardness: '2600 – 4500 HP',
    hardnessMultiplier: '13.7x – 23x zäher',
    color: '#fbbf24',
    ores: ['olivin', 'karbonat'],
    report: 'Tiefste geologische Kernzone mit urzeitlichen Evaporitbecken ausgetrockneter Marskrater. Enorm widerstandsfähig und die exklusive Fundstätte für hochpreisiges Karbonat.'
  }
];

export const BOOK_PRODUCTS: BookProduct[] = [
  // ── 1. Schmelz-Barren (Schmelzofen in der Basis) ──
  {
    id: 'bar_coal',
    name: 'Kohle-Brikett',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 65,
    req: '1x Kohle (im Schmelzofen)',
    desc: 'Gepresster, hochreiner Kohlenstoff mit maximaler Brenndauer für Prozesshitze.'
  },
  {
    id: 'bar_copper',
    name: 'Kupfer-Barren',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 110,
    req: '1x Kupfer (im Schmelzofen)',
    desc: 'Feingegossenes Elektrokupfer für Schaltkreise, Spulen und Legierungen.'
  },
  {
    id: 'bar_iron',
    name: 'Eisen-Barren',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 240,
    req: '1x Eisen (im Schmelzofen)',
    desc: 'Veredeltes Schmiedeeisen für Gerüste, Werkstatt-Umbauten und Träger.'
  },
  {
    id: 'bar_tin',
    name: 'Zinn-Barren',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 400,
    req: '1x Zinn (im Schmelzofen)',
    desc: 'Weiches Glanzmetall zur Veredelung robuster Bronze-Legierungen.'
  },
  {
    id: 'bar_silver',
    name: 'Silber-Barren',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 720,
    req: '1x Silber (im Schmelzofen)',
    desc: 'Sterlingsilber für Sensorik und hochleitende Induktionsspulen.'
  },
  {
    id: 'bar_gold',
    name: 'Gold-Barren',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 1250,
    req: '1x Gold (im Schmelzofen)',
    desc: '999er Feingoldbarren. Höchst geschätzt an der Erzbörse und für Kontakte.'
  },
  {
    id: 'bar_emerald',
    name: 'Geschliffener Smaragd',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 2100,
    req: '1x Smaragd (im Schmelzofen)',
    desc: 'Präzise facettierter Edelstein von tiefer grüner Farbe.'
  },
  {
    id: 'bar_sapphire',
    name: 'Geschliffener Saphir',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 3400,
    req: '1x Saphir (im Schmelzofen)',
    desc: 'Hochreiner Saphir-Kristall für optische Scanner und Panzerglas.'
  },
  {
    id: 'bar_ruby',
    name: 'Geschliffener Rubin',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 5500,
    req: '1x Rubin (im Schmelzofen)',
    desc: 'Laser-fokussierter Rubinkristall mit enormer Härte.'
  },
  {
    id: 'bar_diamond',
    name: 'Brillant-Diamant',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 9000,
    req: '1x Diamant (im Schmelzofen)',
    desc: 'Perfekt geschliffener Diamant mit maximaler Brillanz und Härte.'
  },
  {
    id: 'bar_titanium',
    name: 'Titan-Barren',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 14000,
    req: '1x Titan (im Schmelzofen)',
    desc: 'Raumfahrt-zertifizierter Titanblock für schwerste Tiefenrümpfe.'
  },
  {
    id: 'bar_platinum',
    name: 'Platin-Barren',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 21500,
    req: '1x Platin (im Schmelzofen)',
    desc: 'Das edelste aller Metalle. Korrosionsfrei und extrem wertvoll an der Börse.'
  },
  {
    id: 'bar_uranium',
    name: 'Uran-Brennstab',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 31500,
    req: '1x Uran (im Schmelzofen)',
    desc: 'Angereicherter Nuklearbrennstab für Reaktoren und Quanten-Brennstäbe.'
  },
  {
    id: 'bar_obsidian_gem',
    name: 'Obsidian-Kristall',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 46000,
    req: '1x Obsidian-Kern (im Schmelzofen)',
    desc: 'Gehärtetes vulkanisches Tiefenglas von enormer Dichte.'
  },
  {
    id: 'bar_dark_matter',
    name: 'Dunkelmaterie-Matrix',
    category: 'bar',
    categoryLabel: 'Schmelzofen',
    value: 78000,
    req: '1x Dunkle Materie (im Schmelzofen)',
    desc: 'Stabilisierte Nullpunkt-Energie aus der tiefsten Erdschicht.'
  },

  // ── 2. Industrielle Handelsgüter (Fabrik: hoher Börsenverkauf) ──
  {
    id: 'steel_beam',
    name: 'Stahlträger',
    category: 'goods',
    categoryLabel: 'Fabrik · Handelsgut',
    value: 950,
    req: '2x Eisen-Barren + 2x Kohle-Brikett (Fabrik)',
    desc: 'Schwerer Industriestahl für Schachtgerüste und Maschinensockel.'
  },
  {
    id: 'bronze_ingot',
    name: 'Bronze-Barren',
    category: 'goods',
    categoryLabel: 'Fabrik · Handelsgut',
    value: 1050,
    req: '2x Kupfer-Barren + 1x Zinn-Barren (Fabrik)',
    desc: 'Korrosionsfreie Legierung für Antriebszahnräder und Motoren.'
  },
  {
    id: 'circuit_board',
    name: 'Elektronik-Platine',
    category: 'goods',
    categoryLabel: 'Fabrik · Handelsgut',
    value: 2950,
    req: '2x Kupfer-Barren + 1x Zinn-Barren + 1x Gold-Barren (Fabrik)',
    desc: 'Präzisions-Leiterplatte mit Zinn-Lötbahnen und Gold-Kontakten.'
  },
  {
    id: 'sapphire_glass',
    name: 'Saphir-Panzerglas',
    category: 'goods',
    categoryLabel: 'Fabrik · Handelsgut',
    value: 11800,
    req: '2x Geschliffener Saphir + 1x Silber-Barren (Fabrik)',
    desc: 'Kratzfestes und hochdruckstabiles Panzerglas aus Saphirkristallen.'
  },
  {
    id: 'polished_gem',
    name: 'Schmuck-Diamant',
    category: 'goods',
    categoryLabel: 'Fabrik · Handelsgut',
    value: 25500,
    req: '1x Geschliffener Smaragd + 1x Geschliffener Rubin + 1x Brillant-Diamant (Fabrik)',
    desc: 'Präzisionsgeschliffener Dreifach-Edelstein für Luxus und Hochleistungs-Laser.'
  },
  {
    id: 'titan_plate',
    name: 'Titan-Panzerung',
    category: 'goods',
    categoryLabel: 'Fabrik · Handelsgut',
    value: 56000,
    req: '2x Titan-Barren + 1x Brillant-Diamant (Fabrik)',
    desc: 'Verbundpanzerung für den Vorstoß in tiefste Basaltzonen.'
  },
  {
    id: 'obsidian_matrix',
    name: 'Obsidian-Superleiter',
    category: 'goods',
    categoryLabel: 'Fabrik · Handelsgut',
    value: 135000,
    req: '1x Obsidian-Kristall + 2x Platin-Barren (Fabrik)',
    desc: 'Hochdichte vulkanische Kristallmatrix für extremste Energiedichten.'
  },
  {
    id: 'fusion_rod',
    name: 'Quanten-Brennstab',
    category: 'goods',
    categoryLabel: 'Fabrik · Handelsgut',
    value: 215000,
    req: '2x Uran-Brennstab + 1x Dunkelmaterie-Matrix (Fabrik)',
    desc: 'Ultimative Fusions-Energiequelle mit astronomischem Erlös an der Börse.'
  },

  // ── 3. Fabrik-Montagebauteile (Für Fahrzeug- & Bohrer-Upgrades) ──
  {
    id: 'iron_tube',
    name: 'Stahl-Rohr',
    category: 'component',
    categoryLabel: 'Fabrik · Bauteil',
    value: 0,
    usage: 'Tier-2-Fahrzeugmodule (Hangar)',
    req: '2x Eisen-Barren + 1x Kupfer-Barren (Fabrik)',
    desc: 'Nahtlos gezogenes Hochdruckrohr für Tank- und Triebwerksleitungen.'
  },
  {
    id: 'bronze_gear',
    name: 'Bronze-Getriebe',
    category: 'component',
    categoryLabel: 'Fabrik · Bauteil',
    value: 0,
    usage: 'Tier-3-Fahrzeugmodule (Hangar)',
    req: '2x Zinn-Barren + 1x Eisen-Barren (Fabrik)',
    desc: 'Präzisionszahnrad für Schaltung und Antriebsübersetzung.'
  },
  {
    id: 'silver_coil',
    name: 'Silber-Spule',
    category: 'component',
    categoryLabel: 'Fabrik · Bauteil',
    value: 0,
    usage: 'Tier-4-5-Fahrzeugmodule (Hangar)',
    req: '2x Silber-Barren + 1x Gold-Barren (Fabrik)',
    desc: 'Induktionsspule mit hoher Leitfähigkeit für Scanner und Bordcomputer.'
  },
  {
    id: 'crystal_lens',
    name: 'Kristall-Linse',
    category: 'component',
    categoryLabel: 'Fabrik · Bauteil',
    value: 0,
    usage: 'Tier-6-7-Fahrzeugmodule (Hangar)',
    req: '1x Geschliffener Saphir + 1x Geschliffener Smaragd (Fabrik)',
    desc: 'Prismatisch geschliffene Linse für Tiefenscanner und Laseroptik.'
  },
  {
    id: 'titan_bolt',
    name: 'Titan-Bolzen',
    category: 'component',
    categoryLabel: 'Fabrik · Bauteil',
    value: 0,
    usage: 'Tier-8-9-Fahrzeugmodule (Hangar)',
    req: '2x Titan-Barren + 1x Platin-Barren (Fabrik)',
    desc: 'Zugfeste Schwerlast-Gewindebolzen für gigantische Druckrümpfe.'
  },
  {
    id: 'quantum_core',
    name: 'Quanten-Kern',
    category: 'component',
    categoryLabel: 'Fabrik · Bauteil',
    value: 0,
    usage: 'Tier-10-Fahrzeugmodule (Hangar)',
    req: '1x Uran-Brennstab + 1x Obsidian-Kristall (Fabrik)',
    desc: 'Subatomarer Magnetfeld-Kern für ultimative Tiefseebohrungen.'
  },

  // ── 4. Geologen-Spezialelektronik (Aufträge beim Geologen) ──
  {
    id: 'microprocessor',
    name: 'Mikroprozessor',
    category: 'research',
    categoryLabel: 'Geologe · Elektronik',
    value: 0,
    usage: 'Tier-2-Fahrzeugmodule (Hangar)',
    req: 'Geologen-Auftrag: 3x Kohle + 2x Eisen',
    desc: 'Hochintegrierter Silizium-Rechenchip für verbesserte Motor- und Tanksteuerung.'
  },
  {
    id: 'capacitor',
    name: 'Druck-Kondensator',
    category: 'research',
    categoryLabel: 'Geologe · Elektronik',
    value: 0,
    usage: 'Tier-3-Fahrzeugmodule (Hangar)',
    req: 'Geologen-Auftrag: 3x Kupfer + 3x Zinn',
    desc: 'Kompakter Puffer-Energiespeicher für Spitzenlasten der Schubeinheit.'
  },
  {
    id: 'spectrometer',
    name: 'Sensor-Spektrometer',
    category: 'research',
    categoryLabel: 'Geologe · Elektronik',
    value: 0,
    usage: 'Tier-4-5-Fahrzeugmodule (Hangar)',
    req: 'Geologen-Auftrag: 3x Silber + 2x Gold',
    desc: 'Präzisions-Sensoreinheit zur Echtzeit-Analyse von Erzadern und Gestein.'
  },
  {
    id: 'plasma_regulator',
    name: 'Plasma-Injektor',
    category: 'research',
    categoryLabel: 'Geologe · Elektronik',
    value: 0,
    usage: 'Tier-6-7-Fahrzeugmodule (Hangar)',
    req: 'Geologen-Auftrag: 2x Smaragd + 2x Saphir',
    desc: 'Thermodynamischer Injektor zur Erhitzung von Tiefen-Schneidköpfen.'
  },
  {
    id: 'graviton_core',
    name: 'Gravitations-Modulator',
    category: 'research',
    categoryLabel: 'Geologe · Elektronik',
    value: 0,
    usage: 'Tier-8-9-Fahrzeugmodule (Hangar)',
    req: 'Geologen-Auftrag: 2x Titan + 1x Diamant',
    desc: 'Feldmodulator zur Reduktion des Eigengewichts bei massiven Bohrerpanzern.'
  },
  {
    id: 'quantum_processor',
    name: 'Quanten-Prozessor',
    category: 'research',
    categoryLabel: 'Geologe · Elektronik',
    value: 0,
    usage: 'Tier-10-Fahrzeugmodule (Hangar)',
    req: 'Geologen-Auftrag: 2x Uran + 1x Platin',
    desc: 'Subatomarer Quanten-Rechner zur Koordination der Kernantriebs-Systeme.'
  }
];

export class MinerBookModal {
  scene: any;
  player: any;
  baseSystem?: any;
  activeTab: string;
  productsSubFilter: string;
  layerSubTab: string;
  selectedPlanetLayers?: string;

  constructor(scene: any, player: any) {
    this.scene = scene;
    this.player = player;
    this.activeTab = 'ores';
    this.productsSubFilter = 'all';
    this.layerSubTab = 'zones';
  }

  open(tab = 'ores'): void {
    this.activeTab = tab;
    soundFx.stopAllLoops?.();
    if (this.scene) {
      this.scene.isPaused = true;
      this.scene._minerBookOpened = true;
    }
    soundFx.playClick();
    this.render();
  }

  close() {
    closeActiveModal(this.scene);
  }

  getDiscoveryStats() {
    const allOres = Object.keys(ORE_DATA);
    const discoveredOresCount = allOres.filter(k => this.player.isOreDiscovered(k)).length;

    const highestDepth = this.player.highestDepthReached || 0;
    const allLayers = [...GEOLOGICAL_LAYERS, ...MARS_GEOLOGICAL_LAYERS];
    const unlockedLayersCount = allLayers.filter(l => highestDepth >= l.minDepth).length;

    const discoveredProductsCount = BOOK_PRODUCTS.filter(p => this.player.isProductDiscovered(p.id)).length;

    const totalDiscoverables = allOres.length + allLayers.length + BOOK_PRODUCTS.length;
    const totalDiscovered = discoveredOresCount + unlockedLayersCount + discoveredProductsCount;
    const progressPercent = Math.min(100, Math.round((totalDiscovered / totalDiscoverables) * 100));

    return {
      allOresCount: allOres.length,
      discoveredOresCount,
      totalLayersCount: allLayers.length,
      unlockedLayersCount,
      totalProductsCount: BOOK_PRODUCTS.length,
      discoveredProductsCount,
      totalDiscoverables,
      totalDiscovered,
      progressPercent
    };
  }

  render() {
    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    const stats = this.getDiscoveryStats();

    // Titel mit Logbuch-Icon
    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px; color: #fbbf24;">
        ${icon('book-open', '', 18)}
        <span style="font-weight: 800; letter-spacing: 0.5px;">BERGMANN-BUCH</span>
      </div>
    `;

    // Tabs (ohne (Y/X)-Zähler in den Reitern, um Überlappungen zu verhindern)
    const tabs = [
      { id: 'ores', label: 'Erze', icon: 'gem' },
      { id: 'layers', label: 'Schichten', icon: 'mountain' },
      { id: 'products', label: 'Waren', icon: 'factory' },
      { id: 'milestones', label: 'Meilensteine', icon: 'trophy' },
      { id: 'stats', label: 'Statistik', icon: 'bar-chart-3' }
    ];

    const tabButtonsHtml = tabs.map(t => {
      const isActive = this.activeTab === t.id;
      return `
        <button class="register-tab book-tab-btn ${isActive ? 'active' : ''}" data-tab="${t.id}">
          ${icon(t.icon, '', 13)}
          <span>${t.label}</span>
        </button>
      `;
    }).join('');

    let contentHtml = '';
    if (this.activeTab === 'ores') {
      contentHtml = this.renderOresTab();
    } else if (this.activeTab === 'layers') {
      contentHtml = this.renderLayersTab();
    } else if (this.activeTab === 'products') {
      contentHtml = this.renderProductsTab();
    } else if (this.activeTab === 'milestones') {
      contentHtml = this.renderMilestonesTab();
    } else if (this.activeTab === 'stats') {
      contentHtml = this.renderStatsTab();
    } else {
      this.activeTab = 'ores';
      contentHtml = this.renderOresTab();
    }

    bodyEl.innerHTML = wrapTabletShell(
      this.scene,
      renderPdaBar(this.scene, 'book'),
      `
        <div style="display: flex; flex-direction: column; gap: 5px;">
          <!-- Kompakter Fortschritts-Kopf -->
          <div style="display: flex; justify-content: flex-end; align-items: center; gap: 6px; font-size: 10.5px; font-weight: 700; color: #94a3b8;">
            <span>Entdeckt: <strong style="color: var(--color-primary);">${stats.totalDiscovered} / ${stats.totalDiscoverables}</strong> (${stats.progressPercent}%)</span>
            <div style="width: 64px; height: 5px; background: rgba(0,0,0,0.6); border-radius: 99px; overflow: hidden;">
              <div style="width: ${stats.progressPercent}%; height: 100%; background: var(--color-primary); border-radius: 99px; transition: width 0.3s ease;"></div>
            </div>
          </div>

          <!-- Kapitel-Tabs & nahtloser Inhalt -->
          <div class="register-tab-container" style="display: flex; flex-direction: column; width: 100%; gap: 0 !important; row-gap: 0 !important;">
            <div class="register-tab-bar" style="width: 100%;">
              ${tabButtonsHtml}
            </div>
            <div class="register-tab-panel">
              ${contentHtml}
            </div>
          </div>
        </div>
      `
    );

    armModalGhostClickGuard(modalEl);
    modalEl.style.display = 'flex';
    bindPdaBar(bodyEl, this.scene);
    refreshIcons(modalEl);

    // Spezialformationen & Gefahren Canvases zeichnen
    if (this.activeTab === 'layers' && this.layerSubTab === 'hazards') {
      Object.entries(SPECIAL_TILE_DATA as Record<string, any>).forEach(([key, data]) => {
        const can = document.getElementById(`canvas-spec-${key}`) as HTMLCanvasElement | null;
        if (can && this.scene && this.scene.textures && this.scene.textures.exists(data.sprite)) {
          const tex = this.scene.textures.get(data.sprite);
          const frame = tex ? tex.get() : null;
          const img = tex ? tex.getSourceImage() : null;
          if (img && frame) {
            const ctx = can.getContext('2d');
            if (ctx) {
              ctx.clearRect(0, 0, 32, 32);
              ctx.drawImage(img, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, 0, 0, 32, 32);
            }
          }
        }
      });
    }

    // Tab-Klicks binden
    modalEl.querySelectorAll<HTMLElement>('.book-tab-btn').forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const tab = btn.getAttribute('data-tab');
        if (tab && tab !== this.activeTab) {
          this.activeTab = tab;
          soundFx.playClick();
          this.render();
        }
      };
    });

    // Sub-Filter Klicks im Schichten-Tab binden (Tiefenschichten vs Gesteine & Gefahren)
    modalEl.querySelectorAll<HTMLElement>('.layer-subfilter-btn').forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const filter = btn.getAttribute('data-layer-tab');
        if (filter && filter !== this.layerSubTab) {
          this.layerSubTab = filter;
          soundFx.playClick();
          this.render();
        }
      };
    });

    // Planeten-Umschaltung im Schichten-Tab binden
    modalEl.querySelectorAll<HTMLElement>('.planet-layer-btn').forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const planet = btn.getAttribute('data-planet');
        if (planet && planet !== this.selectedPlanetLayers) {
          this.selectedPlanetLayers = planet;
          soundFx.playClick();
          this.render();
        }
      };
    });

    // Sub-Filter Klicks im Waren-Tab binden
    modalEl.querySelectorAll<HTMLElement>('.product-subfilter-btn').forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const filter = btn.getAttribute('data-filter');
        if (filter && filter !== this.productsSubFilter) {
          this.productsSubFilter = filter;
          soundFx.playClick();
          this.render();
        }
      };
    });

    // Klick auf entdeckte Waren öffnet das minimalistische Info-Modal
    modalEl.querySelectorAll<HTMLElement>('.book-product-card').forEach(card => {
      card.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const key = card.getAttribute('data-key');
        if (key) {
          showGoodsInfoModal(key, this.scene);
        }
      };
    });

    // Zurück zum Spielmenü
    const btnBack = document.getElementById('btn-book-back');
    if (btnBack) {
      btnBack.onclick = (e) => {
        e.stopPropagation();
        soundFx.playClick();
        if (this.scene && this.scene.hud) {
          this.scene.hud.openPauseMenu();
        } else {
          this.close();
        }
      };
    }
  }

  dashedStoneIcon(size = 22) {
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="flex-shrink: 0; display: inline-block; vertical-align: middle;">
        <polygon points="7,3 17,4 21,11 18,20 8,21 3,14 4,7" fill="rgba(100, 116, 139, 0.14)" stroke="#64748b" stroke-width="1.6" stroke-dasharray="2.6 2.2" stroke-linejoin="round" />
      </svg>
    `;
  }

  renderOresTab() {
    const hasMars = !!(this.player.hasFlownToMars || this.scene?.currentPlanet === 'mars');
    const marsOreKeys = new Set(['basalt', 'andesit', 'olivin', 'karbonat']);
    const ores = Object.entries(ORE_DATA).filter(([key]) => hasMars || !marsOreKeys.has(key));

    let html = '';
    for (const [key, data] of ores) {
      const isDiscovered = this.player.isOreDiscovered(key);
      const desc = ORE_DESCRIPTIONS[key] || 'Ein wertvolles Mineral aus den Tiefen des Schachts.';

      if (isDiscovered) {
        html += `
          <div style="background: rgba(18, 20, 23, 0.85); border: 1px solid rgba(255, 255, 255, 0.10); border-radius: 6px; padding: 9px 10px; display: flex; flex-direction: column; gap: 5px;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap;">
              <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
                ${oreIcon(key, 18)}
                <strong style="color: #ffffff; font-size: 12px; font-weight: 800; letter-spacing: 0.2px; white-space: nowrap;">${data.name.toUpperCase()}</strong>
              </div>
              <div style="display: flex; gap: 4px; font-size: 10px; flex-wrap: wrap;">
                <span class="ind-mono" style="padding: 1px 5px; background: rgba(251, 191, 36, 0.14); border: 1px solid rgba(251, 191, 36, 0.32); color: #fbbf24; font-weight: 800; border-radius: 2px; white-space: nowrap;">+€${data.value.toLocaleString('de-DE')}</span>
                <span class="ind-mono" style="padding: 1px 5px; background: rgba(var(--color-primary-rgb, 250, 149, 73), 0.14); border: 1px solid rgba(var(--color-primary-rgb, 250, 149, 73), 0.32); color: var(--color-primary); font-weight: 800; border-radius: 2px; white-space: nowrap;">${data.minDepth}m</span>
                <span class="ind-mono" style="padding: 1px 5px; background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.14); color: #cbd5e1; font-weight: 700; border-radius: 2px; white-space: nowrap;">${data.hardness}×</span>
              </div>
            </div>
            <p style="margin: 0; font-size: 10.5px; line-height: 1.4; color: #cbd5e1;">
              ${desc}
            </p>
          </div>
        `;
      } else {
        html += `
          <div style="background: rgba(18, 20, 23, 0.45); border: 1px dashed rgba(148, 163, 184, 0.20); border-radius: 6px; padding: 9px 10px; display: flex; flex-direction: column; gap: 5px; opacity: 0.7;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <div style="display: flex; align-items: center; gap: 6px;">
                ${this.dashedStoneIcon(18)}
                <strong style="color: #64748b; font-size: 12px; font-weight: 800;">?</strong>
              </div>
              <div style="display: flex; gap: 4px; font-size: 10px;">
                <span class="ind-mono" style="padding: 1px 6px; background: rgba(100, 116, 139, 0.1); border: 1px dashed rgba(100, 116, 139, 0.3); color: #64748b; border-radius: 2px;">?</span>
              </div>
            </div>
            <p style="margin: 0; font-size: 10.5px; line-height: 1.4; color: #64748b;">
              Noch nicht entdeckt.
            </p>
          </div>
        `;
      }
    }

    return `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 7px;">${html}</div>`;
  }

  renderLayersTab() {
    const highestDepth = this.player.highestDepthReached || 0;
    const currentSub = this.layerSubTab || 'zones';

    const subFilterHtml = `
      <div style="display: flex; gap: 6px; width: 100%; overflow-x: auto; padding-bottom: 4px; margin-bottom: 6px;">
        <button class="layer-subfilter-btn ${currentSub === 'zones' ? 'active' : ''}" data-layer-tab="zones" style="
          padding: 4px 12px;
          font-size: 11px;
          font-weight: 700;
          border-radius: 6px;
          border: 1px solid ${currentSub === 'zones' ? '#FA9549' : 'rgba(255,255,255,0.08)'};
          background: ${currentSub === 'zones' ? 'rgba(250, 149, 73, 0.18)' : 'rgba(18, 20, 23, 0.5)'};
          color: ${currentSub === 'zones' ? '#FA9549' : '#94a3b8'};
          cursor: pointer;
          white-space: nowrap;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        ">
          ${icon('mountain', '', 12)}
          <span>Tiefenschichten</span>
        </button>
        <button class="layer-subfilter-btn ${currentSub === 'hazards' ? 'active' : ''}" data-layer-tab="hazards" style="
          padding: 4px 12px;
          font-size: 11px;
          font-weight: 700;
          border-radius: 6px;
          border: 1px solid ${currentSub === 'hazards' ? '#f59e0b' : 'rgba(255,255,255,0.08)'};
          background: ${currentSub === 'hazards' ? 'rgba(245, 158, 11, 0.18)' : 'rgba(18, 20, 23, 0.5)'};
          color: ${currentSub === 'hazards' ? '#f59e0b' : '#94a3b8'};
          cursor: pointer;
          white-space: nowrap;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        ">
          ${icon('shield-alert', '', 12)}
          <span>Gesteine & Gefahren</span>
        </button>
      </div>
    `;

    if (currentSub === 'hazards') {
      const hasMars = !!(this.player.hasFlownToMars || this.scene?.currentPlanet === 'mars');
      const discoveredSpecials = this.player.discoveredSpecials || new Set();
      const allSpecials = Object.entries(SPECIAL_TILE_DATA as Record<string, any>).filter(([key]) => {
        if (key === 'water_sample' || key === 'mars_water_sample') return hasMars;
        return true;
      });
      const isSpecialUnlocked = (key: string): boolean => {
        if (key === 'water_sample' || key === 'mars_water_sample') {
          return hasMars && ((this.player.waterSamples || 0) > 0 || discoveredSpecials.has(key));
        }
        if (discoveredSpecials.has(key)) return true;
        if (key === 'boulder' || key === 'cache') return highestDepth >= 15;
        if (key === 'fossil' || key === 'gas') return highestDepth >= 60;
        if (key === 'lava') return highestDepth >= 180;
        return false;
      };
      const cardsHtml = allSpecials.map(([key, data]) => {
        if (!isSpecialUnlocked(key)) {
          return `
            <div style="background: rgba(26, 29, 33, 0.45); border: 1px dashed rgba(148, 163, 184, 0.22); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; opacity: 0.72;">
              <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 10px;">
                  <div style="width: 40px; height: 40px; background: rgba(18, 20, 23, 0.55); border: 1px dashed rgba(148, 163, 184, 0.28); border-radius: 8px; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                    ${this.dashedStoneIcon(24)}
                  </div>
                  <div>
                    <strong style="color: #64748b; font-size: 14px; font-weight: 800; letter-spacing: 0.3px;">?</strong>
                    <div style="font-size: 11px; color: #64748b; margin-top: 2px;">Fundort: ?</div>
                  </div>
                </div>
              </div>
              <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #64748b;">
                Noch nicht entdeckt.
              </p>
            </div>
          `;
        }
        return `
          <div style="background: rgba(26, 29, 33, 0.85); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);">
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
              <div style="display: flex; align-items: center; gap: 10px;">
                <div style="width: 40px; height: 40px; background: rgba(18, 20, 23, 0.7); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 8px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 2px 8px rgba(0,0,0,0.35);">
                  <canvas id="canvas-spec-${key}" width="32" height="32" style="width: 32px; height: 32px; image-rendering: pixelated;"></canvas>
                </div>
                <div>
                  <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                    <strong style="color: #ffffff; font-size: 14px; font-weight: 800; letter-spacing: 0.3px;">${data.name.toUpperCase()}</strong>
                    <span style="background: ${data.badgeColor}22; color: ${data.badgeColor}; font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 5px; border: 1px solid ${data.badgeColor}44;">${data.badge}</span>
                  </div>
                  <div style="font-size: 11px; color: #94a3b8; margin-top: 2px;">Fundort: ${data.depth || 'Unter Tage'}</div>
                </div>
              </div>
              <div style="display: flex; gap: 6px; font-size: 11px; flex-wrap: wrap;">
                ${(data.stats as any[]).map((s: any) => `
                  <span style="background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.1); color: ${s.color}; font-weight: 800; padding: 2px 8px; border-radius: 6px;">
                    ${s.label}: ${s.val}
                  </span>
                `).join('')}
              </div>
            </div>
            <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #e2e8f0;">
              ${data.desc}
            </p>
            <div style="font-size: 11.5px; color: #fef08a; background: rgba(251, 191, 36, 0.1); border: 1px solid rgba(251, 191, 36, 0.25); padding: 8px 12px; border-radius: 8px; line-height: 1.45;">
              ${data.hint}
            </div>
          </div>
        `;
      }).join('');

      return `
        <div style="display: flex; flex-direction: column; gap: 6px;">
          ${subFilterHtml}
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 7px;">
            ${cardsHtml}
          </div>
        </div>
      `;
    }

    const hasMars = !!(this.player.hasFlownToMars || this.scene?.currentPlanet === 'mars');
    const activePlanet = hasMars
      ? (this.selectedPlanetLayers || (this.scene?.currentPlanet === 'mars' ? 'mars' : 'earth'))
      : 'earth';
    const layers = (activePlanet === 'mars') ? MARS_GEOLOGICAL_LAYERS : GEOLOGICAL_LAYERS;

    const planetSelectorHtml = hasMars ? `
      <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px; padding: 4px 6px; background: rgba(15, 23, 42, 0.4); border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.06);">
        <span style="font-size: 11px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-right: 4px;">Planet:</span>
        <button class="planet-layer-btn ${activePlanet === 'earth' ? 'active' : ''}" data-planet="earth" style="
          padding: 3px 10px;
          font-size: 11.5px;
          font-weight: 700;
          border-radius: 6px;
          border: 1px solid ${activePlanet === 'earth' ? '#38bdf8' : 'rgba(255,255,255,0.08)'};
          background: ${activePlanet === 'earth' ? 'rgba(56, 189, 248, 0.22)' : 'rgba(15, 23, 42, 0.6)'};
          color: ${activePlanet === 'earth' ? '#38bdf8' : '#94a3b8'};
          cursor: pointer;
          transition: all 0.15s ease;
        ">
          Erde
        </button>
        <button class="planet-layer-btn ${activePlanet === 'mars' ? 'active' : ''}" data-planet="mars" style="
          padding: 3px 10px;
          font-size: 11.5px;
          font-weight: 700;
          border-radius: 6px;
          border: 1px solid ${activePlanet === 'mars' ? '#ef4444' : 'rgba(255,255,255,0.08)'};
          background: ${activePlanet === 'mars' ? 'rgba(239, 68, 68, 0.22)' : 'rgba(15, 23, 42, 0.6)'};
          color: ${activePlanet === 'mars' ? '#ef4444' : '#94a3b8'};
          cursor: pointer;
          transition: all 0.15s ease;
        ">
          Mars
        </button>
      </div>
    ` : '';

    let layersHtml = '';
    for (const layer of layers) {
      const isUnlocked = highestDepth >= layer.minDepth;

      if (isUnlocked) {
        const orePills = layer.ores.map(o => {
          const found = this.player.isOreDiscovered(o);
          const name = ORE_DATA[o]?.name || o;
          return `
            <span style="background: ${found ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.35)'}; color: ${found ? '#ffffff' : '#64748b'}; padding: 3px 8px; border-radius: 6px; font-size: 11.5px; border: 1px ${found ? 'solid rgba(255,255,255,0.15)' : 'dashed rgba(148,163,184,0.25)'}; display: inline-flex; align-items: center; gap: 5px;">
              ${found ? oreIcon(o, 13) : this.dashedStoneIcon(13)}
              <span>${found ? name : '?'}</span>
            </span>
          `;
        }).join(' ');

        layersHtml += `
          <div style="background: rgba(26, 29, 33, 0.85); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);">
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
              <strong style="color: #ffffff; font-size: 14px; font-weight: 800; display: inline-flex; align-items: center; gap: 8px; letter-spacing: 0.4px;">
                ${icon('layers', '', 16)}
                <span>${layer.name.toUpperCase()}</span>
              </strong>
              <div style="display: flex; gap: 6px; font-size: 11px;">
                <span style="background: rgba(250, 149, 73, 0.16); border: 1px solid rgba(250, 149, 73, 0.35); color: #FA9549; font-weight: 800; padding: 2px 9px; border-radius: 6px;">${layer.depthRange}</span>
                <span style="background: rgba(255, 255, 255, 0.10); border: 1px solid rgba(255, 255, 255, 0.16); color: #f8fafc; font-weight: 700; padding: 2px 9px; border-radius: 6px;">${layer.hardnessMultiplier}</span>
              </div>
            </div>
            <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #e2e8f0;">
              ${layer.report}
            </p>
            <div style="display: flex; align-items: center; gap: 6px; margin-top: 2px; flex-wrap: wrap;">
              <span style="font-size: 11px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px;">Erze der Schicht:</span>
              ${orePills}
            </div>
          </div>
        `;
      } else {
        layersHtml += `
          <div style="background: rgba(26, 29, 33, 0.45); border: 1px dashed rgba(148, 163, 184, 0.22); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; opacity: 0.72;">
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
              <strong style="color: #64748b; font-size: 14px; font-weight: 800; display: inline-flex; align-items: center; gap: 8px; letter-spacing: 0.4px;">
                ${this.dashedStoneIcon(18)}
                <span>?</span>
              </strong>
              <div style="display: flex; gap: 6px; font-size: 11px;">
                <span style="background: rgba(100, 116, 139, 0.1); border: 1px dashed rgba(100, 116, 139, 0.3); color: #64748b; font-weight: 700; padding: 2px 9px; border-radius: 6px;">?</span>
                <span style="background: rgba(100, 116, 139, 0.1); border: 1px dashed rgba(100, 116, 139, 0.3); color: #64748b; font-weight: 700; padding: 2px 9px; border-radius: 6px;">?</span>
              </div>
            </div>
            <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #64748b;">
              Noch nicht entdeckt.
            </p>
          </div>
        `;
      }
    }

    return `
      <div style="display: flex; flex-direction: column; gap: 6px;">
        ${subFilterHtml}
        ${planetSelectorHtml}
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 7px;">
          ${layersHtml}
        </div>
      </div>
    `;
  }

  renderProductsTab() {
    const categories = [
      {
        id: 'furnace',
        label: 'Schmelzofen',
        icon: 'flame',
        color: '#f59e0b',
        filter: (p: BookProduct) => p.category === 'bar'
      },
      {
        id: 'factory',
        label: 'Fabrik',
        icon: 'factory',
        color: '#FA9549',
        filter: (p: BookProduct) => p.category === 'goods' || p.category === 'component'
      },
      {
        id: 'research',
        label: 'Geologe',
        icon: 'atom',
        color: '#c084fc',
        filter: (p: BookProduct) => p.category === 'research'
      }
    ];

    const filterCounts: Record<string, { discovered: number; total: number }> = {};
    categories.forEach(cat => {
      const items = BOOK_PRODUCTS.filter(cat.filter);
      const discovered = items.filter(p => this.player.isProductDiscovered(p.id)).length;
      filterCounts[cat.id] = { discovered, total: items.length };
    });

    const allDiscovered = BOOK_PRODUCTS.filter(p => this.player.isProductDiscovered(p.id)).length;
    const allTotal = BOOK_PRODUCTS.length;

    // Subfilter-Navigation oben im Tab
    const currentSub = this.productsSubFilter || 'all';
    let subFilterHtml = `
      <div style="display: flex; gap: 6px; width: 100%; overflow-x: auto; padding-bottom: 4px; margin-bottom: 6px;">
        <button class="product-subfilter-btn ${currentSub === 'all' ? 'active' : ''}" data-filter="all" style="
          padding: 4px 10px;
          font-size: 11px;
          font-weight: 700;
          border-radius: 6px;
          border: 1px solid ${currentSub === 'all' ? '#fbbf24' : 'rgba(255,255,255,0.08)'};
          background: ${currentSub === 'all' ? 'rgba(251, 191, 36, 0.18)' : 'rgba(18, 20, 23, 0.5)'};
          color: ${currentSub === 'all' ? '#fbbf24' : '#94a3b8'};
          cursor: pointer;
          white-space: nowrap;
        ">
          Alle (${allDiscovered}/${allTotal})
        </button>
        ${categories.map(cat => {
          const c = filterCounts[cat.id];
          const active = currentSub === cat.id;
          return `
            <button class="product-subfilter-btn ${active ? 'active' : ''}" data-filter="${cat.id}" style="
              padding: 4px 10px;
              font-size: 11px;
              font-weight: 700;
              border-radius: 6px;
              border: 1px solid ${active ? cat.color : 'rgba(255,255,255,0.08)'};
              background: ${active ? `${cat.color}22` : 'rgba(18, 20, 23, 0.5)'};
              color: ${active ? cat.color : '#94a3b8'};
              cursor: pointer;
              white-space: nowrap;
              display: inline-flex;
              align-items: center;
              gap: 4px;
            ">
              ${icon(cat.icon, '', 12)}
              <span>${cat.label} (${c.discovered}/${c.total})</span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    // Sektionen rendern
    const categoriesToRender = currentSub === 'all'
      ? categories
      : categories.filter(c => c.id === currentSub);

    let sectionsHtml = '';

    for (const cat of categoriesToRender) {
      const items = BOOK_PRODUCTS.filter(cat.filter);
      const discoveredItems = items.filter(p => this.player.isProductDiscovered(p.id));
      const lockedItems = items.filter(p => !this.player.isProductDiscovered(p.id));

      let itemsHtml = '';

      // Zuerst ALLE entdeckten Produkte detailliert rendern!
      for (const prod of discoveredItems) {
        const valueBadge = prod.value > 0
          ? `<span style="background: rgba(251, 191, 36, 0.16); border: 1px solid rgba(251, 191, 36, 0.35); color: #fbbf24; font-weight: 800; padding: 2px 8px; border-radius: 6px; font-variant-numeric: tabular-nums;">€${prod.value.toLocaleString('de-DE')}</span>`
          : `<span style="background: rgba(168, 85, 247, 0.16); border: 1px solid rgba(168, 85, 247, 0.35); color: #c084fc; font-weight: 800; padding: 2px 8px; border-radius: 6px;">${prod.usage || 'Bauteil'}</span>`;

        const categoryBadge = prod.categoryLabel
          ? `<span style="background: rgba(250, 149, 73, 0.14); border: 1px solid rgba(250, 149, 73, 0.28); color: #FA9549; font-weight: 700; padding: 2px 8px; border-radius: 6px;">${prod.categoryLabel}</span>`
          : '';

        itemsHtml += `
          <div class="book-product-card" data-key="${prod.id}" style="background: rgba(18, 20, 23, 0.85); border: 1px solid rgba(255, 255, 255, 0.10); border-radius: 6px; padding: 9px 10px; display: flex; flex-direction: column; gap: 5px; cursor: pointer; transition: transform 0.1s, border-color 0.15s;" title="${prod.name} anklicken für Detail-Ansicht">
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 5px;">
              <div style="display: flex; align-items: center; gap: 6px;">
                ${itemDisplayIcon(prod.id, 17)}
                <strong style="color: #ffffff; font-size: 12px; font-weight: 800;">${prod.name}</strong>
              </div>
              <div style="display: flex; gap: 4px; font-size: 10px; flex-wrap: wrap;">
                ${valueBadge}
              </div>
            </div>
            <p style="margin: 0; font-size: 10.5px; line-height: 1.4; color: #cbd5e1;">
              ${prod.desc}
            </p>
          </div>
        `;
      }

      // Verdeckte Karten in exakt derselben Größe wie entdeckte Einträge (gestrichelter Stein + ?)
      for (const _locked of lockedItems) {
        itemsHtml += `
          <div style="background: rgba(18, 20, 23, 0.45); border: 1px dashed rgba(148, 163, 184, 0.20); border-radius: 6px; padding: 9px 10px; display: flex; flex-direction: column; gap: 5px; opacity: 0.7;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <div style="display: flex; align-items: center; gap: 6px;">
                ${this.dashedStoneIcon(17)}
                <strong style="color: #64748b; font-size: 12px; font-weight: 800;">?</strong>
              </div>
              <span style="background: rgba(100, 116, 139, 0.1); border: 1px dashed rgba(100, 116, 139, 0.3); color: #64748b; font-size: 10px; padding: 1px 6px; border-radius: 2px;">?</span>
            </div>
            <p style="margin: 0; font-size: 10.5px; line-height: 1.4; color: #64748b;">
              Noch nicht entdeckt.
            </p>
          </div>
        `;
      }

      sectionsHtml += `
        <div style="display: flex; flex-direction: column; gap: 6px; margin-bottom: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 2px 2px;">
            <span style="font-size: 11px; font-weight: 800; color: ${cat.color}; display: inline-flex; align-items: center; gap: 5px; text-transform: uppercase; letter-spacing: 0.5px;">
              ${icon(cat.icon, '', 12)}
              ${cat.label}
            </span>
            <span style="font-size: 10px; font-weight: 700; color: #94a3b8;">
              ${discoveredItems.length} / ${items.length}
            </span>
          </div>
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 7px;">
            ${itemsHtml}
          </div>
        </div>
      `;
    }

    return `
      <div style="display: flex; flex-direction: column; gap: 6px;">
        ${subFilterHtml}
        ${sectionsHtml}
      </div>
    `;
  }

  renderMilestonesTab() {
    const p = this.player;
    const maxDepth = Math.floor(Math.max(p?.stats?.maxDepth || 0, p?.highestDepthReached || 0));
    const totalOres = Object.entries((p?.stats?.totalOresMined || {}) as Record<string, number>).reduce((s, [k, n]) => s + ((ORE_DATA as Record<string, any>)[k] ? (n || 0) : 0), 0);
    const totalCash = Math.floor(p?.stats?.totalCashEarned || 0);
    const tilesMined = Math.floor(p?.stats?.totalTilesMined || 0);
    const stations: any[] = this.baseSystem?.subsurfaceStations || [];
    const repeatersPlaced = stations.filter((s: any) => s.type === 'repeater').length;
    const supplyStationsPlaced = stations.filter((s: any) => s.type !== 'repeater').length;
    const minVehicleTier = Math.min(
      p?.drillTier || 1,
      p?.tankTier || 1,
      p?.hullTier || 1,
      p?.cargoTier || 1,
      p?.engineTier || 1,
      p?.sensorTier || 1
    );
    const level = Math.floor(p?.level || 1);
    const discoveredOres = p?.discoveredOres ? p.discoveredOres.size : 0;
    const stats = this.getDiscoveryStats();

    // 18 langfristige, spoilerfreie Meilensteine mit großen Abständen (kein Dauer-Spam)
    const milestones = [
      // Tiefe
      { title: 'Hundertmeter-Marke', desc: 'Erreiche 100 m Tiefe im Schacht.', cur: maxDepth, goal: 100, unit: 'm', icon: 'arrow-down-to-line' },
      { title: 'Tiefenpionier', desc: 'Dringe bis in 350 m Tiefe vor.', cur: maxDepth, goal: 350, unit: 'm', icon: 'arrow-down-to-line' },
      { title: 'Krustenbrecher', desc: 'Erreiche 750 m Tiefe unter Tage.', cur: maxDepth, goal: 750, unit: 'm', icon: 'mountain' },
      { title: 'Tiefenkern-Expedition', desc: 'Stoße bis auf 1.500 m Tiefe vor.', cur: maxDepth, goal: 1500, unit: 'm', icon: 'mountain' },

      // Erz-Förderung
      { title: 'Erz-Veteran', desc: 'Fördere insgesamt 150 Erze.', cur: totalOres, goal: 150, unit: 'Erze', icon: 'gem' },
      { title: 'Großförderer', desc: 'Fördere insgesamt 600 Erze.', cur: totalOres, goal: 600, unit: 'Erze', icon: 'gem' },
      { title: 'Rohstoff-Legende', desc: 'Fördere insgesamt 2.500 Erze.', cur: totalOres, goal: 2500, unit: 'Erze', icon: 'gem' },

      // Stollenbau
      { title: 'Stollen-Architekt', desc: 'Grabe 500 Gesteinsblöcke frei.', cur: tilesMined, goal: 500, unit: 'Blöcke', icon: 'pickaxe' },
      { title: 'Tunnel-Ingenieur', desc: 'Grabe 2.500 Gesteinsblöcke frei.', cur: tilesMined, goal: 2500, unit: 'Blöcke', icon: 'pickaxe' },
      { title: 'Bergbau-Titan', desc: 'Grabe 10.000 Gesteinsblöcke frei.', cur: tilesMined, goal: 10000, unit: 'Blöcke', icon: 'pickaxe' },

      // Umsatz
      { title: 'Solide Bilanz', desc: 'Erwirtschafte €25.000 Gesamtumsatz.', cur: totalCash, goal: 25000, unit: '€', icon: 'coins' },
      { title: 'Konzern-Spitzenverdiener', desc: 'Erwirtschafte €150.000 Gesamtumsatz.', cur: totalCash, goal: 150000, unit: '€', icon: 'coins' },
      { title: 'Rohstoff-Millionär', desc: 'Erwirtschafte €1.000.000 Gesamtumsatz.', cur: totalCash, goal: 1000000, unit: '€', icon: 'coins' },

      // Infrastruktur & Technik
      { title: 'Funk-Netzwerker', desc: 'Betreibe 3 Funk-Repeater gleichzeitig im Schacht.', cur: repeatersPlaced, goal: 3, unit: 'Repeater', icon: 'router' },
      { title: 'Tiefen-Logistiker', desc: 'Errichte 3 Versorgungsstationen unter Tage.', cur: supplyStationsPlaced, goal: 3, unit: 'Stationen', icon: 'warehouse' },
      { title: 'Ausbau-Meister', desc: 'Bringe alle 6 Fahrzeugmodule auf mindestens Stufe 5.', cur: minVehicleTier, goal: 5, unit: 'Stufe', icon: 'wrench' },

      // Karriere & Forschung
      { title: 'Erfahrener Fahrer', desc: 'Erreiche Fahrer-Level 6.', cur: level, goal: 6, unit: 'Lvl', icon: 'award' },
      { title: 'Feldforscher', desc: 'Entdecke 8 verschiedene Mineralien im Logbuch.', cur: discoveredOres, goal: 8, unit: 'Erze', icon: 'book-open' }
    ];

    const doneCount = milestones.filter(m => m.cur >= m.goal).length;

    return `
      <div style="display: flex; flex-direction: column; gap: 7px;">
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 0 2px 2px 2px;">
          <span style="font-size: 10.5px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.06em;">Langzeit-Meilensteine</span>
          <span class="ind-mono" style="font-size: 10.5px; font-weight: 800; color: #34D399;">${doneCount} / ${milestones.length} erreicht</span>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 7px;">
          ${milestones.map(m => {
            const done = m.cur >= m.goal;
            const pct = Math.min(100, Math.round((m.cur / m.goal) * 100));
            const shownCur = Math.min(m.cur, m.goal);
            const curFmt = m.unit === '€' ? `€${shownCur.toLocaleString('de-DE')}` : `${shownCur.toLocaleString('de-DE')} ${m.unit}`;
            const goalFmt = m.unit === '€' ? `€${m.goal.toLocaleString('de-DE')}` : `${m.goal.toLocaleString('de-DE')} ${m.unit}`;
            return `
              <div style="background: rgba(18, 20, 23, 0.85); border: 1px solid ${done ? 'rgba(16,185,129,0.45)' : 'rgba(255,255,255,0.09)'}; border-radius: 6px; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px;">
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                  <span style="display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 800; color: ${done ? '#34D399' : '#F8FAFC'};">
                    ${icon(m.icon, '', 13)}
                    <span>${m.title}</span>
                  </span>
                  ${done ? `<span style="color:#34D399;">${icon('check-circle-2', '', 14)}</span>` : `<span class="ind-mono" style="font-size:9.5px;color:#94A3B8;">${pct}%</span>`}
                </div>
                <div style="font-size: 10.5px; color: #94A3B8; line-height: 1.35;">${m.desc}</div>
                <div style="height: 4px; background: #0B0E12; border-radius: 2px; overflow: hidden;">
                  <div style="width: ${pct}%; height: 100%; background: ${done ? '#10B981' : 'var(--color-primary)'};"></div>
                </div>
                <div class="ind-mono" style="font-size: 9.5px; color: ${done ? '#34D399' : '#CBD5E1'}; text-align: right;">${curFmt} / ${goalFmt}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  renderCodexTab() {
    return `
      <div style="display: flex; flex-direction: column; gap: 8px;">
        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px;">
          <div style="font-size: 12px; font-weight: 800; color: #f59e0b; display: flex; align-items: center; gap: 6px;">
            ${icon('fuel', '', 14)}
            <span>1. TREIBSTOFF &amp; RÜCKKEHR-RESERVE</span>
          </div>
          <div style="font-size: 11px; color: #cbd5e1; line-height: 1.5;">
            Fahren, Bohren und der Steigflug verbrauchen Treibstoff. Der <strong>rote Bereich in deiner Tankanzeige</strong> zeigt deinen dynamischen Rückkehr-Bedarf inklusive Sicherheitsreserve: Blinkt oben rechts <strong>UMKEHREN!</strong>, solltest du sofort aufsteigen, um sicher zurück zum Hangar zu kommen.
          </div>
        </div>

        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px;">
          <div style="font-size: 12px; font-weight: 800; color: #FA9549; display: flex; align-items: center; gap: 6px;">
            ${icon('rocket', '', 14)}
            <span>2. STEIGFLUG &amp; SCHUBDÜSEN</span>
          </div>
          <div style="font-size: 11px; color: #cbd5e1; line-height: 1.5;">
            Steuere nach oben, um mit den Schubdüsen aufzusteigen.
            <strong>Tipp:</strong> Fliege immer durch bereits freigebohrte Schächte zurück, statt beim Aufstieg neues Gestein zu durchbrechen – das spart enorm viel Treibstoff.
          </div>
        </div>

        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px;">
          <div style="font-size: 12px; font-weight: 800; color: #10b981; display: flex; align-items: center; gap: 6px;">
            ${icon('wrench', '', 14)}
            <span>3. HÜLLE &amp; REPARATUR</span>
          </div>
          <div style="font-size: 11px; color: #cbd5e1; line-height: 1.5;">
            Stürze aus großer Höhe und Gefahren in tieferen Schichten beschädigen deine Hülle. Parke an der Oberfläche am <strong>Hangar</strong>, um dein Fahrzeug automatisch reparieren und volltanken zu lassen. Unter Tage kannst du bei Bedarf Notfall-Kits über <strong>Tablet → Fahrzeug</strong> einsetzen.
          </div>
        </div>

        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(239, 68, 68, 0.2); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px;">
          <div style="font-size: 12px; font-weight: 800; color: #f87171; display: flex; align-items: center; gap: 6px;">
            ${icon('shield-alert', '', 14)}
            <span>4. BERGUNG &amp; VERSICHERUNG</span>
          </div>
          <div style="font-size: 11px; color: #cbd5e1; line-height: 1.5;">
            Läuft dein Tank unter Tage komplett leer, rückt die Grubenwehr aus:<br>
            • Deine <strong>erste Bergung ist kostenlos</strong> (einmalige Kulanz-Rettung).<br>
            • Für weitere Fahrten kannst du im <strong>Hangar (Reiter „Versicherung“)</strong> eine passende Police für deine Zieltiefe abschließen.<br>
            • Ohne aktive Versicherung kostet eine Notbergung deine Fracht sowie hohe Gebühren – bei leerem Konto droht <strong>Game Over</strong>.
          </div>
        </div>

        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px;">
          <div style="font-size: 12px; font-weight: 800; color: #c084fc; display: flex; align-items: center; gap: 6px;">
            ${icon('building-2', '', 14)}
            <span>5. BASIS &amp; TABLET</span>
          </div>
          <div style="font-size: 11px; color: #cbd5e1; line-height: 1.5;">
            • <strong>Hangar:</strong> Erforschte Upgrades in dein Fahrzeug einbauen, Ausrüstung kaufen, Hangar ausbauen und <strong>Versicherung</strong> abschließen.<br>
            • <strong>Fabrik:</strong> Roherze im Hochofen zu wertvolleren Barren veredeln und Industrieprodukte &amp; Bauteile fertigen.<br>
            • <strong>Depot:</strong> Sicheres Lager für Erze, Barren und Bauteile – macht deinen Frachtraum für neue Touren frei.<br>
            • <strong>Labor:</strong> Neue Fahrzeugstufen und Ausrüstung erforschen (anschließend im Hangar einbauen!).<br>
            • <strong>Markt (Erzbörse):</strong> Roherze und veredelte Waren verkaufen – achte auf zeitlich begrenzte <em>Börsen-Booms</em>.<br>
            • <strong>Tablet:</strong> Zugriff auf <strong>Fahrzeug</strong> (Status, Fracht, Beleuchtung &amp; Minimap), <strong>Postfach</strong> (Konzern-Aufträge &amp; Geologen-Mails) und dieses <strong>Logbuch</strong>.
          </div>
        </div>

        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px;">
          <div style="font-size: 12px; font-weight: 800; color: #38bdf8; display: flex; align-items: center; gap: 6px;">
            ${icon('compass', '', 14)}
            <span>6. ENTDECKUNGEN &amp; PROFI-TIPPS</span>
          </div>
          <div style="font-size: 11px; color: #cbd5e1; line-height: 1.5;">
            • <strong>Erst veredeln, dann verkaufen:</strong> Barren aus der Fabrik bringen deutlich mehr Bargeld als Roherze.<br>
            • <strong>Forschen + Einbauen:</strong> Jede neue Fahrzeugstufe muss zuerst im <strong>Labor</strong> erforscht und danach im <strong>Hangar</strong> montiert werden.<br>
            • <strong>Logbuch wächst mit:</strong> Alle neu entdeckten Erze, Tiefenschichten, Formationen und Waren werden automatisch in den anderen Reitern dieses Logbuchs freigeschaltet.
          </div>
        </div>
      </div>
    `;
  }

  renderStatsTab() {
    const p = this.player || {};
    const bs = this.baseSystem || this.scene?.baseSystem;
    const isMars = (this.scene?.currentPlanet || bs?.currentPlanet) === 'mars';
    const st = p.stats || {};
    const disc = this.getDiscoveryStats();

    // --- Grundwerte berechnen ---
    const maxDepth = Math.floor(Math.max(st.maxDepth || 0, p.highestDepthReached || 0, Math.max(0, Math.floor(p.gy || 0))));
    const curDepth = Math.max(0, Math.floor(p.gy || 0));
    const tilesMined = Math.max(0, Math.floor(st.totalTilesMined || 0));
    const oreMap: Record<string, number> = st.totalOresMined || {};
    const toReadableChartColor = (key: string, rawColor: string | number | undefined): string => {
      if (key === 'coal') return '#788496';
      const hex = typeof rawColor === 'number'
        ? '#' + rawColor.toString(16).padStart(6, '0')
        : (rawColor || '#94a3b8');
      const m = /^#([0-9a-f]{6})$/i.exec(hex);
      if (!m) return hex;
      const r = parseInt(m[1].slice(0, 2), 16);
      const g = parseInt(m[1].slice(2, 4), 16);
      const b = parseInt(m[1].slice(4, 6), 16);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (lum < 0.22) {
        // Sehr dunkle Erzfarben (z. B. Kohle/Basalt) für dunklen Hintergrund aufhellen
        const lift = (v: number) => Math.min(255, Math.round(v + (135 - v) * 0.55));
        return `#${lift(r).toString(16).padStart(2, '0')}${lift(g).toString(16).padStart(2, '0')}${lift(b).toString(16).padStart(2, '0')}`;
      }
      return hex;
    };
    const oreDataMap = ORE_DATA as Record<string, any>;
    const oreEntries = Object.entries(oreMap)
      .filter(([key, count]) => Boolean(oreDataMap[key]) && (count || 0) > 0)
      .map(([key, count]) => {
        const meta = oreDataMap[key];
        const hex = toReadableChartColor(key, meta.color);
        return {
          key,
          name: meta.name || key,
          count: Math.floor(count),
          unitVal: meta.value || 0,
          totalVal: Math.floor(count) * (meta.value || 0),
          hex
        };
      })
      .sort((a, b) => b.count - a.count);

    const totalOres = oreEntries.reduce((s, e) => s + e.count, 0);
    const totalOreRawValue = oreEntries.reduce((s, e) => s + e.totalVal, 0);
    const wasteRock = Math.max(0, tilesMined - totalOres);
    const oreHitRate = tilesMined > 0 ? Math.min(100, (totalOres / tilesMined) * 100) : 0;
    const rockMassTons = tilesMined * 2.6; // ~2,6 t/m³ Gesteinsdichte

    const cash = Math.floor(p.cash || 0);
    const totalCash = Math.floor(Math.max(st.totalCashEarned || 0, cash));
    const totalSpent = Math.max(0, totalCash - cash);
    const avgPerBlock = tilesMined > 0 ? totalCash / tilesMined : 0;
    const avgPerOre = totalOres > 0 ? totalCash / totalOres : 0;

    // Lager- & Cargo-Werte
    const cargoList: string[] = Array.isArray(p.cargo) ? p.cargo : [];
    const cargoValue = cargoList.reduce((s: number, k: string) => s + (oreDataMap[k]?.value || 0), 0);
    const depotOres: Record<string, number> = bs?.depot?.ores || {};
    let depotCount = 0;
    let depotValue = 0;
    Object.entries(depotOres).forEach(([k, n]) => {
      const cnt = Math.floor(n || 0);
      depotCount += cnt;
      depotValue += cnt * (oreDataMap[k]?.value || 0);
    });
    const factoryProdCount = Object.values((p.factoryProducts || {}) as Record<string, number>).reduce((s, n) => s + Math.floor(n || 0), 0);

    // Fahrzeug-Ausbau (6 Achsen)
    const maxTierRef = isMars ? 15 : 10;
    const vehicleAxes = [
      { label: 'Bohrer', tier: p.drillTier || 1 },
      { label: 'Tank', tier: p.tankTier || 1 },
      { label: 'Hülle', tier: p.hullTier || 1 },
      { label: 'Fracht', tier: p.cargoTier || 1 },
      { label: 'Antrieb', tier: p.engineTier || 1 },
      { label: 'Sensor', tier: p.sensorTier || 1 }
    ];
    const avgUpgradePct = Math.round(
      (vehicleAxes.reduce((s, a) => s + Math.min(1, a.tier / maxTierRef), 0) / vehicleAxes.length) * 100
    );

    // Infrastruktur & Spielzeit
    const stations: any[] = bs?.subsurfaceStations || [];
    const repeatersPlaced = stations.filter((s: any) => s.type === 'repeater').length;
    const tubeStationsPlaced = stations.filter((s: any) => s.type === 'tube').length;
    const fuelStationsPlaced = stations.filter((s: any) => s.type === 'fuel').length;
    const factoryTier = bs?.factoryTier || 1;
    const droneBld = bs?.getDroneHangarBuilding?.();
    const powerBld = bs?.getPowerPlantBuilding?.();
    const rocketBld = bs?.getRocketBaseBuilding?.();
    const playSecs = Math.floor(st.playTimeSeconds || 0);
    const fmtPlayTime = (sec: number): string => {
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
      if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
      return `${s}s`;
    };

    const missionsDone = st.missionsCompleted || 0;
    const researchDone = st.researchCompleted || 0;
    const cachesOpened = st.cachesOpened || 0;
    const tntDetonated = st.tntDetonated || 0;
    const sonarPings = st.sonarPings || 0;
    const engineStat = p.getEngineData?.()?.stat || '14 km/h';

    // --- DIAGRAMM 1: SVG Donut-Chart (Rohstoff-Mix) ---
    const donutRadius = 42;
    const donutCirc = 2 * Math.PI * donutRadius;
    const topDonut = oreEntries.slice(0, 6);
    const otherCount = oreEntries.slice(6).reduce((s, e) => s + e.count, 0);
    const donutSegments: Array<{ key: string; name: string; count: number; hex: string }> = [...topDonut];
    if (otherCount > 0) {
      donutSegments.push({ key: '_other', name: 'Sonstige', count: otherCount, hex: '#64748b' });
    }

    let donutOffset = 0;
    const donutPathsHtml = totalOres > 0 ? donutSegments.map(seg => {
      const frac = seg.count / totalOres;
      const len = Math.max(1.5, frac * donutCirc);
      const dashArray = `${len.toFixed(2)} ${(donutCirc - len).toFixed(2)}`;
      const strokeDashoffset = (-donutOffset).toFixed(2);
      donutOffset += len;
      return `<circle cx="56" cy="56" r="${donutRadius}" fill="none" stroke="${seg.hex}" stroke-width="14" stroke-dasharray="${dashArray}" stroke-dashoffset="${strokeDashoffset}" transform="rotate(-90 56 56)" />`;
    }).join('') : `<circle cx="56" cy="56" r="${donutRadius}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="14" />`;

    const donutLegendHtml = totalOres > 0 ? donutSegments.map(seg => {
      const pct = Math.round((seg.count / totalOres) * 100);
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10.5px;">
          <span style="display:inline-flex;align-items:center;gap:6px;color:#e2e8f0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            <span style="width:8px;height:8px;border-radius:2px;background:${seg.hex};flex-shrink:0;"></span>
            <span>${seg.name}</span>
          </span>
          <span style="font-family:var(--font-mono);color:#94a3b8;font-size:10px;white-space:nowrap;">
            <strong style="color:#f8fafc;">${seg.count.toLocaleString('de-DE')}</strong> (${pct}%)
          </span>
        </div>
      `;
    }).join('') : `<div style="font-size:11px;color:#64748b;">Noch keine Erze gefördert.</div>`;

    // --- DIAGRAMM 2: SVG 6-Achsen Radar-Diagramm (Fahrzeug-Ausbau) ---
    const rCx = 92;
    const rCy = 74;
    const rMax = 48;
    const radarPt = (idx: number, ratio: number): [string, string] => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / 6;
      return [
        (rCx + Math.cos(angle) * rMax * ratio).toFixed(1),
        (rCy + Math.sin(angle) * rMax * ratio).toFixed(1)
      ];
    };
    const radarGridHtml = [0.33, 0.66, 1.0].map(r => {
      const pts = [0, 1, 2, 3, 4, 5].map(i => radarPt(i, r).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="rgba(255,255,255,${r === 1 ? '0.16' : '0.07'})" stroke-width="1" />`;
    }).join('');
    const radarAxesHtml = [0, 1, 2, 3, 4, 5].map(i => {
      const [x2, y2] = radarPt(i, 1);
      return `<line x1="${rCx}" y1="${rCy}" x2="${x2}" y2="${y2}" stroke="rgba(255,255,255,0.08)" stroke-width="1" />`;
    }).join('');
    const radarDataPts = vehicleAxes.map((a, i) => radarPt(i, Math.max(0.12, Math.min(1, a.tier / maxTierRef))));
    const radarPoly = radarDataPts.map(pt => pt.join(',')).join(' ');
    const radarDotsHtml = radarDataPts.map(([x, y]) =>
      `<circle cx="${x}" cy="${y}" r="3" fill="var(--color-primary, #FA9549)" stroke="#0b0e12" stroke-width="1.2" />`
    ).join('');
    const radarLabelsHtml = vehicleAxes.map((a, i) => {
      const [lx, ly] = radarPt(i, 1.28);
      const anchor = i === 0 || i === 3 ? 'middle' : (i === 1 || i === 2 ? 'start' : 'end');
      const dx = i === 1 || i === 2 ? 4 : (i === 4 || i === 5 ? -4 : 0);
      const dy = i === 0 ? -2 : (i === 3 ? 6 : 3);
      return `<text x="${(parseFloat(lx) + dx).toFixed(1)}" y="${(parseFloat(ly) + dy).toFixed(1)}" text-anchor="${anchor}" fill="#cbd5e1" font-size="9.5" font-weight="700">${a.label} <tspan fill="var(--color-primary, #FA9549)" font-family="monospace">T${a.tier}</tspan></text>`;
    }).join('');

    // --- DIAGRAMM 3: Geologisches Tiefenprofil (Schichten-Balken) ---
    const strata = isMars ? MARS_GEOLOGICAL_LAYERS : GEOLOGICAL_LAYERS;
    const maxScaleDepth = isMars ? 1800 : 1600;
    const depthMarkerPct = Math.max(0, Math.min(100, (maxDepth / maxScaleDepth) * 100));
    const strataBarHtml = strata.map((layer, idx) => {
      const nextMin = strata[idx + 1]?.minDepth ?? maxScaleDepth;
      const span = Math.max(60, Math.min(maxScaleDepth, nextMin) - layer.minDepth);
      const widthPct = (span / maxScaleDepth) * 100;
      const reached = maxDepth >= layer.minDepth;
      return `
        <div title="${reached ? `${layer.name} (${layer.depthRange})` : '??? (Unentdeckte Schicht)'}" style="
          width: ${widthPct.toFixed(2)}%;
          height: 100%;
          background: ${reached ? (layer.color || '#475569') : '#1e293b'};
          opacity: ${reached ? '0.92' : '0.35'};
          border-right: 1px solid rgba(0,0,0,0.45);
          box-sizing: border-box;
        "></div>
      `;
    }).join('');

    const reachedLayersCount = strata.filter(layer => maxDepth >= layer.minDepth).length;
    const strataChipsHtml = strata.map(layer => {
      const reached = maxDepth >= layer.minDepth;
      return `
        <span style="display:inline-flex;align-items:center;gap:4px;font-size:9.5px;padding:2px 6px;border-radius:4px;background:${reached ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.02)'};color:${reached ? '#e2e8f0' : '#475569'};border:1px solid ${reached ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.04)'};">
          <span style="width:6px;height:6px;border-radius:50%;background:${reached ? (layer.color || '#64748b') : '#334155'};"></span>
          <span>${reached ? layer.name : '???'}</span>
        </span>
      `;
    }).join('');

    // --- DIAGRAMM 4: Horizontales Balkendiagramm (Erze nach Menge & Wert) ---
    const maxOreCount = oreEntries.length > 0 ? oreEntries[0].count : 1;
    const oreBarsHtml = oreEntries.length > 0 ? oreEntries.map(e => {
      const barPct = Math.max(4, Math.round((e.count / maxOreCount) * 100));
      const sharePct = totalOres > 0 ? ((e.count / totalOres) * 100).toFixed(1) : '0.0';
      return `
        <div style="display:flex;flex-direction:column;gap:3px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10.5px;">
            <span style="display:inline-flex;align-items:center;gap:6px;color:#f1f5f9;font-weight:700;">
              ${oreIcon(e.key, 15)}
              <span>${e.name}</span>
            </span>
            <span style="font-family:var(--font-mono);font-size:10px;color:#94a3b8;display:inline-flex;gap:10px;">
              <span><strong style="color:#f8fafc;">${e.count.toLocaleString('de-DE')}×</strong> (${sharePct}%)</span>
              <span style="color:#34d399;min-width:68px;text-align:right;">≈ €${e.totalVal.toLocaleString('de-DE')}</span>
            </span>
          </div>
          <div style="height:6px;background:rgba(0,0,0,0.5);border-radius:99px;overflow:hidden;">
            <div style="width:${barPct}%;height:100%;background:${e.hex};border-radius:99px;"></div>
          </div>
        </div>
      `;
    }).join('') : `<div style="font-size:11px;color:#64748b;padding:8px 0;">Noch keine Erze gefördert – starte deinen Bohrer im Schacht!</div>`;

    // Helper für Detail-Zeilen
    const mkRow = (label: string, val: string, accent = '#f8fafc'): string => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.04);font-size:10.5px;">
        <span style="color:#94a3b8;">${label}</span>
        <strong style="color:${accent};font-family:var(--font-mono);font-size:10.5px;text-align:right;font-variant-numeric:tabular-nums;">${val}</strong>
      </div>
    `;

    const mkKpi = (title: string, mainVal: string, subVal: string, iconName: string, color: string): string => `
      <div style="background:rgba(11,14,18,0.78);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:9px 11px;display:flex;flex-direction:column;gap:3px;">
        <div style="display:flex;align-items:center;justify-content:space-between;color:#94a3b8;font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;">
          <span>${title}</span>
          <span style="color:${color};">${icon(iconName, '', 13)}</span>
        </div>
        <div style="font-size:16px;font-weight:800;color:#f8fafc;font-family:var(--font-mono);font-variant-numeric:tabular-nums;line-height:1.2;">${mainVal}</div>
        <div style="font-size:9.5px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${subVal}</div>
      </div>
    `;

    const hasDiscoveredCache = cachesOpened > 0 || !!p.discoveredSpecialTiles?.has?.('tile_cache');
    const hasUsedTnt = tntDetonated > 0 || !!p.hasPurchasedDynamite || (p.gadgets?.dynamite || 0) > 0 || (p.researchedTnt || 1) > 1;
    const hasTubeKnowledge = tubeStationsPlaced > 0 || (p.gadgets?.station_tube || 0) > 0 || !!p.researchedTubeStation;
    const hasFuelKnowledge = fuelStationsPlaced > 0 || (p.gadgets?.station_fuel || 0) > 0 || !!p.researchedFuelStation;
    const totalStoredValue = depotValue + cargoValue;

    return `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <!-- 1. KPI-Übersicht (8 Karten – 4x2 Raster voll belegt) -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(145px, 1fr));gap:8px;">
          ${mkKpi('Rekordtiefe', `${maxDepth.toLocaleString('de-DE')} m`, `Aktuell: ${curDepth} m · ${reachedLayersCount}/${strata.length} Schichten`, 'arrow-down-to-line', '#38bdf8')}
          ${mkKpi('Gesamtumsatz', `€${totalCash.toLocaleString('de-DE')}`, `Kontostand: €${cash.toLocaleString('de-DE')}`, 'coins', '#34d399')}
          ${mkKpi('Geförderte Erze', totalOres.toLocaleString('de-DE'), `Trefferquote: ${oreHitRate.toFixed(1)}% · ${oreEntries.length} Sorten`, 'gem', '#f59e0b')}
          ${mkKpi('Abgebautes Gestein', tilesMined.toLocaleString('de-DE'), `≈ ${Math.round(rockMassTons).toLocaleString('de-DE')} t (${tilesMined.toLocaleString('de-DE')} m³)`, 'pickaxe', '#a78bfa')}
          ${mkKpi('Karriere', `Lv. ${p.level || 1}`, `${p.getRankName?.() || 'Bergbau-Neuling'}`, 'award', '#fbbf24')}
          ${mkKpi('Einsätze & Zeit', `${missionsDone + researchDone}`, `Spielzeit: ${fmtPlayTime(playSecs)}`, 'clock', '#fb7185')}
          ${mkKpi('Lager- & Frachtwert', `€${totalStoredValue.toLocaleString('de-DE')}`, `Depot: ${depotCount} · Fracht: ${cargoList.length}/${p.maxCargo || 12}`, 'warehouse', '#22d3ee')}
          ${mkKpi('Fortschritt', `${disc.progressPercent}%`, `${disc.totalDiscovered}/${disc.totalDiscoverables} entdeckt · Ausbau ${avgUpgradePct}%`, 'compass', 'var(--color-primary)')}
        </div>

        <!-- 2. Diagramme: Donut (Rohstoff-Mix) + Radar (Fahrzeug-Profil) -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(250px, 1fr));gap:10px;">
          <!-- Donut Chart -->
          <div style="background:rgba(11,14,18,0.75);border:1px solid rgba(255,255,255,0.08);border-radius:11px;padding:12px 13px;display:flex;flex-direction:column;gap:10px;">
            <div style="font-size:10.5px;font-weight:800;color:#cbd5e1;text-transform:uppercase;letter-spacing:0.06em;display:flex;align-items:center;gap:6px;">
              ${icon('pie-chart', '', 13)}
              <span>Rohstoff-Verteilung</span>
            </div>
            <div style="display:flex;align-items:center;gap:14px;">
              <svg width="112" height="112" viewBox="0 0 112 112" style="flex-shrink:0;">
                ${donutPathsHtml}
                <text x="56" y="53" text-anchor="middle" fill="#f8fafc" font-size="14" font-weight="800" font-family="monospace">${totalOres > 9999 ? `${(totalOres / 1000).toFixed(1)}k` : totalOres}</text>
                <text x="56" y="66" text-anchor="middle" fill="#64748b" font-size="8.5" font-weight="700">ERZE</text>
              </svg>
              <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;">
                ${donutLegendHtml}
              </div>
            </div>
          </div>

          <!-- Radar Chart -->
          <div style="background:rgba(11,14,18,0.75);border:1px solid rgba(255,255,255,0.08);border-radius:11px;padding:12px 13px;display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <span style="font-size:10.5px;font-weight:800;color:#cbd5e1;text-transform:uppercase;letter-spacing:0.06em;display:inline-flex;align-items:center;gap:6px;">
                ${icon('radar', '', 13)}
                <span>Fahrzeug-Ausbauprofil</span>
              </span>
              <span style="font-size:10px;font-family:var(--font-mono);color:var(--color-primary);font-weight:800;">${avgUpgradePct}%</span>
            </div>
            <div style="display:flex;justify-content:center;">
              <svg width="224" height="148" viewBox="-20 0 224 148" style="max-width:100%;height:auto;overflow:visible;">
                ${radarGridHtml}
                ${radarAxesHtml}
                <polygon points="${radarPoly}" fill="rgba(var(--color-primary-rgb, 250, 149, 73), 0.24)" stroke="var(--color-primary, #FA9549)" stroke-width="2" />
                ${radarDotsHtml}
                ${radarLabelsHtml}
              </svg>
            </div>
          </div>
        </div>

        <!-- 3. Geologisches Tiefenprofil -->
        <div style="background:rgba(11,14,18,0.75);border:1px solid rgba(255,255,255,0.08);border-radius:11px;padding:12px 13px;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="font-size:10.5px;font-weight:800;color:#cbd5e1;text-transform:uppercase;letter-spacing:0.06em;display:inline-flex;align-items:center;gap:6px;">
              ${icon('layers', '', 13)}
              <span>Geologisches Tiefenprofil</span>
            </span>
            <span style="font-size:10px;font-family:var(--font-mono);color:#38bdf8;font-weight:700;">Rekord: ${maxDepth} m · ${reachedLayersCount}/${strata.length} Schichten</span>
          </div>
          <div style="position:relative;height:18px;border-radius:6px;overflow:hidden;display:flex;background:#090c10;border:1px solid rgba(255,255,255,0.1);">
            ${strataBarHtml}
            <div style="position:absolute;top:0;bottom:0;left:${depthMarkerPct.toFixed(1)}%;width:2px;background:#ffffff;box-shadow:0 0 8px #ffffff;pointer-events:none;"></div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${strataChipsHtml}
          </div>
        </div>

        <!-- 4. Balkendiagramm: Fördermenge & Rohwert pro Erzsorte -->
        <div style="background:rgba(11,14,18,0.75);border:1px solid rgba(255,255,255,0.08);border-radius:11px;padding:12px 13px;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="font-size:10.5px;font-weight:800;color:#cbd5e1;text-transform:uppercase;letter-spacing:0.06em;display:inline-flex;align-items:center;gap:6px;">
              ${icon('bar-chart-2', '', 13)}
              <span>Förderbilanz nach Erzsorte</span>
            </span>
            <span style="font-size:10px;font-family:var(--font-mono);color:#34d399;font-weight:700;">Rohwert gesamt: €${totalOreRawValue.toLocaleString('de-DE')}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${oreBarsHtml}
          </div>
        </div>

        <!-- 5. Umfassende Detail-Statistiken (4 Kategorien, spoilerfrei) -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(245px, 1fr));gap:10px;">
          <!-- Geologie & Abbau -->
          <div style="background:rgba(11,14,18,0.72);border:1px solid rgba(255,255,255,0.07);border-radius:11px;padding:11px 13px;display:flex;flex-direction:column;gap:4px;">
            <div style="font-size:10px;font-weight:800;color:#a78bfa;text-transform:uppercase;letter-spacing:0.07em;margin-bottom:4px;display:flex;align-items:center;gap:5px;">
              ${icon('mountain', '', 12)} Geologie &amp; Abbau
            </div>
            ${mkRow('Abgebaute Blöcke', tilesMined.toLocaleString('de-DE'))}
            ${mkRow('Taubes Gestein', wasteRock.toLocaleString('de-DE'))}
            ${mkRow('Erz-Blöcke gefördert', totalOres.toLocaleString('de-DE'), '#f59e0b')}
            ${mkRow('Erz-Trefferquote', `${oreHitRate.toFixed(1)} %`, '#fbbf24')}
            ${mkRow('Ausgehobenes Volumen', `${tilesMined.toLocaleString('de-DE')} m³`)}
            ${mkRow('Bewegte Gesteinsmasse', `${Math.round(rockMassTons).toLocaleString('de-DE')} t`)}
            ${mkRow('Entdeckte Erzarten', `${p.discoveredOres ? p.discoveredOres.size : 0} Sorten`)}
            ${mkRow('Entdeckungsquote Logbuch', `${disc.progressPercent} % (${disc.totalDiscovered}/${disc.totalDiscoverables})`, 'var(--color-primary)')}
            ${(() => {
              if (!hasDiscoveredCache) return mkRow('Unbekannter Fund', '???', '#475569');
              const ft = st.fossilsByType || {};
              const parts = [];
              if (ft.ammonite > 0) parts.push(`${ft.ammonite} Ammonit`);
              if (ft.trilobite > 0) parts.push(`${ft.trilobite} Trilobit`);
              if (ft.amber > 0) parts.push(`${ft.amber} Bernstein`);
              const detail = parts.length > 0 ? `${cachesOpened.toLocaleString('de-DE')} (${parts.join(' · ')})` : cachesOpened.toLocaleString('de-DE');
              return mkRow('Gefundene Fossilien', detail, '#e7dec8');
            })()}
            ${hasUsedTnt ? mkRow('Gezündetes TNT', tntDetonated.toLocaleString('de-DE')) : mkRow('Sprengtechnik', '???', '#475569')}
            ${mkRow('Seismische Sonar-Pings', sonarPings.toLocaleString('de-DE'))}
          </div>

          <!-- Finanzen & Lager -->
          <div style="background:rgba(11,14,18,0.72);border:1px solid rgba(255,255,255,0.07);border-radius:11px;padding:11px 13px;display:flex;flex-direction:column;gap:4px;">
            <div style="font-size:10px;font-weight:800;color:#34d399;text-transform:uppercase;letter-spacing:0.07em;margin-bottom:4px;display:flex;align-items:center;gap:5px;">
              ${icon('coins', '', 12)} Finanzen &amp; Lagerbestand
            </div>
            ${mkRow('Gesamtumsatz', `€${totalCash.toLocaleString('de-DE')}`, '#34d399')}
            ${mkRow('Aktueller Kontostand', `€${cash.toLocaleString('de-DE')}`)}
            ${mkRow('Investiertes Kapital', `€${totalSpent.toLocaleString('de-DE')}`, '#fbbf24')}
            ${mkRow('Ø Erlös pro Block', `€${avgPerBlock.toFixed(1)}`)}
            ${mkRow('Ø Erlös pro Erz', `€${avgPerOre.toFixed(0)}`)}
            ${mkRow('Rohwert aller Förderungen', `€${totalOreRawValue.toLocaleString('de-DE')}`)}
            ${mkRow('Depot-Lagerbestand', `${depotCount.toLocaleString('de-DE')} Erze`)}
            ${mkRow('Geschätzter Depot-Wert', `€${depotValue.toLocaleString('de-DE')}`, '#38bdf8')}
            ${mkRow('Aktuelle Fahrzeug-Fracht', `${cargoList.length} / ${p.maxCargo || 12} (€${cargoValue.toLocaleString('de-DE')})`)}
            ${mkRow('Fabrik-Waren auf Lager', `${factoryProdCount.toLocaleString('de-DE')} Stk.`)}
          </div>

          <!-- Fahrzeug & Technik -->
          <div style="background:rgba(11,14,18,0.72);border:1px solid rgba(255,255,255,0.07);border-radius:11px;padding:11px 13px;display:flex;flex-direction:column;gap:4px;">
            <div style="font-size:10px;font-weight:800;color:var(--color-primary);text-transform:uppercase;letter-spacing:0.07em;margin-bottom:4px;display:flex;align-items:center;gap:5px;">
              ${icon('wrench', '', 12)} Fahrzeug &amp; Technik
            </div>
            ${mkRow('Rufzeichen', p.customization?.callsign || 'VEIN-01', 'var(--color-primary)')}
            ${mkRow('Gesamtausbaugrad', `${avgUpgradePct} %`)}
            ${mkRow('Bohrer-Stufe & Kraft', `T${p.drillTier || 1} (${Math.round(p.drillPower || 38)} DPS)`)}
            ${mkRow('Tank-Stufe & Volumen', `T${p.tankTier || 1} (${Math.round(p.maxFuel || 60)} L)`)}
            ${mkRow('Hüllen-Stufe & Panzerung', `T${p.hullTier || 1} (${Math.round(p.maxHull || 100)} HP)`)}
            ${mkRow('Frachtraum-Stufe', `T${p.cargoTier || 1} (${p.maxCargo || 12} Plätze)`)}
            ${mkRow('Antrieb & Tempo', `T${p.engineTier || 1} (${engineStat})`)}
            ${mkRow('Sensor & Reichweite', `T${p.sensorTier || 1} (${(p.sensorRadius || 1.8).toFixed(1)} m)`)}
            ${hasUsedTnt ? mkRow('TNT-Sprengstufe', `Stufe ${p.researchedTnt || 1}`) : mkRow('Sprengmodul', '???', '#475569')}
            ${mkRow('Aktive Versicherung', p.activeInsurance ? (p.activeInsurance.name || 'Aktiv') : 'Keine')}
          </div>

          <!-- Basis, Infrastruktur & Karriere -->
          <div style="background:rgba(11,14,18,0.72);border:1px solid rgba(255,255,255,0.07);border-radius:11px;padding:11px 13px;display:flex;flex-direction:column;gap:4px;">
            <div style="font-size:10px;font-weight:800;color:#38bdf8;text-transform:uppercase;letter-spacing:0.07em;margin-bottom:4px;display:flex;align-items:center;gap:5px;">
              ${icon('building-2', '', 12)} Basis &amp; Infrastruktur
            </div>
            ${mkRow('Aktive Spielzeit', fmtPlayTime(playSecs), '#38bdf8')}
            ${mkRow('Erfüllte Konzern-Aufträge', missionsDone.toLocaleString('de-DE'))}
            ${mkRow('Geologen-Proben geliefert', researchDone.toLocaleString('de-DE'))}
            ${mkRow('Fabrik-Ausbaustufe', `Stufe ${factoryTier} / 5`)}
            ${droneBld?.isBuilt ? mkRow('Drohnen-Hangar', `Stufe ${droneBld.tier || 1} (${droneBld.tier || 1} Drohnen)`) : mkRow('Basis-Erweiterung I', '???', '#475569')}
            ${powerBld?.isBuilt ? mkRow('Kraftwerk', `Stufe ${powerBld.tier || 1} (${powerBld.powerMode || 'grid'})`) : mkRow('Basis-Erweiterung II', '???', '#475569')}
            ${rocketBld?.isBuilt ? mkRow('Raketen-Startbasis', 'Einsatzbereit', '#34d399') : mkRow('Großprojekt', '???', '#475569')}
            ${mkRow('VEIN-Link Repeater', `${repeatersPlaced} im Schacht`)}
            ${hasTubeKnowledge ? mkRow('Förderstationen (Schacht)', `${tubeStationsPlaced} aktiv`) : mkRow('Schacht-Anlage I', '???', '#475569')}
            ${hasFuelKnowledge ? mkRow('Tankanlagen (Schacht)', `${fuelStationsPlaced} aktiv`) : mkRow('Schacht-Anlage II', '???', '#475569')}
          </div>
        </div>
      </div>
    `;
  }
}
