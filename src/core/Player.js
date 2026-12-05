/**
 * Player.js
 * Verwaltet das Bergbau-Fahrzeug mit dynamischer Ausrichtung (Bohrkopf in Fahrtrichtung),
 * Fahren nach oben, automatischem Auftanken in der Basis, XP- & Level-System.
 */

import Phaser from 'phaser';
import { TILE_SIZE, ORE_DATA } from './GridSystem.js';
import { soundFx } from './SoundEffects.js';
import { FACTORY_PRODUCTS, GEOLOGIST_QUESTS, getRefinedOreNetValue, isModalActive, HANGAR_TIERS, DRILL_DPS, DRILL_TIERS } from './BaseSystem.js';

export const PLAYER_STATES = {
  IDLE: 'idle',
  MOVING: 'moving',
  FLYING: 'flying',
  DRILLING: 'drilling',
  DOCKING: 'docking'
};

export const RANK_NAMES = [
  'Novize',
  'Schürfer',
  'Tiefen-Geologe',
  'Basalt-Pionier',
  'Kern-Ingenieur',
  'Magma-Schürfer',
  'Kavitations-Experte',
  'Urgestein-Meister',
  'Quanten-Architekt',
  'Meister der Tiefe',
  'Astro-Geologe',
  'Orbital-Pionier',
  'Kosmos-Ingenieur',
  'Sternen-Navigator',
  'Interplanetarer Kommandant',
  'Mars-Kolonist',
  'Pulsar-Bezwinger',
  'Quasar-Entdecker',
  'Supernova-Legende',
  'Herrscher des Universums'
];

export const LEVEL_BONUS_REWARDS = {
  2: 150,
  3: 350,
  4: 750,
  5: 1500,
  6: 2500,
  7: 4000,
  8: 6000,
  9: 9000,
  10: 25000,
  11: 180000,
  12: 320000,
  13: 550000,
  14: 900000,
  15: 1500000,
  16: 2200000,
  17: 3000000,
  18: 4000000,
  19: 5500000,
  20: 7500000
};

export const VEHICLE_PAINTS = [
  { id: 'default', name: 'Industrie-Gelb', hex: '#FBBF24', tint: null, cost: 0 },
  { id: 'vein_orange', name: 'VEIN-Orange', hex: '#FA9549', tint: 0xFA9549, cost: 0 },
  { id: 'stealth', name: 'Stealth-Grau', hex: '#94A3B8', tint: 0x94A3B8, cost: 500 },
  { id: 'ares_red', name: 'Ares-Rot', hex: '#F87171', tint: 0xF87171, cost: 1200 },
  { id: 'polar_white', name: 'Polar-Weiß', hex: '#F1F5F9', tint: 0xF1F5F9, cost: 2000 },
  { id: 'gold', name: 'Gold-Edition', hex: '#FDE047', tint: 0xFDE047, cost: 8000 }
];

export const LIGHT_STYLES = [
  { id: 'halogen', name: 'Halogen', hex: '#FFE8B6', tint: 0xFFE8B6 },
  { id: 'led', name: 'LED-Weiß', hex: '#E0F2FE', tint: 0xE0F2FE }
];

export const TABLET_THEMES = [
  { id: 'orange', name: 'VEIN Orange', hex: '#FA9549', rgb: '250, 149, 73' },
  { id: 'cyan', name: 'Ares Cyan', hex: '#22D3EE', rgb: '34, 211, 238' },
  { id: 'emerald', name: 'Phosphor Grün', hex: '#10B981', rgb: '16, 185, 129' }
];

