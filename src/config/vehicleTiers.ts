/**
 * vehicleTiers.ts
 * Zentrale Fahrzeug-, Rang-, Lackierungs- & Upgrade-Konfiguration für VEIN.
 */
import type {
  TankTier,
  HullTier,
  EngineTier,
  CargoTier,
  SensorTier,
  VehiclePaint,
  LightStyle,
  TabletTheme
} from '../types/game.js';

export const PLAYER_STATES = {
  IDLE: 'idle',
  MOVING: 'moving',
  FLYING: 'flying',
  DRILLING: 'drilling',
  DOCKING: 'docking'
} as const;

export type PlayerState = typeof PLAYER_STATES[keyof typeof PLAYER_STATES];

export const RANK_NAMES: readonly string[] = [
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

export const LEVEL_BONUS_REWARDS: Record<number, number> = {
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

export const VEHICLE_PAINTS: VehiclePaint[] = [
  { id: 'default', name: 'Gelb', hex: '#F59E0B', palette: null, cost: 0 },
  { id: 'green', name: 'Grün', hex: '#10B981', palette: { dark: [6, 78, 59], mid: [16, 185, 129], light: [110, 231, 183] }, cost: 500 },
  { id: 'blue', name: 'Blau', hex: '#2563EB', palette: { dark: [30, 58, 138], mid: [37, 99, 235], light: [147, 197, 253] }, cost: 750 },
  { id: 'pink', name: 'Pink', hex: '#EC4899', palette: { dark: [131, 24, 67], mid: [236, 72, 153], light: [249, 168, 212] }, cost: 1000 },
  { id: 'black', name: 'Schwarz', hex: '#1E293B', palette: { dark: [15, 23, 42], mid: [39, 46, 60], light: [100, 116, 139] }, cost: 1500 }
];

export const LIGHT_STYLES: LightStyle[] = [
  { id: 'halogen', name: 'Halogen', hex: '#FFE8B6', tint: 0xFFE8B6 },
  { id: 'led', name: 'LED-Weiß', hex: '#E0F2FE', tint: 0xE0F2FE }
];

export const TABLET_THEMES: TabletTheme[] = [
  { id: 'orange', name: 'VEIN Orange', hex: '#FA9549', rgb: '250, 149, 73' },
  { id: 'cyan', name: 'Ares Cyan', hex: '#22D3EE', rgb: '34, 211, 238' },
  { id: 'emerald', name: 'Phosphor Grün', hex: '#10B981', rgb: '16, 185, 129' }
];

export const TANK_TIERS: TankTier[] = [
  { tier: 1, name: 'Standard-Tank', maxFuel: 60, stat: '60 L', cost: 0, comp: null, mountComps: null, level: 1, desc: 'Solider Basis-Treibstofftank für die ersten Schacht-Expeditionen.' },
  { tier: 2, name: 'Kerosin-Tank Mk.II', maxFuel: 95, stat: '95 L', cost: 650, comp: null, mountComps: null, level: 1, desc: 'Erhöht Treibstoff auf 95 Liter und senkt Verbrauch um 12%.' },
  { tier: 3, name: 'Spartriebwerk Mk.III', maxFuel: 140, stat: '140 L', cost: 4200, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }], level: 2, desc: 'Erhöht Treibstoff auf 140 Liter und spart 20% Kerosin.' },
  { tier: 4, name: 'Dual-Injektor Mk.IV', maxFuel: 195, stat: '195 L', cost: 9500, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 3, desc: 'Verbessert Steigflug-Effizienz mit Hochdruck-Injektoren (195 L).' },
  { tier: 5, name: 'Kompressions-Tank Mk.V', maxFuel: 260, stat: '260 L', cost: 18000, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 2, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 3, desc: 'Hochfeste Legierung erlaubt 260 Liter Treibstoffkapazität.' },
  { tier: 6, name: 'Turbo-Booster Mk.VI', maxFuel: 350, stat: '350 L', cost: 42000, comp: null, mountComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 4, desc: 'Großer 350L Tank für tiefe Expeditionen.' },
  { tier: 7, name: 'Fusions-Zelle Mk.VII', maxFuel: 480, stat: '480 L', cost: 88000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 5, desc: 'Hocheffizienter Fusions-Antrieb mit 480 Litern Kapazität.' },
  { tier: 8, name: 'Plasma-Injektor Mk.VIII', maxFuel: 650, stat: '650 L', cost: 185000, comp: null, mountComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 6, desc: 'Plasmagespeister 650L Tank mit geringstem Kerosinverbrauch.' },
  { tier: 9, name: 'Dunkelfeld-Speicher Mk.IX', maxFuel: 880, stat: '880 L', cost: 360000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 2, source: 'Fabrik' }], level: 8, desc: 'Hochenergie-Tank für ausgedehnte Tiefen-Expeditionen.' },
  { tier: 10, name: 'Quanten-Ionen-Matrix X', maxFuel: 1250, stat: '1250 L', cost: 740000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Ultimative 1250L Quantenmatrix mit nahezu unschöpflichem Schub.' },
  { tier: 11, name: 'Vakuum-Thermospeicher Mk.XI', maxFuel: 1850, stat: '1.850 L', cost: 1150000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Mehrwandig isolierter Kryobehälter schützt Kerosin und Synthesegase vor der eisigen Marsatmosphäre.' },
  { tier: 12, name: 'Hyperbar-Druckreservoir Mk.XII', maxFuel: 2700, stat: '2.700 L', cost: 1950000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Extrem verstärkter Reaktionszylinder fasst riesige Mengen verdichteten Hochenergie-Treibstoffs.' },
  { tier: 13, name: 'Magneto-Plasmakammer Mk.XIII', maxFuel: 4000, stat: '4.000 L', cost: 3300000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Magnetisch stabilisierter Plasmakern garantiert maximale Energieausbeute und extreme Reichweiten.' },
  { tier: 14, name: 'Singularitäts-Synthesematrix Apex', maxFuel: 6000, stat: '6.000 L', cost: 5500000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Autonome Raumzeit-Kompression erzeugt kontinuierlich Treibstoff – nahezu unerschöpfliche Energiereserven.' },
  { tier: 15, name: 'Nullpunkt-Vakuum-Extraktor Omega', maxFuel: 10000, stat: '10.000 L', cost: 9200000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Zieht kontinuierlich Quantenfluktuationen aus dem Vakuum. Nahezu unendliche Reichweite für die entlegensten Tiefen.' }
];

export const HULL_TIERS: HullTier[] = [
  { tier: 1, name: 'Leichtmetall-Gehäuse', shortName: 'Leichtmetall', maxHull: 50, stat: '50 HP', cost: 0, comp: null, mountComps: null, level: 1, desc: 'Dünnes Basis-Chassis für oberflächennahe Schürfungen. Vorsicht vor Reibung und Erschütterungen!' },
  { tier: 2, name: 'Kevlar-Verbundschutz Mk.II', shortName: 'Kevlar Mk.II', maxHull: 90, stat: '90 HP', cost: 1700, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }], level: 1, desc: 'Verstärkte Verbundstruktur gegen Steinschlag, Druckwellen und Hitze.' },
  { tier: 3, name: 'Gehärtetes Stahl-Chassis Mk.III', shortName: 'Stahl Mk.III', maxHull: 150, stat: '150 HP', cost: 4900, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }, { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }], level: 2, desc: 'Widerstandsfähiger Gehäuseschutz für tiefere Schiefer- und Granitschichten.' },
  { tier: 4, name: 'Titan-Panzergehäuse Mk.IV', shortName: 'Titan Mk.IV', maxHull: 240, stat: '240 HP', cost: 10500, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 3, desc: 'Widersteht hohem Gesteinsdruck und Reibungshitze.' },
  { tier: 5, name: 'Magma-Hitzeschild Mk.V', shortName: 'Hitzeschild Mk.V', maxHull: 350, stat: '350 HP', cost: 19000, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 2, source: 'Fabrik' }], level: 3, desc: 'Schützt das Gehäuse vor extremen Tiefentemperaturen und Erschütterungen.' },
  { tier: 6, name: 'Schwere Verbundpanzerung Mk.VI', shortName: 'Verbund Mk.VI', maxHull: 500, stat: '500 HP', cost: 43000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 4, desc: 'Extrem schlagfester Case-Schutz für härtestes Basaltgestein.' },
  { tier: 7, name: 'Kraftfeld-Deflektor Mk.VII', shortName: 'Deflektor Mk.VII', maxHull: 700, stat: '700 HP', cost: 88000, comp: null, mountComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 2, source: 'Geologe' }], level: 5, desc: 'Aktives Energieschild fängt Reibungsenergie ab und stärkt das Gehäuse.' },
  { tier: 8, name: 'Nanit-Matrix-Chassis Mk.VIII', shortName: 'Nanit Mk.VIII', maxHull: 950, stat: '950 HP', cost: 185000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 6, desc: 'Hochdichtes Naniten-Verbundgehäuse für maximale Tiefen-Integrität.' },
  { tier: 9, name: 'Adamantit-Panzer Mk.IX', shortName: 'Adamantit Mk.IX', maxHull: 1250, stat: '1250 HP', cost: 370000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 2, source: 'Fabrik' }, { key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }], level: 8, desc: 'Unerreichte Dichte schützt zuverlässig gegen Einstürze im Urgestein.' },
  { tier: 10, name: 'Quanten-Aura-Chassis X', shortName: 'Quanten-Aura X', maxHull: 1600, stat: '1600 HP', cost: 740000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Permanentes quantenmechanisches Schutzfeld für tiefste Kernzonen.' },
  { tier: 11, name: 'Ablative Stoßwellen-Panzerung Mk.XI', shortName: 'Stoßwellen-Panzer', maxHull: 2400, stat: '2.400 HP', cost: 1150000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Mehrlagige Wabenstruktur absorbiert gewaltigste Steinschläge und Druckstöße im Schacht.' },
  { tier: 12, name: 'Thermoschock-Verbundmatrix Mk.XII', shortName: 'Verbundmatrix', maxHull: 3800, stat: '3.800 HP', cost: 1950000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Speziell vergütete Hochtemperatur-Strukturpanzerung trotzt tektonischem Druck und Reibungshitze.' },
  { tier: 13, name: 'Resonanz-Deflektionsschild Mk.XIII', shortName: 'Deflektionsschild', maxHull: 5800, stat: '5.800 HP', cost: 3300000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Aktive kinetische Dämpfungsfelder leiten Aufprallenergien und Gesteinsrutsche sofort ab.' },
  { tier: 14, name: 'Monolithische Aegis-Hülle Apex', shortName: 'Aegis-Monolith', maxHull: 9000, stat: '9.000 HP', cost: 5500000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Nahezu unzerstörbare Titan-Verbundhülle widersteht selbst schwersten Einstürzen tief im Planetenkern.' },
  { tier: 15, name: 'Transdimensionale Barriere Omega', shortName: 'Trans-Barriere', maxHull: 15000, stat: '15.000 HP', cost: 9200000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Phasenverschobenes Energiefeld: Schläge und Erschütterungen werden in den Hyperraum abgeleitet – schier unzerstörbar.' }
];

export const ENGINE_TIERS: EngineTier[] = [
  { tier: 1, name: 'Standard-Raupenfahrwerk', stat: '14 km/h', moveDuration: 230, flightSpeed: 140, cost: 0, comp: null, mountComps: null, level: 1, desc: 'Sicheres Basis-Fahrwerk für solide Schachtmanöver.' },
  { tier: 2, name: 'Verstärkte Getriebe Mk.II', stat: '16 km/h', moveDuration: 205, flightSpeed: 155, cost: 1950, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }], level: 1, desc: 'Kürzere Schaltzeiten beschleunigen Kriechgang und Steigflug.' },
  { tier: 3, name: 'Hydraulik-Raupen Mk.III', stat: '19 km/h', moveDuration: 180, flightSpeed: 175, cost: 5400, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 2, desc: 'Flüssigere Kettenbewegungen und mehr Schubdüsengeschwindigkeit.' },
  { tier: 4, name: 'Hochdruck-Turbine Mk.IV', stat: '22 km/h', moveDuration: 155, flightSpeed: 200, cost: 11500, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'silver_coil', name: 'Silber-Spule', count: 1, source: 'Fabrik' }], level: 3, desc: 'Kraftvoller Vortrieb im Schacht und schnellerer Aufstieg.' },
  { tier: 5, name: 'Titan-Kettenantrieb Mk.V', stat: '26 km/h', moveDuration: 135, flightSpeed: 230, cost: 21000, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 1, source: 'Fabrik' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 3, desc: 'Geringerer Rollwiderstand und kräftige Schwebetriebwerke.' },
  { tier: 6, name: 'Vektor-Booster Mk.VI', stat: '30 km/h', moveDuration: 115, flightSpeed: 265, cost: 47000, comp: null, mountComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 4, desc: 'Schnelle Manövrierfähigkeit im Gestein und hoher Schwebespeed.' },
  { tier: 7, name: 'Magnet-Levitation Mk.VII', stat: '35 km/h', moveDuration: 98, flightSpeed: 305, cost: 95000, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 2, source: 'Fabrik' }, { key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }], level: 5, desc: 'Magnetschwebende Fahrwerkssegmente für rasantes Gleiten.' },
  { tier: 8, name: 'Quanten-Gravitationsantrieb Mk.VIII', stat: '40 km/h', moveDuration: 82, flightSpeed: 350, cost: 200000, comp: null, mountComps: [{ key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 6, desc: 'Krümmt das Schwerefeld für blitzschnelle Fortbewegung.' },
  { tier: 9, name: 'Impuls-Vortex-Schub Mk.IX', stat: '46 km/h', moveDuration: 68, flightSpeed: 400, cost: 395000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 8, desc: 'Subatomare Schubdüsen für unvergleichliche Wendigkeit.' },
  { tier: 10, name: 'Chrono-Tachyonen-Antrieb X', stat: '52 km/h', moveDuration: 55, flightSpeed: 460, cost: 780000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Höchstgeschwindigkeit im Erdreich und schwebende Schwerelosigkeit.' },
  { tier: 11, name: 'Exo-Rocker-Bogie-Fahrwerk Mk.XI', stat: '62 km/h', moveDuration: 42, flightSpeed: 520, cost: 1200000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Aerodynamisch gelagertes 6-Rad-System meistert steilste Kraterkanten und Schachtsteigungen mit Leichtigkeit.' },
  { tier: 12, name: 'Vektor-Ionen-Schubdüsen Mk.XII', stat: '75 km/h', moveDuration: 33, flightSpeed: 620, cost: 2000000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Präzise gesteuerte Ionen-Booster beschleunigen Kriechgang und Steigflug auf Rekordwerte.' },
  { tier: 13, name: 'Kinetischer Impuls-Levitator Mk.XIII', stat: '90 km/h', moveDuration: 28, flightSpeed: 740, cost: 3400000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Reibungsfreie Schwebekissen gleiten blitzschnell und erschütterungsfrei durch engste Stollen.' },
  { tier: 14, name: 'Suborbitaler Tachyonen-Antrieb Apex', stat: '110 km/h', moveDuration: 26, flightSpeed: 880, cost: 5600000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Trägheitslose Höchstgeschwindigkeit für präzises Manövrieren und extrem starken Steigflug in allen Tiefen.' },
  { tier: 15, name: 'Antigravitations-Warpantrieb Omega', stat: '140 km/h', moveDuration: 25, flightSpeed: 1120, cost: 9400000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Verzerrt das Raumgefüge um den Rover für maximale Steigleistung bei kontrollierter Präzisionsfahrt im tiefsten Fels.' }
];

export const CARGO_TIERS: CargoTier[] = [
  { tier: 1, name: 'Standard-Ladebucht', maxCargo: 12, stat: '12 Plätze', cost: 0, comp: null, mountComps: null, level: 1, desc: 'Kompakter Laderaum für die ersten Bergbau-Expeditionen.' },
  { tier: 2, name: 'Erweiterte Frachtbucht Mk.II', maxCargo: 18, stat: '18 Plätze', cost: 1850, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }], level: 1, desc: 'Erweitert Ladeplätze auf 18 Erze für lukrativere Tauchgänge.' },
  { tier: 3, name: 'Titan-Containermodul Mk.III', maxCargo: 25, stat: '25 Plätze', cost: 5200, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }, { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }], level: 2, desc: 'Großzügiger Frachtraum für 25 Erze.' },
  { tier: 4, name: 'Struktur-Laderaum Mk.IV', maxCargo: 34, stat: '34 Plätze', cost: 11000, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'microprocessor', name: 'Mikroprozessor', count: 1, source: 'Geologe' }], level: 3, desc: 'Hydraulische Ladeklappen bieten Platz für 34 Erze.' },
  { tier: 5, name: 'Molekular-Kompressor Mk.V', maxCargo: 45, stat: '45 Plätze', cost: 20000, comp: null, mountComps: [{ key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 3, desc: 'Hohe Packdichte erlaubt den Transport von 45 Erzen.' },
  { tier: 6, name: 'Subraum-Boxen Mk.VI', maxCargo: 58, stat: '58 Plätze', cost: 45000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 4, desc: 'Transportiert bis zu 58 Erze auf einen Schlag.' },
  { tier: 7, name: 'Tiefsee-Depot Mk.VII', maxCargo: 75, stat: '75 Plätze', cost: 92000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 2, source: 'Fabrik' }], level: 5, desc: 'Riesige Kapazität von 75 Plätzen für Edelsteine.' },
  { tier: 8, name: 'Quanten-Frachtdepot Mk.VIII', maxCargo: 95, stat: '95 Plätze', cost: 195000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 6, desc: 'Gigantischer 95-Plätze-Frachtraum für maximale Gewinne.' },
  { tier: 9, name: 'Dimensions-Kompaktor Mk.IX', maxCargo: 120, stat: '120 Plätze', cost: 385000, comp: null, mountComps: [{ key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 8, desc: 'Räumliche Kompression fasst 120 Erze im Frachtbereich.' },
  { tier: 10, name: 'Unendlicher Subraum-Bunker X', maxCargo: 150, stat: '150 Plätze', cost: 760000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Absolutes Maximum: 150 Plätze für unendliche Bergbauexpeditionen.' },
  { tier: 11, name: 'Schott-Verstärkter Bunker Mk.XI', maxCargo: 210, stat: '210 Plätze', cost: 1150000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Schwerlast-Ladeschotten sichern tonnenschwere Tiefenerze bei turbulenten Bergungsmanövern.' },
  { tier: 12, name: 'Automatisches Großraumdeck Mk.XII', maxCargo: 290, stat: '290 Plätze', cost: 1950000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Integrierte Sortiergreifer und Schachtpressen maximieren das Nutzlastvolumen bei langen Expeditionen.' },
  { tier: 13, name: 'Molekular-Kompaktormodul Mk.XIII', maxCargo: 400, stat: '400 Plätze', cost: 3300000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Verdichtet mineralische Fracht molekular und schafft ungeahnten Raum für riesige Erzfunde.' },
  { tier: 14, name: 'Subdimensionaler Frachtkomplex Apex', maxCargo: 550, stat: '550 Plätze', cost: 5500000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Raumgefalteter Frachtraum der Extraklasse – schier endlose Ladekapazität für planetare Schürfzüge.' },
  { tier: 15, name: 'Interdimensionales Lager-Singulariat Omega', maxCargo: 750, stat: '750 Plätze', cost: 9200000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Faltet einen gigantischen Subraum-Pocketbereich für 750 Erze. Unbegrenzte Expeditionsfreiheit ohne Rückkehrzwang.' }
];

export const SENSOR_TIERS: SensorTier[] = [
  { tier: 1, name: 'Basis-Sonar', radius: 1.8, stat: '1.8 Kacheln', cost: 0, comp: null, mountComps: null, level: 1, desc: 'Kompakter Sensor zur Erkennung naher Erzadern.' },
  { tier: 2, name: 'Geo-Scanner Mk.II', radius: 2.4, stat: '2.4 Kacheln', cost: 1500, comp: null, mountComps: [{ key: 'microprocessor', name: 'Mikroprozessor', count: 1, source: 'Geologe' }], level: 1, desc: 'Vergrößert den kreisrunden Scan-Umkreis spürbar.' },
  { tier: 3, name: 'Puls-Sonar Mk.III', radius: 3.0, stat: '3.0 Kacheln', cost: 4600, comp: null, mountComps: [{ key: 'microprocessor', name: 'Mikroprozessor', count: 1, source: 'Geologe' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 2, desc: 'Erweitert den Erfassungsbereich auf 3.0 Kacheln.' },
  { tier: 4, name: 'Spektral-Radar Mk.IV', radius: 3.7, stat: '3.7 Kacheln', cost: 9800, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 1, source: 'Fabrik' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 3, desc: 'Schwenkbarer Pylon deckt Erze in 3.7 Kacheln Umkreis auf.' },
  { tier: 5, name: 'Tiefen-Sensor Mk.V', radius: 4.5, stat: '4.5 Kacheln', cost: 18000, comp: null, mountComps: [{ key: 'spectrometer', name: 'Sensor-Spektrometer', count: 2, source: 'Geologe' }], level: 3, desc: 'Optische Linse durchdringt dicke Gesteinsschichten bis 4.5 Kacheln.' },
  { tier: 6, name: 'Sub-Terra-Scan Mk.VI', radius: 5.4, stat: '5.4 Kacheln', cost: 40000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 4, desc: 'Großer Scanradius von 5.4 Kacheln für seltene Adern.' },
  { tier: 7, name: 'Graviton-Array Mk.VII', radius: 6.4, stat: '6.4 Kacheln', cost: 84000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 5, desc: 'Erfasst 6.4 Kacheln im Umkreis auf einen Blick.' },
  { tier: 8, name: 'Quanten-Resonator Mk.VIII', radius: 7.5, stat: '7.5 Kacheln', cost: 175000, comp: null, mountComps: [{ key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }, { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 6, desc: 'Elite-Scanbereich von 7.5 Kacheln erhellt riesige Höhlen.' },
  { tier: 9, name: 'Tachyonen-Echo Mk.IX', radius: 9.0, stat: '9.0 Kacheln', cost: 350000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 8, desc: 'Subatomare Echos enthüllen Erze bis zu 9 Kacheln tief.' },
  { tier: 10, name: 'Allwissendes Omnispektrum X', radius: 11.0, stat: '11.0 Kacheln', cost: 710000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Erleuchtet ganze Abschnitte mit einem gewaltigen 11-Kachel-Radius.' },
  { tier: 11, name: 'Niederfrequenz-Krustenradar Mk.XI', radius: 13.0, stat: '13.0 Kacheln', cost: 1100000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Dringt mit langwelligen Bodenradar-Impulsen durch dicke Staubschichten und Schuttzonen.' },
  { tier: 12, name: 'Spektral-Resonanz-Tomograph Mk.XII', radius: 15.5, stat: '15.5 Kacheln', cost: 1850000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Analysiert Gesteinsdichten und enthüllt tiefliegende Rohstofftaschen bereits aus der Ferne.' },
  { tier: 13, name: 'Subterrane Neutrino-Kamera Mk.XIII', radius: 18.0, stat: '18.0 Kacheln', cost: 3150000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Nutzt natürlichen Neutrinofluss zur gestochen scharfen Visualisierung aller Adern und Höhlen.' },
  { tier: 14, name: 'Omnidirektionales Tiefen-Orakel Apex', radius: 21.0, stat: '21.0 Kacheln', cost: 5200000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Lückenlose 360-Grad-Erfassung aller Gesteinsformationen bis tief in den Planetenmantel.' },
  { tier: 15, name: 'Kosmisches Resonanz-Auge Omega', radius: 25.0, stat: '25.0 Kacheln', cost: 8800000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Erhellt den gesamten Bildausschnitt und enthüllt alle Schätze, Hohlräume und Adern mit unübertroffener Klarheit.' }
];