export const TANK_TIERS = [
  { tier: 1, name: 'Standard-Tank', maxFuel: 60, stat: '60 L', cost: 0, comp: null, mountComps: null, level: 1, desc: 'Solider Basis-Treibstofftank für die ersten Schacht-Expeditionen.' },
  { tier: 2, name: 'Kerosin-Tank Mk.II', maxFuel: 95, stat: '95 L', cost: 450, comp: null, mountComps: null, level: 1, desc: 'Erhöht Treibstoff auf 95 Liter und senkt Verbrauch um 12%.' },
  { tier: 3, name: 'Spartriebwerk Mk.III', maxFuel: 140, stat: '140 L', cost: 2200, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }], level: 1, desc: 'Erhöht Treibstoff auf 140 Liter und spart 20% Kerosin.' },
  { tier: 4, name: 'Dual-Injektor Mk.IV', maxFuel: 195, stat: '195 L', cost: 7200, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 2, desc: 'Verbessert Steigflug-Effizienz mit Hochdruck-Injektoren (195 L).' },
  { tier: 5, name: 'Kompressions-Tank Mk.V', maxFuel: 260, stat: '260 L', cost: 18000, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 2, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 3, desc: 'Hochfeste Legierung erlaubt 260 Liter Treibstoffkapazität.' },
  { tier: 6, name: 'Turbo-Booster Mk.VI', maxFuel: 350, stat: '350 L', cost: 42000, comp: null, mountComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 4, desc: 'Großer 350L Tank für tiefe Expeditionen.' },
  { tier: 7, name: 'Fusions-Zelle Mk.VII', maxFuel: 480, stat: '480 L', cost: 88000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 5, desc: 'Hocheffizienter Fusions-Antrieb mit 480 Litern Kapazität.' },
  { tier: 8, name: 'Plasma-Injektor Mk.VIII', maxFuel: 650, stat: '650 L', cost: 185000, comp: null, mountComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 6, desc: 'Plasmagespeister 650L Tank mit geringstem Kerosinverbrauch.' },
  { tier: 9, name: 'Dunkelfeld-Speicher Mk.IX', maxFuel: 880, stat: '880 L', cost: 360000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 2, source: 'Fabrik' }], level: 8, desc: 'Hochenergie-Tank für ausgedehnte Tiefen-Expeditionen.' },
  { tier: 10, name: 'Quanten-Ionen-Matrix X', maxFuel: 1250, stat: '1250 L', cost: 740000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Ultimative 1250L Quantenmatrix mit nahezu unschöpflichem Schub.' },
  { tier: 11, name: 'Vakuum-Thermospeicher Mk.XI', maxFuel: 1850, stat: '1.850 L', cost: 780000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Mehrwandig isolierter Kryobehälter schützt Kerosin und Synthesegase vor der eisigen Marsatmosphäre.' },
  { tier: 12, name: 'Hyperbar-Druckreservoir Mk.XII', maxFuel: 2700, stat: '2.700 L', cost: 1430000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Extrem verstärkter Reaktionszylinder fasst riesige Mengen verdichteten Hochenergie-Treibstoffs.' },
  { tier: 13, name: 'Magneto-Plasmakammer Mk.XIII', maxFuel: 4000, stat: '4.000 L', cost: 2600000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Magnetisch stabilisierter Plasmakern garantiert maximale Energieausbeute und extreme Reichweiten.' },
  { tier: 14, name: 'Singularitäts-Synthesematrix Apex', maxFuel: 6000, stat: '6.000 L', cost: 4700000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Autonome Raumzeit-Kompression erzeugt kontinuierlich Treibstoff – nahezu unerschöpfliche Energiereserven.' },
  { tier: 15, name: 'Nullpunkt-Vakuum-Extraktor Omega', maxFuel: 10000, stat: '10.000 L', cost: 8500000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Zieht kontinuierlich Quantenfluktuationen aus dem Vakuum. Nahezu unendliche Reichweite für die entlegensten Tiefen.' }
];

export const HULL_TIERS = [
  { tier: 1, name: 'Leichtmetall-Gehäuse', shortName: 'Leichtmetall', maxHull: 50, stat: '50 HP', cost: 0, comp: null, mountComps: null, level: 1, desc: 'Dünnes Basis-Chassis für oberflächennahe Schürfungen. Vorsicht vor Reibung und Erschütterungen!' },
  { tier: 2, name: 'Kevlar-Verbundschutz Mk.II', shortName: 'Kevlar Mk.II', maxHull: 90, stat: '90 HP', cost: 820, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }], level: 1, desc: 'Verstärkte Verbundstruktur gegen Steinschlag, Druckwellen und Hitze.' },
  { tier: 3, name: 'Gehärtetes Stahl-Chassis Mk.III', shortName: 'Stahl Mk.III', maxHull: 150, stat: '150 HP', cost: 2800, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }, { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }], level: 1, desc: 'Widerstandsfähiger Gehäuseschutz für tiefere Schiefer- und Granitschichten.' },
  { tier: 4, name: 'Titan-Panzergehäuse Mk.IV', shortName: 'Titan Mk.IV', maxHull: 240, stat: '240 HP', cost: 7800, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 2, desc: 'Widersteht hohem Gesteinsdruck und Reibungshitze.' },
  { tier: 5, name: 'Magma-Hitzeschild Mk.V', shortName: 'Hitzeschild Mk.V', maxHull: 350, stat: '350 HP', cost: 19000, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 2, source: 'Fabrik' }], level: 3, desc: 'Schützt das Gehäuse vor extremen Tiefentemperaturen und Erschütterungen.' },
  { tier: 6, name: 'Schwere Verbundpanzerung Mk.VI', shortName: 'Verbund Mk.VI', maxHull: 500, stat: '500 HP', cost: 43000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 4, desc: 'Extrem schlagfester Case-Schutz für härtestes Basaltgestein.' },
  { tier: 7, name: 'Kraftfeld-Deflektor Mk.VII', shortName: 'Deflektor Mk.VII', maxHull: 700, stat: '700 HP', cost: 88000, comp: null, mountComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 2, source: 'Geologe' }], level: 5, desc: 'Aktives Energieschild fängt Reibungsenergie ab und stärkt das Gehäuse.' },
  { tier: 8, name: 'Nanit-Matrix-Chassis Mk.VIII', shortName: 'Nanit Mk.VIII', maxHull: 950, stat: '950 HP', cost: 185000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 6, desc: 'Hochdichtes Naniten-Verbundgehäuse für maximale Tiefen-Integrität.' },
  { tier: 9, name: 'Adamantit-Panzer Mk.IX', shortName: 'Adamantit Mk.IX', maxHull: 1250, stat: '1250 HP', cost: 370000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 2, source: 'Fabrik' }, { key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }], level: 8, desc: 'Unerreichte Dichte schützt zuverlässig gegen Einstürze im Urgestein.' },
  { tier: 10, name: 'Quanten-Aura-Chassis X', shortName: 'Quanten-Aura X', maxHull: 1600, stat: '1600 HP', cost: 740000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Permanentes quantenmechanisches Schutzfeld für tiefste Kernzonen.' },
  { tier: 11, name: 'Ablative Stoßwellen-Panzerung Mk.XI', shortName: 'Stoßwellen-Panzer', maxHull: 2400, stat: '2.400 HP', cost: 780000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Mehrlagige Wabenstruktur absorbiert gewaltigste Steinschläge und Druckstöße im Schacht.' },
  { tier: 12, name: 'Thermoschock-Verbundmatrix Mk.XII', shortName: 'Verbundmatrix', maxHull: 3800, stat: '3.800 HP', cost: 1430000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Speziell vergütete Hochtemperatur-Strukturpanzerung trotzt tektonischem Druck und Reibungshitze.' },
  { tier: 13, name: 'Resonanz-Deflektionsschild Mk.XIII', shortName: 'Deflektionsschild', maxHull: 5800, stat: '5.800 HP', cost: 2600000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Aktive kinetische Dämpfungsfelder leiten Aufprallenergien und Gesteinsrutsche sofort ab.' },
  { tier: 14, name: 'Monolithische Aegis-Hülle Apex', shortName: 'Aegis-Monolith', maxHull: 9000, stat: '9.000 HP', cost: 4700000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Nahezu unzerstörbare Titan-Verbundhülle widersteht selbst schwersten Einstürzen tief im Planetenkern.' },
  { tier: 15, name: 'Transdimensionale Barriere Omega', shortName: 'Trans-Barriere', maxHull: 15000, stat: '15.000 HP', cost: 8500000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Phasenverschobenes Energiefeld: Schläge und Erschütterungen werden in den Hyperraum abgeleitet – schier unzerstörbar.' }
];

export const ENGINE_TIERS = [
  { tier: 1, name: 'Standard-Raupenfahrwerk', stat: '14 km/h', moveDuration: 230, flightSpeed: 140, cost: 0, comp: null, mountComps: null, level: 1, desc: 'Sicheres Basis-Fahrwerk für solide Schachtmanöver.' },
  { tier: 2, name: 'Verstärkte Getriebe Mk.II', stat: '16 km/h', moveDuration: 205, flightSpeed: 155, cost: 880, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }], level: 1, desc: 'Kürzere Schaltzeiten beschleunigen Kriechgang und Steigflug.' },
  { tier: 3, name: 'Hydraulik-Raupen Mk.III', stat: '19 km/h', moveDuration: 180, flightSpeed: 175, cost: 3200, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 1, desc: 'Flüssigere Kettenbewegungen und mehr Schubdüsengeschwindigkeit.' },
  { tier: 4, name: 'Hochdruck-Turbine Mk.IV', stat: '22 km/h', moveDuration: 155, flightSpeed: 200, cost: 8500, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'silver_coil', name: 'Silber-Spule', count: 1, source: 'Fabrik' }], level: 2, desc: 'Kraftvoller Vortrieb im Schacht und schnellerer Aufstieg.' },
  { tier: 5, name: 'Titan-Kettenantrieb Mk.V', stat: '26 km/h', moveDuration: 135, flightSpeed: 230, cost: 21000, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 1, source: 'Fabrik' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 3, desc: 'Geringerer Rollwiderstand und kräftige Schwebetriebwerke.' },
  { tier: 6, name: 'Vektor-Booster Mk.VI', stat: '30 km/h', moveDuration: 115, flightSpeed: 265, cost: 47000, comp: null, mountComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 4, desc: 'Schnelle Manövrierfähigkeit im Gestein und hoher Schwebespeed.' },
  { tier: 7, name: 'Magnet-Levitation Mk.VII', stat: '35 km/h', moveDuration: 98, flightSpeed: 305, cost: 95000, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 2, source: 'Fabrik' }, { key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }], level: 5, desc: 'Magnetschwebende Fahrwerkssegmente für rasantes Gleiten.' },
  { tier: 8, name: 'Quanten-Gravitationsantrieb Mk.VIII', stat: '40 km/h', moveDuration: 82, flightSpeed: 350, cost: 200000, comp: null, mountComps: [{ key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 6, desc: 'Krümmt das Schwerefeld für blitzschnelle Fortbewegung.' },
  { tier: 9, name: 'Impuls-Vortex-Schub Mk.IX', stat: '46 km/h', moveDuration: 68, flightSpeed: 400, cost: 395000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 8, desc: 'Subatomare Schubdüsen für unvergleichliche Wendigkeit.' },
  { tier: 10, name: 'Chrono-Tachyonen-Antrieb X', stat: '52 km/h', moveDuration: 55, flightSpeed: 460, cost: 780000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Höchstgeschwindigkeit im Erdreich und schwebende Schwerelosigkeit.' },
  { tier: 11, name: 'Exo-Rocker-Bogie-Fahrwerk Mk.XI', stat: '62 km/h', moveDuration: 42, flightSpeed: 520, cost: 780000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Aerodynamisch gelagertes 6-Rad-System meistert steilste Kraterkanten und Schachtsteigungen mit Leichtigkeit.' },
  { tier: 12, name: 'Vektor-Ionen-Schubdüsen Mk.XII', stat: '75 km/h', moveDuration: 30, flightSpeed: 600, cost: 1430000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Präzise gesteuerte Ionen-Booster beschleunigen Kriechgang und Steigflug auf Rekordwerte.' },
  { tier: 13, name: 'Kinetischer Impuls-Levitator Mk.XIII', stat: '90 km/h', moveDuration: 22, flightSpeed: 700, cost: 2600000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Reibungsfreie Schwebekissen gleiten blitzschnell und erschütterungsfrei durch engste Stollen.' },
  { tier: 14, name: 'Suborbitaler Tachyonen-Antrieb Apex', stat: '110 km/h', moveDuration: 15, flightSpeed: 820, cost: 4700000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Trägheitslose Höchstgeschwindigkeit für blitzschnelles Manövrieren in allen Tiefen und Sphären.' },
  { tier: 15, name: 'Antigravitations-Warpantrieb Omega', stat: '140 km/h', moveDuration: 10, flightSpeed: 1050, cost: 8500000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Verzerrt das Raumgefüge um den Rover für blitzartige Bewegung und schwebende Schwerelosigkeit im tiefsten Fels.' }
];

export const CARGO_TIERS = [
  { tier: 1, name: 'Standard-Ladebucht', maxCargo: 12, stat: '12 Plätze', cost: 0, comp: null, mountComps: null, level: 1, desc: 'Kompakter Laderaum für die ersten Bergbau-Expeditionen.' },
  { tier: 2, name: 'Erweiterte Frachtbucht Mk.II', maxCargo: 18, stat: '18 Plätze', cost: 850, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }], level: 1, desc: 'Erweitert Ladeplätze auf 18 Erze für lukrativere Tauchgänge.' },
  { tier: 3, name: 'Titan-Containermodul Mk.III', maxCargo: 25, stat: '25 Plätze', cost: 3000, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }, { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }], level: 1, desc: 'Großzügiger Frachtraum für 25 Erze.' },
  { tier: 4, name: 'Struktur-Laderaum Mk.IV', maxCargo: 34, stat: '34 Plätze', cost: 8200, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'microprocessor', name: 'Mikroprozessor', count: 1, source: 'Geologe' }], level: 2, desc: 'Hydraulische Ladeklappen bieten Platz für 34 Erze.' },
  { tier: 5, name: 'Molekular-Kompressor Mk.V', maxCargo: 45, stat: '45 Plätze', cost: 20000, comp: null, mountComps: [{ key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 3, desc: 'Hohe Packdichte erlaubt den Transport von 45 Erzen.' },
  { tier: 6, name: 'Subraum-Boxen Mk.VI', maxCargo: 58, stat: '58 Plätze', cost: 45000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 4, desc: 'Transportiert bis zu 58 Erze auf einen Schlag.' },
  { tier: 7, name: 'Tiefsee-Depot Mk.VII', maxCargo: 75, stat: '75 Plätze', cost: 92000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 2, source: 'Fabrik' }], level: 5, desc: 'Riesige Kapazität von 75 Plätzen für Edelsteine.' },
  { tier: 8, name: 'Quanten-Frachtdepot Mk.VIII', maxCargo: 95, stat: '95 Plätze', cost: 195000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 6, desc: 'Gigantischer 95-Plätze-Frachtraum für maximale Gewinne.' },
  { tier: 9, name: 'Dimensions-Kompaktor Mk.IX', maxCargo: 120, stat: '120 Plätze', cost: 385000, comp: null, mountComps: [{ key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 8, desc: 'Räumliche Kompression fasst 120 Erze im Frachtbereich.' },
  { tier: 10, name: 'Unendlicher Subraum-Bunker X', maxCargo: 150, stat: '150 Plätze', cost: 760000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Absolutes Maximum: 150 Plätze für unendliche Bergbauexpeditionen.' },
  { tier: 11, name: 'Schott-Verstärkter Bunker Mk.XI', maxCargo: 210, stat: '210 Plätze', cost: 780000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Schwerlast-Ladeschotten sichern tonnenschwere Tiefenerze bei turbulenten Bergungsmanövern.' },
  { tier: 12, name: 'Automatisches Großraumdeck Mk.XII', maxCargo: 290, stat: '290 Plätze', cost: 1430000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Integrierte Sortiergreifer und Schachtpressen maximieren das Nutzlastvolumen bei langen Expeditionen.' },
  { tier: 13, name: 'Molekular-Kompaktormodul Mk.XIII', maxCargo: 400, stat: '400 Plätze', cost: 2600000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Verdichtet mineralische Fracht molekular und schafft ungeahnten Raum für riesige Erzfunde.' },
  { tier: 14, name: 'Subdimensionaler Frachtkomplex Apex', maxCargo: 550, stat: '550 Plätze', cost: 4700000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Raumgefalteter Frachtraum der Extraklasse – schier endlose Ladekapazität für planetare Schürfzüge.' },
  { tier: 15, name: 'Interdimensionales Lager-Singulariat Omega', maxCargo: 750, stat: '750 Plätze', cost: 8500000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Faltet einen gigantischen Subraum-Pocketbereich für 750 Erze. Unbegrenzte Expeditionsfreiheit ohne Rückkehrzwang.' }
];

export const SENSOR_TIERS = [
  { tier: 1, name: 'Basis-Sonar', radius: 1.8, stat: '1.8 Kacheln', cost: 0, comp: null, mountComps: null, level: 1, desc: 'Kompakter Sensor zur Erkennung naher Erzadern.' },
  { tier: 2, name: 'Geo-Scanner Mk.II', radius: 2.4, stat: '2.4 Kacheln', cost: 780, comp: null, mountComps: [{ key: 'microprocessor', name: 'Mikroprozessor', count: 1, source: 'Geologe' }], level: 1, desc: 'Vergrößert den kreisrunden Scan-Umkreis spürbar.' },
  { tier: 3, name: 'Puls-Sonar Mk.III', radius: 3.0, stat: '3.0 Kacheln', cost: 2600, comp: null, mountComps: [{ key: 'microprocessor', name: 'Mikroprozessor', count: 1, source: 'Geologe' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 1, desc: 'Erweitert den Erfassungsbereich auf 3.0 Kacheln.' },
  { tier: 4, name: 'Spektral-Radar Mk.IV', radius: 3.7, stat: '3.7 Kacheln', cost: 7400, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 1, source: 'Fabrik' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 2, desc: 'Schwenkbarer Pylon deckt Erze in 3.7 Kacheln Umkreis auf.' },
  { tier: 5, name: 'Tiefen-Sensor Mk.V', radius: 4.5, stat: '4.5 Kacheln', cost: 18000, comp: null, mountComps: [{ key: 'spectrometer', name: 'Sensor-Spektrometer', count: 2, source: 'Geologe' }], level: 3, desc: 'Optische Linse durchdringt dicke Gesteinsschichten bis 4.5 Kacheln.' },
  { tier: 6, name: 'Sub-Terra-Scan Mk.VI', radius: 5.4, stat: '5.4 Kacheln', cost: 40000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 4, desc: 'Großer Scanradius von 5.4 Kacheln für seltene Adern.' },
  { tier: 7, name: 'Graviton-Array Mk.VII', radius: 6.4, stat: '6.4 Kacheln', cost: 84000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 5, desc: 'Erfasst 6.4 Kacheln im Umkreis auf einen Blick.' },
  { tier: 8, name: 'Quanten-Resonator Mk.VIII', radius: 7.5, stat: '7.5 Kacheln', cost: 175000, comp: null, mountComps: [{ key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }, { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 6, desc: 'Elite-Scanbereich von 7.5 Kacheln erhellt riesige Höhlen.' },
  { tier: 9, name: 'Tachyonen-Echo Mk.IX', radius: 9.0, stat: '9.0 Kacheln', cost: 350000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 8, desc: 'Subatomare Echos enthüllen Erze bis zu 9 Kacheln tief.' },
  { tier: 10, name: 'Allwissendes Omnispektrum X', radius: 11.0, stat: '11.0 Kacheln', cost: 710000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Erleuchtet ganze Abschnitte mit einem gewaltigen 11-Kachel-Radius.' },
  { tier: 11, name: 'Niederfrequenz-Krustenradar Mk.XI', radius: 13.0, stat: '13.0 Kacheln', cost: 780000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Dringt mit langwelligen Bodenradar-Impulsen durch dicke Staubschichten und Schuttzonen.' },
  { tier: 12, name: 'Spektral-Resonanz-Tomograph Mk.XII', radius: 15.5, stat: '15.5 Kacheln', cost: 1430000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Analysiert Gesteinsdichten und enthüllt tiefliegende Rohstofftaschen bereits aus der Ferne.' },
  { tier: 13, name: 'Subterrane Neutrino-Kamera Mk.XIII', radius: 18.0, stat: '18.0 Kacheln', cost: 2600000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Nutzt natürlichen Neutrinofluss zur gestochen scharfen Visualisierung aller Adern und Höhlen.' },
  { tier: 14, name: 'Omnidirektionales Tiefen-Orakel Apex', radius: 21.0, stat: '21.0 Kacheln', cost: 4700000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Lückenlose 360-Grad-Erfassung aller Gesteinsformationen bis tief in den Planetenmantel.' },
  { tier: 15, name: 'Kosmisches Resonanz-Auge Omega', radius: 25.0, stat: '25.0 Kacheln', cost: 8500000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Erhellt den gesamten Bildausschnitt und enthüllt alle Schätze, Hohlräume und Adern mit unübertroffener Klarheit.' }
];

export class Player {
  constructor(scene, gridSystem, startGx = 15, startGy = -1) {
    this.scene = scene;
    this.gridSystem = gridSystem;

    // Raster-Koordinaten
    this.gx = startGx;
    this.gy = startGy;

    // Pixel-Position
    this.x = this.gx * TILE_SIZE + TILE_SIZE / 2;
    this.y = this.gy * TILE_SIZE + TILE_SIZE / 2;

    // Bohrkopf-Stufe (Standard: 1 = Meißel) & Ausrichtung
    this.drillTier = 1;
    this.currentDirection = 'RIGHT';
    this.lastHorizontalDirection = 'RIGHT';
    this.sprite = scene.add.image(this.x, this.y, this.getDrillTextureKey())
      .setDepth(10)
      .setOrigin(0.5, 0.5)
      .setInteractive({
        hitArea: new Phaser.Geom.Rectangle(-12, -12, 72, 72),
        hitAreaCallback: Phaser.Geom.Rectangle.Contains,
        useHandCursor: true
      });

    // Klick oder Touch auf das Bohr-Fahrzeug öffnet das Driller-Menü (Fracht & Stats)
    let lastDrillerClickTime = 0;
    this.sprite.on('pointerdown', (pointer) => {
      if (isModalActive()) return;
      const canvas = this.scene.game?.canvas;
      if (pointer && pointer.event) {
        const target = pointer.event.target;
        if (target && canvas && target !== canvas) {
          return;
        }
        if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container, .game-toast')) {
          return;
        }
        if (pointer.event.stopPropagation) {
          pointer.event.stopPropagation();
        }
      }
      const now = Date.now();
      if (now - lastDrillerClickTime < 300) return;
      lastDrillerClickTime = now;

      soundFx.playClick();
      this.scene.events.emit('open_driller_menu', 'cargo');
    });

    // Animierter Bohrkopf (6-stufige Archimedes-Spiral-Drehung)
    this.drillFrame = 0;
    this.drillAnimTimer = 0;

    // Set aller bisher entdeckten Erze (wird beim ersten Fund feierlich mit Konfetti freigeschaltet)
    this.discoveredOres = new Set();
    // Set aller bisher hergestellten/entdeckten Fabrikprodukte und Barren
    this.discoveredProducts = new Set();
    // Set aller bisher entdeckten Spezialfelder (Felsbrocken, Kapseln, Lava)
    this.discoveredSpecialTiles = new Set();
    // Set aller bisher im Büro eingesehenen Steinforscher-Aufträge
    this.seenGeologistQuests = new Set();

    // Extraterrestrische Wasserproben (vom Mars) & Marsflug-Status
    this.waterSamples = 0;
    this.hasFlownToMars = false;

    // Fahrzeug-Arbeitsbeleuchtung (Runde Glocke um das Fahrzeug)
    this.workLightEnabled = true;
    this.frontLightEnabled = true;
    this.rearLightEnabled = true;
    this.lightIntensity = 0.85;

    // Runde Glocke: Vollständige 360-Grad Rundum-Beleuchtung zentriert auf das Fahrzeug
    this.workLightSprite = scene.add.image(this.x, this.y, 'worklight_dome')
      .setDepth(5.5)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setOrigin(0.5, 0.5)
      .setVisible(false);

    // Abwärtskompatible Referenzen für bestehenden Code
    this.frontLightSprite = this.workLightSprite;
    this.rearLightSprite = this.workLightSprite;
    this.headlightSprite = this.workLightSprite;
    this.headlight = this.workLightSprite;

    // Fahrzeug-Werte & Stats (ausbalancierte Wirtschaft)
    this.maxFuel = 60;
    this.fuel = 60;
    this.fuelEfficiency = 1.0;
    this.tankTier = 1;
    this.researchedTankTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)
    this.batteryTier = 1;

    // Antrieb & Geschwindigkeit (am Anfang dynamisch & beherrschbar, upgradebar)
    this.engineTier = 1;
    this.researchedEngineTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)
    this.moveDuration = 230; // 230ms pro Kachel (synchronisiert mit Stufe 1, ruhigeres & präzises Manövrieren)
    this.flightSpeed = 140;  // 140 px/s Steigflug (ca. 4.4 Kacheln/s)
    this.flightBoostMult = 1.0;   // Aktueller Boost-Multiplikator (steigt bei längerem Aufstieg)
    this.flightBoostTimer = 0;    // Kontinuierliche Flugzeit in Sekunden (seit letzter Richtungsänderung)
    this._descentBoostTimer = 0;  // Kontinuierliche Abstiegszeit in Sekunden
    this._descentBoostMult  = 1.0; // Aktueller Boost-Multiplikator für Abstieg

    this.moveTargetGx = this.gx;
    this.moveTargetGy = this.gy;
    this.moveTargetX = this.x;
    this.moveTargetY = this.y;
    this.moveSpeed = Math.max(80, TILE_SIZE / ((this.moveDuration || 230) / 1000));

    this.maxCargo = 12;
    this.cargo = [];
    this.cargoTier = 1;
    this.researchedCargoTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)

    this.drillPower = 38; // Ausbalanciert: 48 HP / 38 DPS = ca. 1.25s pro Erdblock
    this.drillTier = 1;
    this.researchedDrillTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)

    // Fabrik-Werkstoffe (Industrieerzeugnisse)
    this.factoryProducts = {
      steel_beam: 0,
      bronze_ingot: 0,
      circuit_board: 0,
      sapphire_glass: 0,
      polished_gem: 0,
      titan_plate: 0,
      obsidian_matrix: 0,
      fusion_rod: 0,
      // Mars-Veredelung (Raffinierte Erze / Barren)
      bar_mars_basalt: 0,
      bar_mars_andesit: 0,
      bar_mars_olivin: 0,
      bar_mars_karbonat: 0
    };

    this.maxHull = 50;
    this.hull = 50;
    this._hullBrokenToastShown = false;
    this.hullTier = 1;
    this.researchedHullTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)

    // Rettung & Versicherung
    this.name = (typeof localStorage !== 'undefined' && localStorage.getItem('vein_player_name')) || 'Fahrer';
    this.firstRescueUsed = false;
    this.activeInsurance = null;
    this.isGameOver = false;
    this.freeRescues = 1;

    this.cash = 0; // Startet mit 0 Geld

    // Level- und XP-System (saubere Progression: Start bei Level 1)
    this.level = 1;
    this.xp = 0;
    this.xpNeeded = 350;
    this.highestDepthReached = 0;

    // Spezial-Bauteile für High-Tier Upgrades (vom Steinsammler)
    this.components = {
      hydraulic_part: 0,  // Hydraulik-Zylinder (Sammler-Belohnung)
      titan_alloy: 0,     // Titan-Legierung (Sammler-Belohnung)
      laser_lens: 0,      // Kristall-Fokuslinse (Sammler-Belohnung)
      quantum_chip: 0,    // Quanten-Steuerkern (Sammler-Belohnung)
      // Fabrik-Montage-Bauteile (hergestellt in der Fabrik)
      iron_tube: 0,       // Stahl-Rohr: 2x Eisen + 1x Kupfer → Tier 2
      bronze_gear: 0,     // Bronze-Getriebe: 2x Zinn + 1x Eisen → Tier 3
      silver_coil: 0,     // Silber-Spule: 2x Silber + 1x Gold → Tier 4-5
      crystal_lens: 0,    // Kristall-Linse: 1x Saphir + 1x Smaragd → Tier 6-7
      titan_bolt: 0,      // Titan-Bolzen: 2x Titan + 1x Platin → Tier 8-9
      quantum_core: 0,    // Quanten-Kern: 1x Uran + 1x Obsidian-Kern → Tier 10
      // Forscher- / Geologen-Elektronik (Belohnung vom Steineforscher)
      microprocessor: 0,   // Mikroprozessor → Tier 2
      capacitor: 0,        // Druck-Kondensator → Tier 3
      spectrometer: 0,     // Sensor-Spektrometer → Tier 4-5
      plasma_regulator: 0, // Plasma-Injektor → Tier 6-7
      graviton_core: 0,    // Gravitations-Modulator → Tier 8-9
      quantum_processor: 0, // Quanten-Prozessor → Tier 10
      // Mars-Fabrik Synthese-Bauteile (hergestellt in der Mars-Fabrik)
      mars_basalt_fiber: 0, // Basaltfaser-Gewebe → Tier 11
      mars_andesit_plate: 0, // Silikat-Hochleistungskeramik → Tier 12
      mars_olivin_lens: 0,  // Kristalline Laser-Fokusoptik → Tier 13
      mars_carbon_core: 0,  // Synthetische Fusionszelle → Tier 14
      mars_plasma_core: 0   // Ares-Singularitätskern → Tier 15
    };

    // Mars-Forschungstechnologien (Ares-Labor)
    this.marsResearch = {
      vacuumThermo: 0,  // Vakuum-Thermodynamik (Treibstoffersparnis auf Mars)
      seismicSonar: 0,  // Seismischer Mars-Sonar (Aufdecken von Mars-Adern)
      cryoThermal: 0,   // Kryo-Thermal-Isolierung (Schutz vor Kälte/Rumpfschaden)
      shuttleCargo: 0   // Shuttle-Frachtraum-Kompression (Mehr Mars-Erze pro Flug zur Erde)
    };

    // Notfall-Kits & Gadgets (Verbrauchsgüter - werden im Labor erforscht und im Depot-Shop gekauft)
    this.gadgets = {
      dynamite: 0,
      fuel_canister: 0,
      repair_kit: 0
    };

    // Im Labor erforschte Technologien für Ausrüstung & Infrastruktur
    this.researchedTnt = 0; // Sprengtechnik & TNT (Stufe 0..7: 3x3 bis 15x15)
    this.researchedEmergency = 0; // Notfallausrüstung (Kanister & Rep.-Kit, Stufe 0..1)
    this.researchedStationFuel = 0; // Untertage-Tankanlagen (Stufe 0..3)
    this.researchedStationTube = 0; // Untertage-Förderschächte (Stufe 0..3)
    this.researchedRepeater = 1; // VEIN-Link Repeater Reichweite (Stufe 1..4)
    this.archivedMails = [];
    this.customization = {
      paint: 'default',
      unlockedPaints: ['default', 'vein_orange'],
      lightStyle: 'halogen',
      callsign: 'VEIN-01',
      tabletTheme: 'orange'
    };

    // Sensor-Modul (Erze im Umkreis sichtbar machen)
    this.sensorTier = 1;
    this.researchedSensorTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)
    this.sensorRadius = 1.8; // in Kacheln (synchron mit SENSOR_TIERS[0])

    // Visueller Sensor-Umkreis: Graphics-Objekt, das strikt nur unter der Erde (y >= 0) gezeichnet wird
    this.scannerGraphics = scene.add.graphics().setDepth(8);

    // Ladekabel / Betankungsstrahl (mit eigenem Auslegerarm)
    this.refuelBeam = scene.add.graphics().setDepth(12);

    // Roboterarm für Chassis-Reparatur am Hangar
    this.repairArm = scene.add.graphics().setDepth(13);

    // Sanfte kinematische Roboterarme am Hangar (gleitende Bewegung statt Springen)
    this.repairArmState = {
      curTipX: 15 * TILE_SIZE + 32 - 8,
      curTipY: -30 + 20,
      curMidX: 15 * TILE_SIZE + 32 - 16,
      curMidY: -30 + 8,
      activeWeight: 0, // 0 = geparkt, 1 = voll am Fahrzeug
      spotIndex: 0,
      phase: 'traveling', // 'traveling' | 'welding'
      timer: 0,
      isWelding: false,
      lastSoundTime: 0
    };

    this.fuelArmState = {
      curTipX: 15 * TILE_SIZE - 36 + 6,
      curTipY: -28 + 20,
      curMidX: 15 * TILE_SIZE - 36 + 14,
      curMidY: -28 + 8,
      activeWeight: 0, // 0 = geparkt, 1 = voll am Fahrzeug
      lastBaseX: 15 * TILE_SIZE - 36,
      lastBaseY: -28,
      isParkedDrawn: false
    };

    // Spiel-Statistiken
    this.stats = {
      totalTilesMined: 0,
      totalOresMined: {},
      totalCashEarned: 0,
      missionsCompleted: 0,
      researchCompleted: 0
    };

    // Zustand
    this.state = PLAYER_STATES.IDLE;
    this.drillTarget = null;
    this.isDocked = false;
    this.lastInputDir = null;

    // Partikel-Emitter für Bohren (Grau/braunes Gesteinspulver & Abrieb statt gelber Funken)
    this.drillParticles = scene.add.particles(0, 0, 'particle_dust_grey', {
      speed: { min: 20, max: 75 },
      angle: { min: 0, max: 360 },
      scale: { start: 1.1, end: 0.2 },
      alpha: { start: 0.85, end: 0 },
      tint: [ 0xa8a29e, 0x78716c, 0x92400e, 0xb45309, 0x57534e, 0x44403c ],
      lifespan: { min: 220, max: 400 },
      gravityY: 60,
      frequency: 25,
      emitting: false
    }).setDepth(11);

    // Zwei separate, kräftige blaue Jetpack-Strahlen (linker und rechter Triebwerksauslass)
    this.leftThrustParticles = scene.add.particles(0, 0, 'particle_thrust', {
      speedY: { min: 70, max: 150 },
      speedX: { min: -10, max: 10 },
      scale: { start: 1.3, end: 0.1 },
      alpha: { start: 0.95, end: 0 },
      lifespan: 190,
      frequency: 25,
      emitting: false
    }).setDepth(9);

    this.rightThrustParticles = scene.add.particles(0, 0, 'particle_thrust', {
      speedY: { min: 70, max: 150 },
      speedX: { min: -10, max: 10 },
      scale: { start: 1.3, end: 0.1 },
      alpha: { start: 0.95, end: 0 },
      lifespan: 190,
      frequency: 25,
      emitting: false
    }).setDepth(9);

    // Sanfte Schwebedüsen (wenn der Driller in der Luft schwebt, aber nicht hochfliegt)
    this.leftHoverParticles = scene.add.particles(0, 0, 'particle_thrust', {
      speedY: { min: 25, max: 55 },
      speedX: { min: -5, max: 5 },
      scale: { start: 0.65, end: 0.08 },
      alpha: { start: 0.75, end: 0 },
      lifespan: 110,
      frequency: 32,
      emitting: false
    }).setDepth(9);

    this.rightHoverParticles = scene.add.particles(0, 0, 'particle_thrust', {
      speedY: { min: 25, max: 55 },
      speedX: { min: -5, max: 5 },
      scale: { start: 0.65, end: 0.08 },
      alpha: { start: 0.75, end: 0 },
      lifespan: 110,
      frequency: 32,
      emitting: false
    }).setDepth(9);
  }

  resetToDefault() {
    this.name = (typeof localStorage !== 'undefined' && localStorage.getItem('vein_player_name')) || 'Fahrer_01';
    this.cargo = [];
    this.cash = 0;
    this.discoveredOres = new Set();
    this.seenGeologistQuests = new Set();
    this.discoveredSpecialTiles = new Set();
    this.discoveredProducts = new Set();
    this.waterSamples = 0;
    this.hasFlownToMars = false;
    this.level = 1;
    this.xp = 0;
    this.xpNeeded = 350;
    this.highestDepthReached = 0;

    // Fahrzeug-Tiers & Erforschter Status im Labor (sauber auf Stufe 1 zurücksetzen)
    this.drillTier = 1;
    this.researchedDrillTier = 1;
    this.cargoTier = 1;
    this.researchedCargoTier = 1;
    this.hullTier = 1;
    this.researchedHullTier = 1;
    this.engineTier = 1;
    this.researchedEngineTier = 1;
    this.tankTier = 1;
    this.researchedTankTier = 1;
    this.sensorTier = 1;
    this.researchedSensorTier = 1;
    this.batteryTier = 1;

    // Infrastruktur-Forschung (0 = noch nicht erforscht)
    this.researchedTnt = 0;
    this.researchedEmergency = 0;
    this.researchedStationFuel = 0;
    this.researchedStationTube = 0;
    this.researchedRepeater = 1;
    this.archivedMails = [];
    this.customization = {
      paint: 'default',
      unlockedPaints: ['default', 'vein_orange'],
      lightStyle: 'halogen',
      callsign: 'VEIN-01',
      tabletTheme: 'orange'
    };
    this.applyCustomization();

    // Fahrzeug-Attribute
    this.drillPower = 38;
    this.maxCargo = 12;
    this.maxHull = 50;
    this.hull = 50;
    this._hullBrokenToastShown = false;
    this.maxFuel = 60;
    this.fuel = 60;
    this.fuelEfficiency = 1.0;
    this.moveDuration = 230;
    this.flightSpeed = 140;
    this.flightBoostMult = 1.0;
    this.flightBoostTimer = 0;
    this.moveSpeed = Math.max(80, TILE_SIZE / (this.moveDuration / 1000));
    this.sensorRadius = 1.8;

    // Sicherheit & Rettung
    this.freeRescues = 1;
    this.firstRescueUsed = false;
    this.activeInsurance = null;
    this.isGameOver = false;
    this.hasPurchasedDynamite = false;

    // Gadgets & Komponenten
    this.gadgets = {
      dynamite: 0,
      fuel_canister: 0,
      repair_kit: 0
    };

    this.components = {
      hydraulic_part: 0,
      titan_alloy: 0,
      laser_lens: 0,
      quantum_chip: 0,
      iron_tube: 0,
      bronze_gear: 0,
      silver_coil: 0,
      crystal_lens: 0,
      titan_bolt: 0,
      quantum_core: 0,
      microprocessor: 0,
      capacitor: 0,
      spectrometer: 0,
      plasma_regulator: 0,
      graviton_core: 0,
      quantum_processor: 0,
      mars_basalt_fiber: 0,
      mars_andesit_plate: 0,
      mars_olivin_lens: 0,
      mars_carbon_core: 0,
      mars_plasma_core: 0
    };

    this.factoryProducts = {
      steel_beam: 0,
      bronze_ingot: 0,
      circuit_board: 0,
      sapphire_glass: 0,
      polished_gem: 0,
      titan_plate: 0,
      obsidian_matrix: 0,
      fusion_rod: 0,
      bar_mars_basalt: 0,
      bar_mars_andesit: 0,
      bar_mars_olivin: 0,
      bar_mars_karbonat: 0
    };

    this.stats = {
      totalTilesMined: 0,
      totalOresMined: {},
      totalCashEarned: 0,
      missionsCompleted: 0,
      researchCompleted: 0
    };

    // Subsysteme & Texturen aktualisieren
    this.upgradeDrill(1);
    this.upgradeEngine(1);
    this.upgradeHull(1);
    this.upgradeCargo(1);
    this.upgradeTank(1);
    this.upgradeSensor(1, 1.8);

    // Position an der Oberfläche
    this.gx = 15;
    this.gy = -1;
    this.x = 15 * TILE_SIZE + TILE_SIZE / 2;
    this.y = -1 * TILE_SIZE + TILE_SIZE / 2;
    this.moveTargetGx = this.gx;
    this.moveTargetGy = this.gy;
    this.moveTargetX = this.x;
    this.moveTargetY = this.y;
    this.state = 'idle';
    this._lastEmittedDepth = -1;

    if (this.scene?.tweens && this.sprite) {
      this.scene.tweens.killTweensOf(this.sprite);
    }
    if (this.sprite) {
      this.sprite.setPosition(this.x, this.y);
    }
    if (this.frontLightSprite) {
      this.updateHeadlightVisibility();
    }
    if (this.scannerRing) {
      this.scannerRing.setPosition(this.x, this.y);
    }
    this.syncAttachments?.();
  }

  setWorkLight(enabled) {
    this.workLightEnabled = !!enabled;
    this.frontLightEnabled = this.workLightEnabled;
    this.rearLightEnabled = this.workLightEnabled;
    this.updateHeadlightVisibility();
    if (this.scene?.gridSystem) this.scene.gridSystem.tilesDirty = true;
    soundFx.play?.('click');
  }

  setFrontLight(enabled) {
    this.setWorkLight(enabled);
  }

  setRearLight(enabled) {
    this.setWorkLight(enabled);
  }

  setLightIntensity(intensity) {
    this.lightIntensity = Math.max(0.1, Math.min(1.0, Number(intensity) || 0.85));
    this.updateHeadlightVisibility();
    if (this.scene?.gridSystem) this.scene.gridSystem.tilesDirty = true;
  }

  setDirectionLock(enabled) {
    this.directionLockEnabled = !!enabled;
    if (!this.directionLockEnabled && this.scene?.inputHandler?.lockedDirection) {
      this.scene.inputHandler.cancelLock();
    }
    soundFx.play?.('click');
  }

  setAutoDrill(enabled) {
    this.autoDrillEnabled = !!enabled;
    soundFx.play?.('click');
  }

  setHeadlights(enabled) {
    this.setWorkLight(enabled);
  }

  get headlightsEnabled() {
    return this.workLightEnabled !== undefined ? !!this.workLightEnabled : (this.frontLightEnabled || this.rearLightEnabled);
  }

  updateHeadlightVisibility(dt) {
    if (!this.workLightSprite) return;

    const atSurface = this.gy <= -1 || (this.sprite && this.sprite.y <= -16);
    const isUnderground = !atSurface;
    const curX = this.sprite ? this.sprite.x : this.x;
    const curY = this.sprite ? this.sprite.y : this.y;
    const intensity = Math.max(0.1, Math.min(1.0, this.lightIntensity ?? 0.85));

    const isEnabled = this.workLightEnabled !== undefined ? this.workLightEnabled : (this.frontLightEnabled || this.rearLightEnabled);

    // Runde Glocke um das Fahrzeug (kräftige, weiche Ausleuchtung bei 100 %)
    if (isEnabled && isUnderground) {
      this.workLightSprite.setPosition(curX, curY);
      this.workLightSprite.setScale(0.95 + 0.38 * intensity);
      this.workLightSprite.setAlpha(Math.min(1.0, 1.0 * intensity));
      this.workLightSprite.setVisible(true);
    } else {
      this.workLightSprite.setVisible(false);
    }
  }

  get depthMeters() {
    return Math.max(0, Math.floor(this.gy));
  }

  get rankTitle() {
    const idx = Math.min(RANK_NAMES.length - 1, Math.max(0, this.level - 1));
    return `LVL ${this.level}: ${RANK_NAMES[idx]}`;
  }

  get cargoItemCount() {
    return (this.gadgets?.fuel_canister || 0) + (this.gadgets?.repair_kit || 0);
  }

  get cargoCount() {
    return (this.cargo ? this.cargo.length : 0) + this.cargoItemCount;
  }

  get freeCargoSlots() {
    return Math.max(0, (this.maxCargo || 12) - this.cargoCount);
  }

  get isCargoFull() {
    return this.cargoCount >= (this.maxCargo || 12);
  }

  getVehicleName() {
    const raw = (this.customization?.callsign || '').trim();
    return raw || 'VEIN-01';
  }

  applyCustomization() {
    const c = this.customization || { paint: 'default', unlockedPaints: ['default', 'vein_orange'], lightStyle: 'halogen', callsign: 'VEIN-01', tabletTheme: 'orange' };
    const paint = VEHICLE_PAINTS.find(p => p.id === c.paint) || VEHICLE_PAINTS[0];
    if (this.sprite) {
      if (paint.tint) this.sprite.setTint(paint.tint);
      else this.sprite.clearTint();
    }
    const light = LIGHT_STYLES.find(l => l.id === c.lightStyle) || LIGHT_STYLES[0];
    if (this.workLightSprite && light.tint) {
      this.workLightSprite.setTint(light.tint);
    }
    const theme = TABLET_THEMES.find(t => t.id === c.tabletTheme) || TABLET_THEMES[0];
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.style.setProperty('--color-primary', theme.hex);
      document.documentElement.style.setProperty('--color-primary-rgb', theme.rgb);
    }
  }

  upgradeSensor(newTier, newRadius) {
    this.sensorTier = newTier;
    const tierData = SENSOR_TIERS[newTier - 1] || SENSOR_TIERS[0];
    this.sensorRadius = newRadius || tierData.radius || 1.8;
    this.drawScanner();
  }

  upgradeEngine(tier) {
    this.engineTier = tier;
    const data = ENGINE_TIERS[tier - 1] || ENGINE_TIERS[0];
    this.moveDuration = data.moveDuration || 230;
    this.flightSpeed = data.flightSpeed || 140;
    this.moveSpeed = Math.max(80, TILE_SIZE / (this.moveDuration / 1000));
  }

  drawScanner() {
    if (this.scannerGraphics) {
      this.scannerGraphics.clear();
    }
  }

  syncAttachments() {
    const curX = this.sprite.x;
    const curY = this.sprite.y;
    this.x = curX;
    this.y = curY;

    if (this.frontLightSprite) {
      this.updateHeadlightVisibility();
    }

    if (this._lastSyncX !== curX || this._lastSyncY !== curY) {
      this._lastSyncX = curX;
      this._lastSyncY = curY;

      const n1X = curX - 7;
      const n1Y = curY + 15;
      const n2X = curX + 7;
      const n2Y = curY + 15;

      if (this.leftThrustParticles) this.leftThrustParticles.setPosition(n1X, n1Y);
      if (this.rightThrustParticles) this.rightThrustParticles.setPosition(n2X, n2Y);
      if (this.leftHoverParticles) this.leftHoverParticles.setPosition(n1X, n1Y);
      if (this.rightHoverParticles) this.rightHoverParticles.setPosition(n2X, n2Y);
    }
  }

  setVehicleVisible(visible) {
    if (this.sprite) this.sprite.setVisible(visible);
    if (this.frontLightSprite) this.frontLightSprite.setVisible(visible);
    if (this.scannerRing) this.scannerRing.setVisible(visible);
    if (!visible) {
      if (this.leftThrustParticles) this.leftThrustParticles.stop();
      if (this.rightThrustParticles) this.rightThrustParticles.stop();
      if (this.leftHoverParticles) this.leftHoverParticles.stop();
      if (this.rightHoverParticles) this.rightHoverParticles.stop();
      if (this.drillParticles) this.drillParticles.stop();
    }
  }

  update(delta, inputDir) {
    if (soundFx && soundFx.isMenuOpen?.()) {
      soundFx.stopAllLoops?.(true);
      if (this.state === PLAYER_STATES.DRILLING) {
        this.cancelDrilling();
      }
      // Tanken weiter ermöglichen, auch wenn das Menü offen ist
      this.checkDocking(delta);
      return;
    }

    this.lastInputDir = inputDir;

    // Automatischer Steigflug stoppen wenn Oberfläche erreicht (gy <= -1 bzw. y <= -16) oder kein Sprit mehr
    if ((this.gy <= -1 || this.sprite?.y <= -16 || this.fuel <= 0) && this.scene.inputHandler?.isAutoAscending) {
      this.scene.inputHandler.cancelAutoAscend();
    }
    // Automatischer Sinkflug stoppen wenn kein Sprit mehr
    if (this.fuel <= 0 && this.scene.inputHandler?.isAutoDescending) {
      this.scene.inputHandler.cancelAutoDescend();
    }

    if (this.hull > 0) {
      this._hullBrokenToastShown = false;
    }

    this.syncAttachments();
    this.updateMarsRoverGroundVisual();
    // Scheinwerfer-Richtung einmal pro Frame mit delta glätten
    if (this.frontLightSprite) this.updateHeadlightVisibility(delta);

    if (this.state === PLAYER_STATES.FLYING) {
      // Voller Steigflug: Große Düsenstrahlen an, sanfte Schwebedüsen aus
      if (this.leftHoverParticles?.emitting) this.leftHoverParticles.stop();
      if (this.rightHoverParticles?.emitting) this.rightHoverParticles.stop();
    } else {
      // Nicht im Steigflug: Große Düsenstrahlen sicher stoppen
      if (this.leftThrustParticles?.emitting) this.leftThrustParticles.stop();
      if (this.rightThrustParticles?.emitting) this.rightThrustParticles.stop();

      // Prüfen ob Driller in der Luft schwebt (kein Boden unter den Ketten)
      const isHovering = this.state !== PLAYER_STATES.DRILLING && this.isHoveringInAir();
      if (isHovering) {
        if (!this.leftHoverParticles?.emitting) {
          this.leftHoverParticles?.start();
          this.rightHoverParticles?.start();
        }
      } else {
        if (this.leftHoverParticles?.emitting) {
          this.leftHoverParticles?.stop();
          this.rightHoverParticles?.stop();
        }
      }
    }

    // Prüfen ob Spieler an der Oberfläche ist und auftankt
    this.checkDocking(delta);

    // Lava-Nähe Hitze-Gefahr (ab 140m Tiefe)
    if (this.gy >= 140 && this.state !== PLAYER_STATES.DOCKING) {
      this.checkLavaProximity(delta);
    }

    // Kontinuierliche, butterweiche Bewegung über Delta-Ticks (ohne Tween-Hänger)
    if (this.state === PLAYER_STATES.MOVING) {
      this.processMoving(delta, inputDir);
      return;
    }

    // Wenn gerade kontinuierlich flüssig nach oben geflogen wird
    if (this.state === PLAYER_STATES.FLYING) {
      this.processFlying(delta, inputDir);
      return;
    }

    // Wenn gerade gebohrt wird
    if (this.state === PLAYER_STATES.DRILLING) {
      if (!this.drillTarget) {
        this.cancelDrilling();
      } else {
        // Wenn der Spieler eine ANDERE Richtung eingibt/tippt:
        // Aktuelles Bohren sofort abbrechen und in die neue Richtung steuern/bohren!
        if (inputDir) {
          const dx = this.drillTarget.gx - this.gx;
          const dy = this.drillTarget.gy - this.gy;
          let currentDrillDir = null;
          if (dy > 0) currentDrillDir = 'DOWN';
          else if (dy < 0) currentDrillDir = 'UP';
          else if (dx > 0) currentDrillDir = 'RIGHT';
          else if (dx < 0) currentDrillDir = 'LEFT';

          if (currentDrillDir && inputDir !== currentDrillDir) {
            this.cancelDrilling();
            this.handleInput(inputDir);
            return;
          }
        }

        // Wenn keine neue Richtung angegeben wird (z. B. losgelassen):
        // Ungestört weiterbohren, bis der Block zerstört ist!
        this.processDrilling(delta);
        return;
      }
    }

    // Eingaben verarbeiten
    if (inputDir) {
      const handled = this.handleInput(inputDir);
      if (handled && this.state === PLAYER_STATES.MOVING) {
        this.processMoving(delta, inputDir);
      }
    }
  }

  get cash() {
    return this._cash !== undefined ? this._cash : 10;
  }

  set cash(val) {
    this._cash = Math.max(0, Math.round(Number(val) || 0));
  }

  getChargeSpeed() {
    const baseSys = this.scene?.baseSystem;
    const tier = Math.max(1, Math.min(HANGAR_TIERS.length, baseSys?.hangarTier || 1));
    const tierData = HANGAR_TIERS[tier - 1] || HANGAR_TIERS[0];
    let speed = tierData.fuelSpeed || 6;

    const pp = baseSys?.purchasableBuildings?.find(b => b.id === 'powerplant') || baseSys?.buildings?.find(b => b.id === 'powerplant');
    if (pp?.isBuilt) {
      const ppTier = Math.max(1, Math.min(3, pp.tier || 1));
      const mult = ppTier === 3 ? 3.5 : (ppTier === 2 ? 2.5 : 2.0);
      speed *= mult;
    }
    return speed;
  }

  getRepairSpeed() {
    const baseSys = this.scene?.baseSystem;
    const tier = Math.max(1, Math.min(HANGAR_TIERS.length, baseSys?.hangarTier || 1));
    const tierData = HANGAR_TIERS[tier - 1] || HANGAR_TIERS[0];
    let speed = tierData.repairSpeed || 12;

    const pp = baseSys?.purchasableBuildings?.find(b => b.id === 'powerplant') || baseSys?.buildings?.find(b => b.id === 'powerplant');
    if (pp?.isBuilt) {
      const ppTier = Math.max(1, Math.min(3, pp.tier || 1));
      const mult = ppTier === 3 ? 3.0 : (ppTier === 2 ? 2.0 : 1.5);
      speed *= mult;
    }
    return speed;
  }

  getTankData() {
    const tier = Math.max(1, Math.min(TANK_TIERS.length, this.tankTier || 1));
    return TANK_TIERS[tier - 1];
  }

  upgradeTank(tier) {
    this.tankTier = tier;
    const data = TANK_TIERS[tier - 1] || TANK_TIERS[0];
    const prevMax = this.maxFuel || 60;
    this.maxFuel = data.maxFuel;
    const effs = [1.0, 1.12, 1.22, 1.34, 1.48, 1.64, 1.82, 2.05, 2.35, 2.80];
    this.fuelEfficiency = effs[tier - 1] || 1.0;
    this.fuel = Math.min(this.maxFuel, this.fuel + (this.maxFuel - prevMax));
  }

  getHullData() {
    const tier = Math.max(1, Math.min(HULL_TIERS.length, this.hullTier || 1));
    return HULL_TIERS[tier - 1];
  }

  upgradeHull(tier) {
    this.hullTier = tier;
    const data = HULL_TIERS[tier - 1] || HULL_TIERS[0];
    const prevMax = this.maxHull || 100;
    this.maxHull = data.maxHull;
    this.hull = Math.min(this.maxHull, this.hull + (this.maxHull - prevMax));
  }

  getEngineData() {
    const tier = Math.max(1, Math.min(ENGINE_TIERS.length, this.engineTier || 1));
    return ENGINE_TIERS[tier - 1];
  }

  getCargoData() {
    const tier = Math.max(1, Math.min(CARGO_TIERS.length, this.cargoTier || 1));
    return CARGO_TIERS[tier - 1];
  }

  getDrillData() {
    const tier = Math.max(1, Math.min(DRILL_TIERS.length, this.drillTier || 1));
    return DRILL_TIERS[tier - 1];
  }

  getDrillTextureKey(frame = null, isTrackFrame = false, _forceGroundRover = false) {
    const prefix = 'player_drill';
    const tier = Math.max(1, Math.min(10, this.drillTier || 1));
    const dir = (this.currentDirection || 'RIGHT').toLowerCase();
    const hDir = (this.lastHorizontalDirection || 'RIGHT').toLowerCase();

    if (isTrackFrame && frame !== null && frame !== undefined) {
      if (dir === 'down' || dir === 'up') {
        const hKey = `${prefix}_t${tier}_${dir}_${hDir}_track_${frame}`;
        if (this.scene?.textures?.exists(hKey)) return hKey;
      }
      const key = `${prefix}_t${tier}_${dir}_track_${frame}`;
      if (this.scene?.textures?.exists(key)) return key;
      return `${prefix}_${dir}_track_${frame}`;
    }

    if (dir === 'down' || dir === 'up') {
      const hKey = (frame !== null && frame !== undefined)
        ? `${prefix}_t${tier}_${dir}_${hDir}_${frame}`
        : `${prefix}_t${tier}_${dir}_${hDir}`;
      if (this.scene?.textures?.exists(hKey)) return hKey;
    }

    const key = (frame !== null && frame !== undefined)
      ? `${prefix}_t${tier}_${dir}_${frame}`
      : `${prefix}_t${tier}_${dir}`;
    if (this.scene?.textures?.exists(key)) return key;
    return `${prefix}_${dir}${frame !== null && frame !== undefined ? `_${frame}` : ''}`;
  }

  updateDrillTexture(frame = null, isTrackFrame = false) {
    if (!this.sprite) return;
    const isMars = (this.scene?.currentPlanet === 'mars');
    const onGround = isMars && !this.isHoveringInAir();
    const key = this.getDrillTextureKey(onGround ? null : frame, onGround ? false : isTrackFrame, onGround);
    this.marsRoverGround = onGround;
    this.sprite.setTexture(key);
  }

  updateMarsRoverGroundVisual(frame = null, isTrackFrame = false) {
    if (this.scene?.currentPlanet !== 'mars' || !this.sprite) return;
    const onGround = !this.isHoveringInAir();
    if (this.marsRoverGround === onGround) return;
    this.updateDrillTexture(frame, isTrackFrame);
  }

  upgradeDrill(tier) {
    this.drillTier = Math.max(1, Math.min(DRILL_TIERS.length, tier || 1));
    this.drillPower = DRILL_DPS[this.drillTier - 1] || 38;
    this.updateDrillTexture();
  }

  upgradeCargo(tier) {
    this.cargoTier = tier;
    const cargoData = CARGO_TIERS[(this.cargoTier || 1) - 1] || CARGO_TIERS[0];
    const researchTier = this.marsResearch?.shuttleCargo || 0;
    const mult = researchTier === 1 ? 1.10 : (researchTier === 2 ? 1.20 : (researchTier >= 3 ? 1.35 : 1.0));
    this.maxCargo = Math.round(cargoData.maxCargo * mult);
  }

  hasArtifact(id) {
    return false;
  }

  addArtifact(id) {
    return false;
  }

  getTntBlastSize() {
    const tier = Math.max(1, Math.min(5, this.researchedTnt || 1));
    return 1 + 2 * tier; // Tier 1 -> 3x3, Tier 2 -> 5x5, Tier 3 -> 7x7, Tier 4 -> 9x9, Tier 5 -> 11x11
  }

  useDynamite() {
    return this.scene?.useDynamite?.();
  }

  detonateAllTnt() {
    return this.scene?.detonateAllTnt?.();
  }

  useFuelCanister() {
    if (!this.gadgets) this.gadgets = { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
    if ((this.gadgets.fuel_canister || 0) <= 0) {
      this.scene.hud?.showToast('Kein Treibstoff-Kanister im Vorrat!', 'warning');
      soundFx.playError();
      return false;
    }
    if (this.fuel >= this.maxFuel) {
      this.scene.hud?.showToast('Treibstofftank ist bereits voll!', 'info');
      return false;
    }
    this.gadgets.fuel_canister--;
    const refillAmount = Math.round(20 + (this.maxFuel || 60) * 0.25);
    const added = Math.min(refillAmount, this.maxFuel - this.fuel);
    this.fuel += added;
    soundFx.playItemUse();
    this.scene.hud?.showToast(`⛽ +${Math.round(added)}L Notfall-Treibstoff nachgefüllt!`, 'success');
    this.scene.events?.emit('player_updated');
    return true;
  }

  useRepairKit() {
    if (!this.gadgets) this.gadgets = { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
    if ((this.gadgets.repair_kit || 0) <= 0) {
      this.scene.hud?.showToast('Kein Reparatur-Kit im Vorrat!', 'warning');
      soundFx.playError();
      return false;
    }
    if (this.hull >= this.maxHull) {
      this.scene.hud?.showToast('Panzerung ist bereits intakt!', 'info');
      return false;
    }
    this.gadgets.repair_kit--;
    const repairAmount = Math.round(30 + (this.maxHull || 50) * 0.35);
    const repaired = Math.min(repairAmount, this.maxHull - this.hull);
    this.hull += repaired;
    soundFx.playItemUse();
    this.scene.hud?.showToast(`🧰 +${Math.round(repaired)} HP Notfall-Reparatur durchgeführt!`, 'success');
    this.scene.events?.emit('player_updated');
    return true;
  }

  checkLavaProximity(delta) {
    this.lavaCheckTimer = (this.lavaCheckTimer || 0) + delta;
    if (this.lavaCheckTimer < 1100) return;
    this.lavaCheckTimer = 0;

    const neighbors = [
      { gx: this.gx + 1, gy: this.gy },
      { gx: this.gx - 1, gy: this.gy },
      { gx: this.gx, gy: this.gy + 1 },
      { gx: this.gx, gy: this.gy - 1 }
    ];

    let nearLava = false;
    for (const n of neighbors) {
      const tile = this.gridSystem.getTile(n.gx, n.gy);
      if (tile && tile.type === 'tile_lava') {
        nearLava = true;
        break;
      }
    }

    if (nearLava) {
      const heatDmg = Math.round(10 + Math.min(35, (this.gy || 0) * 0.02));
      this.takeDamage(heatDmg);
      this.scene.hud?.showToast(`🔥 Gluthitze nahe Magma-Ader! -${heatDmg} HP`, 'danger');
    }
  }

  getSensorData() {
    const tier = Math.max(1, Math.min(SENSOR_TIERS.length, this.sensorTier || 1));
    return SENSOR_TIERS[tier - 1];
  }

  checkDocking(delta) {
    // Sobald sich der Spieler an der Oberfläche befindet (gy <= -1)
    const isAtSurface = (this.gy <= -1);
    const isNearHangar = isAtSurface && (this.gx >= 13 && this.gx <= 17);
    const isVehicleStationary = (this.state !== PLAYER_STATES.MOVING && this.state !== PLAYER_STATES.FLYING);
    const isParkedAtHangar = isNearHangar && isVehicleStationary;

    // Untertage: Tankanlage in der Nähe suchen
    const nearbyStation = !isAtSurface ? this.scene?.baseSystem?.getNearbyStation(this.gx, this.gy, 2.5) : null;
    const isUndergroundFuel = nearbyStation && (nearbyStation.type === 'fuel' || nearbyStation.type === 'geothermal') && nearbyStation.isBuilt;
    const isParkedAtUndergroundFuel = isUndergroundFuel && isVehicleStationary;

    if (isAtSurface) {
      if (!this.isDocked) {
        this.isDocked = true;
      }

      // Rumpfreparatur: Nur wenn der Roboterarm den Bohrer optisch erreicht und aktiv schweißt
      const isRepairWelding = isParkedAtHangar && this.repairArmState && this.repairArmState.isWelding;
      if (isRepairWelding && this.hull < this.maxHull) {
        const repairSpeed = this.getRepairSpeed();
        this.hull = Math.min(this.maxHull, this.hull + (delta / 1000) * repairSpeed);
        if (this.hull >= this.maxHull - 0.05) {
          this.hull = this.maxHull;
          if (this.repairArmState) this.repairArmState.isWelding = false;
        }
      }

      // Betankung über Kabel am Hangar (erst wenn die Düse physisch am Fahrzeug eingerastet ist)
      const isFuelReady = isParkedAtHangar && this.fuelArmState && this.fuelArmState.isDockedOnVehicle;
      const chargeSpeed = this.getChargeSpeed();
      const wasFuelFull = this.fuel >= this.maxFuel;

      if (isFuelReady && this.fuel < this.maxFuel) {
        this.fuel = Math.min(this.maxFuel, this.fuel + (delta / 1000) * chargeSpeed);
        if (this.fuel >= this.maxFuel - 0.05) {
          this.fuel = this.maxFuel;
        }

        // Tank-Sound aktivieren, solange aktiv Treibstoff fließt
        if (soundFx && !soundFx._refuelActive && soundFx.startRefuel) {
          soundFx.startRefuel();
        }

        // Wenn das Tanken gerade fertiggestellt wurde
        if (this.fuel >= this.maxFuel && !wasFuelFull) {
          if (soundFx) {
            if (soundFx.stopRefuel) soundFx.stopRefuel();
            if (soundFx.playRefuelComplete) soundFx.playRefuelComplete();
          }
          // Falls Hülle nahezu fertig repariert ist, zusammen abschließen
          if (this.hull >= this.maxHull - 2.0) {
            this.hull = this.maxHull;
            if (this.repairArmState) this.repairArmState.isWelding = false;
          }
          this.scene.events.emit('notify', '⛽ Treibstoff-Tank vollständig aufgeladen (100%)');
        }
      } else {
        // Nicht am Tanken oder Tank bereits voll: Tank-Sound sofort beenden!
        if (soundFx && soundFx._refuelActive && soundFx.stopRefuel && !isParkedAtUndergroundFuel) {
          soundFx.stopRefuel();
        }
      }
    } else {
      if (this.isDocked) {
        this.isDocked = false;
      }
      if (!isParkedAtUndergroundFuel && soundFx && soundFx._refuelActive && soundFx.stopRefuel) {
        soundFx.stopRefuel();
      }
    }

    // Untertage-Tankanlage: Betankung über den mechanischen Tankarm
    if (isParkedAtUndergroundFuel) {
      const isUndergroundFuelReady = this.fuelArmState && this.fuelArmState.activeWeight > 0.8;
      const undergroundChargeSpeed = 12; // 12 L/s Durchfluss
      const wasFuelFull = this.fuel >= this.maxFuel;

      if (isUndergroundFuelReady && this.fuel < this.maxFuel) {
        this.fuel = Math.min(this.maxFuel, this.fuel + (delta / 1000) * undergroundChargeSpeed);
        if (this.fuel >= this.maxFuel - 0.05) {
          this.fuel = this.maxFuel;
        }

        if (soundFx && !soundFx._refuelActive && soundFx.startRefuel) {
          soundFx.startRefuel();
        }

        if (this.fuel >= this.maxFuel && !wasFuelFull) {
          if (soundFx) {
            if (soundFx.stopRefuel) soundFx.stopRefuel();
            if (soundFx.playRefuelComplete) soundFx.playRefuelComplete();
          }
          this.scene.events.emit('notify', '⛽ Untertage-Tankanlage: Treibstoff-Tank vollständig aufgeladen (100%)');
        }
      } else if (this.fuel >= this.maxFuel) {
        if (soundFx && soundFx._refuelActive && soundFx.stopRefuel) {
          soundFx.stopRefuel();
        }
      }
    }

    // Beide Roboterarme fahren nur aus, solange das Fahrzeug am Hangar bzw. an der Station STEHT und Treibstoff benötigt
    const shouldDeployFuel = (isParkedAtHangar || isParkedAtUndergroundFuel) && (this.fuel < this.maxFuel);
    const shouldDeployRepair = isParkedAtHangar && (this.hull < this.maxHull);

    if (!shouldDeployFuel && soundFx && soundFx._refuelActive && soundFx.stopRefuel) {
      soundFx.stopRefuel();
    }

    const customPumpBase = isParkedAtUndergroundFuel ? {
      x: nearbyStation.gx * TILE_SIZE + 16,
      y: nearbyStation.gy * TILE_SIZE - 4
    } : null;

    this.updateFuelArm(shouldDeployFuel, delta, customPumpBase);
    this.updateRepairArm(shouldDeployRepair, delta);
  }

  updateFuelArm(shouldDeploy, delta, customPumpBase = null) {
    if (!this.refuelBeam) return;

    // Oberflächen-Prüfung: Arme bleiben an der Oberfläche immer am Hangar sichtbar,
    // solange die Oberfläche im Blickfeld der Kamera ist (cam.worldView.top <= 0) oder der Spieler an der Oberfläche ist.
    if (this.scene?.currentPlanet === 'mars' && !customPumpBase) {
      if (this.fuelArmState) this.fuelArmState.activeWeight = 0;
      this.refuelBeam.clear();
      return;
    }

    const cam = this.scene?.cameras?.main;
    const isSurfaceInView = (this.gy <= 6) || (cam && cam.worldView && cam.worldView.top <= 10);
    if (!isSurfaceInView && !customPumpBase) {
      if (this.fuelArmState) {
        this.fuelArmState.activeWeight = 0;
        this.fuelArmState.isParkedDrawn = true;
      }
      this.refuelBeam.clear();
      return;
    }

    // Sockelkoordinaten exakt an die tatsächliche Hangar-Größe & Dachkante binden:
    const dockBuilding = this.scene?.baseSystem?.buildings?.find(b => b.id === 'dock');
    const dockSprite = dockBuilding?.sprite;
    const hTier = this.scene?.baseSystem?.hangarTier || 1;

    let dockH = 42;
    let dockW = 64;
    if (dockSprite && dockSprite.displayHeight > 10) {
      dockH = dockSprite.displayHeight;
      dockW = dockSprite.displayWidth;
    } else if (hTier > 4) {
      dockH = 72;
      dockW = 112;
    } else if (hTier > 1) {
      dockH = 56;
      dockW = 88;
    }

    const dockCenterX = dockSprite ? dockSprite.x : (15 * TILE_SIZE);
    // Zapfsockel sitzt fest auf dem Vordach / linker Dachkante des Hangars
    const defaultPumpBaseX = Math.round(dockCenterX - dockW * 0.32);
    const defaultPumpBaseY = Math.round(-dockH + 4);

    const pumpBaseX = customPumpBase ? customPumpBase.x : defaultPumpBaseX;
    const pumpBaseY = customPumpBase ? customPumpBase.y : defaultPumpBaseY;

    if (!this.fuelArmState) {
      this.fuelArmState = {
        curTipX: pumpBaseX + 4,
        curTipY: pumpBaseY + 12,
        curMidX: pumpBaseX + 8,
        curMidY: pumpBaseY + 6,
        activeWeight: 0,
        isParkedDrawn: false,
        lastBaseX: pumpBaseX,
        lastBaseY: pumpBaseY
      };
    }

    // Bei Wechsel der Station oder Hangar-Upgrade Sockelpositionen synchronisieren
    const baseDist = Math.hypot((this.fuelArmState.lastBaseX != null ? this.fuelArmState.lastBaseX : pumpBaseX) - pumpBaseX, (this.fuelArmState.lastBaseY != null ? this.fuelArmState.lastBaseY : pumpBaseY) - pumpBaseY);
    if (baseDist > 10) {
      this.fuelArmState.curTipX = pumpBaseX + 4;
      this.fuelArmState.curTipY = pumpBaseY + 12;
      this.fuelArmState.curMidX = pumpBaseX + 8;
      this.fuelArmState.curMidY = pumpBaseY + 6;
      this.fuelArmState.activeWeight = 0;
      this.fuelArmState.lastBaseX = pumpBaseX;
      this.fuelArmState.lastBaseY = pumpBaseY;
      this.fuelArmState.isParkedDrawn = false;
    }

    if (!shouldDeploy) {
      if (soundFx && soundFx._refuelActive && soundFx.stopRefuel) {
        soundFx.stopRefuel();
      }
    }

    this.refuelBeam.clear();

    const now = Date.now();
    const dt = Math.min(0.05, (delta || 16) / 1000);

    // Park-Position an der Tanksäule (Arm sauber angeklappt, oberhalb des Bodens bei y <= -14)
    const parkTipX = pumpBaseX + 4;
    const parkTipY = pumpBaseY + 14;
    const parkMidX = pumpBaseX + 10;
    const parkMidY = pumpBaseY + 6;

    // Zielposition: Wenn aktiv am Fahrzeug
    let targetTipX, targetTipY, targetMidX, targetMidY;
    let isWithinReach = false;

    // Maximale optische Ausladung des 2-Segment-Tankarms:
    // T1: ~85px (reicht für gx=13..17)
    // T2-4: ~98px
    // T5+: ~120px
    const maxFuelArmReach = customPumpBase ? 85 : (hTier === 1 ? 85 : (hTier <= 4 ? 98 : 120));

    if (shouldDeploy) {
      let portX, portY;
      if (customPumpBase) {
        const vehX = this.sprite ? this.sprite.x : (this.gx * TILE_SIZE + 16);
        const vehY = this.sprite ? this.sprite.y : (this.gy * TILE_SIZE + 16);
        const sideOffset = vehX >= pumpBaseX ? -12 : 12;
        portX = vehX + sideOffset;
        portY = vehY - 4;
      } else {
        const vehX = this.sprite ? this.sprite.x : (this.gx * TILE_SIZE + 16);
        const vehY = this.sprite ? this.sprite.y : (this.gy * TILE_SIZE + 16);
        portX = vehX - 12;
        portY = vehY - 4;
      }

      // Optische Distanz vom Sockel zum Tankanschluss am Bohrer
      const distToPortFromBase = Math.hypot(portX - pumpBaseX, portY - pumpBaseY);
      isWithinReach = distToPortFromBase <= maxFuelArmReach;

      if (isWithinReach) {
        targetTipX = portX;
        targetTipY = portY;
        targetMidX = (pumpBaseX + targetTipX) / 2 - 3;
        targetMidY = Math.min(pumpBaseY, targetTipY) - 14;

        const deploySpeed = customPumpBase ? 4.5 : (3.5 + hTier * 0.7);
        this.fuelArmState.activeWeight = Phaser.Math.Linear(this.fuelArmState.activeWeight, 1.0, dt * deploySpeed);
      } else {
        // Zu weit weg: Arm bleibt eingeklappt an der Tanksäule geparkt!
        targetTipX = parkTipX;
        targetTipY = parkTipY;
        targetMidX = parkMidX;
        targetMidY = parkMidY;

        const deploySpeed = 4.5;
        this.fuelArmState.activeWeight = Phaser.Math.Linear(this.fuelArmState.activeWeight, 0.0, dt * (deploySpeed * 1.2));
      }
    } else {
      // Wenn Tank voll oder Auto weiterfährt: Sofort zur Parkposition zurückfahren!
      targetTipX = parkTipX;
      targetTipY = parkTipY;
      targetMidX = parkMidX;
      targetMidY = parkMidY;

      const deploySpeed = 4.5;
      this.fuelArmState.activeWeight = Phaser.Math.Linear(this.fuelArmState.activeWeight, 0.0, dt * (deploySpeed * 1.2));
    }

    // Sanftes Nachführen der Gelenke (kinematisches Nachziehen, kein Springen oder Strecken)
    const lerpSpeed = 6.0;
    this.fuelArmState.curTipX = Phaser.Math.Linear(this.fuelArmState.curTipX, targetTipX, dt * lerpSpeed);
    this.fuelArmState.curTipY = Phaser.Math.Linear(this.fuelArmState.curTipY, targetTipY, dt * lerpSpeed);
    this.fuelArmState.curMidX = Phaser.Math.Linear(this.fuelArmState.curMidX, targetMidX, dt * lerpSpeed);
    this.fuelArmState.curMidY = Phaser.Math.Linear(this.fuelArmState.curMidY, targetMidY, dt * lerpSpeed);

    const curTipX = this.fuelArmState.curTipX;
    const curTipY = this.fuelArmState.curTipY;
    const curMidX = this.fuelArmState.curMidX;
    const curMidY = this.fuelArmState.curMidY;

    // Physische Verbindung erst prüfen: Nur wenn der Stutzen in Reichweite ist und die Düse dort anliegt
    const distToPort = Math.hypot(curTipX - (shouldDeploy ? (customPumpBase ? (this.sprite ? this.sprite.x : this.gx * TILE_SIZE + 16) + ((this.sprite ? this.sprite.x : this.gx * TILE_SIZE + 16) >= pumpBaseX ? -12 : 12) : (this.sprite ? this.sprite.x : this.gx * TILE_SIZE + 16) - 12) : parkTipX), curTipY - (shouldDeploy ? (this.sprite ? this.sprite.y : this.gy * TILE_SIZE + 16) - 4 : parkTipY));
    const isPhysicallyConnected = shouldDeploy && isWithinReach && distToPort < 7.0 && this.fuelArmState.activeWeight > 0.85;
    this.fuelArmState.isDockedOnVehicle = isPhysicallyConnected;
    const isActivelyRefueling = isPhysicallyConnected && (this.fuel < this.maxFuel);

    // 2. Sockel & Drehscheibe an der Tanksäule
    this.refuelBeam.fillStyle(0x1e293b, 1);
    this.refuelBeam.fillRect(pumpBaseX - 5, pumpBaseY - 4, 10, 8);
    this.refuelBeam.fillStyle(0xd97706, 1); // Industrie-Orange für Treibstofftechnik
    this.refuelBeam.fillCircle(pumpBaseX, pumpBaseY, 3.5);

    // 3. Ausleger-Segment 1 (von Säule zu Kniegelenk)
    this.refuelBeam.lineStyle(3.6, 0x334155, 1);
    this.refuelBeam.beginPath();
    this.refuelBeam.moveTo(pumpBaseX, pumpBaseY);
    this.refuelBeam.lineTo(curMidX, curMidY);
    this.refuelBeam.strokePath();

    // Hydraulik-Akzentlinie auf Ausleger
    this.refuelBeam.lineStyle(1.4, 0x94a3b8, 0.9);
    this.refuelBeam.beginPath();
    this.refuelBeam.moveTo(pumpBaseX, pumpBaseY);
    this.refuelBeam.lineTo(curMidX, curMidY);
    this.refuelBeam.strokePath();

    // 4. Knie-Gelenk
    this.refuelBeam.fillStyle(0x0f172a, 1);
    this.refuelBeam.fillCircle(curMidX, curMidY, 3.5);
    this.refuelBeam.fillStyle(isPhysicallyConnected ? 0x0284c7 : 0x64748b, 1);
    this.refuelBeam.fillCircle(curMidX, curMidY, 1.8);

    // 5. Ausleger-Segment 2 (vom Kniegelenk zum Düsenkopf)
    this.refuelBeam.lineStyle(2.8, 0x475569, 1);
    this.refuelBeam.beginPath();
    this.refuelBeam.moveTo(curMidX, curMidY);
    this.refuelBeam.lineTo(curTipX, curTipY);
    this.refuelBeam.strokePath();

    // Teleskopzylinder-Akzent
    this.refuelBeam.lineStyle(1.2, 0xe2e8f0, 0.85);
    this.refuelBeam.beginPath();
    this.refuelBeam.moveTo(curMidX, curMidY);
    this.refuelBeam.lineTo(curTipX, curTipY);
    this.refuelBeam.strokePath();

    // 6. Durchhängendes Betankungskabel (gehalten vom Auslegerarm)
    const cableDist = Math.hypot(curTipX - pumpBaseX, curTipY - pumpBaseY);
    const sag = Math.min(18, 4 + cableDist * 0.14);
    const cp1X = pumpBaseX + (curTipX - pumpBaseX) * 0.35;
    const cp1Y = Math.max(pumpBaseY, curTipY) + sag;
    const cp2X = pumpBaseX + (curTipX - pumpBaseX) * 0.70;
    const cp2Y = Math.max(pumpBaseY, curTipY) + sag;

    // Äußerer robuster Gummimantel
    this.refuelBeam.lineStyle(3.4, 0x090d16, 0.95);
    this.refuelBeam.beginPath();
    this.refuelBeam.moveTo(pumpBaseX, pumpBaseY);
    for (let t = 0.05; t <= 1.0; t += 0.05) {
      const u = 1 - t;
      const qx = u*u*u*pumpBaseX + 3*u*u*t*cp1X + 3*u*t*t*cp2X + t*t*t*curTipX;
      const qy = u*u*u*pumpBaseY + 3*u*u*t*cp1Y + 3*u*t*t*cp2Y + t*t*t*curTipY;
      this.refuelBeam.lineTo(qx, qy);
    }
    this.refuelBeam.strokePath();

    // Betankungskabel-Ader (konstante Industriefarbe)
    const hoseColor = 0x334155;
    this.refuelBeam.lineStyle(1.8, hoseColor, 0.95);
    this.refuelBeam.beginPath();
    this.refuelBeam.moveTo(pumpBaseX, pumpBaseY);
    for (let t = 0.05; t <= 1.0; t += 0.05) {
      const u = 1 - t;
      const qx = u*u*u*pumpBaseX + 3*u*u*t*cp1X + 3*u*t*t*cp2X + t*t*t*curTipX;
      const qy = u*u*u*pumpBaseY + 3*u*u*t*cp1Y + 3*u*t*t*cp2Y + t*t*t*curTipY;
      this.refuelBeam.lineTo(qx, qy);
    }
    this.refuelBeam.strokePath();

    // 7. Betankungsdüse & Haltekopf am Ende des Arms
    this.refuelBeam.fillStyle(0x1e293b, 1);
    this.refuelBeam.fillRect(curTipX - 3, curTipY - 3, 6, 6);
    this.refuelBeam.fillStyle(0x475569, 1);
    this.refuelBeam.fillRect(curTipX - 2, curTipY - 2, 4, 4);

    // Status-LED an der Düse: Grün blinkend beim Tanken, Grün statisch beim Abkoppeln/Voll, Blau im Standby
    const ledColor = isActivelyRefueling ? 0x10b981 : (this.fuelArmState.activeWeight > 0.15 ? 0x38bdf8 : 0x0284c7);
    const ledAlpha = isActivelyRefueling ? (0.6 + 0.4 * Math.sin(now * 0.008)) : (0.4 + 0.3 * Math.sin(now * 0.003));
    this.refuelBeam.fillStyle(ledColor, ledAlpha);
    this.refuelBeam.fillCircle(curTipX, curTipY, 2.0);

    if (!shouldDeploy && this.fuelArmState.activeWeight < 0.02 && Math.abs(curTipX - parkTipX) < 1.0 && Math.abs(curTipY - parkTipY) < 1.0) {
      this.fuelArmState.isParkedDrawn = true;
    } else {
      this.fuelArmState.isParkedDrawn = false;
    }
  }

  updateRepairArm(shouldDeploy, delta) {
    if (!this.repairArm) return;

    // Oberflächen-Prüfung: Arm bleibt am Hangar sichtbar, solange Oberfläche im Sichtfeld der Kamera ist
    if (this.scene?.currentPlanet === 'mars') {
      if (this.repairArmState) this.repairArmState.activeWeight = 0;
      this.repairArm.clear();
      return;
    }

    const cam = this.scene?.cameras?.main;
    const isSurfaceInView = (this.gy <= 6) || (cam && cam.worldView && cam.worldView.top <= 10);
    if (!isSurfaceInView) {
      if (this.repairArmState) {
        this.repairArmState.activeWeight = 0;
        this.repairArmState.isParkedDrawn = true;
      }
      this.repairArm.clear();
      return;
    }

    // Roboterarm-Sockel exakt an die tatsächliche Hangar-Größe & Dachkante binden:
    const dockBuilding = this.scene?.baseSystem?.buildings?.find(b => b.id === 'dock');
    const dockSprite = dockBuilding?.sprite;
    const hTier = this.scene?.baseSystem?.hangarTier || 1;

    let dockH = 42;
    let dockW = 64;
    if (dockSprite && dockSprite.displayHeight > 10) {
      dockH = dockSprite.displayHeight;
      dockW = dockSprite.displayWidth;
    } else if (hTier > 4) {
      dockH = 72;
      dockW = 112;
    } else if (hTier > 1) {
      dockH = 56;
      dockW = 88;
    }

    const dockCenterX = dockSprite ? dockSprite.x : (15 * TILE_SIZE);
    // Schweißarmsockel sitzt fest auf der rechten Dachkante des Hangars
    const armBaseX = Math.round(dockCenterX + dockW * 0.30);
    const armBaseY = Math.round(-dockH + 4);

    // 6 markante Schweißpunkte am Fahrzeug (statt kontinuierlichem Schleifen):
    const REPAIR_SPOTS = [
      { dx: -12, dy:  1 }, // 1. Bohrkopf / Spitze vorne
      { dx:  -7, dy:  7 }, // 2. Fahrwerk / vordere Kette
      { dx:  -1, dy: -9 }, // 3. Cockpit-Dach / Panzerung
      { dx:   4, dy: -4 }, // 4. Motorblock / Mitte
      { dx:  11, dy: -7 }, // 5. Heck-Spoiler / Auspuff
      { dx:  10, dy:  7 }  // 6. Hintere Kette / Aufhängung
    ];

    if (!this.repairArmState) {
      this.repairArmState = {
        curTipX: armBaseX - 6,
        curTipY: armBaseY + 12,
        curMidX: armBaseX - 12,
        curMidY: armBaseY + 5,
        activeWeight: 0,
        spotIndex: 0,
        phase: 'traveling', // 'traveling' | 'welding'
        timer: 0,
        isWelding: false,
        lastSoundTime: 0,
        isParkedDrawn: false,
        lastBaseX: armBaseX,
        lastBaseY: armBaseY
      };
    }

    // Bei Hangar-Upgrade Sockelpositionen synchronisieren
    const armBaseDist = Math.hypot((this.repairArmState.lastBaseX != null ? this.repairArmState.lastBaseX : armBaseX) - armBaseX, (this.repairArmState.lastBaseY != null ? this.repairArmState.lastBaseY : armBaseY) - armBaseY);
    if (armBaseDist > 6) {
      this.repairArmState.curTipX = armBaseX - 6;
      this.repairArmState.curTipY = armBaseY + 12;
      this.repairArmState.curMidX = armBaseX - 12;
      this.repairArmState.curMidY = armBaseY + 5;
      this.repairArmState.lastBaseX = armBaseX;
      this.repairArmState.lastBaseY = armBaseY;
      this.repairArmState.isParkedDrawn = false;
    }

    if (!shouldDeploy) {
      this.repairArmState.isWelding = false;
    }

    this.repairArm.clear();

    const now = Date.now();
    const dt = Math.min(0.05, (delta || 16) / 1000);

    if (typeof this.repairArmState.spotIndex !== 'number' || isNaN(this.repairArmState.spotIndex)) {
      this.repairArmState.spotIndex = 0;
    }
    if (!this.repairArmState.phase) {
      this.repairArmState.phase = 'traveling';
    }
    if (typeof this.repairArmState.timer !== 'number' || isNaN(this.repairArmState.timer)) {
      this.repairArmState.timer = 0;
    }
    if (typeof this.repairArmState.isWelding !== 'boolean') {
      this.repairArmState.isWelding = false;
    }

    const isConnected = this.repairArmState.activeWeight > 0.75;
    const isStationary = shouldDeploy && (this.hull < this.maxHull);

    // Park-Position am Hangar-Dach (Arm sauber oberhalb des Bodens eingeklappt bei y <= -20)
    const parkTipX = armBaseX - 6;
    const parkTipY = armBaseY + 14;
    const parkMidX = armBaseX - 12;
    const parkMidY = armBaseY + 6;

    let targetTipX = parkTipX;
    let targetTipY = parkTipY;
    let targetMidX = parkMidX;
    let targetMidY = parkMidY;

    // Maximale optische Ausladung des Reparaturarms:
    // T1: ~85px (reicht für gx=13..17)
    // T2-4: ~98px
    // T5+: ~120px
    const maxRepairArmReach = (hTier === 1 ? 85 : (hTier <= 4 ? 98 : 120));

    if (isStationary) {
      const vehX = this.sprite ? this.sprite.x : (this.gx * TILE_SIZE + 16);
      const vehY = this.sprite ? this.sprite.y : (this.gy * TILE_SIZE + 16);

      const spotIdx = Math.abs(this.repairArmState.spotIndex || 0) % REPAIR_SPOTS.length;
      const spot = REPAIR_SPOTS[spotIdx] || REPAIR_SPOTS[0];
      const spotX = vehX + spot.dx;
      const spotY = vehY + spot.dy;

      const distToSpotFromBase = Math.hypot(spotX - armBaseX, spotY - armBaseY);
      const isWithinReach = distToSpotFromBase <= maxRepairArmReach;

      if (isWithinReach) {
        const distToSpot = Math.hypot(this.repairArmState.curTipX - spotX, this.repairArmState.curTipY - spotY);

        if (this.repairArmState.phase === 'traveling') {
          this.repairArmState.isWelding = false;
          targetTipX = spotX;
          targetTipY = spotY;

          // Schweißen startet NUR, wenn der Arm den Punkt tatsächlich optisch erreichen kann!
          if (isConnected && distToSpot < 3.5) {
            this.repairArmState.phase = 'welding';
            this.repairArmState.timer = 0;
            this.repairArmState.isWelding = true;
          }
        } else if (this.repairArmState.phase === 'welding') {
          this.repairArmState.isWelding = true;
          this.repairArmState.timer += delta;

          // Am Punkt fixieren mit ganz feinem Schweiß-Mikrozittern (+/- 0.4px)
          const microJitterX = (Math.random() - 0.5) * 0.8;
          const microJitterY = (Math.random() - 0.5) * 0.8;
          targetTipX = spotX + microJitterX;
          targetTipY = spotY + microJitterY;

          // Schweißintervall pro Punkt an Hangar-Stufe anpassen
          const spotDuration = Math.max(380, 1400 - (hTier - 1) * 110);
          if (this.repairArmState.timer >= spotDuration) {
            this.repairArmState.spotIndex = (this.repairArmState.spotIndex + 1) % REPAIR_SPOTS.length;
            this.repairArmState.phase = 'traveling';
            this.repairArmState.timer = 0;
            this.repairArmState.isWelding = false;
          }
        }

        // Ellbogen-Gelenk kinematischer Zwischenpunkt
        targetMidX = (armBaseX + targetTipX) / 2 + 5;
        targetMidY = Math.min(armBaseY, targetTipY) - 15;

        const deploySpeed = 3.5 + hTier * 0.7;
        this.repairArmState.activeWeight = Phaser.Math.Linear(this.repairArmState.activeWeight, 1.0, dt * deploySpeed);
      } else {
        // Außer Reichweite: Arm bleibt in der Parkposition eingeklappt!
        this.repairArmState.isWelding = false;
        this.repairArmState.phase = 'traveling';
        this.repairArmState.timer = 0;

        targetTipX = parkTipX;
        targetTipY = parkTipY;
        targetMidX = parkMidX;
        targetMidY = parkMidY;

        const deploySpeed = 3.5 + hTier * 0.7;
        this.repairArmState.activeWeight = Phaser.Math.Linear(this.repairArmState.activeWeight, 0.0, dt * (deploySpeed * 1.2));
      }
    } else {
      // Wenn Hülle repariert oder Auto weiterfährt: Sofort zur Parkposition zurückfahren!
      this.repairArmState.isWelding = false;
      this.repairArmState.phase = 'traveling';
      this.repairArmState.timer = 0;
      this.repairArmState.lastSoundTime = 0;

      targetTipX = parkTipX;
      targetTipY = parkTipY;
      targetMidX = parkMidX;
      targetMidY = parkMidY;

      const deploySpeed = 3.5 + hTier * 0.7;
      this.repairArmState.activeWeight = Phaser.Math.Linear(this.repairArmState.activeWeight, 0.0, dt * (deploySpeed * 1.2));
    }

    // Kinematische Nachführung der Gelenke
    const moveSpeed = this.repairArmState.isWelding ? (14.0 + hTier * 1.5) : (7.0 + hTier * 1.0);
    this.repairArmState.curTipX = Phaser.Math.Linear(this.repairArmState.curTipX, targetTipX, dt * moveSpeed);
    this.repairArmState.curTipY = Phaser.Math.Linear(this.repairArmState.curTipY, targetTipY, dt * moveSpeed);
    this.repairArmState.curMidX = Phaser.Math.Linear(this.repairArmState.curMidX, targetMidX, dt * moveSpeed);
    this.repairArmState.curMidY = Phaser.Math.Linear(this.repairArmState.curMidY, targetMidY, dt * moveSpeed);

    const curTipX = this.repairArmState.curTipX;
    const curTipY = this.repairArmState.curTipY;
    const curMidX = this.repairArmState.curMidX;
    const curMidY = this.repairArmState.curMidY;

    // 2. Sockel & Drehscheibe an der Hangar-Überdachung
    this.repairArm.fillStyle(0x1e293b, 1);
    this.repairArm.fillRect(armBaseX - 5, armBaseY - 4, 10, 7);
    this.repairArm.fillStyle(0x0284c7, 1);
    this.repairArm.fillCircle(armBaseX, armBaseY, 3.5);

    // 3. Segment 1: Hauptausleger (Arm von Basis zu Gelenk)
    this.repairArm.lineStyle(3.5, 0x334155, 1);
    this.repairArm.beginPath();
    this.repairArm.moveTo(armBaseX, armBaseY);
    this.repairArm.lineTo(curMidX, curMidY);
    this.repairArm.strokePath();

    // Warnstreifen / Farb-Akzent auf Hauptausleger
    this.repairArm.lineStyle(1.6, 0xf59e0b, 0.9);
    this.repairArm.beginPath();
    this.repairArm.moveTo(armBaseX, armBaseY);
    this.repairArm.lineTo(curMidX, curMidY);
    this.repairArm.strokePath();

    // 4. Ellbogen-Gelenk
    this.repairArm.fillStyle(0x0f172a, 1);
    this.repairArm.fillCircle(curMidX, curMidY, 3.5);
    this.repairArm.fillStyle(this.repairArmState.isWelding ? 0x38bdf8 : isConnected ? 0x10b981 : 0x64748b, 1);
    this.repairArm.fillCircle(curMidX, curMidY, 1.8);

    // 5. Segment 2: Unterarm (vom Gelenk zum Schweißkopf)
    this.repairArm.lineStyle(2.8, 0x475569, 1);
    this.repairArm.beginPath();
    this.repairArm.moveTo(curMidX, curMidY);
    this.repairArm.lineTo(curTipX, curTipY);
    this.repairArm.strokePath();

    // Hydraulikzylinder-Akzent
    this.repairArm.lineStyle(1.2, 0xe2e8f0, 0.85);
    this.repairArm.beginPath();
    this.repairArm.moveTo(curMidX, curMidY);
    this.repairArm.lineTo(curTipX, curTipY);
    this.repairArm.strokePath();

    // 6. Schweißkopf / Werkzeugdüse
    this.repairArm.fillStyle(0x1e293b, 1);
    this.repairArm.fillRect(curTipX - 2, curTipY - 3, 4, 5);

    // 7. Effekte: 1,5s Schweißanimation an diesem Punkt (kompakt & dezent skaliert)
    if (this.repairArmState.isWelding && shouldDeploy && this.hull < this.maxHull) {
      // 1. Zarter Schweißlichtbogen-Aura (hellblau / cyan)
      const arcRadius = 1.6 + Math.random() * 1.6;
      this.repairArm.fillStyle(0x38bdf8, 0.6);
      this.repairArm.fillCircle(curTipX, curTipY, arcRadius);

      // 2. Glühender Heißer Kern (weiß)
      this.repairArm.fillStyle(0xffffff, 0.95);
      this.repairArm.fillCircle(curTipX, curTipY, 1.0);

      // 3. Zweiter innerer Lichtblitz
      this.repairArm.fillStyle(0xe0f2fe, 0.9);
      this.repairArm.fillCircle(curTipX, curTipY, 0.6);

      // 4. Sprühende Schweißfunken (feine, kurze Funkenbahnen)
      const sparkCount = 3 + Math.floor(Math.random() * 3);
      for (let s = 0; s < sparkCount; s++) {
        const angle = Math.random() * Math.PI * 2;
        const sparkDist = 2.5 + Math.random() * 4.5;
        const sparkColor = (Math.random() > 0.4) ? 0xfacc15 : (Math.random() > 0.5 ? 0xf97316 : 0xffffff);
        const sparkAlpha = 0.7 + Math.random() * 0.3;

        this.repairArm.lineStyle(0.8, sparkColor, sparkAlpha);
        this.repairArm.beginPath();
        this.repairArm.moveTo(curTipX, curTipY);
        this.repairArm.lineTo(curTipX + Math.cos(angle) * sparkDist, curTipY + Math.sin(angle) * sparkDist);
        this.repairArm.strokePath();
      }

      // 5. Akustisches Schweiß-Zischen
      if (now - (this.repairArmState.lastSoundTime || 0) > 120) {
        this.repairArmState.lastSoundTime = now;
        if (soundFx && soundFx.playWeldSparks) {
          soundFx.playWeldSparks();
        }
      }
    } else if (this.repairArmState.activeWeight > 0.15) {
      // Beim Fahren / Spot-Wechsel: Ziel-Sensor-LED (blau-türkis)
      this.repairArm.fillStyle(0x06b6d4, 0.9);
      this.repairArm.fillCircle(curTipX, curTipY, 1.6);
    } else {
      // Inaktiv / Standby am Dach: Dezente Standby-LED
      const pulse = 0.4 + 0.3 * Math.sin(now * 0.003);
      this.repairArm.fillStyle(0x0284c7, pulse);
      this.repairArm.fillCircle(curTipX, curTipY, 1.4);
    }

    if (!shouldDeploy && this.repairArmState.activeWeight < 0.01 && Math.abs(curTipX - parkTipX) < 0.4 && Math.abs(curTipY - parkTipY) < 0.4) {
      this.repairArmState.isParkedDrawn = true;
    } else {
      this.repairArmState.isParkedDrawn = false;
    }
  }

  handleInput(dir) {
    if (soundFx && soundFx._refuelActive && soundFx.stopRefuel) {
      soundFx.stopRefuel();
    }
    const atSurface = this.gy <= -1 || (this.sprite && this.sprite.y <= -16);
    if (this.fuel <= 0 && !atSurface) {
      soundFx.stopDrive();
      return false; // Kein Treibstoff unter Tage
    }

    if (this.state === PLAYER_STATES.IDLE) {
      this.resetSpeedBoosts();
    } else {
      if (dir !== 'UP') {
        this.flightBoostTimer = 0;
        this.flightBoostMult = 1.0;
      }
      if (dir !== 'DOWN') {
        this._descentBoostTimer = 0;
        this._descentBoostMult = 1.0;
      }
    }

    let targetGx = this.gx;
    let targetGy = this.gy;

    // Richtungs-Textur & Bohrkopf anpassen
    if (dir === 'LEFT') {
      targetGx--;
      this.setVisualDirection('LEFT');
    } else if (dir === 'RIGHT') {
      targetGx++;
      this.setVisualDirection('RIGHT');
    } else if (dir === 'DOWN') {
      targetGy++;
      this.setVisualDirection('DOWN');
    } else if (dir === 'UP') {
      // Wenn das Fahrzeug bereits an der Oberfläche ist (gy <= -1 oder y <= -16),
      // kann es nicht in die Luft / den Himmel fliegen!
      if (this.sprite.y <= -16 || this.gy <= -1) {
        soundFx.stopDrive();
        if (this.scene.inputHandler?.lockedDirection === 'UP') {
          this.scene.inputHandler.cancelLock();
        }
        return false;
      }

      // Prüfen ob die Kachel direkt über dem Bohrer feste Erde / Erz ist
      const checkGy = Math.floor((this.sprite.y - TILE_SIZE / 2 - 2) / TILE_SIZE);
      if (checkGy >= 0 && this.gridSystem.isSolid(this.gx, checkGy)) {
        // NACH OBEN BOHREN!
        const tile = this.gridSystem.getTile(this.gx, checkGy);
        if (!tile || tile.indestructible || checkGy === 0) {
          soundFx.stopDrive();
          if (this.scene.inputHandler?.lockedDirection === 'UP') {
            this.scene.inputHandler.cancelLock();
          }
          return false;
        }

        soundFx.stopDrive();
        this.setVisualDirection('UP');
        this.startDrilling(this.gx, checkGy);
        return true;
      }

      // Wenn frei: Flüssigen Flug starten (Ketten und Bohrer stehen still!)
      soundFx.stopDrive();
      this.state = PLAYER_STATES.FLYING;
      this.trackFrame = 0;
      this.trackAnimTimer = 0;
      this.updateDrillTexture();
      this.flySoundTimer = 0;
      soundFx.startJetpack();
      return true;
    }

    // Grenzprüfung Weltbreite (Oberfläche umfasst alle Gebäude von Drohnen-Hangar gx -16 bis Kraftwerk gx 42; Untertage prozedural endlos)
    const minGx = targetGy <= 0 ? -60 : -1000;
    const maxGx = targetGy <= 0 ? 70 : 1000;
    if (targetGx < minGx || targetGx > maxGx) {
      soundFx.stopDrive();
      if (this.scene.inputHandler?.lockedDirection) {
        this.scene.inputHandler.cancelLock();
      }
      return false;
    }

    // Prüfen ob Zielfeld solid ist (für LINKS, RECHTS, UNTEN)
    const isTargetSolid = this.gridSystem.isSolid(targetGx, targetGy);

    if (!isTargetSolid) {
      // Freies Feld: normale Fahrt
      soundFx.startDrive();
      this.moveTo(targetGx, targetGy);
      this.consumeFuel(0.3);
      return true;
    } else {
      // Festes Feld: Bohren
      soundFx.stopDrive();
      const tile = this.gridSystem.getTile(targetGx, targetGy);
      if (!tile || tile.indestructible || targetGy === 0) {
        if (targetGy === 0) {
          this.scene.events.emit('notify', 'Oberfläche unzerstörbar! Nutze den überdachten Schachteinstieg.');
        }
        if (this.scene.inputHandler?.lockedDirection === dir) {
          this.scene.inputHandler.cancelLock();
        }
        return false;
      }

      this.startDrilling(targetGx, targetGy);
      return true;
    }
  }

  processFlying(delta, inputDir) {
    const inputHandler = this.scene.inputHandler;
    const isUpActive = (inputDir === 'UP') ||
      (inputHandler && (inputHandler.cursors?.up?.isDown || inputHandler.wasd?.W?.isDown || inputHandler.flyButtonPressed || inputHandler.touchDirection === 'UP' || inputHandler.isAutoAscending));

    // Wenn kein Treibstoff mehr vorhanden ist oder Aufstieg beendet wurde
    if (this.fuel <= 0 || !isUpActive) {
      // Boost zurücksetzen wenn Taste losgelassen
      this.resetSpeedBoosts();
      this.stopFlying();
      return;
    }

    const dt = Math.min(delta, 100) / 1000;

    // ── Vertikaler Geschwindigkeits-Boost ──────────────────────────────────
    // Alle 3 Sekunden kontinuierlichen Aufstiegs erhöht sich die Stufe
    this.flightBoostTimer += dt;
    const boostStage = Math.floor(this.flightBoostTimer / 3.0); // 0 bei <3s, 1 bei 3-6s, 2 bei 6-9s, …
    const targetBoost = Math.min(8.0, Math.pow(1.9, boostStage));  // 1 → 1.9 → 3.6 → 6.9 → 8
    // Weiche, zügige Annäherung an Ziel-Boost (spürbares Beschleunigungsgefühl)
    this.flightBoostMult += (targetBoost - this.flightBoostMult) * Math.min(1, dt * 2.5);

    // ── Oberflächen- & Decken-Bremse ────────────────────────────────────────
    // Die Verlangsamung zum Flugende dem erreichten Speed anpassen!
    let effectiveBoost = this.flightBoostMult;

    if (this.flightBoostTimer >= 3.0 || this.flightBoostMult > 1.2 || this._activeFlightPeakBoost) {
      // Höchstgeschwindigkeit während des Bremsvorgangs festhalten, damit der Bremsweg nicht mitten im Bremsen schrumpft
      const peakSpeed = Math.max(this.flightBoostMult, this._activeFlightPeakBoost || 1.0);
      const boostRatio = Math.max(0, Math.min(1.0, (peakSpeed - 1.0) / 7.0));

      // Bremsweg skaliert dynamisch mit dem erreichten Speed:
      // Bei leichtem Boost (~1.9x): ca. 6.7 Kacheln (~214px)
      // Bei maximalem Boost (8.0x): volle 18 Kacheln (576px)
      const brakeTiles = 5 + boostRatio * 13;
      const BRAKE_DIST = brakeTiles * TILE_SIZE;

      // Bremsstärke und Mindestgeschwindigkeit am Touchdown skaliert mit dem Speed:
      // Bei niedrigem Speed sanft auf ~0.85x abfangen (kein Kriechen aus weiter Ferne)
      // Bei Höchstgeschwindigkeit kraftvoll bis auf 0.18x herunterbremsen
      const minFactor = Math.max(0.18, 0.95 - boostRatio * 0.77);
      const brakeExponent = 1.2 + boostRatio * 0.5;

      let nearestStopDist = Infinity;

      // 1. Distanz zur Erdoberfläche (Erdoberfläche-Niveau gy = -1, y = -16)
      const surfaceStopY = -16;
      if (this.sprite.y > surfaceStopY) {
        nearestStopDist = this.sprite.y - surfaceStopY;
      }

      // 2. Distanz zu festen Deckenkacheln im Schacht / Stollen
      const currentHeadGy = Math.floor((this.sprite.y - TILE_SIZE / 2) / TILE_SIZE);
      const headLeftGx = Math.floor((this.sprite.x - 7) / TILE_SIZE);
      const headRightGx = Math.floor((this.sprite.x + 7) / TILE_SIZE);
      const maxCheckTiles = Math.min(24, Math.ceil(brakeTiles) + 2);

      for (let dy = 1; dy <= maxCheckTiles; dy++) {
        const checkGy = currentHeadGy - dy;
        if (checkGy >= 0) {
          if (this.gridSystem.isSolid(headLeftGx, checkGy) || this.gridSystem.isSolid(headRightGx, checkGy)) {
            // Unterkante des festen Blocks: (checkGy + 1) * TILE_SIZE + TILE_SIZE / 2
            const ceilingBottomY = (checkGy + 1) * TILE_SIZE + TILE_SIZE / 2;
            const distToCeiling = this.sprite.y - ceilingBottomY;
            if (distToCeiling < nearestStopDist) {
              nearestStopDist = distToCeiling;
            }
            break;
          }
        }
      }

      if (nearestStopDist < BRAKE_DIST) {
        this._activeFlightPeakBoost = peakSpeed;
        const progress = Math.max(0, Math.min(1, Math.max(0, nearestStopDist) / BRAKE_DIST));
        const brakeFactor = Math.pow(progress, brakeExponent);
        effectiveBoost = minFactor + (peakSpeed - minFactor) * brakeFactor;
        // Internen Flug-Boost abbauen, damit nach der Landung kein Rest-Boost verbleibt
        this.flightBoostMult = Math.min(this.flightBoostMult, Math.max(1.0, effectiveBoost));
      } else {
        this._activeFlightPeakBoost = null;
      }
    } else {
      this._activeFlightPeakBoost = null;
    }

    const baseSpeed = this.flightSpeed || 140;
    const effectiveSpeed = baseSpeed * effectiveBoost;

    // Treibstoffverbrauch konstant – unabhängig vom Boost
    this.consumeFuel(dt * 1.8);

    // Zwei sichtbare blaue Jetpack-Strahlen unter dem Fahrgestell
    const n1X = this.sprite.x - 7;
    const n1Y = this.sprite.y + 15;
    const n2X = this.sprite.x + 7;
    const n2Y = this.sprite.y + 15;

    this.leftThrustParticles.setPosition(n1X, n1Y);
    this.rightThrustParticles.setPosition(n2X, n2Y);

    if (!this.leftThrustParticles.emitting) {
      this.leftThrustParticles.start();
      this.rightThrustParticles.start();
    }

    // Jetpack-Sound dauerhaft laufen lassen (ohne ständiges Neu-Initialisieren)
    if (!soundFx._jetpackActive) {
      soundFx.startJetpack();
    }

    // Flüssiger Aufstieg mit dynamischer Boost-Geschwindigkeit
    const dy = effectiveSpeed * dt;
    const nextY = this.sprite.y - dy;

    // Horizontale Steuerung während des Flugs (konsistente Geschwindigkeit wie Steigflug)
    let isSteeringHoriz = false;
    if (inputHandler) {
      const isLeft = inputHandler.cursors?.left?.isDown || inputHandler.wasd?.A?.isDown || inputHandler.touchDirection === 'LEFT';
      const isRight = inputHandler.cursors?.right?.isDown || inputHandler.wasd?.D?.isDown || inputHandler.touchDirection === 'RIGHT';
      const horizSpeed = baseSpeed * dt;

      const topGy = Math.floor((this.sprite.y - 10) / TILE_SIZE);
      const bottomGy = Math.floor((this.sprite.y + 10) / TILE_SIZE);

      if (isLeft) {
        isSteeringHoriz = true;
        const nextX = this.sprite.x - horizSpeed;
        const leftGx = Math.floor((nextX - 10) / TILE_SIZE);
        const minGx = this.sprite.y <= -16 ? -60 : -1000;
        const canMoveLeft = leftGx >= minGx && (
          this.sprite.y <= -16 ||
          ((topGy < 0 || !this.gridSystem.isSolid(leftGx, topGy)) &&
           (bottomGy < 0 || !this.gridSystem.isSolid(leftGx, bottomGy)))
        );
        if (canMoveLeft) {
          this.sprite.x = nextX;
          this.x = nextX;
          this.gx = Math.round((this.x - TILE_SIZE / 2) / TILE_SIZE);
          this.setVisualDirection('LEFT');
        }
      } else if (isRight) {
        isSteeringHoriz = true;
        const nextX = this.sprite.x + horizSpeed;
        const rightGx = Math.floor((nextX + 10) / TILE_SIZE);
        const maxGx = this.sprite.y <= -16 ? 70 : 1000;
        const canMoveRight = rightGx <= maxGx && (
          this.sprite.y <= -16 ||
          ((topGy < 0 || !this.gridSystem.isSolid(rightGx, topGy)) &&
           (bottomGy < 0 || !this.gridSystem.isSolid(rightGx, bottomGy)))
        );
        if (canMoveRight) {
          this.sprite.x = nextX;
          this.x = nextX;
          this.gx = Math.round((this.x - TILE_SIZE / 2) / TILE_SIZE);
          this.setVisualDirection('RIGHT');
        }
      }
    }

    // Sanfte Zentrierung im Schacht bei geradem Aufstieg (verhindert Hängenbleiben an Schachtwänden)
    if (!isSteeringHoriz && this.sprite.y > -16) {
      const targetCenterX = this.gx * TILE_SIZE + TILE_SIZE / 2;
      const diffX = targetCenterX - this.sprite.x;
      if (Math.abs(diffX) > 0.4) {
        this.sprite.x += Math.sign(diffX) * Math.min(Math.abs(diffX), baseSpeed * 0.3 * dt);
        this.x = this.sprite.x;
      }
    }

    // Kollisionsprüfung mit der Decke über dem Fahrzeug (unter Berücksichtigung der Fahrzeugbreite)
    const headY = nextY - TILE_SIZE / 2;
    const checkGy = Math.floor(headY / TILE_SIZE);

    if (checkGy >= 0) {
      const headLeftGx = Math.floor((this.sprite.x - 7) / TILE_SIZE);
      const headRightGx = Math.floor((this.sprite.x + 7) / TILE_SIZE);
      const hitCeiling = (
        this.gridSystem.isSolid(headLeftGx, checkGy) ||
        this.gridSystem.isSolid(headRightGx, checkGy)
      );

      if (hitCeiling) {
        // Decke berührt: Sanft direkt unter der festen Kachel stoppen
        const clampedY = (checkGy + 1) * TILE_SIZE + TILE_SIZE / 2;
        this.sprite.y = clampedY;
        this.y = clampedY;
        this.gy = Math.round((this.y - TILE_SIZE / 2) / TILE_SIZE);

        // Wenn Spieler weiter nach oben steuert: nahtlos Deckenbohren einleiten!
        const tile = this.gridSystem.getTile(this.gx, checkGy);
        const canDrill = isUpActive && this.gridSystem.isSolid(this.gx, checkGy) && tile && !tile.indestructible && checkGy > 0;

        if (canDrill) {
          this.flySoundTimer = 0;
          soundFx.stopJetpack();
          if (soundFx && soundFx.stopRefuel) {
            soundFx.stopRefuel();
          }
          if (this.leftThrustParticles) {
            this.leftThrustParticles.stop();
          }
          if (this.rightThrustParticles) {
            this.rightThrustParticles.stop();
          }
          this.setVisualDirection('UP');
          this.startDrilling(this.gx, checkGy);
        } else {
          this.stopFlying();
          if (this.scene?.inputHandler?.lockedDirection === 'UP') {
            this.scene.inputHandler.cancelLock();
          }
        }
        return;
      }
    }

    // Erreichen der Erdoberfläche (Boden-Niveau gy = -1, y = -16)
    if (nextY <= -16) {
      this.sprite.y = -16;
      this.y = -16;
      this.gy = -1;
      this.resetSpeedBoosts();
      this.stopFlying();
      this.checkDepthProgress();
      return;
    }

    // Kontinuierliche Positionsänderung mit konstanter Geschwindigkeit
    this.sprite.y = nextY;
    this.y = nextY;
    this.gy = (this.y - TILE_SIZE / 2) / TILE_SIZE;
    this.syncAttachments();
    this.checkDepthProgress();
  }

  isHoveringInAir() {
    if (!this.sprite) return false;

    // Erdoberfläche:
    if (this.sprite.y <= -15) {
      // Über dem Schachteinstieg (gx 19-20) schwebt der Bohrer über dem Abgrund
      return (this.gx >= 19 && this.gx <= 20);
    }

    // Unter Tage: prüfen ob unter den Ketten feste Kacheln liegen
    const footY = this.sprite.y + 17;
    const checkGy = Math.floor(footY / TILE_SIZE);
    if (checkGy < 0) return true;

    const leftGx = Math.floor((this.sprite.x - 8) / TILE_SIZE);
    const rightGx = Math.floor((this.sprite.x + 8) / TILE_SIZE);

    const solidGround = (this.gridSystem && (this.gridSystem.isSolid(leftGx, checkGy) || this.gridSystem.isSolid(rightGx, checkGy)));
    return !solidGround;
  }

  resetSpeedBoosts() {
    this.flightBoostTimer = 0;
    this.flightBoostMult = 1.0;
    this._descentBoostTimer = 0;
    this._descentBoostMult = 1.0;
    this._activeFlightPeakBoost = null;
    this._activeDescentPeakBoost = null;
  }

  stopFlying() {
    this.resetSpeedBoosts();
    this.flySoundTimer = 0;
    soundFx.stopJetpack();
    if (soundFx && soundFx.stopRefuel) {
      soundFx.stopRefuel();
    }
    if (this.leftThrustParticles) {
      this.leftThrustParticles.stop();
    }
    if (this.rightThrustParticles) {
      this.rightThrustParticles.stop();
    }

    // Wenn automatischer Steigflug aktiv war, sauber lösen
    if (this.scene?.inputHandler?.isAutoAscending) {
      this.scene.inputHandler.cancelAutoAscend();
    }

    // Präzise Kachel-Zentrierung beim Beenden des Flugs oder Sinkflugs (stets sauber auf Kachelzentrum einrasten)
    if (this.sprite.y <= -16 || this.gy <= -1) {
      this.sprite.y = -16;
      this.y = -16;
      this.gy = -1;
      this.gx = Math.round((this.sprite.x - TILE_SIZE / 2) / TILE_SIZE);
      this.sprite.x = this.gx * TILE_SIZE + TILE_SIZE / 2;
      this.x = this.sprite.x;
    } else {
      this.gx = Math.round((this.sprite.x - TILE_SIZE / 2) / TILE_SIZE);
      this.gy = Math.round((this.sprite.y - TILE_SIZE / 2) / TILE_SIZE);
      this.sprite.x = this.gx * TILE_SIZE + TILE_SIZE / 2;
      this.sprite.y = this.gy * TILE_SIZE + TILE_SIZE / 2;
      this.x = this.sprite.x;
      this.y = this.sprite.y;
    }

    this.state = PLAYER_STATES.IDLE;
    this.syncAttachments();
    this.checkDepthProgress();
  }

  setVisualDirection(dir) {
    this.currentDirection = dir;
    if (dir === 'LEFT' || dir === 'RIGHT') {
      this.lastHorizontalDirection = dir;
    }
    this.sprite.setAngle(0);
    this.sprite.setFlipX(false);
    this.updateDrillTexture();
    this.updateHeadlightVisibility();
  }

  moveTo(targetGx, targetGy, duration = null) {
    if (this.scene?.tweens) {
      this.scene.tweens.killTweensOf(this.sprite);
    }
    if (this.state === PLAYER_STATES.IDLE) {
      this.resetSpeedBoosts();
    } else if (targetGy <= this.gy) {
      this._descentBoostTimer = 0;
      this._descentBoostMult = 1.0;
    }
    this.flightBoostTimer = 0;
    this.flightBoostMult = 1.0;
    this.state = PLAYER_STATES.MOVING;
    this.moveTargetGx = targetGx;
    this.moveTargetGy = targetGy;
    this.moveTargetX = targetGx * TILE_SIZE + TILE_SIZE / 2;
    this.moveTargetY = (targetGy <= -1) ? -16 : (targetGy * TILE_SIZE + TILE_SIZE / 2);

    // Orthogonale Begradigung: Falls das Fahrzeug leicht versetzt auf einer Achse anfährt
    // (z. B. nach Beenden des Schwebens), die Querachse sofort bündig ausrichten,
    // damit die gefahrene Strecke immer EXAKT 32 Pixel beträgt und keine zufälligen Verzögerungen auftreten!
    if (targetGx !== this.gx) {
      this.sprite.y = this.moveTargetY;
      this.y = this.moveTargetY;
    } else if (targetGy !== this.gy) {
      this.sprite.x = this.moveTargetX;
      this.x = this.moveTargetX;
    }

    const moveDur = duration !== null ? duration : (this.moveDuration || 230);
    this.moveSpeed = Math.max(80, TILE_SIZE / (moveDur / 1000));
  }

  processMoving(delta, inputDir) {
    // Animierte Ketten nur bei Fahrt auf festem Untergrund (NICHT beim Schweben / in der Luft)
    const onGround = !this.isHoveringInAir();
    if (onGround) {
      this.trackAnimTimer = (this.trackAnimTimer || 0) + delta;
      if (this.trackAnimTimer >= 35) {
        this.trackAnimTimer = 0;
        this.trackFrame = ((this.trackFrame || 0) + 1) % 4;
        this.updateDrillTexture(this.trackFrame, true);
      }
    } else {
      if (this.trackFrame !== 0) {
        this.trackFrame = 0;
        this.updateDrillTexture();
      }
    }

    const dt = Math.min(delta, 100) / 1000;

    // Abstiegs-Boost: Alle 3 Sekunden DOWN-Fahrt wird schneller (max. 8×)
    const activeDir = inputDir || this.lastInputDir || (this.scene.inputHandler ? this.scene.inputHandler.getDirection() : null);
    const isMovingDown = (activeDir === 'DOWN') || (this.moveTargetGy > this.gy);

    if (isMovingDown) {
      this._descentBoostTimer = (this._descentBoostTimer || 0) + dt;
      const boostStage = Math.floor(this._descentBoostTimer / 3.0);
      const targetBoost = Math.min(8.0, Math.pow(1.9, boostStage));
      this._descentBoostMult = (this._descentBoostMult || 1) + (targetBoost - (this._descentBoostMult || 1)) * Math.min(1, dt * 2.5);
    } else {
      this._descentBoostTimer = 0;
      this._descentBoostMult = 1.0;
    }

    let descentMult = isMovingDown ? (this._descentBoostMult || 1.0) : 1.0;

    // ── Abbremsen zum Flug-/Abstiegs-Ende nach unten ─────────────────────────
    // Die Verlangsamung zum Flugende dem erreichten Speed anpassen!
    if (isMovingDown && (this._descentBoostTimer >= 3.0 || this._descentBoostMult > 1.2 || this._activeDescentPeakBoost)) {
      const peakSpeed = Math.max(this._descentBoostMult || 1.0, this._activeDescentPeakBoost || 1.0);
      const boostRatio = Math.max(0, Math.min(1.0, (peakSpeed - 1.0) / 7.0));

      const brakeTiles = 5 + boostRatio * 13;
      const BRAKE_DIST = brakeTiles * TILE_SIZE;
      const minFactor = Math.max(0.18, 0.95 - boostRatio * 0.77);
      const brakeExponent = 1.2 + boostRatio * 0.5;

      // Vorausschau für festen Boden
      let distToGround = Infinity;
      const targetGx = this.moveTargetGx;
      const leftGx = Math.floor((this.sprite.x - 7) / TILE_SIZE);
      const rightGx = Math.floor((this.sprite.x + 7) / TILE_SIZE);
      const maxCheckTiles = Math.min(24, Math.ceil(brakeTiles) + 2);

      for (let dy = 1; dy <= maxCheckTiles; dy++) {
        const checkGy = this.moveTargetGy + dy;
        if (checkGy >= 0) {
          if (this.gridSystem.isSolid(targetGx, checkGy) || this.gridSystem.isSolid(leftGx, checkGy) || this.gridSystem.isSolid(rightGx, checkGy)) {
            const solidTopY = checkGy * TILE_SIZE;
            distToGround = solidTopY - (this.sprite.y + TILE_SIZE / 2);
            break;
          }
        }
      }

      if (distToGround < BRAKE_DIST) {
        this._activeDescentPeakBoost = peakSpeed;
        const progress = Math.max(0, Math.min(1, Math.max(0, distToGround) / BRAKE_DIST));
        const brakeFactor = Math.pow(progress, brakeExponent);
        const targetMult = minFactor + (peakSpeed - minFactor) * brakeFactor;
        descentMult = Math.min(descentMult, targetMult);
        this._descentBoostMult = Math.min(this._descentBoostMult, Math.max(1.0, descentMult));
      } else {
        this._activeDescentPeakBoost = null;
      }
    } else {
      this._activeDescentPeakBoost = null;
    }

    let step = (this.moveSpeed || 200) * dt * descentMult;

    while (step > 0 && this.state === PLAYER_STATES.MOVING) {
      const dx = this.moveTargetX - this.sprite.x;
      const dy = this.moveTargetY - this.sprite.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 0.001 || step >= dist) {
        // Zielkachel exakt erreicht
        this.sprite.setPosition(this.moveTargetX, this.moveTargetY);
        this.gx = this.moveTargetGx;
        this.gy = this.moveTargetGy;
        this.x = this.moveTargetX;
        this.y = this.moveTargetY;
        this.syncAttachments();
        this.checkDepthProgress();

        step -= dist;

        // Nahtlose Weiterfahrt prüfen (kein 1-Frame-Hänger zwischen Kacheln!)
        const nextDir = inputDir || (this.scene.inputHandler ? this.scene.inputHandler.getDirection() : this.lastInputDir);
        const atSurfaceMoving = this.gy <= -1 || (this.sprite && this.sprite.y <= -16);
        if (nextDir && (this.fuel > 0 || atSurfaceMoving)) {
          let nextGx = this.gx;
          let nextGy = this.gy;
          if (nextDir === 'LEFT') nextGx--;
          else if (nextDir === 'RIGHT') nextGx++;
          else if (nextDir === 'DOWN') nextGy++;
          else if (nextDir === 'UP') {
            this.state = PLAYER_STATES.IDLE;
            this.resetSpeedBoosts();
            soundFx.stopDrive();
            this.handleInput(nextDir);
            break;
          }

          const minGx = nextGy <= 0 ? -60 : -1000;
          const maxGx = nextGy <= 0 ? 70 : 1000;
          if (nextGx < minGx || nextGx > maxGx) {
            this.state = PLAYER_STATES.IDLE;
            this.resetSpeedBoosts();
            soundFx.stopDrive();
            if (this.scene.inputHandler?.lockedDirection) {
              this.scene.inputHandler.cancelLock();
            }
            break;
          }

          const isTargetSolid = this.gridSystem.isSolid(nextGx, nextGy);
          if (!isTargetSolid) {
            // Freies Nachbarfeld: Nahtlos im selben Frame weiterfahren
            if (nextDir !== 'DOWN') {
              this._descentBoostTimer = 0;
              this._descentBoostMult = 1.0;
            } else if (this._descentBoostTimer >= 3.0 || this._descentBoostMult > 1.2 || this._activeDescentPeakBoost) {
              const peakSpeed = Math.max(this._descentBoostMult || 1.0, this._activeDescentPeakBoost || 1.0);
              const boostRatio = Math.max(0, Math.min(1.0, (peakSpeed - 1.0) / 7.0));
              const brakeTiles = 5 + boostRatio * 13;
              const BRAKE_DIST = brakeTiles * TILE_SIZE;
              const minFactor = Math.max(0.18, 0.95 - boostRatio * 0.77);
              const brakeExponent = 1.2 + boostRatio * 0.5;

              let lookDist = Infinity;
              const curLeftGx = Math.floor((this.sprite.x - 7) / TILE_SIZE);
              const curRightGx = Math.floor((this.sprite.x + 7) / TILE_SIZE);
              const maxCheckTiles = Math.min(24, Math.ceil(brakeTiles) + 2);

              for (let dyCheck = 1; dyCheck <= maxCheckTiles; dyCheck++) {
                const cGy = nextGy + dyCheck;
                if (cGy >= 0 && (this.gridSystem.isSolid(nextGx, cGy) || this.gridSystem.isSolid(curLeftGx, cGy) || this.gridSystem.isSolid(curRightGx, cGy))) {
                  lookDist = cGy * TILE_SIZE - (this.sprite.y + TILE_SIZE / 2);
                  break;
                }
              }

              if (lookDist < BRAKE_DIST) {
                this._activeDescentPeakBoost = peakSpeed;
                const p = Math.max(0, Math.min(1, Math.max(0, lookDist) / BRAKE_DIST));
                const bf = Math.pow(p, brakeExponent);
                const tm = minFactor + (peakSpeed - minFactor) * bf;
                descentMult = Math.min(descentMult, tm);
                this._descentBoostMult = Math.min(this._descentBoostMult, Math.max(1.0, descentMult));
                step = Math.min(step, (this.moveSpeed || 200) * dt * descentMult);
              } else {
                this._activeDescentPeakBoost = null;
              }
            }
            this.setVisualDirection(nextDir);
            this.moveTargetGx = nextGx;
            this.moveTargetGy = nextGy;
            this.moveTargetX = nextGx * TILE_SIZE + TILE_SIZE / 2;
            this.moveTargetY = nextGy * TILE_SIZE + TILE_SIZE / 2;
            const moveDur = this.moveDuration || 230;
            this.moveSpeed = Math.max(80, TILE_SIZE / (moveDur / 1000));
            this.consumeFuel(0.3);
            soundFx.startDrive();
          } else {
            // Feste Wand / Gestein: Anhalten oder Bohren starten
            this.state = PLAYER_STATES.IDLE;
            this.resetSpeedBoosts();
            soundFx.stopDrive();
            if (this.autoDrillEnabled !== false) {
              this.handleInput(nextDir);
            } else if (this.scene.inputHandler?.lockedDirection) {
              this.scene.inputHandler.cancelLock();
            }
            break;
          }
        } else {
          // Keine Richtungstaste aktiv: sauber an Kachelmitte anhalten
          this.state = PLAYER_STATES.IDLE;
          this.resetSpeedBoosts();
          this.trackFrame = 0;
          this.updateDrillTexture();
          soundFx.stopDrive();
          break;
        }
      } else {
        // Noch unterwegs zur aktuellen Kachelmitte
        this.sprite.x += (dx / dist) * step;
        this.sprite.y += (dy / dist) * step;
        this.syncAttachments();
        step = 0;
      }
    }

    if (this.state !== PLAYER_STATES.MOVING && this.state !== PLAYER_STATES.DRILLING) {
      if (this.trackFrame !== 0) {
        this.trackFrame = 0;
        this.updateDrillTexture();
      }
    }
  }

  getDrillBitPosition(targetGx, targetGy) {
    const dx = targetGx - this.gx;
    const dy = targetGy - this.gy;
    let drillX = this.sprite.x;
    let drillY = this.sprite.y;

    if (dy > 0) {
      // Bohren nach unten: Bohrkopf an Unterkante des Bohrers (bündig mit Ketten bei y=31)
      drillX = this.sprite.x;
      drillY = this.sprite.y + 15;
    } else if (dy < 0) {
      // Bohren nach oben: Bohrkopf an Oberkante (y=0)
      drillX = this.sprite.x;
      drillY = this.sprite.y - 16;
    } else if (dx > 0) {
      // Bohren nach rechts: Bohrkopf an rechter Spitze (x=48, y=15.5)
      drillX = this.sprite.x + 24;
      drillY = this.sprite.y - 0.5;
    } else if (dx < 0) {
      // Bohren nach links: Bohrkopf an linker Spitze (x=0, y=15.5)
      drillX = this.sprite.x - 24;
      drillY = this.sprite.y - 0.5;
    }
    return { x: drillX, y: drillY };
  }

  startDrilling(targetGx, targetGy) {
    this.resetSpeedBoosts();
    if (targetGy === 0) {
      if (this.scene?.inputHandler?.lockedDirection) {
        this.scene.inputHandler.cancelLock();
      }
      return;
    }
    if (this.hull <= 0) {
      if (!this._hullBrokenToastShown) {
        this._hullBrokenToastShown = true;
        this.scene.hud?.showToast('⚠️ Karosserie kritisch beschädigt (0 HP)! Bohrer blockiert – zur Basis zurückkehren oder Reparatur-Kit nutzen!', 'danger');
      }
      if (this.scene?.inputHandler?.lockedDirection) {
        this.scene.inputHandler.cancelLock();
      }
      return;
    }
    const tile = this.gridSystem.getTile(targetGx, targetGy);
    if (!tile || tile.indestructible) {
      if (this.scene?.inputHandler?.lockedDirection) {
        this.scene.inputHandler.cancelLock();
      }
      return;
    }
    // Sicherheit: nicht bohren wenn der Block schon leer ist (bereits abgebaut)!
    if (!this.gridSystem.isSolid(targetGx, targetGy)) return;

    if (tile.type && ['tile_boulder', 'tile_cache', 'tile_lava', 'tile_mars_water_sample'].includes(tile.type)) {
      this.discoverSpecialTile(tile.type);
    }

    this.state = PLAYER_STATES.DRILLING;
    this.drillTarget = { gx: targetGx, gy: targetGy };

    const bit = this.getDrillBitPosition(targetGx, targetGy);
    this.drillParticles.setPosition(bit.x, bit.y);
    this.drillParticles.start();
    soundFx.startDrilling();

    // Richtung passend zum Zielblock setzen
    const dx = targetGx - this.gx;
    const dy = targetGy - this.gy;
    if (dy > 0) this.setVisualDirection('DOWN');
    else if (dy < 0) this.setVisualDirection('UP');
    else if (dx > 0) this.setVisualDirection('RIGHT');
    else if (dx < 0) this.setVisualDirection('LEFT');
  }

  processDrilling(delta) {
    if (!this.drillTarget) {
      this.cancelDrilling();
      return;
    }

    if (this.fuel <= 0 || this.hull <= 0) {
      this.cancelDrilling();
      return;
    }

    // Spürbarer Treibstoffverbrauch während des schweren Bohrvorgangs durch Gestein
    this.consumeFuel(1.5 * (delta / 1000));

    // Animierte Bohrkopf-Drehung (Spiral-Wendeln wechseln flüssig alle 28ms über 6 Frames)
    this.drillAnimTimer = (this.drillAnimTimer || 0) + delta;
    if (this.drillAnimTimer >= 28) {
      this.drillAnimTimer = 0;
      this.drillFrame = ((this.drillFrame || 0) + 1) % 6;
      this.updateDrillTexture(this.drillFrame);
    }

    // Geräusch: kontinuierlicher Schleifer (startDrilling kümmert sich darum)
    // Kein per-frame playDrillTick() nötig

    const damage = this.drillPower * (delta / 1000);
    const result = this.gridSystem.damageTile(this.drillTarget.gx, this.drillTarget.gy, damage);

    if (!result) {
      this.cancelDrilling();
      return;
    }

    if (result.destroyed) {
      this.drillParticles.stop();
      soundFx.stopDrilling();
      this.updateDrillTexture();
      this.sprite.x = this.x;
      this.sprite.y = this.y;

      soundFx.playTileDestroy();

      // Statistik: Kachel abgebaut
      this.stats.totalTilesMined = (this.stats.totalTilesMined || 0) + 1;

      // Geringe XP für einfachen Kachelabbau
      this.addXp(1);

      if (result.ore) {
        this.discoverOre(result.ore);
        this.collectOre(result.ore);
      }

      const nextGx = this.drillTarget.gx;
      const nextGy = this.drillTarget.gy;
      this.drillTarget = null;
      this.moveTo(nextGx, nextGy, this.moveDuration);
    }
  }

  cancelDrilling() {
    this.resetSpeedBoosts();
    this.state = PLAYER_STATES.IDLE;
    this.drillTarget = null;
    this.drillParticles.stop();
    soundFx.stopDrilling();
    this.updateDrillTexture();
    this.sprite.x = this.x;
    this.sprite.y = this.y;
    this.syncAttachments();
  }

  discoverOre(oreType) {
    if (!oreType || !ORE_DATA[oreType]) return false;
    if (!this.discoveredOres) this.discoveredOres = new Set();
    if (this.discoveredOres.has(oreType)) return false;

    this.discoveredOres.add(oreType);
    if (!this.scene?.isRestoringState && this.scene && this.scene.events) {
      this.scene.events.emit('ore_discovered', oreType);
    }
    return true;
  }

  collectOre(oreType) {
    // Entdeckungs-Event bei erstem Fund ausführen (auch wenn Laderaum voll sein sollte)
    this.discoverOre(oreType);

    // Statistik: Erzabbau verlässlich erfassen (auch wenn Laderaum voll ist)
    if (!this.stats.totalOresMined) this.stats.totalOresMined = {};
    this.stats.totalOresMined[oreType] = (this.stats.totalOresMined[oreType] || 0) + 1;

    if (this.isCargoFull) {
      this.scene.events.emit('notify', 'Laderaum voll! Kann Erz nicht aufnehmen.');
      soundFx.playError();
      return;
    }

    this.cargo.push(oreType);

    const data = ORE_DATA[oreType];
    const xpGain = data ? Math.max(3, Math.round(1.1 * Math.pow(data.value, 0.62))) : 5;
    this.addXp(xpGain);

    soundFx.playGemCollect();

    if (this.scene && this.scene.events) {
      this.scene.events.emit('ore_collected', oreType);
    }
  }

  isOreDiscovered(oreKey) {
    if (!this.discoveredOres) this.discoveredOres = new Set();
    if (this.discoveredOres.has(oreKey)) return true;
    if (this.cargo && this.cargo.includes(oreKey)) {
      this.discoveredOres.add(oreKey);
      return true;
    }
    if (this.scene?.baseSystem?.depot?.ores?.[oreKey] > 0) {
      this.discoveredOres.add(oreKey);
      return true;
    }
    if (this.stats?.totalOresMined?.[oreKey] > 0) {
      this.discoveredOres.add(oreKey);
      return true;
    }
    return false;
  }

  isProductDiscovered(prodId) {
    if (!this.discoveredProducts) this.discoveredProducts = new Set();
    if (this.discoveredProducts.has(prodId)) return true;
    if ((this.factoryProducts?.[prodId] || 0) > 0) {
      this.discoveredProducts.add(prodId);
      return true;
    }
    if ((this.components?.[prodId] || 0) > 0) {
      this.discoveredProducts.add(prodId);
      return true;
    }
    if (this.cargo && this.cargo.includes(prodId)) {
      this.discoveredProducts.add(prodId);
      return true;
    }
    if ((this.scene?.baseSystem?.depot?.products?.[prodId] || 0) > 0) {
      this.discoveredProducts.add(prodId);
      return true;
    }
    if ((this.scene?.baseSystem?.depot?.bars?.[prodId] || 0) > 0) {
      this.discoveredProducts.add(prodId);
      return true;
    }
    if ((this.stats?.totalCrafted?.[prodId] || 0) > 0) {
      this.discoveredProducts.add(prodId);
      return true;
    }

    // 1. Schmelz-Barren: Freigeschaltet, sobald das Roherz entdeckt wurde
    if (prodId.startsWith('bar_')) {
      const ore = prodId.replace('bar_', '');
      if (this.isOreDiscovered(ore)) {
        this.discoveredProducts.add(prodId);
        return true;
      }
    }

    // 2. Fabrik-Produkte & Montage-Bauteile: Freigeschaltet, sobald alle Erze des Rezepts entdeckt sind
    if (FACTORY_PRODUCTS && FACTORY_PRODUCTS[prodId]) {
      const recipe = FACTORY_PRODUCTS[prodId].recipe || {};
      const allOresFound = Object.keys(recipe).length > 0 && Object.keys(recipe).every(matKey => {
        const rawKey = matKey.startsWith('bar_') ? matKey.replace('bar_', '') : matKey;
        return this.isOreDiscovered(rawKey);
      });
      if (allOresFound) {
        this.discoveredProducts.add(prodId);
        return true;
      }
    }

    // 3. Forscher-Bauteile: Freigeschaltet, sobald alle Erze der Forscher-Aufgabe entdeckt sind
    if (GEOLOGIST_QUESTS) {
      const quest = GEOLOGIST_QUESTS.find(q => q.rewardComp && q.rewardComp.key === prodId);
      if (quest && quest.reqs) {
        const allReqsFound = Object.keys(quest.reqs).length > 0 && Object.keys(quest.reqs).every(ore => this.isOreDiscovered(ore));
        if (allReqsFound) {
          this.discoveredProducts.add(prodId);
          return true;
        }
      }
    }

    return false;
  }

  discoverProduct(prodId) {
    if (!this.discoveredProducts) this.discoveredProducts = new Set();
    if (!this.discoveredProducts.has(prodId)) {
      this.discoveredProducts.add(prodId);
      if (!this.scene?.isRestoringState && this.scene && this.scene.events) {
        this.scene.events.emit('product_discovered', prodId);
      }
    }
  }

  discoverSpecialTile(type) {
    if (!this.discoveredSpecialTiles) this.discoveredSpecialTiles = new Set();
    if (this.discoveredSpecialTiles.has(type)) return false;
    this.discoveredSpecialTiles.add(type);
    if (!this.scene?.isRestoringState && this.scene && this.scene.events) {
      this.scene.events.emit('special_tile_discovered', type);
    }
    return true;
  }

  isSpecialTileDiscovered(type) {
    if (!this.discoveredSpecialTiles) this.discoveredSpecialTiles = new Set();
    return this.discoveredSpecialTiles.has(type);
  }

  checkDepthProgress() {
    const depthMeters = this.depthMeters;
    if (depthMeters > this.highestDepthReached) {
      this.highestDepthReached = depthMeters;
    }
    if (this._lastEmittedDepth !== depthMeters) {
      this._lastEmittedDepth = depthMeters;
      if (this.scene && this.scene.events) {
        this.scene.events.emit('depth_changed', depthMeters);
      }
    }
  }

  addXp(amount) {
    this.xp += amount;
    while (this.xp >= this.xpNeeded && this.level < 20) {
      this.xp -= this.xpNeeded;
      this.level++;
      this.xpNeeded = Math.round(this.xpNeeded * (this.level >= 10 ? 1.35 : 1.75));
      const bonusCash = LEVEL_BONUS_REWARDS[this.level] || (this.level * 2500);
      this.cash += bonusCash;
      if (this.stats) {
        this.stats.totalCashEarned = (this.stats.totalCashEarned || 0) + bonusCash;
      }
      soundFx.playPurchase();
      this.scene.events.emit('notify', `LEVEL AUFSTIEG: Du bist jetzt ${this.rankTitle}! (+€${bonusCash.toLocaleString('de-DE')} Beförderungs-Prämie)`);
      if (this.level === 10) {
        this.scene.events.emit('notify', 'GEHEIMAKTE DEKLASSIFIZIERT: Das Sperrgebiet im Osten wurde freigegeben! Du kannst nun die Raketen-Startbasis errichten.');
      }
      this.scene.events.emit('level_up', this.level);
      this.scene.events.emit('player_updated');
      this.scene.baseSystem?.updatePurchasableBuildingLabels?.();
    }
  }

  refuel() {
    this.fuel = this.maxFuel;
  }

  consumeFuel(amount) {
    // An der Erdoberfläche (gy <= -1 bzw. y <= -16) ist der Spritverbrauch komplett aus!
    if (this.gy <= -1 || (this.sprite && this.sprite.y <= -16)) {
      return true;
    }
    let eff = Math.max(0.1, this.fuelEfficiency || 1.0);
    if (this.scene?.currentPlanet === 'mars' && this.marsResearch?.vacuumThermo) {
      eff *= (1 + this.marsResearch.vacuumThermo * 0.15); // Stufe 1: +15%, Stufe 2: +30%, Stufe 3: +45%
    }
    const actualAmount = amount / eff;
    const oldFuel = this.fuel;
    this.fuel = Math.max(0, this.fuel - actualAmount);
    if (oldFuel > 0 && this.fuel <= 0) {
      if (this.scene && this.scene.events) {
        this.scene.events.emit('fuel_empty');
      }
    }
    return this.fuel > 0;
  }

  getReturnFuelCost() {
    const efficiency = Math.max(0.1, this.fuelEfficiency || 1.0);
    const baseReserve = 1.6; // Mindestreserve für Einrasten, Notfall & Schachtmanöver
    const atSurface = this.gy <= -1 || (this.sprite && this.sprite.y <= -16);

    if (atSurface) {
      this.returnFuelTarget = { name: 'Hangar (Oberfläche)', depth: 0, gx: 19.5, gy: -1, isSurface: true, cost: 0 };
      return 0;
    }

    // Falls der Spieler bereits direkt an einer betriebsbereiten Untertage-Tankanlage steht:
    const nearbyStation = this.scene?.baseSystem?.getNearbyStation ? this.scene.baseSystem.getNearbyStation(this.gx, this.gy, 2.4) : null;
    if (nearbyStation && (nearbyStation.type === 'fuel' || nearbyStation.type === 'geothermal') && (nearbyStation.isBuilt !== false)) {
      this.returnFuelTarget = {
        name: nearbyStation.name || 'Tankanlage',
        depth: nearbyStation.depth || Math.round(nearbyStation.gy),
        gx: nearbyStation.gx,
        gy: nearbyStation.gy,
        isSurface: false,
        cost: 0
      };
      return 0;
    }

    const currentY = this.sprite ? this.sprite.y : (this.gy * TILE_SIZE + TILE_SIZE / 2);
    const flightSpeed = Math.max(1, this.flightSpeed || 120);

    // Alle möglichen Betankungsziele sammeln: Erdoberfläche + gebaute Untertage-Tankanlagen
    const candidates = [
      {
        name: 'Hangar (Oberfläche)',
        depth: 0,
        gx: 19.5,
        gy: -1,
        targetY: -16,
        isSurface: true
      }
    ];

    const builtStations = this.scene?.baseSystem?.subsurfaceStations || [];
    for (const st of builtStations) {
      if ((st.type === 'fuel' || st.type === 'geothermal') && (st.isBuilt !== false)) {
        candidates.push({
          name: st.name || 'Tankanlage',
          depth: st.depth || Math.round(st.gy),
          gx: st.gx,
          gy: st.gy,
          targetY: st.gy * TILE_SIZE + TILE_SIZE / 2,
          isSurface: false
        });
      }
    }

    // Berechne für jedes Ziel den exakten Treibstoffbedarf
    let bestTarget = null;
    let minCost = Infinity;

    for (const cand of candidates) {
      const tilesX = Math.abs(this.gx - cand.gx);
      const horizontalFuel = tilesX * (0.3 / efficiency);

      let verticalFuel = 0;
      if (cand.targetY < currentY) {
        // Ziel liegt ÜBER dem Spieler: Aktiver Steigflug gegen die Schwerkraft
        const distY = currentY - cand.targetY;
        const flightTimeSec = distY / flightSpeed;
        verticalFuel = flightTimeSec * (1.8 / efficiency);
      } else {
        // Ziel liegt UNTER oder auf Höhe des Spielers: Sanftes Absinken mit Schwerkraft & Stabilisierung
        const distY = cand.targetY - currentY;
        verticalFuel = (distY / TILE_SIZE) * (0.12 / efficiency);
      }

      const totalCost = ((verticalFuel + horizontalFuel) * 1.15) + baseReserve;
      if (totalCost < minCost) {
        minCost = totalCost;
        bestTarget = { ...cand, cost: totalCost };
      }
    }

    this.returnFuelTarget = bestTarget || candidates[0];
    return minCost;
  }

  getReturnFuelTarget() {
    if (!this.returnFuelTarget) {
      this.getReturnFuelCost();
    }
    return this.returnFuelTarget;
  }

  getReturnFuelPercent() {
    const cost = this.getReturnFuelCost();
    const max = Math.max(1, this.maxFuel || 60);
    return Math.min(100, Math.max(0, (cost / max) * 100));
  }

  takeDamage(amount) {
    let actualDamage = amount;
    if (this.scene?.currentPlanet === 'mars' && this.marsResearch?.cryoThermal) {
      const reduction = Math.min(0.6, this.marsResearch.cryoThermal * 0.2); // Stufe 1: -20%, Stufe 2: -40%, Stufe 3: -60%
      actualDamage = Math.max(1, Math.round(amount * (1 - reduction)));
    }
    this.hull = Math.max(0, this.hull - actualDamage);
    soundFx.playDamage();
    if (this.hull <= 0 && !this._hullBrokenToastShown) {
      this._hullBrokenToastShown = true;
      this.scene.hud?.showToast('⚠️ Karosserie kritisch beschädigt (0 HP)! Bohrer blockiert – zur Basis zurückkehren oder Reparatur-Kit nutzen!', 'danger');
    }
  }

  repairHull() {
    this.hull = this.maxHull;
    this._hullBrokenToastShown = false;
  }

  refuelTank() {
    this.fuel = this.maxFuel;
  }

  getOreSellMultiplier(oreKey) {
    let mult = 1.0;
    // Börsen-Boom: 2.0x auf boomendes Erz
    if (this.scene?.baseSystem?.activeBoom?.oreKey === oreKey) {
      mult *= 2.0;
    }
    return mult;
  }

  sellCargo() {
    let total = 0;
    for (const ore of this.cargo) {
      if (ORE_DATA[ore]) {
        const mult = this.getOreSellMultiplier(ore);
        total += Math.round(ORE_DATA[ore].value * mult);
      }
    }
    this.cash += total;
    this.stats.totalCashEarned = (this.stats.totalCashEarned || 0) + total;
    this.cargo = [];
    this.scene?.events?.emit('player_updated');
    return total;
  }

  sellSpecificOre(oreType, amount = 1) {
    let count = 0;
    const remaining = [];
    for (const ore of this.cargo) {
      if (ore === oreType && count < amount) {
        count++;
      } else {
        remaining.push(ore);
      }
    }
    this.cargo = remaining;
    const val = ORE_DATA[oreType] ? ORE_DATA[oreType].value : 0;
    const mult = this.getOreSellMultiplier(oreType);
    const totalEarned = Math.round(count * val * mult);
    this.cash += totalEarned;
    this.stats.totalCashEarned = (this.stats.totalCashEarned || 0) + totalEarned;
    this.scene?.events?.emit('player_updated');
    return { count, totalEarned };
  }

  consumeOre(oreType, amount = 1) {
    let count = 0;
    const remaining = [];
    for (const ore of this.cargo) {
      if (ore === oreType && count < amount) {
        count++;
      } else {
        remaining.push(ore);
      }
    }
    this.cargo = remaining;
    return count;
  }

  sellFactoryProduct(productId, amount = 1, unitValue = 0) {
    if (!this.factoryProducts) this.factoryProducts = {};
    const available = this.factoryProducts[productId] || 0;
    const count = Math.max(0, Math.min(available, amount));
    if (count <= 0) return 0;
    this.factoryProducts[productId] -= count;
    let val = unitValue;
    if (val <= 0) {
      if (FACTORY_PRODUCTS[productId]) {
        val = FACTORY_PRODUCTS[productId].value;
      } else if (productId.startsWith('bar_')) {
        const rawKey = productId.replace('bar_', '');
        val = getRefinedOreNetValue(rawKey);
      } else {
        val = ORE_DATA[productId]?.value || 0;
      }
    }
    const totalEarned = Math.round(count * val);
    this.cash += totalEarned;
    this.stats.totalCashEarned = (this.stats.totalCashEarned || 0) + totalEarned;
    this.scene?.events?.emit('player_updated');
    return totalEarned;
  }

  hasFactoryProducts() {
    if (!this.factoryProducts) return false;
    return Object.values(this.factoryProducts).some(v => v > 0);
  }

  hasComponents(reqs = {}) {
    for (const [key, amt] of Object.entries(reqs)) {
      if ((this.components[key] || 0) < amt) return false;
    }
    return true;
  }

  consumeComponents(reqs = {}) {
    for (const [key, amt] of Object.entries(reqs)) {
      this.components[key] = Math.max(0, (this.components[key] || 0) - amt);
    }
  }

  addComponent(key, amt = 1) {
    this.components[key] = (this.components[key] || 0) + amt;
  }

  teleportToSurface(message = 'Bergung erfolgreich') {
    this.resetSpeedBoosts();
    this.isGameOver = false;
    if (this.scene) {
      this.scene.isRescueCutsceneActive = false;
    }

    // 1. Alle laufenden Tweens auf dem Sprite abbrechen und Sichtbarkeit garantieren
    if (this.scene && this.scene.tweens) {
      this.scene.tweens.killTweensOf(this.sprite);
    }
    if (this.sprite) {
      this.sprite.setVisible(true);
      this.sprite.setAlpha(1);
      this.sprite.setScale(1);
      this.sprite.setDepth(10);
    }

    // 2. Partikel und Sounds stoppen
    this.flySoundTimer = 0;
    soundFx.stopJetpack();
    soundFx.stopDrilling();
    soundFx.stopDrive();
    if (soundFx && soundFx.stopRefuel) {
      soundFx.stopRefuel();
    }
    if (this.leftThrustParticles) this.leftThrustParticles.stop();
    if (this.rightThrustParticles) this.rightThrustParticles.stop();
    if (this.leftHoverParticles) this.leftHoverParticles.stop();
    if (this.rightHoverParticles) this.rightHoverParticles.stop();
    if (this.drillParticles) this.drillParticles.stop();
    this.cancelDrilling();

    // 3. Exakte aktive Basis-Koordinaten an der Oberfläche
    const isMars = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars';
    this.gx = isMars ? 25 : 15;
    this.gy = -1;
    this.x = this.gx * TILE_SIZE + TILE_SIZE / 2;
    this.y = this.gy * TILE_SIZE + TILE_SIZE / 2;

    this.sprite.setPosition(this.x, this.y);
    this.setVisualDirection('RIGHT');
    this.state = PLAYER_STATES.IDLE;

    // 4. Kamera und Viewport sofort an die Basis binden & Follow reaktivieren (Auftanken erfolgt oben am Hangar)
    if (this.scene && this.scene.cameras && this.scene.cameras.main) {
      const cam = this.scene.cameras.main;
      cam.centerOn(this.x, this.y);
      cam.startFollow(this.sprite, false, 1, 1);
      if (this.gridSystem) {
        this.gridSystem.updateViewport(cam, this);
      }
    }

    soundFx.playJetpack();
    if (this.scene && this.scene.events) {
      this.scene.events.emit('notify', message);
    }
  }
}
