/**
 * BaseSystem.js
 * Verwaltet die Oberflächen-Gebäude (Hangar, Erzbörse, Raffinerie, Tech-Labor),
 * den Steinsammler-NPC (Auftraggeber für Upgrade-Bauteile),
 * kaufbare Neubauten (Drohnen-Hangar, Quanten-Teleporter, Geothermie-Kraftwerk)
 * und das erweiterte Tech-Upgrade-System.
 */

import Phaser from 'phaser';
import { TILE_SIZE, ORE_DATA } from './GridSystem.js';
import { soundFx } from './SoundEffects.js';
import { icon, refreshIcons, COMPONENT_ICONS, oreIcon, ORE_COLORS, REFINED_ORE_DATA, getRefinedOreName, refinedItemIcon, itemDisplayIcon, drillerVehicleIcon } from '../ui/IconHelper.js';
import { TANK_TIERS, HULL_TIERS, ENGINE_TIERS, CARGO_TIERS, SENSOR_TIERS, VEHICLE_PAINTS } from './Player.js';
import { showOreInfoModal, showGoodsInfoModal } from '../ui/OreInfoModal.js';
import { renderBaseTerminalBar, bindBaseTerminalBar, wrapWithSideRail } from '../ui/MenuShell.js';

// Dauer für das Einschmelzen einzelner Erze in Sekunden
// Ohne Maschinen-Upgrade dauert die Basis-Verarbeitung ca. 10 Sekunden; tiefere Steine brauchen deutlich länger.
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

export function getRefinerySmeltDurationMs(oreKey, machineTier = 1) {
  const sec = REFINERY_DURATIONS_SEC[oreKey];
  const baseSec = sec || Math.max(1, Math.round((ORE_DATA[oreKey]?.value || 25) * 0.05));
  const mult = getFactorySpeedMultiplier(machineTier);
  return Math.max(300, Math.round(baseSec * mult * 1000));
}

export function getFactoryProductDurationMs(prodId, machineTier = 1) {
  const baseSec = FACTORY_PRODUCTS[prodId]?.durationSec || 15;
  const mult = getFactorySpeedMultiplier(machineTier);
  return Math.max(500, Math.round(baseSec * mult * 1000));
}

let lastModalCloseTimestamp = 0;

export function notifyModalClosed() {
  lastModalCloseTimestamp = Date.now();
}

export function closeActiveModal(scene) {
  notifyModalClosed();
  const sc = scene || (window.__game && window.__game.scene && window.__game.scene.getScene('MiningScene'));

  const modalEl = document.getElementById('building-modal');
  if (modalEl) {
    modalEl.classList.remove('discovery-modal-active');
    modalEl.style.display = 'none';
  }
  const floatingContainer = document.getElementById('modal-floating-actions');
  if (floatingContainer) {
    floatingContainer.innerHTML = '';
    floatingContainer.style.display = 'none';
  }
  const oreBackdrop = document.getElementById('ore-info-backdrop');
  if (oreBackdrop) {
    oreBackdrop.style.display = 'none';
  }
  // Emergency Rescue Modal schließen (sofern nicht Game Over)
  const rescueModal = document.getElementById('emergency-rescue-modal');
  if (rescueModal && rescueModal.style.display !== 'none') {
    const scPlayer = (sc && sc.player) || (window.__game?.scene?.getScene('MiningScene')?.player);
    if (!scPlayer || !scPlayer.isGameOver) {
      if (sc && sc.rescueModal && sc.rescueModal.close) {
        sc.rescueModal.close();
      } else if (sc && sc.emergencyRescueModal && sc.emergencyRescueModal.close) {
        sc.emergencyRescueModal.close();
      } else {
        rescueModal.style.display = 'none';
        if (sc && sc.rescueModal) sc.rescueModal.isOpen = false;
      }
    }
  }

  // Speed Dial FAB schließen falls geöffnet
  const actionFab = document.getElementById('hud-action-fab');
  if (actionFab && actionFab.classList.contains('open')) {
    actionFab.classList.remove('open');
  }

  // Karten-Loop, Overclock-Sequenz & Fabrik-Timer sicher stoppen (kein Leak / kein Screen-Hijack)
  if (sc && sc.hud && sc.hud.mapModal && sc.hud.mapModal.isOpen) {
    sc.hud.mapModal.stopLoop?.();
    sc.hud.mapModal.isOpen = false;
  }
  if (sc && sc.hud && sc.hud.tabletAppsModal) {
    sc.hud.tabletAppsModal._clearOverclockSequence?.();
  }
  soundFx.stopOverclockCharge?.();
  if (sc && sc.baseSystem) {
    sc.baseSystem.isRefineryModalOpen = false;
    sc.baseSystem.isDepotModalOpen = false;
    sc.baseSystem.isMarsFactoryModalOpen = false;
    if (sc.baseSystem.refineryUiInterval) {
      clearInterval(sc.baseSystem.refineryUiInterval);
      sc.baseSystem.refineryUiInterval = null;
    }
    if (sc.baseSystem.marsFactoryUiInterval) {
      clearInterval(sc.baseSystem.marsFactoryUiInterval);
      sc.baseSystem.marsFactoryUiInterval = null;
    }
  }
  // Tutorial schliessen falls aktiv
  const tutorialCont = document.getElementById('tutorial-container');
  if (tutorialCont && sc && sc.tutorialModal && sc.tutorialModal.close) {
    sc.tutorialModal.close();
  }

  document.body.classList.remove('modal-open');
  document.body.classList.remove('discovery-modal-open');
  document.body.classList.remove('tutorial-open');
  document.body.classList.remove('map-modal-open');

  try {
    soundFx.stopAllLoops?.();
  } catch (_) {}

  if (sc) {
    sc.isPaused = false;
    if (sc.hud) {
      sc.hud.isPauseMenuOpen = false;
    }
    if (sc.baseSystem) {
      sc.baseSystem.isRefineryModalOpen = false;
      sc.baseSystem.isDepotModalOpen = false;
      sc.baseSystem.isMarsFactoryModalOpen = false;
      if (sc.baseSystem.refineryUiInterval) {
        clearInterval(sc.baseSystem.refineryUiInterval);
        sc.baseSystem.refineryUiInterval = null;
      }
      if (sc.baseSystem.marsFactoryUiInterval) {
        clearInterval(sc.baseSystem.marsFactoryUiInterval);
        sc.baseSystem.marsFactoryUiInterval = null;
      }
    }
    if (sc.autoSaveNow) {
      sc.autoSaveNow();
    }
  }

  try {
    soundFx.playClick();
  } catch (e) {}
}

export function isModalActive() {
  if (typeof document !== 'undefined') {
    if (document.body && (
      document.body.classList.contains('modal-open') ||
      document.body.classList.contains('discovery-modal-open') ||
      document.body.classList.contains('tutorial-open')
    )) {
      return true;
    }
    const mapModal = document.getElementById('map-modal');
    if (mapModal && mapModal.style && (mapModal.style.display === 'flex' || (mapModal.style.display !== 'none' && mapModal.style.display !== ''))) {
      return true;
    }
    const modal = document.getElementById('building-modal');
    if (modal && modal.style && (modal.style.display === 'flex' || (modal.style.display !== 'none' && modal.style.display !== ''))) {
      return true;
    }
    const oreInfoBackdrop = document.getElementById('ore-info-backdrop');
    if (oreInfoBackdrop && oreInfoBackdrop.style && (oreInfoBackdrop.style.display === 'flex' || (oreInfoBackdrop.style.display !== 'none' && oreInfoBackdrop.style.display !== ''))) {
      return true;
    }
    const rescueModal = document.getElementById('emergency-rescue-modal');
    if (rescueModal && rescueModal.style && (rescueModal.style.display === 'flex' || (rescueModal.style.display !== 'none' && rescueModal.style.display !== ''))) {
      return true;
    }
    const tutorialCont = document.getElementById('tutorial-container');
    if (tutorialCont && tutorialCont.parentNode) {
      return true;
    }
    const actionFab = document.getElementById('hud-action-fab');
    if (actionFab && actionFab.classList.contains('open')) {
      return true;
    }
  }
  if (Date.now() - lastModalCloseTimestamp < 100) {
    return true;
  }
  return false;
}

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
  { tier: 2, name: 'Wolframkarbid-Spitze', stat: '52 DPS', cost: 920, comp: null, mountComps: [{ key: 'iron_tube', name: 'Stahl-Rohr', count: 1, source: 'Fabrik' }], level: 1, desc: 'Fräst spürbar flüssiger durch Erde (ca. 0.9s) und Schiefer.' },
  { tier: 3, name: 'Gehärteter Meißel Mk.III', stat: '72 DPS', cost: 3400, comp: null, mountComps: [{ key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1, source: 'Fabrik' }, { key: 'capacitor', name: 'Druck-Kondensator', count: 1, source: 'Geologe' }], level: 1, desc: 'Schneidet zügig durch Stein und zerbröckelt Fels.' },
  { tier: 4, name: 'Titan-Diamant-Kopf Mk.IV', stat: '98 DPS', cost: 8800, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 2, source: 'Fabrik' }], level: 2, desc: 'Hydraulisch verstärkte Fräse zermalmt harte Granitadern.' },
  { tier: 5, name: 'Hochdruck-Fräse Mk.V', stat: '135 DPS', cost: 22000, comp: null, mountComps: [{ key: 'silver_coil', name: 'Silber-Spule', count: 1, source: 'Fabrik' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 3, desc: 'Panzerung und Zahnkränze fräsen mühelos durch Granit und Basalt.' },
  { tier: 6, name: 'Plasma-Schneidbrenner Mk.VI', stat: '185 DPS', cost: 48000, comp: null, mountComps: [{ key: 'crystal_lens', name: 'Kristall-Linse', count: 1, source: 'Fabrik' }, { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }], level: 4, desc: 'Fokussierter Plasmastrahl schmilzt Obsidian-Gestein.' },
  { tier: 7, name: 'Laser-Kavitationsmeißel Mk.VII', stat: '255 DPS', cost: 98000, comp: null, mountComps: [{ key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1, source: 'Geologe' }, { key: 'spectrometer', name: 'Sensor-Spektrometer', count: 1, source: 'Geologe' }], level: 5, desc: 'Höchste Schneidleistung für schwerste Tiefenerze.' },
  { tier: 8, name: 'Antimaterie-Bohrer Mk.VIII', stat: '355 DPS', cost: 210000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 2, source: 'Fabrik' }], level: 6, desc: 'Fräst durch das härteste Urgestein wie Butter.' },
  { tier: 9, name: 'Singularitäts-Fräse Mk.IX', stat: '495 DPS', cost: 415000, comp: null, mountComps: [{ key: 'titan_bolt', name: 'Titan-Bolzen', count: 1, source: 'Fabrik' }, { key: 'graviton_core', name: 'Gravitations-Modulator', count: 1, source: 'Geologe' }], level: 8, desc: 'Erzeugt Mikrogravitations-Kollapse vor dem Bohrkopf.' },
  { tier: 10, name: 'Tachyonen-Disruptor X', stat: '700 DPS', cost: 820000, comp: null, mountComps: [{ key: 'quantum_core', name: 'Quanten-Kern', count: 1, source: 'Fabrik' }, { key: 'quantum_processor', name: 'Quanten-Prozessor', count: 1, source: 'Geologe' }], level: 10, desc: 'Zersetzt die Molekularstruktur des Erdkerns in Sekundenbruchteilen.' },
  { tier: 11, name: 'Kryo-Impulsspalter Mk.XI', stat: '1.050 DPS', cost: 780000, comp: null, mountComps: [{ key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2, source: 'Mars-Fabrik' }], level: 11, desc: 'Hochfrequente Thermoschock-Impulse zersprengen sprödes Mars-Tiefengestein effektiv.' },
  { tier: 12, name: 'Vulkanische Hyperfräse Ares', stat: '1.600 DPS', cost: 1430000, comp: null, mountComps: [{ key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2, source: 'Mars-Fabrik' }], level: 12, desc: 'Gegenläufige Rotationssegmente mit thermo-pneumatischer Absaugung fräsen durch Andesit-Schilde.' },
  { tier: 13, name: 'Photonischer Puls-Disruptor Mk.XIII', stat: '2.500 DPS', cost: 2600000, comp: null, mountComps: [{ key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2, source: 'Mars-Fabrik' }], level: 13, desc: 'Kohärente Multiphasen-Schneidlaser sublimieren massiven Olivin-Mantelfels.' },
  { tier: 14, name: 'Subkrustaler Kernspalter Apex', stat: '3.900 DPS', cost: 4700000, comp: null, mountComps: [{ key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2, source: 'Mars-Fabrik' }], level: 14, desc: 'Hochenergetische Molekular-Disruptionswellen durchbrechen die tiefe Karbonat-Kruste.' },
  { tier: 15, name: 'Entropie-Kollaps-Kavitationsbohrer Omega', stat: '6.200 DPS', cost: 8500000, comp: null, mountComps: [{ key: 'mars_plasma_core', name: 'Ares-Singularitätskern', count: 2, source: 'Mars-Fabrik' }], level: 15, desc: 'Erzeugt lokale Raumzeit-Singularitäten vor der Spitze für den tiefsten Marskern.' }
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

// Steinsammler- / Geologen-Aufträge (Tiefenstufen 0-2000m+)
export const GEOLOGIST_QUESTS = [
  {
    id: 'geologist_microprocessor',
    title: 'Humus-Mineralogie I',
    depthHint: 'Tiefe 0-45m (Humus)',
    reqs: { coal: 3, iron: 2 },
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
    rewardComp: { key: 'quantum_processor', name: 'Quanten-Prozessor', iconName: 'atom' },
    rewardCash: 42000,
    rewardXp: 8000,
    minLevel: 9
  }
];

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
export const REFINERY_MACHINE_TIERS = [
  { tier: 1, name: 'Standard-Maschine', costCash: 0, speedBonus: 0, desc: 'Einfache Bauteile aus Eisen, Kupfer und Zinn (Standard-Herstellungszeit: 100%).' },
  { tier: 2, name: 'Präzisions-Werkbank Mk.II', costCash: 1500, speedBonus: 25, desc: '-25% Herstellungszeit. Schaltet Elektronik-Platinen & Silber-Spulen frei.' },
  { tier: 3, name: 'Kristall-Schleifer Mk.III', costCash: 5000, speedBonus: 45, desc: '-45% Herstellungszeit. Schaltet Saphir-Panzerglas & Kristall-Linsen frei.' },
  { tier: 4, name: 'Tiefsee-Schmiede Mk.IV', costCash: 15000, speedBonus: 60, desc: '-60% Herstellungszeit. Schaltet Titan-Panzerungen & Titan-Bolzen frei.' },
  { tier: 5, name: 'Quanten-Assembler V', costCash: 45000, speedBonus: 75, desc: '-75% Herstellungszeit. Schaltet Obsidian-Superleiter & Quanten-Kerne frei.' }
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
  // ── 1. Industrielle Handelsgüter (Börsen-Verkauf mit hohem Gewinn) ──
  steel_beam: {
    id: 'steel_beam',
    name: 'Stahlträger',
    desc: 'Schwerer Baustahl für Schachtgerüste und Industrie. Aus 2x Eisen-Barren + 2x Kohle-Briketts geschmiedet.',
    iconName: 'circle-pile',
    recipe: { bar_iron: 2, bar_coal: 2 },
    fuelCoal: 2,
    minTier: 1,
    durationSec: 10.0,
    value: 950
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
    value: 1050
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
    value: 2950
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
    value: 11800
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
    value: 25500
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
    value: 56000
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
    value: 135000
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
    value: 215000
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
    value: 52000,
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
    value: 110000,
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
    value: 218000,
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
    value: 435000,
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
    value: 165000,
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
    value: 420000,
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
    value: 850000,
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
    value: 1550000,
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
    value: 2200000,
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

export class BaseSystem {
  constructor(scene, player, missionSystem) {
    this.scene = scene;
    this.player = player;
    this.missionSystem = missionSystem;

    // Börsen-Boom Event System
    this.activeBoom = null;
    this.boomTimer = 0;

    // Basis-Gebäude (Standard an der Oberfläche)
    this.buildings = [
      {
        id: 'lab',
        title: 'LABOR',
        label: 'LABOR',
        iconName: 'microscope',
        spriteKey: 'building_lab',
        gx: -9,
        height: 72,
        action: () => this.openLabModal()
      },
      {
        id: 'office',
        title: 'BÜRO',
        label: 'BÜRO',
        iconName: 'laptop-minimal',
        spriteKey: 'building_office',
        gx: -3,
        height: 70,
        action: () => {
          if (this.scene.hud && this.scene.hud.missionsModal) {
            this.scene.hud.missionsModal.open('active');
          }
        }
      },
      {
        id: 'market',
        title: 'ERZBÖRSE',
        label: 'ERZBÖRSE',
        iconName: 'coins',
        spriteKey: 'building_market',
        gx: 3,
        height: 68,
        action: () => this.openMarketModal()
      },
      {
        id: 'depot',
        title: 'DEPOT',
        label: 'DEPOT',
        iconName: 'warehouse',
        spriteKey: 'building_depot',
        gx: 9,
        height: 70,
        action: () => this.openDepotModal()
      },
      {
        id: 'dock',
        title: 'HANGAR',
        label: 'HANGAR',
        iconName: 'wrench',
        spriteKey: 'building_dock',
        gx: 15,
        height: 72,
        action: () => this.openDockModal()
      },
      {
        id: 'factory',
        title: 'FABRIK',
        label: 'FABRIK',
        iconName: 'factory',
        spriteKey: 'building_factory',
        gx: 26,
        height: 72,
        action: () => this.openFactoryModal()
      }
    ];

    // Kaufbare Erweiterungs-Gebäude mit neuen Funktionen - ohne Emojis
    this.purchasableBuildings = [
      {
        id: 'drone_hangar',
        title: 'DROHNEN-HANGAR',
        label: 'DROHNEN-HANGAR',
        iconName: 'bot',
        desc: 'Startet autonome Bergbau-Drohnen, die periodisch Erze an die Oberfläche schaffen.',
        spriteKey: 'building_drone_hangar',
        gx: -16,
        height: 70,
        tier: 1,
        maxTier: 3,
        costCash: PURCHASABLE_BUILDING_TIERS.drone_hangar[0].costCash,
        costComp: PURCHASABLE_BUILDING_TIERS.drone_hangar[0].costComp,
        isBuilt: false,
        storedOres: ['coal', 'copper'],
        timer: 0,
        action: () => this.openDroneModal()
      },

      {
        id: 'powerplant',
        title: 'KRAFTWERK',
        label: 'KRAFTWERK',
        iconName: 'zap',
        desc: 'Generiert passives Einkommen (+€65 alle 8s) und verdoppelt die Basis-Auftankgeschwindigkeit.',
        spriteKey: 'building_powerplant',
        gx: 42,
        height: 76,
        tier: 1,
        maxTier: 3,
        costCash: PURCHASABLE_BUILDING_TIERS.powerplant[0].costCash,
        costComp: PURCHASABLE_BUILDING_TIERS.powerplant[0].costComp,
        isBuilt: false,
        timer: 0,
        accumulatedCash: 0,
        action: () => this.openPowerplantModal()
      },

      {
        id: 'rocket_base',
        title: 'RAKETEN-STARTBASIS',
        label: 'RAKETEN-STARTBASIS',
        iconName: 'rocket',
        desc: 'Orbitaler Starttisch und Schwerlastrakete für bemannte Expeditionen zum roten Planeten Mars.',
        spriteKey: 'building_rocket_base',
        gx: 60,
        height: 224,
        tier: 1,
        maxTier: 1,
        costCash: PURCHASABLE_BUILDING_TIERS.rocket_base[0].costCash,
        costComp: PURCHASABLE_BUILDING_TIERS.rocket_base[0].costComp,
        isBuilt: false,
        levelReq: 10,
        action: () => this.openRocketBaseModal()
      }
    ];

    // Mars-Gebäudestati und vollständiges, planetenspezifisches Depot
    this.marsDepotBuilt = false;
    this.marsDepotTier = 1;
    this.marsBuildings = [];
    this.earthDepotOres = {};
    this.marsDepotOres = {};
    this.marsDepotProducts = {};
    this.earthDepotWaterSamples = 0;
    this.marsDepotWaterSamples = 0;

    // Mars-Fabrik Zustand – gleicher Produktionskern und gleiche Bedienlogik wie die Erde-Fabrik
    this.marsFactory = {
      queue: [],
      finished: [],
      output: {},
      lastTimestamp: Date.now(),
      fuelCoal: 0,
      machineTier: 1,
      smeltSlots: 1,
      craftSlots: 1
    };
    this.isMarsFactoryModalOpen = false;
    this.marsFactoryUiInterval = null;

    this.modalEl = document.getElementById('building-modal');
    this.modalTitleEl = document.getElementById('modal-title');
    this.modalBodyEl = document.getElementById('modal-body');

    // Raffinerie-Zustand (Berechnung über Geräte-Uhrzeit, auch offline)
    this.refinery = {
      queue: [], // [{ id, ore, name, durationMs, remainingMs, value }]
      finished: [], // [{ id, ore, name, value, finishedAt }]
      lastTimestamp: Date.now(),
      fuelCoal: 0,   // Manuell geladene Kohle in der Brennkammer
      machineTier: 1, // Ausbaustufe der Industrie-Maschine (1-5)
      smeltSlots: 1,  // Parallele Schmelzofen-Slots (1-3)
      craftSlots: 1   // Parallele Industrie-Slots (1-3)
    };
    this.isRefineryModalOpen = false;
    this.refineryUiInterval = null;

    // Rohstoff- & Waren-Depot (Zwischenlager an der Oberfläche)
    this.depot = {
      ores: {},        // { coal: 0, copper: 0, ... }
      products: {},    // { steel_beam: 0, ... }
      capacity: 10,    // Stufe 1: 10 Lagerplätze
      tier: 1,
      currentTab: 'ores' // 'ores' | 'products' | 'upgrade'
    };
    // Hangar-Ausbaustufen (global für Erde, planetenspezifisch für Mars)
    this.hangarTier = 1;
    this.marsHangarTier = 1;

    // Unterirdische Infrastruktur (Frei platzierbare Förder-Schächte & Geothermie-Zapfsäulen)
    this.subsurfaceStations = [];
    this.activeStationAction = null;
    this.geothermalAudioTimer = 0;
    this.worldLabelsList = [];
    this.worldLabelsContainer = null;

    this.initWorldLabelsLayer();
    this.initWorldSprites();
    this.initPurchasableWorldSprites();
    this.initSubsurfaceStations();
    this.initSurfaceVisualUpgrades();
    this.initSteinsammler();
    this.initSmokeParticles();
    this.initEvents();
  }

  initWorldLabelsLayer() {
    this.worldLabelsList = [];
    let container = document.getElementById('world-labels-layer');
    if (!container) {
      const gameContainer = document.getElementById('game-container') || document.body;
      container = document.createElement('div');
      container.id = 'world-labels-layer';
      container.style.cssText = 'position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 6;';
      gameContainer.appendChild(container);
    }
    container.innerHTML = '';
    this.worldLabelsContainer = container;

    // Post-update Hook: Garantiert, dass die Labels NACH dem Phaser CameraManager
    // auf den exakten Frame-Stand des Viewports positioniert werden (0ms Lag, absolut wackelfrei)
    if (this.scene && this.scene.events && !this._hasPostUpdateListener) {
      this._hasPostUpdateListener = true;
      this.scene.events.on('postupdate', () => this.updateWorldLabels());
    }
  }

  createWorldLabel(worldX, worldY, text, color = '#ffffff', onClick = null) {
    if (!this.worldLabelsContainer || !this.worldLabelsContainer.parentNode) {
      this.initWorldLabelsLayer();
    }

    const el = document.createElement('div');
    el.className = 'world-badge-label';
    el.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 11.5px;
      font-weight: 800;
      letter-spacing: 0.5px;
      color: ${color};
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      padding: 0 !important;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
      white-space: nowrap;
      user-select: none;
      pointer-events: auto;
      cursor: ${onClick ? 'pointer' : 'default'};
      display: none;
      transform: translate3d(-9999px, -9999px, 0) translate(-50%, -50%);
      transition: none !important;
      will-change: transform;
    `;
    el.textContent = text;

    if (onClick) {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof isModalActive === 'function' && isModalActive()) return;
        onClick();
      });
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
    }

    this.worldLabelsContainer.appendChild(el);

    const labelObj = {
      worldX,
      worldY,
      el,
      visible: true,
      setVisible: (val) => {
        labelObj.visible = !!val;
        if (!val) {
          el.style.display = 'none';
        }
        return labelObj;
      },
      setText: (newText) => {
        el.textContent = newText;
        return labelObj;
      },
      setColor: (newColor) => {
        el.style.color = newColor;
        return labelObj;
      },
      setY: (newY) => {
        labelObj.worldY = newY;
        return labelObj;
      },
      setX: (newX) => {
        labelObj.worldX = newX;
        return labelObj;
      },
      destroy: () => {
        if (el.parentNode) el.parentNode.removeChild(el);
        if (this.worldLabelsList) {
          const idx = this.worldLabelsList.indexOf(labelObj);
          if (idx !== -1) this.worldLabelsList.splice(idx, 1);
        }
      }
    };

    if (!this.worldLabelsList) this.worldLabelsList = [];
    this.worldLabelsList.push(labelObj);
    return labelObj;
  }

  updateWorldLabels() {
    if (!this.worldLabelsList || this.worldLabelsList.length === 0) return;
    const cam = this.scene?.cameras?.main;
    if (!cam || !cam.worldView) return;
    const wv = cam.worldView;
    const zoom = cam.zoom;
    const cw = cam.width;
    const ch = cam.height;

    for (let i = 0; i < this.worldLabelsList.length; i++) {
      const lbl = this.worldLabelsList[i];
      if (!lbl.visible) {
        if (lbl.el.style.display !== 'none') lbl.el.style.display = 'none';
        continue;
      }
      const sx = (lbl.worldX - wv.x) * zoom;
      const sy = (lbl.worldY - wv.y) * zoom;
      if (sx < -140 || sx > cw + 140 || sy < -80 || sy > ch + 80) {
        if (lbl.el.style.display !== 'none') lbl.el.style.display = 'none';
      } else {
        if (lbl.el.style.display !== 'block') lbl.el.style.display = 'block';
        lbl.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
    }
  }

  initWorldSprites() {
    this.buildings.forEach((b) => {
      const px = b.gx * TILE_SIZE;
      const py = 0; // Graslinie y = 0

      const sprite = this.scene.add.image(px, py, b.spriteKey)
        .setDepth(4)
        .setOrigin(0.5, 1.0)
        .setInteractive({ useHandCursor: true });

      const onTrigger = (pointer) => {
        if (isModalActive()) return;
        const canvas = this.scene.game?.canvas;
        if (pointer && pointer.event) {
          const target = pointer.event.target;
          if (target && canvas && target !== canvas) {
            return;
          }
          if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
            return;
          }
        }
        if (pointer && this.player && this.player.sprite) {
          const pDist = Math.hypot(pointer.worldX - this.player.x, pointer.worldY - this.player.y);
          if (pDist <= 28) {
            return;
          }
        }
        b.action();
      };

      const label = b.label || b.title;
      const text = this.createWorldLabel(px, -b.height - 14, label, '#ffffff', () => onTrigger());

      sprite.on('pointerup', (pointer) => {
        if (pointer && pointer.getDistance && pointer.getDistance() > 14) return;
        onTrigger(pointer);
      });

      b.sprite = sprite;
      b.textLabel = text;

      // Sprechblase über dem Büro für den Steinforscher (wenn neuer Auftrag oder Abgabe bereit)
      if (b.id === 'office') {
        const bubbleX = px;
        const bubbleY = -b.height - 30;
        this.officeBubble = this.scene.add.image(bubbleX, bubbleY, 'speech_bubble')
          .setDepth(22)
          .setOrigin(0.5, 0.5)
          .setVisible(false)
          .setInteractive({ useHandCursor: true });

        this.scene.tweens.add({
          targets: this.officeBubble,
          y: '-=4',
          yoyo: true,
          repeat: -1,
          duration: 900,
          ease: 'Sine.easeInOut'
        });

        const onTriggerOfficeBubble = (pointer) => {
          if (isModalActive()) return;
          const canvas = this.scene.game?.canvas;
          if (pointer && pointer.event) {
            const target = pointer.event.target;
            if (target && canvas && target !== canvas) return;
            if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
              return;
            }
          }
          if (this.scene.hud && this.scene.hud.missionsModal) {
            this.scene.hud.missionsModal.open('geologist');
          }
        };

        this.officeBubble.on('pointerup', (pointer) => {
          if (pointer && pointer.getDistance && pointer.getDistance() > 14) return;
          onTriggerOfficeBubble(pointer);
        });
      }
    });

    this.updateOfficeBubble();

    this.updateHangarBuildingLabel();
    this.updateBuildingVisuals();

    // Feste Gruben-Überdachung beim Minen-Schachteinstieg (gx: 19..20, x=640) inkl. VEIN-Link Sendemast
    const entranceX = 20 * TILE_SIZE;
    this.earthMineEntrance = this.scene.add.image(entranceX, 0, 'building_mine_entrance')
      .setDepth(11) // Über dem Bohrfahrzeug (Tiefe 10)
      .setOrigin(0.5, 1.0);

    // Dezent pulsierende grüne Funk-LED an der Spitze des VEIN-Link Sendemasts
    this.earthVeinLinkBeacon = this.scene.add.circle(entranceX + 38, -63, 2.4, 0x10b981, 0.9)
      .setDepth(12);
    this.scene.tweens.add({
      targets: this.earthVeinLinkBeacon,
      alpha: { from: 0.25, to: 1.0 },
      scale: { from: 0.85, to: 1.35 },
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.earthMineEntranceText = this.createWorldLabel(entranceX, -74, 'SCHACHTEINGANG', '#ffffff');
  }

  initPurchasableWorldSprites() {
    this.purchasableBuildings.forEach((pb) => {
      const px = pb.gx * TILE_SIZE;
      const py = 0;

      const sprite = this.scene.add.image(px, py, pb.isBuilt ? pb.spriteKey : 'building_plot')
        .setDepth(4)
        .setOrigin(0.5, 1.0)
        .setInteractive({ useHandCursor: true });

      const isLocked = pb.levelReq && (this.player.level || 1) < pb.levelReq;
      const tierStr = (pb.isBuilt && (pb.tier || 1) > 1) ? ` Lvl ${pb.tier}` : '';
      let labelText = pb.isBuilt ? `${pb.label || pb.title}${tierStr}` : `BAUPLATZ: ${pb.label || pb.title}`;
      let textColor = pb.isBuilt ? '#ffffff' : '#fb923c';

      if (isLocked && !pb.isBuilt) {
        labelText = `🔒 SPERRGEBIET (ab Level ${pb.levelReq})`;
        textColor = '#94a3b8';
      }

      const onTriggerPb = (pointer) => {
        if (isModalActive()) return;
        const canvas = this.scene.game?.canvas;
        if (pointer && pointer.event) {
          const target = pointer.event.target;
          if (target && canvas && target !== canvas) {
            return;
          }
          if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
            return;
          }
        }
        if (!pb.isBuilt) {
          if (pb.levelReq && (this.player.level || 1) < pb.levelReq) {
            this.scene.hud?.showToast(`🔒 SPERRGEBIET: Zutritt strengstens untersagt! Dieses Areal ist geheim und wird erst ab Fahrer-Level ${pb.levelReq} freigegeben.`, 'warning');
            soundFx.playError?.();
            return;
          }
          this.openBuildModal(pb);
        } else {
          pb.action();
        }
      };

      const text = this.createWorldLabel(px, -pb.height - 14, labelText, textColor, () => onTriggerPb());

      sprite.on('pointerup', (pointer) => {
        if (pointer && pointer.getDistance && pointer.getDistance() > 14) return;
        onTriggerPb(pointer);
      });

      pb.sprite = sprite;
      pb.textLabel = text;
    });
  }

  updatePurchasableBuildingLabels() {
    if (!this.purchasableBuildings) return;
    this.purchasableBuildings.forEach((pb) => {
      if (!pb.textLabel) return;
      const isLocked = pb.levelReq && (this.player.level || 1) < pb.levelReq;
      const tierStr = (pb.isBuilt && (pb.tier || 1) > 1) ? ` Lvl ${pb.tier}` : '';
      let labelText = pb.isBuilt ? `${pb.label || pb.title}${tierStr}` : `BAUPLATZ: ${pb.label || pb.title}`;
      let textColor = pb.isBuilt ? '#ffffff' : '#fb923c';

      if (isLocked && !pb.isBuilt) {
        labelText = `🔒 SPERRGEBIET (ab Level ${pb.levelReq})`;
        textColor = '#94a3b8';
      }

      pb.textLabel.setText(labelText);
      pb.textLabel.setColor(textColor);
    });
  }

  initSteinsammler() {
    // Steinforscher ist nun dauerhaft im Büro integriert (kein NPC-Sprite mehr auf der Oberfläche)
  }

  updateOfficeBubble() {
    if (!this.officeBubble) return;
    const isMars = this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars';
    const shouldShow = !isMars && this.hasGeologistNotification();
    this.officeBubble.setVisible(shouldShow);
  }

  hasGeologistNotification() {
    if (!this.player) return false;
    const p = this.player;
    if (!p.seenGeologistQuests) {
      p.seenGeologistQuests = new Set();
    }

    const visibleQuests = GEOLOGIST_QUESTS.filter(q =>
      (q.minLevel || 1) <= (p.level || 1) &&
      Object.keys(q.reqs).every(ore => p.isOreDiscovered(ore))
    );

    if (visibleQuests.length === 0) return false;

    // 1. Gibt es einen neuen Auftrag, der im Büro noch nicht angesehen wurde?
    const hasUnseen = visibleQuests.some(q => !p.seenGeologistQuests.has(q.id));
    if (hasUnseen) return true;

    // 2. Kann ein Auftrag aktuell abgegeben werden (Erze im Frachtraum oder Depot vorhanden)?
    const cargoCounts = {};
    if (Array.isArray(p.cargo)) {
      p.cargo.forEach(ore => {
        cargoCounts[ore] = (cargoCounts[ore] || 0) + 1;
      });
    }
    const depotOres = this.depot?.ores || {};

    const canFulfill = visibleQuests.some(q => {
      return Object.entries(q.reqs).every(([ore, needed]) => {
        const total = (cargoCounts[ore] || 0) + (depotOres[ore] || 0);
        return total >= needed;
      });
    });

    return canFulfill;
  }

  initSmokeParticles() {
    // Rauch aus Schornsteinen der Fabrik
    const factoryB = this.buildings.find(b => b.id === 'factory');
    const refX = (factoryB ? factoryB.gx : 26) * TILE_SIZE;
    const refY = -70;

    this.factorySmokeEmitter = this.scene.add.particles(refX - 22, refY, 'particle_smoke', {
      speedY: { min: -18, max: -36 },
      speedX: { min: 3, max: 10 },
      scale: { start: 0.5, end: 1.4 },
      alpha: { start: 0.45, end: 0 },
      lifespan: 1400,
      frequency: 240
    }).setDepth(3);
  }

  initEvents() {

    if (this.modalEl) {
      // Verhindert das Durchklicken auf Canvas und Objekte hinter dem Modal
      const blockEvents = ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'touchstart', 'touchend'];
      blockEvents.forEach((evt) => {
        this.modalEl.addEventListener(evt, (e) => {
          e.stopPropagation();
        });
      });

      this.modalEl.addEventListener('click', (e) => {
        if (e.target === this.modalEl) {
          closeActiveModal(this.scene);
        }
        e.stopPropagation();
      });
    }

    // Wenn der Spieler zwischen Tabs/Apps wechselt: Sofort Gerätezeit verrechnen
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.refinery) {
        const finishedCount = this.processRefinery(Date.now());
        if (finishedCount > 0) {
          soundFx.playSmelt();
          this.scene.events.emit('notify', `🔥 Raffinerie: ${finishedCount} Barren während deiner Abwesenheit veredelt!`);
          if (this.isRefineryModalOpen) {
            this.renderRefineryModalBody();
          }
        }
      }
    });

    this.scene.events.on('player_level_up', () => {
      this.updateBuildingVisuals();
    });
    this.scene.events.on('player_updated', () => {
      this.updateBuildingVisuals();
    });
  }

  update(delta) {
    const dt = delta / 1000;
    this.updateWorldLabels();

    // Steinforscher Sprechblase über dem Büro aktualisieren
    this.updateOfficeBubble();

    // Kaufbare Gebäude Ticks
    this.purchasableBuildings.forEach((pb) => {
      if (!pb.isBuilt) return;

      // 1. Drohnen-Hangar: Bringt periodisch Erze je nach Ausbaustufe (Lvl 1-3)
      if (pb.id === 'drone_hangar') {
        const curTier = Math.max(1, Math.min(3, pb.tier || 1));
        const tierData = PURCHASABLE_BUILDING_TIERS.drone_hangar[curTier - 1];
        const interval = tierData?.intervalSec || 18;
        const maxCapacity = tierData?.capacity || 12;
        const oreCandidates = tierData?.ores || ['coal', 'copper', 'iron', 'tin'];

        pb.timer = (pb.timer || 0) + dt;
        if (pb.timer >= interval) {
          pb.timer = 0;
          const picked = oreCandidates[Math.floor(Math.random() * oreCandidates.length)];
          pb.storedOres = pb.storedOres || [];
          if (pb.storedOres.length < maxCapacity) {
            pb.storedOres.push(picked);
          }
        }
      }

      // 2. Geothermie-Kraftwerk: Passiver Stromertrag je nach Ausbaustufe (Lvl 1-3)
      if (pb.id === 'powerplant') {
        const curTier = Math.max(1, Math.min(3, pb.tier || 1));
        const tierData = PURCHASABLE_BUILDING_TIERS.powerplant[curTier - 1];
        const income = tierData?.cashPerTick || 65;

        pb.timer = (pb.timer || 0) + dt;
        if (pb.timer >= 8) {
          pb.timer = 0;
          this.player.cash += income;
          pb.accumulatedCash = (pb.accumulatedCash || 0) + income;
        }
      }
    });

    // 3. Raffinerie: Zeitgesteuerte Veredelung anhand der echten Geräte-Uhrzeit (Erde)
    const finishedCount = this.processRefinery(Date.now());
    if (finishedCount > 0) {
      soundFx.playSmelt();
      if (this.isRefineryModalOpen) {
        this.renderRefineryModalBody();
      }
    }

    // 3b. Mars-Fabrik: Zeitgesteuerte Veredelung & Synthese (Mars)
    const marsFinished = this.processMarsFactory(Date.now());
    if (marsFinished > 0) {
      soundFx.playSmelt();
      if (this.isMarsFactoryModalOpen) {
        this.renderMarsFactoryModalBody();
      }
    }

    // 4. Börsen-Boom Event Timer (alle 5 Minuten 180s Boom auf zufälliges Erz)
    if (!this.activeBoom) {
      this.boomTimer = (this.boomTimer || 0) + delta;
      if (this.boomTimer >= 300000) { // 5 Minuten
        this.boomTimer = 0;
        // Spoiler-Schutz: Nur Erze auswählen, die der Spieler bereits entdeckt hat
        let candidates = Object.keys(ORE_DATA).filter(oreKey => {
          return this.player?.isOreDiscovered ? this.player.isOreDiscovered(oreKey) : false;
        });
        if (candidates.length === 0) {
          candidates = ['coal'];
        }
        const picked = candidates[Math.floor(Math.random() * candidates.length)];
        this.activeBoom = {
          oreKey: picked,
          remainingMs: 180000 // 3 Minuten
        };
        soundFx.playPurchase();
        const oreName = ORE_DATA[picked]?.name || picked;
        this.scene.hud?.showToast(`📈 BÖRSEN-BOOM! Hohe Industrienachfrage nach ${oreName}: 2x Verkaufspreis an der Börse!`, 'success');
      }
    } else {
      this.activeBoom.remainingMs -= delta;
      if (this.activeBoom.remainingMs <= 0) {
        const endName = ORE_DATA[this.activeBoom.oreKey]?.name || this.activeBoom.oreKey;
        this.activeBoom = null;
        this.scene.hud?.showToast(`📉 Börsen-Boom für ${endName} ist beendet. Preise normalisieren sich.`, 'info');
      }
    }

    // 5. Unterirdische Basislager & Stationen (Förderschächte & Geothermie-Zapfsäulen)
    this.updateSubsurfaceStations(delta);
  }

  initSubsurfaceStations() {
    if (!this.subsurfaceStations) this.subsurfaceStations = [];
    this.subsurfaceStations.forEach(st => {
      if (st.isBuilt && !st.sprite) {
        this.spawnStationInWorld(st);
      }
    });
  }

  initSurfaceVisualUpgrades() {
    this.surfaceVisuals = {
      lanterns: []
    };

    // Neon-Laternen entlang des Werksgeländes (ohne Bodenkreis)
    const lanternGXs = [-13, -6, 0, 6, 12, 17, 24, 31, 39];
    lanternGXs.forEach(lgx => {
      const lx = lgx * TILE_SIZE;
      const lantern = this.scene.add.image(lx, 0, 'surface_lantern')
        .setOrigin(0.5, 1.0)
        .setDepth(4.4)
        .setVisible(false);

      this.surfaceVisuals.lanterns.push(lantern);
    });

    this.updateSurfaceVisuals();
    this.updateBuildingVisuals();
  }

  updateSurfaceVisuals() {
    if (!this.surfaceVisuals) return;
    const isMars = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars');
    const hTier = this.hangarTier || 1;
    const builtPurchasedCount = (this.purchasableBuildings || []).filter(b => b.isBuilt).length;

    // Auf dem Mars KEINE Straßenlaternen! Nur auf der Erde bei Ausbau anzeigen:
    const showLanterns = !isMars && (hTier >= 4 || builtPurchasedCount >= 2);
    this.surfaceVisuals.lanterns.forEach(lantern => {
      lantern.setVisible(showLanterns);
    });
  }

  updateBuildingVisuals() {
    if (!this.buildings) return;

    const hTier = this.hangarTier || 1;
    const dTier = this.depot?.tier || 1;
    const fTier = this.refinery?.machineTier || 1;
    const resTier = this.player?.researchedDrillTier || (this.player?.drillTier || 1);

    this.buildings.forEach((b) => {
      let key = b.spriteKey;
      let height = b.height || 70;

      if (b.id === 'dock') {
        if (hTier === 1) {
          key = 'building_dock_t1';
          height = 42;
        } else if (hTier <= 4) {
          key = 'building_dock_t2';
          height = 56;
        } else {
          key = 'building_dock';
          height = 72;
        }
      } else if (b.id === 'depot') {
        if (dTier === 1) {
          key = 'building_depot_t1';
          height = 40;
        } else if (dTier <= 3) {
          key = 'building_depot_t2';
          height = 54;
        } else if (dTier <= 5) {
          key = 'building_depot_t3';
          height = 62;
        } else {
          key = 'building_depot';
          height = 70;
        }
      } else if (b.id === 'factory') {
        if (fTier === 1) {
          key = 'building_factory_t1';
          height = 42;
        } else if (fTier === 2) {
          key = 'building_factory_t2';
          height = 56;
        } else if (fTier === 3) {
          key = 'building_factory_t3';
          height = 64;
        } else {
          key = 'building_factory';
          height = 72;
        }
      } else if (b.id === 'lab') {
        key = 'building_lab';
        height = 72;
      } else if (b.id === 'market') {
        // Nicht ausbaubar: von Anfang an wie ursprünglich
        key = 'building_market';
        height = 68;
      } else if (b.id === 'office') {
        // Nicht ausbaubar: von Anfang an wie ursprünglich
        key = 'building_office';
        height = 70;
      }

      if (b.sprite) {
        if (b.sprite.texture.key !== key) {
          b.sprite.setTexture(key);
        }
        b.currentHeight = height;
        if (b.textLabel) {
          b.textLabel.setY(-height - 14);
        }
      }
    });

    // Fabrik-Rauch dynamisch an Schornstein der aktuellen Fabrik-Stufe anpassen
    if (this.factorySmokeEmitter) {
      const factoryB = this.buildings.find(b => b.id === 'factory');
      const refX = (factoryB ? factoryB.gx : 26) * TILE_SIZE;
      if (fTier === 1) {
        this.factorySmokeEmitter.setPosition(refX + 13, -39);
      } else if (fTier === 2) {
        this.factorySmokeEmitter.setPosition(refX + 19, -54);
      } else if (fTier === 3) {
        this.factorySmokeEmitter.setPosition(refX - 23, -64);
      } else {
        this.factorySmokeEmitter.setPosition(refX - 22, -70);
      }
    }
  }

  getPneumaticCost(depthMeters) {
    const d = Math.max(0, depthMeters || 0);
    if (d <= 180) return 350;
    if (d <= 950) return 1800;
    return 7500;
  }

  getGeothermalCost(depthMeters) {
    const d = Math.max(0, depthMeters || 0);
    if (d <= 180) return 500;
    if (d <= 950) return 2600;
    return 11000;
  }

  getAvailableStationCount(player, type, depthMeters) {
    return getAvailableStationCount(player || this.player, type, depthMeters);
  }

  getUsableStationKey(player, type, depthMeters) {
    return getUsableStationKey(player || this.player, type, depthMeters);
  }

  buyGadget(key, price) {
    if (!this.player) return false;
    const itemData = EXPEDITION_ITEMS.find(i => i.key === key);
    if (itemData && !isExpeditionItemResearched(this.player, itemData)) {
      soundFx.playError();
      this.scene.events.emit('notify', `🔒 ${itemData.name} muss zuerst im LABOR erforscht werden!`);
      return false;
    }
    const needsCargoSpace = (key === 'fuel_canister' || key === 'repair_kit');
    if (needsCargoSpace && this.player.isCargoFull) {
      soundFx.playError();
      this.scene.events.emit('notify', 'Bohrer-Inventar voll! Treibstoffkanister & Reparatur-Sets brauchen je 1 Platz.');
      return false;
    }
    const effectivePrice = itemData ? getExpeditionItemPrice(this.player, itemData) : price;
    if (this.player.cash < effectivePrice) {
      soundFx.playError();
      this.scene.events.emit('notify', '⚠️ Nicht genug Geld!');
      return false;
    }
    this.player.cash -= effectivePrice;
    this.player.gadgets = this.player.gadgets || { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
    this.player.gadgets[key] = (this.player.gadgets[key] || 0) + 1;
    if (key === 'dynamite') {
      this.player.hasPurchasedDynamite = true;
    }
    soundFx.playPurchase();
    this.scene.events.emit('player_updated');
    if (this.scene.hud) this.scene.hud.update();
    const itemName = itemData ? itemData.name : key;
    this.scene.events.emit('notify', `Gekauft: 1x ${itemName} für €${effectivePrice.toLocaleString()}`);
    return true;
  }

  getNearbyStation(gx, gy, maxDist = 2.4) {
    if (!this.subsurfaceStations) return null;
    let closest = null;
    let minDist = maxDist;
    for (const st of this.subsurfaceStations) {
      const dist = Math.hypot(st.gx - gx, st.gy - gy);
      if (dist <= minDist) {
        minDist = dist;
        closest = st;
      }
    }
    return closest;
  }

  ensureRepeaterTexture() {
    if (!this.scene?.textures || this.scene.textures.exists('station_vein_repeater')) return;
    const canvasTex = this.scene.textures.createCanvas('station_vein_repeater', 32, 32);
    const ctx = canvasTex.context;
    ctx.clearRect(0, 0, 32, 32);

    // 1. Quadratische Wand-Montageplatte (unten rechts mit 4 Schrauben)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(15, 22, 9, 7);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(16, 23, 7, 5);
    ctx.fillStyle = '#334155';
    ctx.fillRect(16, 23, 1, 1);
    ctx.fillRect(22, 23, 1, 1);
    ctx.fillRect(16, 27, 1, 1);
    ctx.fillRect(22, 27, 1, 1);

    // 2. Verzinkter L-Haltearm (Rohrhalterung wie im Referenzfoto)
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(19.5, 25);
    ctx.lineTo(25, 19);
    ctx.lineTo(20.5, 10);
    ctx.stroke();

    // Metallischer Glanz auf dem Haltearm
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(19.5, 24.5);
    ctx.lineTo(24.5, 19);
    ctx.lineTo(20.5, 10.5);
    ctx.stroke();

    // Klemmschelle & Gewindebolzen hinter dem Panel
    ctx.fillStyle = '#475569';
    ctx.fillRect(17, 9, 6, 4);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(22, 9, 2, 1);
    ctx.fillRect(22, 12, 2, 1);

    // 3. Flaches weiß/hellgraues Richtfunk-Panel (leicht geneigt)
    ctx.save();
    ctx.translate(12, 12);
    ctx.rotate(-0.18);

    // Seitenkante / 3D-Tiefe des Panels (dunkelgrau)
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-5, -9, 12, 17);

    // Vorderseite des Radom-Gehäuses (hellgrau/weiß)
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-6, -9, 9, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-5, -8, 6, 14);

    // Feine Kanten-Schattierung & dezenter VEIN-Streifen + grüne Status-LED
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(3, -8, 3, 15);
    ctx.fillStyle = '#FA9549';
    ctx.fillRect(-5, 5, 7, 1.5);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(-4, -6, 2, 2);
    ctx.restore();

    // 4. Schwarzes Koaxialkabel vom Panel nach unten am Arm entlang
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(15, 19);
    ctx.quadraticCurveTo(18, 22, 23, 27);
    ctx.lineTo(25, 31);
    ctx.stroke();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(13, 19.5);
    ctx.quadraticCurveTo(17, 23, 22, 28);
    ctx.lineTo(24, 31);
    ctx.stroke();

    canvasTex.refresh();
  }

  getRepeaterRange() {
    return getRepeaterRange(this.player);
  }

  /**
   * Berechnet die realistische VEIN-Link Funkverbindung zwischen Oberfläche, Repeater-Kette und Tablet.
   * Oberfläche: 65 m · Repeater: dynamisch nach Labor-Forschungsstufe (65 / 110 / 175 / 260 m).
   */
  getVeinLinkSignal() {
    const p = this.player;
    const isMars = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars');
    const baseLabel = isMars ? 'ARES-BASIS' : 'VEIN-BASIS';
    const surfaceRange = 65;
    const repeaterRange = this.getRepeaterRange();

    if (!p || (p.gy ?? 0) <= 0) {
      return { bars: 4, connected: true, minDist: 0, sourceLabel: baseLabel, statusText: 'STARK', range: repeaterRange };
    }

    const repeaters = (this.subsurfaceStations || []).filter(s => s.type === 'repeater' && s.isBuilt !== false);

    // Realistische Mesh-Ketten-Ausbreitung (BFS ab Oberfläche <= 65 m, zwischen Repeatern <= repeaterRange)
    const connectedSet = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      for (const r of repeaters) {
        if (connectedSet.has(r.id)) continue;
        if ((r.gy || 0) <= surfaceRange) {
          connectedSet.add(r.id);
          changed = true;
          continue;
        }
        for (const other of repeaters) {
          if (!connectedSet.has(other.id)) continue;
          if (Math.hypot((r.gx || 0) - (other.gx || 0), (r.gy || 0) - (other.gy || 0)) <= repeaterRange) {
            connectedSet.add(r.id);
            changed = true;
            break;
          }
        }
      }
    }

    // Beste Signalqualität (kleinstes Distanz/Reichweite-Verhältnis) zu Oberfläche oder verbundenem Repeater
    let minDist = Math.max(0, p.gy || 0);
    let bestRatio = minDist / surfaceRange;
    let sourceLabel = baseLabel;
    let activeRange = surfaceRange;
    let idx = 0;
    for (const r of repeaters) {
      idx++;
      if (!connectedSet.has(r.id)) continue;
      const d = Math.hypot((p.gx || 0) - (r.gx || 0), (p.gy || 0) - (r.gy || 0));
      const ratio = d / repeaterRange;
      if (ratio < bestRatio) {
        bestRatio = ratio;
        minDist = d;
        sourceLabel = `REPEATER #${idx}`;
        activeRange = repeaterRange;
      }
    }

    let bars = 0;
    let statusText = 'KEIN EMPFANG';
    if (bestRatio <= 0.38) { bars = 4; statusText = 'STARK'; }
    else if (bestRatio <= 0.65) { bars = 3; statusText = 'GUT'; }
    else if (bestRatio <= 0.85) { bars = 2; statusText = 'SCHWACH'; }
    else if (bestRatio <= 1.0) { bars = 1; statusText = 'GRENZBEREICH'; }

    return {
      bars,
      connected: bars > 0,
      minDist: Math.round(minDist),
      sourceLabel: bars > 0 ? sourceLabel : 'OFFLINE',
      statusText,
      range: activeRange,
      repeaterRange,
      repeaterCount: repeaters.length,
      connectedRepeaterCount: connectedSet.size
    };
  }

  buildRepeaterAtPlayer() {
    if (!this.player) return;
    const depthMeters = Math.max(0, Math.floor(this.player.gy));
    if (depthMeters < 5) {
      this.scene.events.emit('notify', 'VEIN-Link Repeater können erst unter Tage (ab 5 m Tiefe) montiert werden.');
      soundFx.playError?.();
      return;
    }

    const have = this.player.gadgets?.vein_repeater || 0;
    if (have <= 0) {
      this.scene.events.emit('notify', 'Kein VEIN-Link Repeater im Vorrat! Im Hangar (Ausrüstung) kaufen.');
      soundFx.playError?.();
      return;
    }

    const currentSig = this.getVeinLinkSignal();
    if (!currentSig.connected) {
      this.scene.events.emit('notify', 'Kein Empfang! Repeater können nur dort montiert werden, wo noch Funksignal besteht.');
      soundFx.playError?.();
      return;
    }

    const targetGx = Math.round(this.player.gx);
    const targetGy = Math.round(this.player.gy);
    const exactOccupied = (this.subsurfaceStations || []).find(s => Math.round(s.gx) === targetGx && Math.round(s.gy) === targetGy);
    if (exactOccupied) {
      this.scene.events.emit('notify', 'Diese Position ist bereits belegt – wähle eine freie Schachtkachel.');
      soundFx.playError?.();
      return;
    }

    this.player.gadgets.vein_repeater = Math.max(0, have - 1);
    const newStation = {
      id: 'rep_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      type: 'repeater',
      name: 'VEIN-Link Repeater',
      depth: depthMeters,
      gx: targetGx,
      gy: targetGy,
      usedItem: 'vein_repeater',
      costCash: 220,
      isBuilt: true
    };

    this.subsurfaceStations.push(newStation);
    this.spawnStationInWorld(newStation);
    soundFx.playUpgrade?.();

    const sig = this.getVeinLinkSignal();
    const repRange = this.getRepeaterRange();
    const linkName = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars') ? 'ARES-Link' : 'VEIN-Link';
    if (sig.connected) {
      this.showFloatingText(newStation.gx * TILE_SIZE + 16, newStation.gy * TILE_SIZE - 20, `${linkName} aktiv (+${repRange}m)!`, '#10b981');
      this.scene.events.emit('notify', `${linkName} Repeater bei ${depthMeters} m montiert – Funknetz verbunden (+${repRange} m Radius)!`);
    } else {
      this.showFloatingText(newStation.gx * TILE_SIZE + 16, newStation.gy * TILE_SIZE - 20, 'Kein Uplink!', '#ef4444');
      this.scene.events.emit('notify', `Repeater bei ${depthMeters} m montiert, aber außerhalb der Reichweite eines verbundenen Knotens!`);
    }
    this.scene.events.emit('player_updated');
    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();
  }

  spawnStationInWorld(st) {
    let px = st.gx * TILE_SIZE + TILE_SIZE / 2;
    const py = st.gy * TILE_SIZE + TILE_SIZE / 2;

    const isTube = (st.type === 'pneumatic' || st.type === 'tube');
    const isRepeater = (st.type === 'repeater');
    // Falls am selben Feld mehrere Stationen stehen (z.B. aus Altspeicherstand), horizontal staffeln
    const overlapping = (this.subsurfaceStations || []).filter(s => Math.round(s.gx) === Math.round(st.gx) && Math.round(s.gy) === Math.round(st.gy));
    if (overlapping.length > 1) {
      const idx = overlapping.indexOf(st);
      if (idx === 0) px -= 10;
      else if (idx === 1) px += 10;
    }

    if (isRepeater) {
      this.ensureRepeaterTexture();
    }
    const spriteKey = isRepeater ? 'station_vein_repeater' : (isTube ? 'station_pneumatic_tube' : 'station_fuel');
    const sprite = this.scene.add.image(px, py, spriteKey)
      .setDepth(6)
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });

    const linkLabel = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars') ? 'ARES-Link' : 'VEIN-Link';
    const labelText = isRepeater ? linkLabel : (isTube ? 'Förder-Schacht' : 'Tankanlage');
    const textColor = isRepeater ? '#10b981' : (isTube ? '#FA9549' : '#fb923c');

    const onTrigger = (pointer) => {
      if (isModalActive()) return;
      const canvas = this.scene.game?.canvas;
      if (pointer && pointer.event) {
        const target = pointer.event.target;
        if (target && canvas && target !== canvas) {
          return;
        }
        if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
          return;
        }
      }
      this.handleStationInteraction(st);
    };

    const text = this.createWorldLabel(px, py - 26, labelText, textColor, () => onTrigger());
    sprite.on('pointerup', (pointer) => {
      if (pointer && pointer.getDistance && pointer.getDistance() > 14) return;
      onTrigger(pointer);
    });

    st.sprite = sprite;
    st.textLabel = text;
    return st;
  }

  buildPneumaticStationAtPlayer() {
    if (!this.player) return;
    const depthMeters = Math.max(0, Math.floor(this.player.gy));
    if (depthMeters < 5) {
      this.scene.events.emit('notify', '⚠️ Förderstationen können nur unter Tage errichtet werden!');
      soundFx.playError();
      return;
    }

    const targetGx = Math.round(this.player.gx);
    const targetGy = Math.round(this.player.gy);
    const exactOccupied = (this.subsurfaceStations || []).find(s => Math.round(s.gx) === targetGx && Math.round(s.gy) === targetGy);
    if (exactOccupied) {
      this.scene.events.emit('notify', '⚠️ Diese Position ist bereits durch eine Station belegt! Wähle eine freie Kachel.');
      soundFx.playError();
      return;
    }

    const nearby = this.getNearbyStation(this.player.gx, this.player.gy, 2.5);
    if (nearby && (nearby.type === 'pneumatic' || nearby.type === 'tube')) {
      this.openSubsurfaceStationModal(nearby);
      return;
    }

    const usableKey = this.getUsableStationKey(this.player, 'tube', depthMeters);
    if (!usableKey) {
      const anyTubes = (this.player.gadgets?.tube_s1 || 0) + (this.player.gadgets?.tube_s2 || 0) + (this.player.gadgets?.tube_s3 || 0);
      if (anyTubes > 0) {
        this.scene.events.emit('notify', `⚠️ Vorhandene Förderstation reicht nicht bis ${depthMeters}m! Passendes Modul im Depot kaufen.`);
      } else {
        this.scene.events.emit('notify', '⚠️ Keine passende Erzförderstation im Inventar! Im Depot kaufen.');
      }
      soundFx.playError();
      return;
    }

    // Item aus dem Inventar verbrauchen
    this.player.gadgets[usableKey] = Math.max(0, (this.player.gadgets[usableKey] || 0) - 1);

    const count = (this.subsurfaceStations || []).filter(s => s.type === 'pneumatic' || s.type === 'tube').length + 1;
    const itemData = EXPEDITION_ITEMS.find(i => i.key === usableKey);
    const cost = itemData ? itemData.price : 350;
    const newStation = {
      id: 'tube_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      type: 'pneumatic',
      name: 'Förder-Schacht',
      depth: depthMeters,
      gx: targetGx,
      gy: targetGy,
      usedItem: usableKey,
      costCash: cost,
      isBuilt: true
    };

    this.subsurfaceStations.push(newStation);
    this.spawnStationInWorld(newStation);
    if (this.currentPlanet === 'mars') {
      this.marsDepotCapacityBonus = (this.marsDepotCapacityBonus || 0) + 20;
    } else {
      this.depot.capacity = (this.depot.capacity || 10) + 20;
    }

    soundFx.playUpgrade();
    this.showFloatingText(newStation.gx * TILE_SIZE + 16, newStation.gy * TILE_SIZE - 20, '🏗️ Förderstation zementiert!', '#FA9549');
    this.scene.events.emit('notify', '🏗️ Förderstation errichtet! (+20 Depot-Kapazität)');
    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();
  }

  buildFuelStationAtPlayer() {
    if (!this.player) return;
    const depthMeters = Math.max(0, Math.floor(this.player.gy));
    if (depthMeters < 5) {
      this.scene.events.emit('notify', '⚠️ Tankanlagen können nur unter Tage gebaut werden!');
      soundFx.playError();
      return;
    }

    const targetGx = Math.round(this.player.gx);
    const targetGy = Math.round(this.player.gy);
    const exactOccupied = (this.subsurfaceStations || []).find(s => Math.round(s.gx) === targetGx && Math.round(s.gy) === targetGy);
    if (exactOccupied) {
      this.scene.events.emit('notify', '⚠️ Diese Position ist bereits durch eine Station belegt! Wähle eine freie Kachel.');
      soundFx.playError();
      return;
    }

    const nearby = this.getNearbyStation(this.player.gx, this.player.gy, 2.5);
    if (nearby && (nearby.type === 'fuel' || nearby.type === 'geothermal')) {
      this.openSubsurfaceStationModal(nearby);
      return;
    }

    const usableKey = this.getUsableStationKey(this.player, 'fuel', depthMeters);
    if (!usableKey) {
      const anyFuels = (this.player.gadgets?.fuel_s1 || 0) + (this.player.gadgets?.fuel_s2 || 0) + (this.player.gadgets?.fuel_s3 || 0);
      if (anyFuels > 0) {
        this.scene.events.emit('notify', `⚠️ Vorhandene Tankanlage reicht nicht bis ${depthMeters}m! Passendes Modul im Depot kaufen.`);
      } else {
        this.scene.events.emit('notify', '⚠️ Keine passende Tankanlage im Inventar! Im Depot kaufen.');
      }
      soundFx.playError();
      return;
    }

    // Item aus dem Inventar verbrauchen
    this.player.gadgets[usableKey] = Math.max(0, (this.player.gadgets[usableKey] || 0) - 1);

    const count = (this.subsurfaceStations || []).filter(s => s.type === 'fuel' || s.type === 'geothermal').length + 1;
    const itemData = EXPEDITION_ITEMS.find(i => i.key === usableKey);
    const cost = itemData ? itemData.price : 500;
    const newStation = {
      id: 'fuel_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      type: 'fuel',
      name: 'Tankanlage',
      depth: depthMeters,
      gx: targetGx,
      gy: targetGy,
      usedItem: usableKey,
      costCash: cost,
      isBuilt: true
    };

    this.subsurfaceStations.push(newStation);
    this.spawnStationInWorld(newStation);

    soundFx.playUpgrade();
    this.showFloatingText(newStation.gx * TILE_SIZE + 16, newStation.gy * TILE_SIZE - 20, '⛽ Tankanlage einsatzbereit!', '#f59e0b');
    this.scene.events.emit('notify', '⛽ Tankanlage errichtet! Halte an der Station an oder nutze das Menü zum Auftanken.');
    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();
  }

  buildGeothermalStationAtPlayer() {
    return this.buildFuelStationAtPlayer();
  }

  depositOresAtStation(station) {
    const cargo = this.player.cargo || [];
    const ores = [];
    const kept = [];
    cargo.forEach(item => {
      if (typeof item === 'string' && item.startsWith('bar_')) {
        kept.push(item);
      } else {
        ores.push(item);
      }
    });

    if (ores.length === 0) {
      this.scene.events.emit('notify', 'Laderaum enthält keine Roh-Erze zum Absaugen.');
      return;
    }

    const activeDepot = this.getActiveDepot();
    if (!activeDepot.ores) activeDepot.ores = {};
    const capacity = this.getDepotCapacity();
    const freeCapacity = Math.max(0, capacity - this.getDepotTotalCount());
    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', '⚠️ Das aktive Depot ist voll! Baue die Lagerkapazität aus.');
      soundFx.playError();
      return;
    }
    const accepted = ores.slice(0, freeCapacity);
    accepted.forEach(ore => {
      activeDepot.ores[ore] = (activeDepot.ores[ore] || 0) + 1;
    });
    this.player.cargo = kept.concat(ores.slice(accepted.length));

    soundFx.playPneumaticDeposit();
    const stX = station?.sprite ? station.sprite.x : (this.player.gx * TILE_SIZE + 16);
    const stY = station?.sprite ? station.sprite.y : (this.player.gy * TILE_SIZE + 16);
    this.showFloatingText(stX, stY - 30, `▲ ${accepted.length}x Erze nach oben gesaugt!`, '#FA9549');
    this.scene.events.emit('notify', `${accepted.length}x Erze durch Förder-Schacht direkt ins ${this.currentPlanet === 'mars' ? 'Mars-Depot' : 'Depot'} befördert!`);
    if (this.scene.hud) this.scene.hud.update();
  }

  updateSubsurfaceStations(delta) {
    // Untertage-Betankung wird vollautomatisch in Player.js (checkDocking)
    // inklusive mechanischer Roboterarm-Animation, Schlauch-Physik & Audio gesteuert!
  }

  handleStationInteraction(targetStation) {
    if (!this.player) return;
    const playerGx = this.player.gx;
    const playerGy = this.player.gy;

    // 1. Unter Tage: Station prüfen
    if (playerGy > 0) {
      let station = targetStation || this.getNearbyStation(playerGx, playerGy, 2.5);
      if (station) {
        this.openSubsurfaceStationModal(station);
        return;
      }
      const fab = document.getElementById('hud-action-fab');
      if (fab) fab.classList.add('open');
      return;
    }

    // 2. Auf der Oberfläche: Nahegelegenes Gebäude (Mars oder Erde) ansteuern
    const isMars = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars');
    const activeBuildings = isMars ? (this.marsBuildings || []) : [...(this.buildings || []), ...(this.purchasableBuildings || [])];
    const nearbyBuilding = activeBuildings.find(b => Math.abs(b.gx - playerGx) <= 3.5);
    if (nearbyBuilding && typeof nearbyBuilding.action === 'function') {
      if (!nearbyBuilding.isBuilt && !isMars) {
        if (nearbyBuilding.levelReq && (this.player.level || 1) < nearbyBuilding.levelReq) {
          this.scene.hud?.showToast(`🔒 SPERRGEBIET: Zutritt strengstens untersagt! Dieses Areal ist geheim und wird erst ab Fahrer-Level ${nearbyBuilding.levelReq} freigegeben.`, 'warning');
          soundFx.playError?.();
          return;
        }
        this.openBuildModal(nearbyBuilding);
      } else {
        nearbyBuilding.action();
      }
      return;
    }

    const fab = document.getElementById('hud-action-fab');
    if (fab) fab.classList.add('open');
  }

  openSubsurfaceStationModal(station) {
    if (!station || !this.player) return;

    if (station.type === 'repeater') {
      const sig = this.getVeinLinkSignal();
      const isMars = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars');
      const repTitle = isMars ? 'ARES-Link Repeater' : 'VEIN-Link Repeater';
      const depth = station.depth || Math.round(station.gy || 0);
      const dist = Math.hypot(this.player.gx - station.gx, this.player.gy - station.gy);
      const isNearby = dist <= 3.5;

      this.openModal(
        `<div style="display:flex;align-items:center;gap:8px;color:#22d3ee;">${icon('router', '', 18)}<span>${repTitle.toUpperCase()}</span></div>`,
        `
          <div style="background:#14171B;border:1px solid rgba(34,211,238,0.28);border-radius:10px;padding:14px 16px;display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:10px;">
                <div style="width:38px;height:38px;border-radius:8px;background:rgba(34,211,238,0.12);border:1px solid rgba(34,211,238,0.3);color:#22d3ee;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                  ${icon('router', '', 20)}
                </div>
                <div>
                  <div style="font-size:14px;font-weight:800;color:#f8fafc;">${repTitle}</div>
                  <div style="font-size:11.5px;color:#94a3b8;">Tiefe: ${depth} m · Radius: +${this.getRepeaterRange()} m</div>
                </div>
              </div>
              <span class="ind-mono" style="font-size:11px;font-weight:800;padding:4px 9px;border-radius:6px;background:${sig.connected ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.14)'};border:1px solid ${sig.connected ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'};color:${sig.connected ? '#34d399' : '#f87171'};">
                ${sig.connected ? `EMPFANG ${sig.bars}/4` : 'KEIN UPLINK'}
              </span>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:nowrap;">
              <button id="btn-repeater-pickup" class="btn-buy" style="flex:2;height:38px;font-size:12px;font-weight:800;justify-content:center;gap:6px;background:${isNearby ? '#FA9549' : '#2A2F37'};color:${isNearby ? '#0b0e12' : '#94a3b8'};" ${isNearby ? '' : 'disabled'}>
                ${icon('package', '', 15)}
                <span>${isNearby ? 'Abbauen & ins Fahrzeug-Inventar' : 'Näher heranfahren zum Abbauen'}</span>
              </button>
              <button id="btn-repeater-close" class="btn-action" style="flex:0.8;height:38px;font-size:12px;font-weight:700;justify-content:center;background:rgba(26,29,33,0.7);border:1px solid rgba(255,255,255,0.12);color:#cbd5e1;border-radius:8px;cursor:pointer;">
                Schließen
              </button>
            </div>
          </div>
        `,
        520
      );

      document.getElementById('btn-repeater-pickup')?.addEventListener('click', () => {
        if (!isNearby) return;
        this.pickupRepeaterStation(station);
      });
      document.getElementById('btn-repeater-close')?.addEventListener('click', () => {
        soundFx.playClick?.();
        this.closeModal();
      });
      return;
    }

    const isTube = (station.type === 'pneumatic' || station.type === 'tube');
    const isFuel = (station.type === 'fuel' || station.type === 'geothermal');

    // Partner-Station auf demselben oder direkt angrenzenden Feld suchen (z.B. wenn Tankstelle und Erzförderung überlagert sind)
    const partnerStation = (this.subsurfaceStations || []).find(s => 
      s.id !== station.id &&
      Math.hypot(s.gx - station.gx, s.gy - station.gy) <= 1.5 &&
      ((isTube && (s.type === 'fuel' || s.type === 'geothermal')) || (isFuel && (s.type === 'pneumatic' || s.type === 'tube')))
    );

    const tubeStation = isTube ? station : (partnerStation && (partnerStation.type === 'pneumatic' || partnerStation.type === 'tube') ? partnerStation : null);
    const fuelStation = isFuel ? station : (partnerStation && (partnerStation.type === 'fuel' || partnerStation.type === 'geothermal') ? partnerStation : null);
    const isCombined = !!(tubeStation && fuelStation);

    const titleIcon = isCombined ? icon('layers', '', 18) : (isTube ? icon('conveyor-belt', '', 18) : icon('fuel', '', 18));
    const titleColor = isCombined ? '#a855f7' : (isTube ? '#FA9549' : '#fb923c');
    const stationName = isCombined ? 'Versorgungs-Knotenpunkt' : (isTube ? 'Pneumatische Erzförderung' : 'Untertage-Tankanlage');

    const dist = Math.hypot(this.player.gx - station.gx, this.player.gy - station.gy);
    const isNearby = dist <= 3.5;

    // Fuel data
    const curFuel = Math.round(this.player.fuel);
    const maxFuel = Math.round(this.player.maxFuel);
    const fuelPct = Math.min(100, Math.round((curFuel / maxFuel) * 100));

    // Cargo data
    const cargo = this.player.cargo || [];
    const rawOres = cargo.filter(item => typeof item === 'string' && !item.startsWith('bar_'));
    const rawOreCount = rawOres.length;
    const maxCargo = this.player.maxCargo || 10;

    const renderFuelCard = (targetFuelSt) => {
      const isAlreadyFull = curFuel >= maxFuel;
      const fuelItem = EXPEDITION_ITEMS.find(i => i.key === targetFuelSt.usedItem);
      let fbFuelPrice = 500;
      if (targetFuelSt.depth > 950) fbFuelPrice = 11000;
      else if (targetFuelSt.depth > 180) fbFuelPrice = 2600;
      const fuelRefund = fuelItem ? fuelItem.price : (targetFuelSt.costCash || fbFuelPrice);

      return `
        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(251, 146, 60, 0.25); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11.5px; font-weight: 700; color: #fb923c; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('fuel', '', 14)} Treibstoff-Versorgung
            </span>
            <span style="font-size: 12.5px; font-weight: 800; color: #fb923c; font-variant-numeric: tabular-nums;">
              ${curFuel} / ${maxFuel} L (${fuelPct}%)
            </span>
          </div>
          <div style="width: 100%; height: 6px; background: rgba(0, 0, 0, 0.5); border-radius: 99px; overflow: hidden;">
            <div style="width: ${fuelPct}%; height: 100%; background: #fb923c; border-radius: 99px; transition: width 0.2s ease;"></div>
          </div>
          ${!isNearby ? `
            <button class="btn-buy" disabled style="width: 100%; height: 36px; font-size: 12px; font-weight: 700; background: #2A2F37; color: #94a3b8; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; margin-top: 2px;">
              ${icon('alert-circle', '', 14)} Zu weit entfernt (${dist.toFixed(1)}m)
            </button>
          ` : isAlreadyFull ? `
            <button class="btn-buy" disabled style="width: 100%; height: 36px; font-size: 12px; font-weight: 700; background: #2A2F37; color: #94a3b8; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; margin-top: 2px;">
              ${icon('check', '', 14)} Tank ist voll (100%)
            </button>
          ` : `
            <button id="btn-station-use-fuel" class="btn-buy" style="width: 100%; height: 36px; font-size: 12.5px; font-weight: 800; background: #FA9549; color: #ffffff; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; box-shadow: 0 2px 8px rgba(245, 158, 11, 0.35); cursor: pointer; margin-top: 2px;">
              ${icon('zap', '', 15)} Vollständig auftanken
            </button>
          `}
          <button id="btn-station-dismantle-fuel" class="btn-buy" style="width: 100%; height: 26px; font-size: 10.5px; font-weight: 700; background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.2); color: #fca5a5; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer; margin-top: 2px;">
            ${icon('trash-2', '', 11)} Tankanlage abbauen (+${fuelRefund.toLocaleString('de-DE')} €)
          </button>
        </div>
      `;
    };

    const renderTubeCard = (targetTubeSt) => {
      const tubeItem = EXPEDITION_ITEMS.find(i => i.key === targetTubeSt.usedItem);
      let fbTubePrice = 350;
      if (targetTubeSt.depth > 950) fbTubePrice = 7500;
      else if (targetTubeSt.depth > 180) fbTubePrice = 1800;
      const tubeRefund = tubeItem ? tubeItem.price : (targetTubeSt.costCash || fbTubePrice);

      return `
        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(250, 149, 73, 0.25); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11.5px; font-weight: 700; color: #FA9549; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('package', '', 14)} Pneumatische Erzförderung
            </span>
            <span style="font-size: 12.5px; font-weight: 800; color: #FA9549; font-variant-numeric: tabular-nums;">
              ${rawOreCount} Roh-Erze (${cargo.length} / ${maxCargo})
            </span>
          </div>
          ${!isNearby ? `
            <button class="btn-buy" disabled style="width: 100%; height: 36px; font-size: 12px; font-weight: 700; background: #2A2F37; color: #94a3b8; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${icon('alert-circle', '', 14)} Zu weit entfernt (${dist.toFixed(1)}m)
            </button>
          ` : rawOreCount === 0 ? `
            <button class="btn-buy" disabled style="width: 100%; height: 36px; font-size: 12px; font-weight: 700; background: #2A2F37; color: #94a3b8; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${icon('check', '', 14)} Laderaum enthält keine Erze
            </button>
          ` : `
            <button id="btn-station-use-tube" class="btn-buy" style="width: 100%; height: 36px; font-size: 12.5px; font-weight: 800; background: linear-gradient(135deg, #FA9549, #0369a1); color: #ffffff; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; box-shadow: 0 2px 8px rgba(250, 149, 73, 0.35); cursor: pointer;">
              ${icon('upload-cloud', '', 15)} ${rawOreCount}x Erze nach oben befördern
            </button>
          `}
          <button id="btn-station-dismantle-tube" class="btn-buy" style="width: 100%; height: 26px; font-size: 10.5px; font-weight: 700; background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.2); color: #fca5a5; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer; margin-top: 2px;">
            ${icon('trash-2', '', 11)} Förderschacht abbauen (+${tubeRefund.toLocaleString('de-DE')} €)
          </button>
        </div>
      `;
    };

    let cardsHtml = '';
    if (isCombined) {
      cardsHtml = renderFuelCard(fuelStation) + renderTubeCard(tubeStation);
    } else if (isFuel) {
      cardsHtml = renderFuelCard(station);
    } else {
      cardsHtml = renderTubeCard(station);
    }

    const contentHtml = `
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <!-- Status Bar -->
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 2px 2px;">
          <span style="font-size: 11.5px; font-weight: 700; color: #94a3b8;">
            Tiefe: <strong style="color: #f8fafc;">${Math.round(station.gy)}m</strong>
          </span>
          <span style="font-size: 11px; font-weight: 700; color: ${isNearby ? '#34d399' : '#f87171'}; display: inline-flex; align-items: center; gap: 4px;">
            ${isNearby ? '● In Reichweite' : `● Zu weit entfernt (${dist.toFixed(1)}m)`}
          </span>
        </div>

        <!-- Action Cards -->
        ${cardsHtml}
      </div>
    `;

    this.openModal(`
      <span style="color: ${titleColor}; display: inline-flex; align-items: center; gap: 8px; font-weight: 800; font-size: 15px;">
        ${titleIcon} ${stationName}
      </span>
    `, contentHtml, 420);

    // Event Listeners: Refuel
    const useFuelBtn = document.getElementById('btn-station-use-fuel');
    if (useFuelBtn) {
      useFuelBtn.onclick = () => {
        this.player.fuel = this.player.maxFuel;
        if (soundFx.playRefuel) soundFx.playRefuel();
        else soundFx.playUpgrade();
        const posX = this.player.gx * TILE_SIZE + 16;
        const posY = this.player.gy * TILE_SIZE + 16;
        this.showFloatingText(posX, posY - 20, '⛽ 100% Aufgetankt!', '#10b981');
        this.scene.events.emit('notify', '⛽ Bohrer an der Tankanlage vollständig aufgetankt!');
        if (this.scene.hud) this.scene.hud.update();
        this.openSubsurfaceStationModal(station);
      };
    }

    // Event Listeners: Ore tube
    const useTubeBtn = document.getElementById('btn-station-use-tube');
    if (useTubeBtn && tubeStation) {
      useTubeBtn.onclick = () => {
        this.depositOresAtStation(tubeStation);
        this.openSubsurfaceStationModal(station);
      };
    }

    // Dismantle Fuel Station
    const dismantleFuelBtn = document.getElementById('btn-station-dismantle-fuel');
    if (dismantleFuelBtn && fuelStation) {
      let isConfirming = false;
      const fuelItem = EXPEDITION_ITEMS.find(i => i.key === fuelStation.usedItem);
      let fbFuelPrice = 500;
      if (fuelStation.depth > 950) fbFuelPrice = 11000;
      else if (fuelStation.depth > 180) fbFuelPrice = 2600;
      const fuelRefund = fuelItem ? fuelItem.price : (fuelStation.costCash || fbFuelPrice);

      dismantleFuelBtn.onclick = () => {
        if (!isConfirming) {
          isConfirming = true;
          dismantleFuelBtn.style.background = 'linear-gradient(135deg, #dc2626, #b91c1c)';
          dismantleFuelBtn.style.borderColor = '#ef4444';
          dismantleFuelBtn.style.color = '#ffffff';
          dismantleFuelBtn.innerHTML = `⚠️ Wirklich für ${fuelRefund.toLocaleString('de-DE')} € abbauen? (Erneut tippen)`;
          refreshIcons(dismantleFuelBtn);
        } else {
          this.dismantleSubsurfaceStation(fuelStation, fuelRefund);
          if (tubeStation && tubeStation.id !== fuelStation.id) {
            this.openSubsurfaceStationModal(tubeStation);
          }
        }
      };
    }

    // Dismantle Tube Station
    const dismantleTubeBtn = document.getElementById('btn-station-dismantle-tube');
    if (dismantleTubeBtn && tubeStation) {
      let isConfirming = false;
      const tubeItem = EXPEDITION_ITEMS.find(i => i.key === tubeStation.usedItem);
      let fbTubePrice = 350;
      if (tubeStation.depth > 950) fbTubePrice = 7500;
      else if (tubeStation.depth > 180) fbTubePrice = 1800;
      const tubeRefund = tubeItem ? tubeItem.price : (tubeStation.costCash || fbTubePrice);

      dismantleTubeBtn.onclick = () => {
        if (!isConfirming) {
          isConfirming = true;
          dismantleTubeBtn.style.background = 'linear-gradient(135deg, #dc2626, #b91c1c)';
          dismantleTubeBtn.style.borderColor = '#ef4444';
          dismantleTubeBtn.style.color = '#ffffff';
          dismantleTubeBtn.innerHTML = `⚠️ Wirklich für ${tubeRefund.toLocaleString('de-DE')} € abbauen? (Erneut tippen)`;
          refreshIcons(dismantleTubeBtn);
        } else {
          this.dismantleSubsurfaceStation(tubeStation, tubeRefund);
          if (fuelStation && fuelStation.id !== tubeStation.id) {
            this.openSubsurfaceStationModal(fuelStation);
          }
        }
      };
    }
  }

  pickupRepeaterStation(station) {
    if (!station) return;
    if (station.sprite) {
      station.sprite.destroy();
      station.sprite = null;
    }
    if (station.textLabel && typeof station.textLabel.destroy === 'function') {
      station.textLabel.destroy();
      station.textLabel = null;
    }

    this.subsurfaceStations = (this.subsurfaceStations || []).filter(s => s !== station && s.id !== station.id);

    if (this.player) {
      this.player.gadgets = this.player.gadgets || { dynamite: 0, fuel_canister: 0, repair_kit: 0, vein_repeater: 0 };
      this.player.gadgets.vein_repeater = (this.player.gadgets.vein_repeater || 0) + 1;
    }

    soundFx.playPurchase?.();
    const posX = station.gx * TILE_SIZE + 16;
    const posY = station.gy * TILE_SIZE + 16;
    this.showFloatingText(posX, posY - 20, '+1 Repeater eingepackt', '#22d3ee');
    this.scene.events.emit('notify', 'Repeater abgebaut und zurück ins Fahrzeug-Inventar gelegt.');
    this.scene.events.emit('player_updated');

    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();
    this.closeModal();
  }

  dismantleSubsurfaceStation(station, refundPrice) {
    if (!station) return;

    // 1. Sprite & World Label entfernen
    if (station.sprite) {
      station.sprite.destroy();
      station.sprite = null;
    }
    if (station.textLabel && typeof station.textLabel.destroy === 'function') {
      station.textLabel.destroy();
      station.textLabel = null;
    }

    // 2. Falls Förderschacht: Depot-Kapazität um 20 reduzieren
    const isTube = (station.type === 'pneumatic' || station.type === 'tube');
    if (isTube && this.depot) {
      this.depot.capacity = Math.max(10, (this.depot.capacity || 10) - 20);
    }

    // 3. Aus Liste subsurfaceStations entfernen
    this.subsurfaceStations = (this.subsurfaceStations || []).filter(s => s !== station && s.id !== station.id);

    // 4. Kaufpreis erstatten
    if (this.player) {
      this.player.cash = (this.player.cash || 0) + refundPrice;
    }

    // 5. Sound & Text
    soundFx.playUpgrade();
    const posX = station.gx * TILE_SIZE + 16;
    const posY = station.gy * TILE_SIZE + 16;
    this.showFloatingText(posX, posY - 20, `+${refundPrice.toLocaleString('de-DE')} € (Abgebaut)`, '#4ade80');
    this.scene.events.emit('notify', `🏗️ ${station.name || 'Station'} abgebaut und für ${refundPrice.toLocaleString('de-DE')} € verkauft.`);

    // 6. Visuals & HUD
    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();

    // 7. Modal schließen
    this.closeModal();
  }

  showFloatingText(worldX, worldY, message, color = '#FA9549') {
    if (!this.worldLabelsContainer || !this.worldLabelsContainer.parentNode) {
      this.initWorldLabelsLayer();
    }
    const el = document.createElement('div');
    el.className = 'floating-world-text';
    el.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
      font-weight: 800;
      color: ${color};
      text-shadow: 0 1px 3px rgba(0,0,0,0.9), 0 0 6px rgba(0,0,0,0.8);
      pointer-events: none;
      white-space: nowrap;
      user-select: none;
      transform: translate3d(-9999px, -9999px, 0) translate(-50%, -50%);
      transition: opacity 1.4s ease-out;
    `;
    el.textContent = message;
    if (this.worldLabelsContainer) {
      this.worldLabelsContainer.appendChild(el);
    }

    let startY = worldY;
    let curY = worldY;
    const startTime = performance.now();
    const duration = 1400;

    const anim = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      curY = startY - progress * 36;
      if (progress >= 0.5) {
        el.style.opacity = (1 - (progress - 0.5) / 0.5).toFixed(2);
      }
      const c = this.scene?.cameras?.main;
      if (c && c.worldView) {
        const sx = (worldX - c.worldView.x) * c.zoom;
        const sy = (curY - c.worldView.y) * c.zoom;
        el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -50%)`;
      }
      if (progress < 1) {
        requestAnimationFrame(anim);
      } else {
        el.remove();
      }
    };
    requestAnimationFrame(anim);
  }

  getSubsurfaceSaveData() {
    return (this.subsurfaceStations || []).map(st => ({
      id: st.id,
      type: st.type,
      name: st.name,
      depth: st.depth,
      isBuilt: !!st.isBuilt,
      gx: st.gx,
      gy: st.gy,
      costCash: st.costCash,
      usedItem: st.usedItem
    }));
  }

  loadSubsurfaceSaveData(data) {
    if (!Array.isArray(data)) return;
    if (this.subsurfaceStations) {
      this.subsurfaceStations.forEach(st => {
        if (st.sprite) st.sprite.destroy();
        if (st.textLabel) st.textLabel.destroy();
      });
    }
    this.subsurfaceStations = [];
    data.forEach(saved => {
      const isRepeater = saved.type === 'repeater'
        || saved.usedItem === 'vein_repeater'
        || (saved.id && String(saved.id).startsWith('rep_'));
      const isFuel = !isRepeater && (
        saved.type === 'fuel'
        || saved.type === 'geothermal'
        || (saved.id && (String(saved.id).startsWith('geo') || String(saved.id).startsWith('fuel')))
      );
      const resolvedType = isRepeater ? 'repeater' : (isFuel ? 'fuel' : 'pneumatic');
      const resolvedName = isRepeater ? 'VEIN-Link Repeater' : (isFuel ? 'Tankanlage' : 'Förder-Schacht');
      const st = {
        id: saved.id,
        type: resolvedType,
        name: saved.name || resolvedName,
        depth: saved.depth || saved.gy || 0,
        gx: saved.gx,
        gy: saved.gy,
        costCash: saved.costCash || (isRepeater ? 220 : (isFuel ? 500 : 350)),
        usedItem: isRepeater ? 'vein_repeater' : saved.usedItem,
        isBuilt: !!saved.isBuilt
      };
      this.subsurfaceStations.push(st);
      if (st.isBuilt) {
        this.spawnStationInWorld(st);
      }
    });
    this.updateSurfaceVisuals();
  }

  resetToDefault() {
    this.hangarTier = 1;
    this.updateHangarBuildingLabel?.();

    if (this.depot) {
      this.depot.tier = 1;
      this.depot.capacity = 10;
      this.depot.ores = {};
      this.depot.products = {};
      this.depot.currentTab = 'ores';
    }

    if (this.refinery) {
      this.refinery.fuelCoal = 0;
      this.refinery.machineTier = 1;
      this.refinery.smeltSlots = 1;
      this.refinery.craftSlots = 1;
      this.refinery.queue = [];
      this.refinery.finished = [];
      this.refinery.activeProcesses = [];
      this.refinery.completedItems = [];
      this.refinery.lastTimestamp = Date.now();
    }

    if (this.marsFactory) {
      this.marsFactory.fuelCoal = 0;
      this.marsFactory.machineTier = 1;
      this.marsFactory.smeltSlots = 1;
      this.marsFactory.craftSlots = 1;
      this.marsFactory.queue = [];
      this.marsFactory.finished = [];
      this.marsFactory.output = {};
      this.marsFactory.lastTimestamp = Date.now();
    }
    this.marsHangarTier = 1;
    this.marsDepotBuilt = false;
    this.marsDepotTier = 1;
    this.marsDepotProducts = {};
    this.marsDepotCapacityBonus = 0;
    this.earthDepotOres = {};
    this.marsDepotOres = {};
    this.earthDepotWaterSamples = 0;
    this.marsDepotWaterSamples = 0;

    if (this.purchasableBuildings) {
      this.purchasableBuildings.forEach(pb => {
        pb.isBuilt = false;
        pb.storedOres = [];
        pb.accumulatedCash = 0;
        if (pb.sprite) {
          pb.sprite.setTexture('building_plot');
          pb.sprite.setAlpha(0.85);
        }
      });
      this.updatePurchasableBuildingLabels();
    }

    if (this.subsurfaceStations) {
      this.subsurfaceStations.forEach(st => {
        if (st.sprite) st.sprite.destroy();
        if (st.textLabel) st.textLabel.destroy();
      });
    }
    this.subsurfaceStations = [];

    this.updateBuildingVisuals?.();
    this.updateSurfaceVisuals?.();
  }

  openModal(title, contentHtml, maxWidth = 760) {
    try {
      soundFx.stopAllLoops?.();
    } catch (_) {}
    if (this.scene) {
      this.scene.isPaused = true;
    }
    if (!this.modalEl || !this.modalEl.parentNode) {
      this.modalEl = document.getElementById('building-modal');
      this.modalTitleEl = document.getElementById('modal-title');
      this.modalBodyEl = document.getElementById('modal-body');
    }
    // Falls das Modal aus irgendeinem Grund im DOM fehlt, stellen wir es sofort wieder her!
    if (!this.modalEl || !this.modalEl.parentNode) {
      let m = document.getElementById('building-modal');
      if (!m) {
        m = document.createElement('div');
        m.className = 'modal-backdrop';
        m.id = 'building-modal';
        m.style.display = 'none';
        m.innerHTML = `
          <div class="modal-window">
            <div class="modal-header">
              <div class="modal-title" id="modal-title">GEBÄUDE</div>
              <button class="modal-close" id="modal-close-btn" title="Schließen (ESC)">&times;</button>
            </div>
            <div class="modal-content" id="modal-body"></div>
            <div id="modal-floating-actions" class="modal-floating-actions" style="display: none;"></div>
          </div>
        `;
        document.body.appendChild(m);
        const closeBtn = document.getElementById('modal-close-btn');
        if (closeBtn) closeBtn.onclick = () => this.closeModal();
      }
      this.modalEl = m;
      this.modalTitleEl = document.getElementById('modal-title');
      this.modalBodyEl = document.getElementById('modal-body');
    }
    if (!this.modalEl || !this.modalTitleEl || !this.modalBodyEl) return;
    this.clearFloatingAction();
    const detectBaseBuildingId = (titleHtml) => {
      const t = String(titleHtml || '').toUpperCase();
      if (t.includes('EXO-HANGAR')) return 'mars_hangar';
      if (t.includes('MARS-FABRIK')) return 'mars_factory';
      if (t.includes('MARS-DEPOT')) return 'mars_depot';
      if (t.includes('ARES-LABOR')) return 'mars_lab';
      if (t.includes('MARS-BÖRSE') || t.includes('MARS-MARKT')) return 'mars_market';
      if (t.includes('WELTRAUMHAFEN')) return 'spaceport';
      if (t.includes('RAKETEN-STARTBASIS')) return 'rocket_base';
      if (t.includes('DROHNEN')) return 'drone_hangar';
      if (t.includes('KRAFTWERK')) return 'powerplant';
      if (t.includes('FABRIK') || t.includes('RAFFINERIE') || t.includes('HOCHOFEN')) return 'refinery';
      if (t.includes('DEPOT') || t.includes('LAGER')) return 'depot';
      if (t.includes('LABOR')) return 'lab';
      if (t.includes('MARKT') || t.includes('BÖRSE')) return 'market';
      if (t.includes('HANGAR')) return 'hangar';
      return null;
    };
    const activeBaseId = detectBaseBuildingId(title);
    const baseTerminalBarHtml = activeBaseId ? renderBaseTerminalBar(this, activeBaseId) : '';

    this.modalTitleEl.innerHTML = title;
    this.modalBodyEl.innerHTML = activeBaseId
      ? wrapWithSideRail(baseTerminalBarHtml, contentHtml)
      : `
        <div style="display: flex; flex-direction: column; max-width: ${maxWidth}px; margin: 0 auto; width: 100%; box-sizing: border-box; padding: 0 4px 36px 4px;">
          ${contentHtml}
        </div>
      `;
    if (activeBaseId) {
      bindBaseTerminalBar(this.modalBodyEl, this);
    }
    document.body.classList.add('modal-open');
    this.modalEl.style.display = 'flex';
    window._lastModalOpenTime = Date.now();
    this.modalEl.classList.add('modal-just-opened');
    clearTimeout(this._modalCooldownTimer);
    this._modalCooldownTimer = setTimeout(() => {
      this.modalEl?.classList.remove('modal-just-opened');
    }, 250);
    refreshIcons(this.modalEl);
    if (this.scene && this.scene.hud) {
      this.scene.hud.update();
    }
  }

  setFloatingAction(html, onAttach) {
    const container = document.getElementById('modal-floating-actions');
    if (!container) return;
    if (!html) {
      container.innerHTML = '';
      container.style.display = 'none';
      return;
    }
    container.innerHTML = html;
    container.style.display = 'flex';
    refreshIcons(container);
    if (onAttach) onAttach(container);
  }

  clearFloatingAction() {
    const container = document.getElementById('modal-floating-actions');
    if (container) {
      container.innerHTML = '';
      container.style.display = 'none';
    }
  }

  closeModal() {
    this.clearFloatingAction();
    closeActiveModal(this.scene);
  }

  renderHangarInsuranceStrip(isMars = false) {
    const p = this.player || {};
    const planetKey = isMars ? 'mars' : 'earth';
    const activeIns = p.activeInsurance && (p.activeInsurance.planet || 'earth') === planetKey ? p.activeInsurance : null;
    const freeFirst = !activeIns && !p.firstRescueUsed;
    const statusColor = activeIns ? '#10b981' : (freeFirst ? '#fbbf24' : '#f87171');
    const statusText = activeIns
      ? `Aktiv: ${activeIns.layerName} (bis ${activeIns.maxDepth >= 99999 ? 'Kern' : activeIns.maxDepth + ' m'})`
      : (freeFirst ? '1x Kostenlose Erstbergung verfügbar' : 'Kein Bergungsschutz aktiv');

    return `
      <div style="
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        background: #14171B;
        border: 1px solid #2A2F37;
        border-left: 3px solid ${statusColor};
        border-radius: 2px;
        padding: 7px 10px;
        margin-bottom: 10px;
      ">
        <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
          <span style="color: ${statusColor}; display: inline-flex; flex-shrink: 0;">${icon('shield-check', '', 15)}</span>
          <div style="display: flex; flex-direction: column; gap: 1px; min-width: 0;">
            <span style="font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.06em;">Bergungsversicherung</span>
            <span style="font-size: 11.5px; font-weight: 700; color: ${statusColor};">${statusText}</span>
          </div>
        </div>
        <button id="btn-hangar-open-insurance" class="btn-3d-secondary" style="padding: 5px 10px; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; flex-shrink: 0;">
          ${icon('shield', '', 12)} <span>${activeIns ? 'Police ändern' : 'Versicherung'}</span>
        </button>
      </div>
    `;
  }

  // Alias für Hangar / Werkstatt
  openHangarModal() {
    this.openDockModal();
  }

  // =========================================================
  // 1. ERZ-BÖRSE (FREIE MENGENWAHL MIT STEPPER & DIREKT-EINGABE)
  // =========================================================
  // =========================================================
  // 1. ERZ-BÖRSE (EINHEITLICHES INVENTAR OHNE STANDORT-TRENNUNG)
  // =========================================================
  openMarketModal(initialTab = null) {
    if (initialTab && ['ores', 'products'].includes(initialTab)) {
      this.activeMarketTab = initialTab;
    }
    if (!this.activeMarketTab) {
      this.activeMarketTab = 'ores';
    }

    const cargo = this.player.cargo || [];
    const depotOres = this.depot?.ores || {};

    // Summe aller Erze (Fracht + Depot) ermitteln
    const combinedCounts = {};
    cargo.forEach((ore) => {
      combinedCounts[ore] = (combinedCounts[ore] || 0) + 1;
    });
    for (const [ore, count] of Object.entries(depotOres)) {
      if (count > 0) {
        combinedCounts[ore] = (combinedCounts[ore] || 0) + count;
      }
    }

    let totalOreValue = 0;
    let totalOreCount = 0;
    for (const [ore, count] of Object.entries(combinedCounts)) {
      if (count > 0 && ORE_DATA[ore]) {
        const mult = this.player.getOreSellMultiplier ? this.player.getOreSellMultiplier(ore) : 1.0;
        totalOreValue += Math.round(ORE_DATA[ore].value * mult) * count;
        totalOreCount += count;
      }
    }

    let boomBannerHtml = '';
    if (this.activeBoom && ORE_DATA[this.activeBoom.oreKey]) {
      const boomOre = ORE_DATA[this.activeBoom.oreKey];
      const secLeft = Math.max(0, Math.ceil(this.activeBoom.remainingMs / 1000));
      boomBannerHtml = `
        <div style="background: linear-gradient(90deg, rgba(234, 88, 12, 0.28), rgba(245, 158, 11, 0.28)); border: 1.5px solid #f97316; border-radius: 12px; padding: 12px 16px; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 0 20px rgba(249, 115, 22, 0.25);">
          <div style="display: flex; align-items: center; gap: 12px;">
            <span style="font-size: 24px;">🔥</span>
            <div>
              <div style="font-size: 13px; font-weight: 800; color: #fbbf24; text-transform: uppercase; letter-spacing: 0.5px;">Börsen-Boom Aktiv (200% Kurs)!</div>
              <div style="font-size: 12px; color: #f8fafc;">Industrie kauft <strong>${boomOre.name}</strong> zum doppelten Marktpreis!</div>
            </div>
          </div>
          <div style="background: rgba(0,0,0,0.4); padding: 4px 10px; border-radius: 8px; font-weight: 800; font-size: 13px; color: #fdba74;">${secLeft}s</div>
        </div>
      `;
    }

    const isEarth = (this.currentPlanet !== 'mars');
    const hasFlownToMars = Boolean(this.player.hasFlownToMars);
    const waterSamples = this.player.waterSamples || 0;

    let marsResearchCardHtml = '';
    if (isEarth) {
      if (hasFlownToMars || waterSamples > 0) {
        const sampleVal = 85000;
        const initialSubtotal = (waterSamples > 0 ? waterSamples : 0) * sampleVal;
        marsResearchCardHtml = `
          <div style="background: linear-gradient(135deg, rgba(6, 182, 212, 0.14), rgba(15, 23, 42, 0.85)); border: 1.5px solid rgba(6, 182, 212, 0.45); border-radius: 12px; padding: 12px 14px; margin-bottom: 14px; box-shadow: 0 4px 18px rgba(6, 182, 212, 0.15);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; border-bottom: 1px solid rgba(6, 182, 212, 0.2); padding-bottom: 6px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; background: rgba(6, 182, 212, 0.2); border-radius: 6px; color: #38bdf8;">
                  ${icon('flask-conical', '', 15)}
                </span>
                <div>
                  <span style="font-size: 12.5px; font-weight: 800; color: #38bdf8; text-transform: uppercase; letter-spacing: 0.5px;">Exobiologie-Forschung</span>
                  <span style="font-size: 11px; color: #94a3b8; margin-left: 6px;">· Akademie für Kosmische Geologie</span>
                </div>
              </div>
              <span style="background: rgba(6, 182, 212, 0.18); border: 1px solid #06b6d4; color: #22d3ee; font-size: 10.5px; font-weight: 800; padding: 2px 7px; border-radius: 5px;">
                UR-WASSER · €${sampleVal.toLocaleString()}/STK
              </span>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-weight: 700; color: #f8fafc; font-size: 13.5px; display: inline-flex; align-items: center; gap: 6px; width: 210px; min-width: 210px; flex-shrink: 0;">
                  ${icon('droplets', '', 16)} Extraterrestrische Wasserprobe
                </span>
                <span style="background: rgba(6, 182, 212, 0.15); padding: 2px 8px; border-radius: 6px; font-size: 11px; color: #38bdf8; font-weight: 700; width: 44px; min-width: 44px; text-align: center; justify-content: center; display: inline-flex; flex-shrink: 0;">${waterSamples}x</span>
                <span style="font-size: 11px; color: #94a3b8; width: 75px; min-width: 75px; font-variant-numeric: tabular-nums; flex-shrink: 0;">(€${sampleVal.toLocaleString()}/Stk)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 4px;">
                <strong id="subtotal-water-samples" style="color: #22d3ee; font-size: 13.5px; font-weight: 800;">€${initialSubtotal.toLocaleString()}</strong>
              </div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; background: rgba(0,0,0,0.35); padding: 8px 12px; border-radius: 10px; flex-wrap: nowrap;">
              <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                <span style="font-size: 11.5px; color: #94a3b8; font-weight: 700; margin-right: 2px;">Menge:</span>
                
                <button class="btn-water-qty-step btn-3d-secondary" data-step="-1" style="
                  width: 32px; height: 32px; padding: 0; box-sizing: border-box;
                  display: inline-flex; align-items: center; justify-content: center;
                  font-size: 17px; font-weight: 800; border-radius: 8px; line-height: 1;
                ">-</button>
                
                <input type="number" id="qty-input-water" data-unit-val="${sampleVal}" data-max="${waterSamples}" min="${waterSamples > 0 ? 1 : 0}" max="${waterSamples}" value="${waterSamples}" style="
                  width: 50px; height: 32px; padding: 0 4px; box-sizing: border-box;
                  background: #090d16; border: 1px solid rgba(255,255,255,0.1); border-radius: 8px;
                  color: #f8fafc; text-align: center; font-weight: 800; font-size: 13px;
                  display: inline-flex; align-items: center; justify-content: center;
                  outline: none; line-height: 30px;
                ">
                
                <button class="btn-water-qty-step btn-3d-secondary" data-step="1" style="
                  width: 32px; height: 32px; padding: 0; box-sizing: border-box;
                  display: inline-flex; align-items: center; justify-content: center;
                  font-size: 17px; font-weight: 800; border-radius: 8px; line-height: 1;
                ">+</button>
                
                <button class="btn-water-qty-quick btn-3d-secondary" data-set="1" style="
                  height: 32px; padding: 0 10px; box-sizing: border-box;
                  font-size: 11.5px; font-weight: 700; border-radius: 8px;
                  display: inline-flex; align-items: center; justify-content: center; line-height: 1;
                " ${waterSamples > 0 ? '' : 'disabled'}>1x</button>
                <button class="btn-water-qty-quick btn-action" data-set="${waterSamples}" style="
                  height: 32px; padding: 0 10px; box-sizing: border-box;
                  font-size: 11.5px; font-weight: 700; border-radius: 8px;
                  display: inline-flex; align-items: center; justify-content: center; line-height: 1;
                " ${waterSamples > 0 ? '' : 'disabled'}>Alle (${waterSamples})</button>
              </div>

              <button id="btn-sell-water-samples" class="btn-buy" style="
                width: 175px; min-width: 175px; flex-shrink: 0;
                height: 32px; padding: 0 8px; box-sizing: border-box;
                font-size: 11.5px; font-weight: 800; white-space: nowrap;
                display: inline-flex; align-items: center; justify-content: center; gap: 5px;
                background: linear-gradient(135deg, #0284c7, #0891b2);
                border: 1px solid #38bdf8;
              " ${waterSamples > 0 ? '' : 'disabled'}>
                ${icon('flask-conical', '', 14)}
                <span id="btn-sell-water-text">An Forschung verkaufen</span>
              </button>
            </div>
          </div>
        `;
      } else {
        marsResearchCardHtml = '';
      }
    }

    let oreListHtml = '';
    if (totalOreCount === 0) {
      oreListHtml = `${boomBannerHtml}${marsResearchCardHtml}<p style="color: #94a3b8; font-style: italic; margin: 18px 0; text-align: center;">Keine Erze im Frachtraum oder Depot vorhanden. Baue Erze im Schacht ab!</p>`;
    } else {
      oreListHtml = `${boomBannerHtml}${marsResearchCardHtml}<div style="display: flex; flex-direction: column; gap: 10px; margin: 12px 0;">`;
      for (const [ore, count] of Object.entries(combinedCounts)) {
        if (count <= 0) continue;
        const data = ORE_DATA[ore];
        const mult = this.player.getOreSellMultiplier ? this.player.getOreSellMultiplier(ore) : 1.0;
        const val = data ? Math.round(data.value * mult) : 0;
        const isBoom = this.activeBoom && this.activeBoom.oreKey === ore;
        const boomBadge = isBoom ? `<span style="background: #ea580c; color: #fff; font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 4px; margin-left: 6px;">2X BOOM</span>` : '';
        oreListHtml += `
          <div class="market-ore-card" data-ore="${ore}" style="background: #121417; border: 1px solid rgba(255, 255, 255, 0.1); box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35); padding: 10px 14px; border-radius: 10px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-weight: 700; color: #f8fafc; font-size: 13.5px; display: inline-flex; align-items: center; gap: 6px; width: 140px; min-width: 140px; flex-shrink: 0;">${oreIcon(ore, 16)} ${data.name}</span>
                <span style="background: rgba(250, 149, 73, 0.15); padding: 2px 8px; border-radius: 6px; font-size: 11px; color: #FA9549; font-weight: 700; width: 44px; min-width: 44px; text-align: center; justify-content: center; display: inline-flex; flex-shrink: 0;">${count}x</span>
                <span style="font-size: 11px; color: #94a3b8; width: 75px; min-width: 75px; font-variant-numeric: tabular-nums; flex-shrink: 0;">(€${val}/Stk)</span>
                ${boomBadge}
              </div>
              <div style="display: flex; align-items: center; gap: 4px;">
                <strong class="ore-subtotal" id="subtotal-${ore}" style="color: #fbbf24; font-size: 13.5px; font-weight: 800;">€${(val * count).toLocaleString()}</strong>
              </div>
            </div>

            <!-- Freie Mengenwahl: Einheitliche Höhe 32px, zentriertes Plus/Minus, 3D Look -->
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; background: rgba(0,0,0,0.3); padding: 8px 12px; border-radius: 10px; flex-wrap: nowrap;">
              <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                <span style="font-size: 11.5px; color: #94a3b8; font-weight: 700; margin-right: 2px;">Menge:</span>
                
                <button class="btn-qty-step btn-3d-secondary" data-ore="${ore}" data-step="-1" style="
                  width: 32px; height: 32px; padding: 0; box-sizing: border-box;
                  display: inline-flex; align-items: center; justify-content: center;
                  font-size: 17px; font-weight: 800; border-radius: 8px; line-height: 1;
                ">-</button>
                
                <input type="number" class="input-ore-qty" id="qty-input-${ore}" data-ore="${ore}" data-unit-val="${val}" data-max="${count}" min="1" max="${count}" value="${count}" style="
                  width: 50px; height: 32px; padding: 0 4px; box-sizing: border-box;
                  background: #121417; border: 1px solid rgba(255,255,255,0.1); border-radius: 8px;
                  color: #f8fafc; text-align: center; font-weight: 800; font-size: 13px;
                  display: inline-flex; align-items: center; justify-content: center;
                  outline: none; line-height: 30px;
                ">
                
                <button class="btn-qty-step btn-3d-secondary" data-ore="${ore}" data-step="1" style="
                  width: 32px; height: 32px; padding: 0; box-sizing: border-box;
                  display: inline-flex; align-items: center; justify-content: center;
                  font-size: 17px; font-weight: 800; border-radius: 8px; line-height: 1;
                ">+</button>
                
                <button class="btn-qty-quick btn-3d-secondary" data-ore="${ore}" data-set="1" style="
                  height: 32px; padding: 0 10px; box-sizing: border-box;
                  font-size: 11.5px; font-weight: 700; border-radius: 8px;
                  display: inline-flex; align-items: center; justify-content: center; line-height: 1;
                ">1x</button>
                <button class="btn-qty-quick btn-action" data-ore="${ore}" data-set="${count}" style="
                  height: 32px; padding: 0 10px; box-sizing: border-box;
                  font-size: 11.5px; font-weight: 700; border-radius: 8px;
                  display: inline-flex; align-items: center; justify-content: center; line-height: 1;
                ">Alle (${count})</button>
              </div>

              <button class="btn-sell-custom btn-buy" data-ore="${ore}" style="
                width: 105px; min-width: 105px; flex-shrink: 0;
                height: 32px; padding: 0 8px; box-sizing: border-box;
                font-size: 11.5px; font-weight: 800; white-space: nowrap;
                display: inline-flex; align-items: center; justify-content: center; gap: 5px;
              ">
                ${icon('coins', '', 14)}
                <span id="btn-sell-text-${ore}">Verkaufen</span>
              </button>
            </div>
          </div>
        `;
      }
      oreListHtml += '</div>';
    }

    // Fabrik-Produkte & Barren (aus Bohrer-Inventar und Depot-Lager summiert)
    const fp = this.player.factoryProducts || {};
    const dp = this.depot?.products || {};
    const allProductKeys = Array.from(new Set([
      ...Object.keys(FACTORY_PRODUCTS),
      ...Object.keys(fp),
      ...Object.keys(dp)
    ])).filter(k => ((fp[k] || 0) + (dp[k] || 0)) > 0);

    const hasAnyFp = allProductKeys.length > 0;
    let totalFpValue = 0;
    let totalFpCount = 0;

    let fpListHtml = '';
    if (!hasAnyFp) {
      fpListHtml = '<p style="color: #64748b; font-style: italic; margin: 18px 0; text-align: center; font-size: 12px;">Keine Fabrik-Waren oder Barren auf Lager. Fertige Erzeugnisse in der FABRIK, um hier Spitzenpreise zu erzielen!</p>';
    } else {
      fpListHtml = '<div style="display: flex; flex-direction: column; gap: 10px; margin: 12px 0;">';
      for (const prodId of allProductKeys) {
        const pCount = fp[prodId] || 0;
        const dCount = dp[prodId] || 0;
        const count = pCount + dCount;
        if (count <= 0) continue;

        totalFpCount += count;
        const isBar = prodId.startsWith('bar_');
        let prodName = '';
        let val = 0;
        let iconHtml = '';

        if (isBar) {
          const rawKey = prodId.replace('bar_', '');
          prodName = getRefinedOreName(rawKey);
          val = getRefinedOreNetValue(rawKey);
          iconHtml = itemDisplayIcon(prodId, 16);
        } else if (FACTORY_PRODUCTS[prodId]) {
          prodName = FACTORY_PRODUCTS[prodId].name;
          val = FACTORY_PRODUCTS[prodId].value;
          iconHtml = itemDisplayIcon(prodId, 16);
        } else {
          prodName = prodId;
          val = 0;
          iconHtml = itemDisplayIcon(prodId, 16);
        }

        const subtotal = count * val;
        totalFpValue += subtotal;

        fpListHtml += `
          <div class="market-fp-card" data-prod="${prodId}" style="background: #121417; border: 1px solid rgba(255, 255, 255, 0.1); box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35); padding: 10px 14px; border-radius: 10px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; background: rgba(250, 149, 73,0.15); border-radius: 6px; color: #FA9549; flex-shrink: 0;">
                  ${iconHtml}
                </span>
                <span style="font-weight: 700; color: #f8fafc; font-size: 13.5px; width: 140px; min-width: 140px; flex-shrink: 0;">${prodName}</span>
                <span style="background: rgba(16, 185, 129, 0.15); padding: 2px 8px; border-radius: 6px; font-size: 11px; color: #10b981; font-weight: 700; width: 44px; min-width: 44px; text-align: center; justify-content: center; display: inline-flex; flex-shrink: 0;">${count}x</span>
                <span style="font-size: 11px; color: #94a3b8; width: 75px; min-width: 75px; font-variant-numeric: tabular-nums; flex-shrink: 0;">(€${val}/Stk)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 4px;">
                <strong class="fp-subtotal" id="subtotal-fp-${prodId}" style="color: #fbbf24; font-size: 13.5px; font-weight: 800;">€${subtotal.toLocaleString()}</strong>
              </div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; background: rgba(0,0,0,0.3); padding: 8px 12px; border-radius: 10px; flex-wrap: nowrap;">
              <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                <span style="font-size: 11.5px; color: #94a3b8; font-weight: 700;">Menge:</span>
                <button class="btn-fp-qty-step btn-3d-secondary" data-prod="${prodId}" data-step="-1" style="width: 32px; height: 32px; padding: 0; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 800; border-radius: 8px;">-</button>
                <input type="number" class="input-fp-qty" id="qty-input-fp-${prodId}" data-prod="${prodId}" data-unit-val="${val}" data-max="${count}" min="1" max="${count}" value="${count}" style="width: 50px; height: 32px; padding: 0 4px; box-sizing: border-box; background: #121417; border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; color: #f8fafc; text-align: center; font-weight: 800; font-size: 13px; outline: none;">
                <button class="btn-fp-qty-step btn-3d-secondary" data-prod="${prodId}" data-step="1" style="width: 32px; height: 32px; padding: 0; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 800; border-radius: 8px;">+</button>
                <button class="btn-fp-qty-quick btn-3d-secondary" data-prod="${prodId}" data-set="1" style="height: 32px; padding: 0 10px; font-size: 11.5px; font-weight: 700; border-radius: 8px;">1x</button>
                <button class="btn-fp-qty-quick btn-action" data-prod="${prodId}" data-set="${count}" style="height: 32px; padding: 0 10px; font-size: 11.5px; font-weight: 700; border-radius: 8px;">Alle (${count})</button>
              </div>
              <button class="btn-sell-fp-custom btn-buy" data-prod="${prodId}" style="width: 105px; min-width: 105px; flex-shrink: 0; height: 32px; padding: 0 8px; font-size: 11.5px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap;">
                ${icon('coins', '', 14)}
                <span id="btn-sell-fp-text-${prodId}">Verkaufen</span>
              </button>
            </div>
          </div>
        `;
      }
      fpListHtml += '</div>';
    }

    const marketTabs = [
      { id: 'ores', label: 'Erze', icon: 'gem', count: totalOreCount, val: totalOreValue },
      { id: 'products', label: 'Waren', icon: 'factory', count: totalFpCount, val: totalFpValue }
    ];

    // Wenn kein expliziter Tab angefordert wurde und 0 Erze aber Waren vorhanden sind, direkt auf „Waren“ springen!
    if (!initialTab && totalOreCount === 0 && totalFpCount > 0) {
      this.activeMarketTab = 'products';
    }

    const tabNavHtml = `
      <div class="register-tab-bar">
        ${marketTabs.map(t => {
          const isActive = this.activeMarketTab === t.id;
          return `
            <button type="button" class="register-tab market-tab-btn ${isActive ? 'active' : ''}" data-tab="${t.id}">
              ${icon(t.icon, '', 14)}
              <span>${t.label}</span>
              <span class="tab-badge">${t.count}x · €${t.val.toLocaleString()}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    let activeTabContentHtml = '';
    if (this.activeMarketTab === 'ores') {
      activeTabContentHtml = `
        <div class="register-tab-panel">
          <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 4px;">
            <strong style="color: #FA9549; font-size: 13px; display: inline-flex; align-items: center; gap: 6px;">
              ${icon('gem', '', 15)} ERZE (${totalOreCount} Erze verfügbar)
            </strong>
            <strong style="color: #fbbf24; font-size: 14px; font-weight: 800;">Gesamtwert: €${totalOreValue.toLocaleString()}</strong>
          </div>
          ${oreListHtml}
        </div>
      `;
    } else {
      activeTabContentHtml = `
        <div class="register-tab-panel">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <strong style="color: #FA9549; font-size: 13px; display: inline-flex; align-items: center; gap: 6px;">
              ${icon('factory', '', 15)} WAREN (${totalFpCount} Waren verfügbar)
            </strong>
            <span style="color: #fbbf24; font-size: 14px; font-weight: 800;">Warenwert: €${totalFpValue.toLocaleString()}</span>
          </div>
          ${fpListHtml}
        </div>
      `;
    }

    const content = `
      <div class="register-tab-container" style="display: flex; flex-direction: column; max-width: 760px; margin: 0 auto; width: 100%; box-sizing: border-box; padding-bottom: 54px; gap: 0 !important; row-gap: 0 !important;">
        ${tabNavHtml}
        ${activeTabContentHtml}
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('coins', '', 18)}
        <span>ERZBÖRSE</span>
      </div>
    `, content);

    // Floating Action Button je nach aktivem Register-Tab
    if (this.activeMarketTab === 'ores') {
      this.setFloatingAction(`
        <button id="btn-market-sell-ores-flyover" class="btn-buy btn-flyover" style="gap: 6px;" ${totalOreCount > 0 ? '' : 'disabled'}>
          ${icon('coins', '', 14)}
          <span>Alle Erze verkaufen (${totalOreCount}${totalOreCount > 0 ? ` · €${totalOreValue.toLocaleString()}` : ''})</span>
        </button>
      `, (container) => {
        const btn = container.querySelector('#btn-market-sell-ores-flyover');
        if (btn) {
          btn.onclick = (e) => {
            e.stopPropagation();
            const res = this.sellAllMarketOres();
            if (res.totalEarned > 0) {
              soundFx.playPurchase();
              this.openMarketModal('ores');
              this.scene.events.emit('notify', `${res.totalCount} Erze vollständig verkauft für +€${res.totalEarned.toLocaleString()}!`);
            }
          };
        }
      });
    } else {
      this.setFloatingAction(`
        <button id="btn-market-sell-fp-flyover" class="btn-buy btn-flyover" style="gap: 6px;" ${totalFpCount > 0 ? '' : 'disabled'}>
          ${icon('coins', '', 14)}
          <span>Alle Erzeugnisse verkaufen (${totalFpCount}${totalFpCount > 0 ? ` · €${totalFpValue.toLocaleString()}` : ''})</span>
        </button>
      `, (container) => {
        const btn = container.querySelector('#btn-market-sell-fp-flyover');
        if (btn) {
          btn.onclick = (e) => {
            e.stopPropagation();
            const res = this.sellAllMarketProducts();
            if (res.totalEarned > 0) {
              soundFx.playPurchase();
              this.openMarketModal('products');
              this.scene.events.emit('notify', `${res.totalCount} Fabrikerzeugnisse vollständig verkauft für +€${res.totalEarned.toLocaleString()}!`);
            }
          };
        }
      });
    }

    // Register-Tab Umschaltung
    (this.modalBodyEl || document).querySelectorAll('.market-tab-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tab = btn.getAttribute('data-tab');
        if (tab) {
          soundFx.playClick?.();
          this.openMarketModal(tab);
        }
      };
    });

    // Mengen-Aktualisierungshelfer (Erze)
    const updateOreQty = (ore, newQty) => {
      const input = document.getElementById(`qty-input-${ore}`);
      const subtotalEl = document.getElementById(`subtotal-${ore}`);
      const btnSellText = document.getElementById(`btn-sell-text-${ore}`);
      if (!input || !subtotalEl) return;
      const max = parseInt(input.getAttribute('data-max'), 10) || 1;
      const val = parseInt(input.getAttribute('data-unit-val'), 10) || 0;
      const clamped = Math.max(1, Math.min(max, parseInt(newQty, 10) || 1));
      input.value = clamped;
      subtotalEl.innerText = `€${(clamped * val).toLocaleString()}`;
      if (btnSellText) btnSellText.innerText = 'Verkaufen';
    };

    // Stepper Plus/Minus
    document.querySelectorAll('.btn-qty-step').forEach((btn) => {
      btn.onclick = () => {
        const ore = btn.getAttribute('data-ore');
        const step = parseInt(btn.getAttribute('data-step'), 10) || 0;
        const input = document.getElementById(`qty-input-${ore}`);
        if (!input) return;
        const cur = parseInt(input.value, 10) || 1;
        updateOreQty(ore, cur + step);
      };
    });

    // Quick Buttons (1x, Alle)
    document.querySelectorAll('.btn-qty-quick').forEach((btn) => {
      btn.onclick = () => {
        const ore = btn.getAttribute('data-ore');
        const setVal = parseInt(btn.getAttribute('data-set'), 10) || 1;
        updateOreQty(ore, setVal);
      };
    });

    // Direkte Tastatureingabe im Number-Input
    document.querySelectorAll('.input-ore-qty').forEach((input) => {
      input.oninput = () => {
        const ore = input.getAttribute('data-ore');
        updateOreQty(ore, input.value);
      };
    });

    // Individueller Verkauf mit gewählter Stückzahl (aus Fracht und Depot)
    document.querySelectorAll('.btn-sell-custom').forEach((btn) => {
      btn.onclick = () => {
        const ore = btn.getAttribute('data-ore');
        const input = document.getElementById(`qty-input-${ore}`);
        const qty = input ? parseInt(input.value, 10) || 1 : 1;
        const earned = this.sellMarketOreFromPlayerOrDepot(ore, qty);
        if (earned > 0) {
          soundFx.playPurchase();
          this.openMarketModal(this.activeMarketTab);
          this.scene.events.emit('notify', `${qty}x ${ORE_DATA[ore]?.name || ore} verkauft für +€${earned.toLocaleString()}!`);
        }
      };
    });


    // Fabrik-Produkte Mengenhelfer
    const updateFpQty = (prodId, newQty) => {
      const input = document.getElementById(`qty-input-fp-${prodId}`);
      const subtotalEl = document.getElementById(`subtotal-fp-${prodId}`);
      const btnSellText = document.getElementById(`btn-sell-fp-text-${prodId}`);
      if (!input || !subtotalEl) return;
      const max = parseInt(input.getAttribute('data-max'), 10) || 1;
      const val = parseInt(input.getAttribute('data-unit-val'), 10) || 0;
      const clamped = Math.max(1, Math.min(max, parseInt(newQty, 10) || 1));
      input.value = clamped;
      subtotalEl.innerText = `€${(clamped * val).toLocaleString()}`;
      if (btnSellText) btnSellText.innerText = 'Verkaufen';
    };

    // Fabrik Stepper
    document.querySelectorAll('.btn-fp-qty-step').forEach(btn => {
      btn.onclick = () => {
        const prod = btn.getAttribute('data-prod');
        const step = parseInt(btn.getAttribute('data-step'), 10) || 0;
        const input = document.getElementById(`qty-input-fp-${prod}`);
        if (!input) return;
        const cur = parseInt(input.value, 10) || 1;
        updateFpQty(prod, cur + step);
      };
    });

    // Fabrik Quick Buttons
    document.querySelectorAll('.btn-fp-qty-quick').forEach(btn => {
      btn.onclick = () => {
        const prod = btn.getAttribute('data-prod');
        const setVal = parseInt(btn.getAttribute('data-set'), 10) || 1;
        updateFpQty(prod, setVal);
      };
    });

    document.querySelectorAll('.input-fp-qty').forEach(input => {
      input.oninput = () => {
        const prod = input.getAttribute('data-prod');
        updateFpQty(prod, input.value);
      };
    });

    // Einzelverkauf Fabrik-Produkt / Barren (aus Inventar & Depot)
    document.querySelectorAll('.btn-sell-fp-custom').forEach(btn => {
      btn.onclick = () => {
        const prodId = btn.getAttribute('data-prod');
        const input = document.getElementById(`qty-input-fp-${prodId}`);
        const qty = input ? parseInt(input.value, 10) || 1 : 1;
        const earned = this.sellMarketProductFromPlayerOrDepot(prodId, qty);
        if (earned > 0) {
          soundFx.playPurchase();
          this.openMarketModal(this.activeMarketTab);
          const displayName = prodId.startsWith('bar_')
            ? getRefinedOreName(prodId.replace('bar_', ''))
            : (FACTORY_PRODUCTS[prodId]?.name || prodId);
          this.scene.events.emit('notify', `${qty}x ${displayName} verkauft für +€${earned.toLocaleString()}!`);
        }
      };
    });

    // Wasserproben Mengen-Helfer
    const updateWaterQty = (newQty) => {
      const input = document.getElementById('qty-input-water');
      const subtotalEl = document.getElementById('subtotal-water-samples');
      if (!input || !subtotalEl) return;
      const max = parseInt(input.getAttribute('data-max'), 10) || 0;
      const val = parseInt(input.getAttribute('data-unit-val'), 10) || 25000;
      if (max <= 0) {
        input.value = 0;
        subtotalEl.innerText = '€0';
        return;
      }
      const clamped = Math.max(1, Math.min(max, parseInt(newQty, 10) || 1));
      input.value = clamped;
      subtotalEl.innerText = `€${(clamped * val).toLocaleString()}`;
    };

    document.querySelectorAll('.btn-water-qty-step').forEach(btn => {
      btn.onclick = () => {
        const step = parseInt(btn.getAttribute('data-step'), 10) || 0;
        const input = document.getElementById('qty-input-water');
        if (!input) return;
        const cur = parseInt(input.value, 10) || 0;
        updateWaterQty(cur + step);
      };
    });

    document.querySelectorAll('.btn-water-qty-quick').forEach(btn => {
      btn.onclick = () => {
        const setVal = parseInt(btn.getAttribute('data-set'), 10) || 0;
        updateWaterQty(setVal);
      };
    });

    const waterInput = document.getElementById('qty-input-water');
    if (waterInput) {
      waterInput.oninput = () => {
        updateWaterQty(waterInput.value);
      };
    }

    const btnSellWater = document.getElementById('btn-sell-water-samples');
    if (btnSellWater) {
      btnSellWater.onclick = () => {
        const input = document.getElementById('qty-input-water');
        const qty = input ? parseInt(input.value, 10) || 1 : 1;
        const earned = this.sellMarsWaterSamples(qty);
        if (earned > 0) {
          soundFx.playPurchase();
          this.openMarketModal(this.activeMarketTab);
          this.scene.events.emit('notify', `🔬 ${qty}x Extraterrestrische Wasserprobe an die Forschung verkauft für +€${earned.toLocaleString()}!`);
        }
      };
    }

  }

  sellMarsWaterSamples(count = 1) {
    const available = this.player?.waterSamples || 0;
    const toSell = Math.max(0, Math.min(available, count));
    if (toSell <= 0) return 0;

    const unitPrice = 25000;
    const totalEarned = toSell * unitPrice;

    this.player.waterSamples = (this.player.waterSamples || 0) - toSell;
    this.player.cash = (this.player.cash || 0) + totalEarned;
    this.player.stats = this.player.stats || {};
    this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + totalEarned;
    this.player.stats.waterSamplesSold = (this.player.stats.waterSamplesSold || 0) + toSell;

    if (this.scene.hud) this.scene.hud.update();
    return totalEarned;
  }

  sellMarketOreFromPlayerOrDepot(oreKey, count = 1) {
    if (!this.player.cargo) this.player.cargo = [];
    if (!this.depot) this.depot = {};
    if (!this.depot.ores) this.depot.ores = {};

    const inCargo = this.player.cargo.filter(k => k === oreKey).length;
    const inDepot = this.depot.ores[oreKey] || 0;
    const totalAvail = inCargo + inDepot;
    const toSell = Math.max(0, Math.min(totalAvail, count));
    if (toSell <= 0) return 0;

    let remainingToSell = toSell;

    // 1. Erst aus Frachtraum verkaufen
    while (remainingToSell > 0) {
      const idx = this.player.cargo.indexOf(oreKey);
      if (idx !== -1) {
        this.player.cargo.splice(idx, 1);
        remainingToSell--;
      } else {
        break;
      }
    }

    // 2. Rest aus Depot verkaufen
    if (remainingToSell > 0 && this.depot.ores[oreKey] > 0) {
      const fromDepot = Math.min(remainingToSell, this.depot.ores[oreKey]);
      this.depot.ores[oreKey] -= fromDepot;
      remainingToSell -= fromDepot;
    }

    const val = ORE_DATA[oreKey]?.value || 0;
    const earned = Math.round(toSell * val);
    this.player.cash += earned;
    this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + earned;
    if (this.scene.hud) this.scene.hud.update();
    return earned;
  }

  sellAllMarketOres() {
    let totalEarned = 0;
    let totalCount = 0;

    // Aus Frachtraum
    const cargo = this.player.cargo || [];
    for (const ore of cargo) {
      if (ORE_DATA[ore]) {
        totalEarned += ORE_DATA[ore].value;
        totalCount++;
      }
    }
    this.player.cargo = [];

    // Aus Depot
    if (this.depot?.ores) {
      for (const [ore, count] of Object.entries(this.depot.ores)) {
        if (count > 0 && ORE_DATA[ore]) {
          totalEarned += ORE_DATA[ore].value * count;
          totalCount += count;
        }
      }
      this.depot.ores = {};
    }

    if (totalEarned > 0) {
      this.player.cash += totalEarned;
      this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + totalEarned;
      if (this.scene.hud) this.scene.hud.update();
    }
    return { totalEarned, totalCount };
  }

  sellAllMarketProducts() {
    let totalFpEarned = 0;
    let totalFpCount = 0;
    const allKeys = Array.from(new Set([
      ...Object.keys(FACTORY_PRODUCTS),
      ...Object.keys(this.player.factoryProducts || {}),
      ...Object.keys(this.depot?.products || {})
    ]));
    for (const prodId of allKeys) {
      const avail = (this.player.factoryProducts?.[prodId] || 0) + (this.depot?.products?.[prodId] || 0);
      if (avail > 0) {
        const earned = this.sellMarketProductFromPlayerOrDepot(prodId, avail);
        if (earned > 0) {
          totalFpCount += avail;
          totalFpEarned += earned;
        }
      }
    }
    return {
      totalEarned: totalFpEarned,
      totalCount: totalFpCount
    };
  }

  sellAllMarketItems() {
    const oresRes = this.sellAllMarketOres();
    let totalFpEarned = 0;
    let totalFpCount = 0;
    const allKeys = Array.from(new Set([
      ...Object.keys(FACTORY_PRODUCTS),
      ...Object.keys(this.player.factoryProducts || {}),
      ...Object.keys(this.depot?.products || {})
    ]));
    for (const prodId of allKeys) {
      const avail = (this.player.factoryProducts?.[prodId] || 0) + (this.depot?.products?.[prodId] || 0);
      if (avail > 0) {
        const earned = this.sellMarketProductFromPlayerOrDepot(prodId, avail);
        if (earned > 0) {
          totalFpCount += avail;
          totalFpEarned += earned;
        }
      }
    }
    return {
      totalEarned: (oresRes?.totalEarned || 0) + totalFpEarned,
      totalCount: (oresRes?.totalCount || 0) + totalFpCount
    };
  }

  sellMarketProductFromPlayerOrDepot(prodId, count = 1) {
    if (!this.player.factoryProducts) this.player.factoryProducts = {};
    if (!this.depot) this.depot = {};
    if (!this.depot.products) this.depot.products = {};

    const inPlayer = this.player.factoryProducts[prodId] || 0;
    const inDepot = this.depot.products[prodId] || 0;
    const totalAvail = inPlayer + inDepot;
    const toSell = Math.max(0, Math.min(totalAvail, count));
    if (toSell <= 0) return 0;

    const fromPlayer = Math.min(inPlayer, toSell);
    const fromDepot = toSell - fromPlayer;

    if (fromPlayer > 0) {
      this.player.factoryProducts[prodId] = inPlayer - fromPlayer;
    }
    if (fromDepot > 0) {
      this.depot.products[prodId] = inDepot - fromDepot;
    }

    let val = 0;
    if (FACTORY_PRODUCTS[prodId]) {
      val = FACTORY_PRODUCTS[prodId].value;
    } else if (prodId.startsWith('bar_')) {
      const rawKey = prodId.replace('bar_', '');
      val = getRefinedOreNetValue(rawKey);
    } else {
      val = ORE_DATA[prodId]?.value || 0;
    }

    const earned = Math.round(toSell * val);
    this.player.cash += earned;
    this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + earned;
    if (this.scene.hud) this.scene.hud.update();
    return earned;
  }

  // =========================================================
  // 1B. ROHSTOFF- & WAREN-DEPOT (ZWISCHENLAGER AN DER OBERFLÄCHE)
  // =========================================================
  getActiveDepot() {
    if (this.currentPlanet !== 'mars') return this.depot;
    if (!this.marsDepotProducts) this.marsDepotProducts = {};
    return {
      ores: this.marsDepotOres,
      products: this.marsDepotProducts,
      waterSamples: this.marsDepotWaterSamples || 0,
      tier: this.marsDepotTier || 1,
      capacity: MARS_DEPOT_TIERS.find(t => t.tier === (this.marsDepotTier || 1))?.capacity || 20,
      isMars: true
    };
  }

  getDepotTotalCount() {
    const depot = this.getActiveDepot();
    let count = Object.values(depot?.ores || {}).reduce((sum, c) => sum + (c || 0), 0);
    count += Object.values(depot?.products || {}).reduce((sum, c) => sum + (c || 0), 0);
    return count + (depot?.waterSamples || 0);
  }

  getDepotTotalValue() {
    let val = 0;
    if (this.depot && this.depot.ores) {
      for (const [k, c] of Object.entries(this.depot.ores)) {
        if (c > 0 && ORE_DATA[k]) val += ORE_DATA[k].value * c;
      }
    }
    if (this.depot && this.depot.products) {
      for (const [k, c] of Object.entries(this.depot.products)) {
        if (c > 0) {
          if (FACTORY_PRODUCTS[k]) {
            val += FACTORY_PRODUCTS[k].value * c;
          } else if (k.startsWith('bar_')) {
            const rawKey = k.replace('bar_', '');
            val += getRefinedOreNetValue(rawKey) * c;
          }
        }
      }
    }
    return val;
  }

  getDepotCapacity() {
    if (this.currentPlanet === 'mars') {
      const tier = Math.max(1, Math.min(MARS_DEPOT_TIERS.length, this.marsDepotTier || 1));
      return (MARS_DEPOT_TIERS.find(t => t.tier === tier)?.capacity || MARS_DEPOT_TIERS[0].capacity) + (this.marsDepotCapacityBonus || 0);
    }
    const tier = Math.max(1, Math.min(DEPOT_TIERS.length, this.depot?.tier || 1));
    const tierInfo = DEPOT_TIERS.find(t => t.tier === tier) || DEPOT_TIERS[0];
    return Math.max(tierInfo.capacity, this.depot?.capacity || tierInfo.capacity);
  }

  getDepotSaveData() {
    return {
      ores: { ...(this.depot?.ores || {}) },
      products: { ...(this.depot?.products || {}) },
      capacity: this.getDepotCapacity(),
      tier: this.depot?.tier || 1
    };
  }

  loadDepotSaveData(data) {
    if (!data) return;
    if (!this.depot) this.depot = {};
    this.depot.ores = { ...(data.ores || {}) };
    this.depot.products = { ...(data.products || {}) };
    this.depot.tier = Math.max(1, Math.min(DEPOT_TIERS.length, Number(data.tier) || 1));

    const tierInfo = DEPOT_TIERS.find(t => t.tier === this.depot.tier) || DEPOT_TIERS[0];
    if (!data.capacity || (this.depot.tier === 1 && data.capacity === 150)) {
      this.depot.capacity = tierInfo.capacity;
    } else {
      this.depot.capacity = Math.max(tierInfo.capacity, Number(data.capacity) || tierInfo.capacity);
    }
    this.depot.currentTab = 'storage';
  }

  updateHangarBuildingLabel() {
    const dockBuilding = this.buildings?.find(b => b.id === 'dock');
    if (dockBuilding && dockBuilding.textLabel) {
      dockBuilding.textLabel.setText('HANGAR');
    }
  }

  getHangarSaveData() {
    return {
      tier: this.hangarTier || 1,
      marsTier: this.marsHangarTier || 1
    };
  }

  loadHangarSaveData(data) {
    if (!data) return;
    this.hangarTier = Math.max(1, Math.min(HANGAR_TIERS.length, Number(data.tier) || 1));
    this.marsHangarTier = Math.max(1, Math.min(3, Number(data.marsTier) || 1));
    this.updateHangarBuildingLabel();
    this.updateBuildingVisuals();
  }

  getDrillerUpgradeTracks() {
    const isMars = (this.currentPlanet === 'mars');
    const earthMax = 10;

    return [
      {
        id: 'tank',
        iconName: 'fuel',
        title: 'TREIBSTOFF-TANK',
        curTier: this.player.tankTier || 1,
        resTier: isMars ? (this.player.researchedTankTier || this.player.tankTier || 1) : Math.min(earthMax, this.player.researchedTankTier || this.player.tankTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? TANK_TIERS.length : earthMax,
        tiers: isMars ? TANK_TIERS : TANK_TIERS.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player.upgradeTank) {
            this.player.upgradeTank(nextTier.tier);
          } else {
            this.player.tankTier = nextTier.tier;
            this.player.maxFuel = nextTier.maxFuel;
          }
        }
      },
      {
        id: 'hull',
        iconName: 'shield-cog',
        title: 'PANZERUNG',
        curTier: this.player.hullTier || 1,
        resTier: isMars ? (this.player.researchedHullTier || this.player.hullTier || 1) : Math.min(earthMax, this.player.researchedHullTier || this.player.hullTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? HULL_TIERS.length : earthMax,
        tiers: isMars ? HULL_TIERS : HULL_TIERS.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player.upgradeHull) {
            this.player.upgradeHull(nextTier.tier);
          } else {
            this.player.hullTier = nextTier.tier;
            this.player.maxHull = nextTier.maxHull;
            this.player.hull = this.player.maxHull;
          }
        }
      },
      {
        id: 'drill',
        iconName: 'pickaxe',
        title: 'BOHRKOPF',
        curTier: this.player.drillTier || 1,
        resTier: isMars ? (this.player.researchedDrillTier || this.player.drillTier || 1) : Math.min(earthMax, this.player.researchedDrillTier || this.player.drillTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? DRILL_DATA.length : earthMax,
        tiers: isMars ? DRILL_DATA : DRILL_DATA.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player?.upgradeDrill) {
            this.player.upgradeDrill(nextTier.tier);
          } else {
            this.player.drillTier = nextTier.tier;
            this.player.drillPower = DRILL_DPS[nextTier.tier - 1];
          }
        }
      },
      {
        id: 'engine',
        iconName: 'zap',
        title: 'ANTRIEB',
        curTier: this.player.engineTier || 1,
        resTier: isMars ? (this.player.researchedEngineTier || this.player.engineTier || 1) : Math.min(earthMax, this.player.researchedEngineTier || this.player.engineTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? ENGINE_TIERS.length : earthMax,
        tiers: isMars ? ENGINE_TIERS : ENGINE_TIERS.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player.upgradeEngine) {
            this.player.upgradeEngine(nextTier.tier);
          } else {
            this.player.engineTier = nextTier.tier;
          }
        }
      },
      {
        id: 'cargo',
        iconName: 'container',
        title: 'FRACHTRAUM',
        curTier: this.player.cargoTier || 1,
        resTier: isMars ? (this.player.researchedCargoTier || this.player.cargoTier || 1) : Math.min(earthMax, this.player.researchedCargoTier || this.player.cargoTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? CARGO_TIERS.length : earthMax,
        tiers: isMars ? CARGO_TIERS : CARGO_TIERS.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player.upgradeCargo) {
            this.player.upgradeCargo(nextTier.tier);
          } else {
            this.player.cargoTier = nextTier.tier;
            this.player.maxCargo = nextTier.maxCargo;
          }
        }
      },
      {
        id: 'sensor',
        iconName: 'radio',
        title: 'RADAR',
        curTier: this.player.sensorTier || 1,
        resTier: isMars ? (this.player.researchedSensorTier || this.player.sensorTier || 1) : Math.min(earthMax, this.player.researchedSensorTier || this.player.sensorTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? SENSOR_TIERS.length : earthMax,
        tiers: isMars ? SENSOR_TIERS : SENSOR_TIERS.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player.upgradeSensor) {
            this.player.upgradeSensor(nextTier.tier);
          } else {
            this.player.sensorTier = nextTier.tier;
          }
        }
      }
    ];
  }

  getAvailableCompCount(compKey) {
    if (!compKey) return 0;
    const inComps = (this.player?.components && this.player.components[compKey]) || 0;
    const inCargo = Array.isArray(this.player?.cargo) ? this.player.cargo.filter(k => k === compKey).length : 0;
    const inDepot = (this.depot?.products && this.depot.products[compKey]) || 0;
    return inComps + inCargo + inDepot;
  }

  consumeComponent(compKey, count) {
    if (!compKey || count <= 0) return;
    let needed = count;
    // 1. Aus player.components entnehmen
    if (this.player?.components && this.player.components[compKey]) {
      const take = Math.min(needed, this.player.components[compKey]);
      this.player.components[compKey] -= take;
      needed -= take;
    }
    // 2. Aus depot.products entnehmen
    if (needed > 0 && this.depot?.products && this.depot.products[compKey]) {
      const take = Math.min(needed, this.depot.products[compKey]);
      this.depot.products[compKey] -= take;
      needed -= take;
    }
    // 3. Aus player.cargo entnehmen
    if (needed > 0 && Array.isArray(this.player?.cargo)) {
      const remainingCargo = [];
      for (const item of this.player.cargo) {
        if (item === compKey && needed > 0) {
          needed--;
        } else {
          remainingCargo.push(item);
        }
      }
      this.player.cargo = remainingCargo;
    }
  }

  renderVehiclePaintCard() {
    const cust = this.player?.customization || { paint: 'default', unlockedPaints: ['default', 'vein_orange'] };
    const unlockedPaints = Array.isArray(cust.unlockedPaints) ? cust.unlockedPaints : ['default', 'vein_orange'];
    return `
      <div class="tech-category-card">
        <div class="cat-header-row">
          <div class="cat-title-wrap">${icon('sliders-horizontal', '', 15)} Lackierung · ${(this.player?.getVehicleName ? this.player.getVehicleName() : 'VEIN-01').replace(/</g, '&lt;')}</div>
          <div class="cat-status-pill">${(VEHICLE_PAINTS.find(p => p.id === cust.paint) || VEHICLE_PAINTS[0]).name}</div>
        </div>
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          ${VEHICLE_PAINTS.map(pt => {
            const owned = pt.cost === 0 || unlockedPaints.includes(pt.id);
            const active = cust.paint === pt.id;
            return `
              <button type="button" class="btn-hangar-paint" data-paint="${pt.id}" style="display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 9px; border-radius: 5px; border: 1px solid ${active ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; background: ${active ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${active ? '#ffffff' : '#cbd5e1'}; font-size: 11px; font-weight: 700; cursor: pointer;">
                <span style="width: 10px; height: 10px; border-radius: 50%; background: ${pt.hex}; border: 1px solid rgba(0,0,0,0.45); display: inline-block;"></span>
                <span>${pt.name}${owned ? '' : ` · €${pt.cost.toLocaleString('de-DE')}`}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  bindVehiclePaintHandlers(container, onReopen) {
    if (!container) return;
    container.querySelectorAll('.btn-hangar-paint').forEach(btn => {
      btn.onclick = () => {
        const paint = VEHICLE_PAINTS.find(p => p.id === btn.dataset.paint);
        if (!paint || !this.player) return;
        this.player.customization = this.player.customization || { unlockedPaints: ['default', 'vein_orange'] };
        if (!Array.isArray(this.player.customization.unlockedPaints)) {
          this.player.customization.unlockedPaints = ['default', 'vein_orange'];
        }
        const owned = paint.cost === 0 || this.player.customization.unlockedPaints.includes(paint.id);
        if (!owned) {
          if ((this.player.cash || 0) < paint.cost) {
            soundFx.playError?.();
            this.scene?.hud?.showToast?.(`Nicht genug Guthaben für ${paint.name} (€${paint.cost.toLocaleString('de-DE')}).`, 'warning');
            return;
          }
          this.player.cash -= paint.cost;
          this.player.customization.unlockedPaints.push(paint.id);
          soundFx.playPurchase?.();
          this.scene?.hud?.showToast?.(`Lackierung „${paint.name}“ im Hangar lackiert!`, 'success');
        } else {
          soundFx.playClick?.();
        }
        this.player.customization.paint = paint.id;
        this.player.applyCustomization?.();
        this.scene?.hud?.update?.();
        this.scene?.events?.emit('player_updated');

        const scrollTop = this.modalBodyEl ? this.modalBodyEl.scrollTop : 0;
        onReopen?.();
        if (this.modalBodyEl && scrollTop > 0) {
          this.modalBodyEl.scrollTop = scrollTop;
        }
      };
    });
  }

  renderDrillerUpgradeCards(prefix = 'dock') {
    const tracks = this.getDrillerUpgradeTracks();
    let sectionsHtml = '';

    const getRequiredComps = (tierData) => {
      if (!tierData) return [];
      if (Array.isArray(tierData.mountComps)) return tierData.mountComps;
      if (tierData.mountComp) return [tierData.mountComp];
      return [];
    };

    const checkMountComp = (tierData) => {
      const compsNeeded = getRequiredComps(tierData);
      if (compsNeeded.length === 0) return true;
      return compsNeeded.every(mc => this.getAvailableCompCount(mc.key) >= mc.count);
    };

    const getMountCompBadge = (tierData) => {
      const compsNeeded = getRequiredComps(tierData);
      if (compsNeeded.length === 0) return '<span style="color: #94a3b8; font-size: 10.5px; white-space: nowrap;">Keine Teile nötig</span>';
      return compsNeeded.map(mc => {
        const have = this.getAvailableCompCount(mc.key);
        const isMet = have >= mc.count;
        const iconName = COMPONENT_ICONS[mc.key] || 'box';
        const srcHint = !isMet && mc.source ? ` · → ${mc.source === 'Geologe' ? 'Postfach' : mc.source}` : '';
        return `<span style="background: ${isMet ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)'}; border: 1px solid ${isMet ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-weight: 700; font-size: 10.5px; padding: 2px 6px; border-radius: 5px; display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; flex-shrink: 0;">${icon(iconName, '', 11)} ${mc.count}x ${mc.name} <span style="font-size: 9.5px; opacity: 0.9;">(${have}/${mc.count}${srcHint})</span></span>`;
      }).join(' ');
    };

    tracks.forEach((track) => {
      const curData = track.tiers[track.curTier - 1] || track.tiers[0];
      const hasNext = track.curTier < track.maxTier;
      const nextData = hasNext ? (track.tiers[track.curTier] || null) : null;
      const isResearched = hasNext && (track.resTier > track.curTier);
      const hasMountComp = isResearched && checkMountComp(nextData);
      const mountBtnId = `btn-mount-${track.id}-${prefix}`;

      // Segmented Progress Bar: Erde zeigt Stufe 1–10, Mars ausschließlich die fünf Exo-Stufen 11–15.
      const minTier = track.minTier || 1;
      let segmentsHtml = '<div class="segmented-progress-bar">';
      for (let s = minTier; s <= track.maxTier; s++) {
        if (s <= track.curTier) {
          segmentsHtml += `
            <div class="seg-step completed${s === track.curTier ? ' current' : ''}">
              <span><span class="step-label">Stufe </span>${s}</span>
            </div>
          `;
        } else if (s === track.curTier + 1) {
          segmentsHtml += `
            <div class="seg-step active">
              <span><span class="step-label">Stufe </span>${s}</span>
            </div>
          `;
        } else {
          segmentsHtml += `
            <div class="seg-step locked">
              <span><span class="step-label">Stufe </span>${s}</span>
            </div>
          `;
        }
      }
      segmentsHtml += '</div>';

      let actionRowHtml = '';
      if (!hasNext) {
        actionRowHtml = `
          <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(0, 0, 0, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); padding: 7px 12px; border-radius: 8px; gap: 10px; box-sizing: border-box; flex-wrap: nowrap; min-height: 44px; overflow-x: auto; scrollbar-width: none;">
            <div style="flex-shrink: 0; display: flex; align-items: center; gap: 6px; white-space: nowrap;">
              <strong style="color: #10b981; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;">
                ${icon('award', '', 14)} ${this.currentPlanet === 'earth' ? 'Terrestrisches Maximum' : 'Vollständig montiert'}
              </strong>
              ${this.currentPlanet === 'earth' ? `<span style="font-size: 10px; color: #94a3b8;">&bull; Höhere Tiers erfordern Mars-Technologie</span>` : ''}
            </div>
            <div style="width: 105px; min-width: 105px; flex-shrink: 0; margin-left: auto;">
              <span style="font-size: 11px; color: #10b981; font-weight: 700; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.3); padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; width: 100%; box-sizing: border-box; white-space: nowrap;">MAX</span>
            </div>
          </div>
        `;
      } else if (!isResearched) {
        actionRowHtml = `
          <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(0, 0, 0, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); padding: 7px 12px; border-radius: 8px; gap: 10px; box-sizing: border-box; flex-wrap: nowrap; min-height: 44px; overflow-x: auto; scrollbar-width: none;">
            <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0; flex-wrap: nowrap;">
              <strong style="color: #f8fafc; font-size: 12.5px; white-space: nowrap; flex-shrink: 0; width: 185px; min-width: 185px;">${nextData.name}</strong>
              <span style="background: rgba(250, 149, 73, 0.15); border: 1px solid rgba(250, 149, 73, 0.3); color: #FA9549; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 6px; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; width: 68px; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">
                ${nextData.stat}
              </span>
              <span style="color: #f59e0b; font-size: 10.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.25); padding: 2px 6px; border-radius: 6px; white-space: nowrap; flex-shrink: 0;">
                ${icon('microscope', '', 12)} Im Labor erforschen
              </span>
            </div>
            <div style="width: 105px; min-width: 105px; flex-shrink: 0; margin-left: auto;">
              <button id="${mountBtnId}" class="btn-buy" style="opacity: 0.55; background: #2A2F37; color: #94a3b8; cursor: pointer; width: 100%; height: 30px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;" title="Muss zuerst im Tech-Labor erforscht werden">
                ${icon('lock', '', 12)} Gesperrt
              </button>
            </div>
          </div>
        `;
      } else {
        const compBadge = getMountCompBadge(nextData);
        const mountBtnHtml = hasMountComp ? `
          <button id="${mountBtnId}" class="btn-buy" style="width: 100%; height: 30px; padding: 0 8px; font-size: 11px; font-weight: 800; background: #10B981; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;">
            ${icon('wrench', '', 12)} Montieren
          </button>
        ` : `
          <button id="${mountBtnId}" class="btn-buy" style="width: 100%; height: 30px; padding: 0 6px; font-size: 10.5px; font-weight: 700; background: #2A2F37; color: #f87171; border: 1px solid rgba(239,68,68,0.3); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;" title="Benötigt Bauteile aus der Fabrik oder vom Geologen">
            ${icon('wrench', '', 12)} Bauteil fehlt
          </button>
        `;

        actionRowHtml = `
          <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(0, 0, 0, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); padding: 7px 12px; border-radius: 2px; gap: 10px; box-sizing: border-box; flex-wrap: wrap; min-height: 44px; overflow: visible;">
            <div style="display: flex; align-items: center; gap: 8px; flex: 1 1 320px; min-width: 0; flex-wrap: wrap;">
              <strong style="color: #f8fafc; font-size: 12.5px; white-space: normal; overflow-wrap: anywhere; flex: 1 1 185px; min-width: 0;">${nextData.name}</strong>
              <span style="background: rgba(250, 149, 73, 0.15); border: 1px solid rgba(250, 149, 73, 0.3); color: #FA9549; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 2px; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; width: 68px; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">
                ${nextData.stat}
              </span>
              <div style="display: inline-flex; align-items: center; gap: 4px; max-width: 100%; flex-wrap: wrap;">
                ${compBadge}
              </div>
            </div>
            <div style="width: 105px; min-width: 0; max-width: 100%; flex: 0 1 105px; margin-left: auto;">
              ${mountBtnHtml}
            </div>
          </div>
        `;
      }

      sectionsHtml += `
        <div class="tech-category-card" style="margin-bottom: 8px;">
          <div class="cat-header-row" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <div class="cat-title-wrap" style="display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 13px; color: #f8fafc;">
              ${icon(track.iconName, '', 16)}
              <span>${track.title}</span>
            </div>
            <div class="cat-status-pill" style="font-size: 11px; color: #94a3b8; background: rgba(255, 255, 255, 0.06); padding: 3px 8px; border-radius: 6px;">
              Stufe ${track.curTier}/${track.maxTier} • <strong style="color: #10b981;">${curData.stat}</strong>
            </div>
          </div>

          ${segmentsHtml}
          ${actionRowHtml}
        </div>
      `;
    });

    return sectionsHtml;
  }

  bindDrillerMountHandlers(prefix = 'dock', onMountedCallback = null) {
    const tracks = this.getDrillerUpgradeTracks();

    const getRequiredComps = (tierData) => {
      if (!tierData) return [];
      if (Array.isArray(tierData.mountComps)) return tierData.mountComps;
      if (tierData.mountComp) return [tierData.mountComp];
      return [];
    };

    const checkMountComp = (tierData) => {
      const compsNeeded = getRequiredComps(tierData);
      if (compsNeeded.length === 0) return true;
      return compsNeeded.every(mc => this.getAvailableCompCount(mc.key) >= mc.count);
    };

    const consumeMountComp = (tierData) => {
      const compsNeeded = getRequiredComps(tierData);
      compsNeeded.forEach(mc => {
        this.consumeComponent(mc.key, mc.count);
      });
    };

    tracks.forEach((track) => {
      const hasNext = track.curTier < track.maxTier;
      if (!hasNext) return;
      const nextData = track.tiers[track.curTier] || null;
      const isResearched = hasNext && (track.resTier > track.curTier);
      const mountBtnId = `btn-mount-${track.id}-${prefix}`;

      const btn = document.getElementById(mountBtnId);
      if (btn) {
        btn.onclick = (e) => {
          if (e) { e.preventDefault(); e.stopPropagation(); }
          if (!isResearched) {
            this.scene.events.emit('notify', `🔬 Dieser Bauplan muss zuerst im Tech-Labor erforscht werden!`);
            soundFx.playError?.();
            return;
          }
          if (!checkMountComp(nextData)) {
            const compsNeeded = getRequiredComps(nextData);
            const missing = compsNeeded
              .filter(mc => this.getAvailableCompCount(mc.key) < mc.count)
              .map(mc => `${mc.count}x ${mc.name}`)
              .join(', ');
            this.scene.events.emit('notify', `Fehlende Bauteile: ${missing}!`);
            soundFx.playError?.();
            return;
          }
          consumeMountComp(nextData);
          track.onMount(nextData);
          soundFx.playUpgrade();
          this.scene.events.emit('player_upgraded');
          this.scene.events.emit('notify', `⚡ ${nextData.name} montiert (${nextData.stat})!`);
          if (typeof onMountedCallback === 'function') {
            onMountedCallback();
          }
        };
      }
    });
  }

  openDepotModal(tab = null) {
    this.isDepotModalOpen = true;
    if (this.scene) {
      this.scene.isPaused = true;
    }
    if (!this.depot) {
      this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
    }
    if (tab && ['storage', 'upgrades', 'shop'].includes(tab)) {
      this.depot.currentTab = tab;
    }
    this.renderDepotModal();
  }

  renderDepotModal() {
    if (!this.modalEl || !this.modalTitleEl || !this.modalBodyEl) return;

    this.modalTitleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px; color: #FA9549;">
        ${icon('warehouse', '', 18)}
        <span>DEPOT</span>
      </div>
    `;

    const totalStored = this.getDepotTotalCount();
    const capacity = this.getDepotCapacity();
    const occPct = Math.min(100, Math.round((totalStored / capacity) * 100));
    const isFull = totalStored >= capacity;
    const totalVal = this.getDepotTotalValue();
    const freeDepot = Math.max(0, capacity - totalStored);

    // Erzzählung im Laderaum des Bohrers
    const cargoOreCounts = {};
    let playerCargoBarCount = 0;
    (this.player.cargo || []).forEach(item => {
      if (typeof item === 'string' && item.startsWith('bar_')) {
        playerCargoBarCount++;
      } else {
        cargoOreCounts[item] = (cargoOreCounts[item] || 0) + 1;
      }
    });
    const playerCargoOreLength = Object.values(cargoOreCounts).reduce((s, v) => s + v, 0);

    const playerProducts = this.player.factoryProducts || {};
    const totalPlayerProdCount = Object.values(playerProducts).reduce((s, v) => s + v, 0) + playerCargoBarCount;
    const totalPlayerItems = playerCargoOreLength + totalPlayerProdCount;

    const currentTier = this.depot.tier || 1;
    const nextTierData = DEPOT_TIERS.find(t => t.tier === currentTier + 1);

    let canAffordDepotComp = true;
    if (nextTierData && nextTierData.costComp) {
      for (const [compKey, need] of Object.entries(nextTierData.costComp)) {
        if ((this.player.components[compKey] || 0) < need) canAffordDepotComp = false;
      }
    }
    const canAffordDepot = nextTierData && (this.player.cash >= nextTierData.costCash) && canAffordDepotComp;

    const totalStoredOresCount = Object.values(this.depot.ores || {}).reduce((s, v) => s + v, 0);
    const totalStoredGoodsCount = Object.values(this.depot.products || {}).reduce((s, v) => s + v, 0);

    // 2. OBERES INVENTAR: ERZE & MINERALIEN

    // 3. OBERES INVENTAR: ERZE & MINERALIEN
    let oresItemsHtml = '';
    let filledOresCount = 0;

    const oreKeys = Object.keys(ORE_DATA).filter(k => {
      const inDepot = this.depot.ores?.[k] || 0;
      const inCargo = cargoOreCounts[k] || 0;
      return inDepot > 0 || inCargo > 0;
    });

    oreKeys.forEach(key => {
      filledOresCount++;
      const depotCount = this.depot.ores?.[key] || 0;
      const inCargo = cargoOreCounts[key] || 0;
      const data = ORE_DATA[key] || { name: key };
      const canDeposit = inCargo > 0 && freeDepot > 0;

      oresItemsHtml += `
        <div class="depot-ore-card" data-key="${key}" style="
          position: relative;
          background: #121417;
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 8px 5px 8px 5px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 90px;
          box-sizing: border-box;
          cursor: pointer;
          user-select: none;
          -webkit-tap-highlight-color: transparent;
          outline: none;
        " title="${data.name}: ${depotCount}x im Depot${inCargo > 0 ? ` · ${inCargo}x im Bohrer` : ''} (Klicken für Details)">
          <!-- Anzahl Badge -->
          <span style="
            position: absolute;
            top: 5px;
            right: 5px;
            background: #FA9549;
            color: #ffffff;
            font-size: 10px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 99px;
            line-height: 1.2;
            box-shadow: 0 2px 5px rgba(0, 0, 0, 0.5);
          ">${depotCount}x</span>

          ${inCargo > 0 ? `
            <span style="
              position: absolute;
              top: 5px;
              left: 5px;
              background: rgba(16, 185, 129, 0.25);
              border: 1px solid rgba(16, 185, 129, 0.5);
              color: #34d399;
              font-size: 9px;
              font-weight: 800;
              padding: 1px 4px;
              border-radius: 99px;
              line-height: 1.2;
              box-shadow: 0 2px 5px rgba(0, 0, 0, 0.5);
            ">+${inCargo}</span>
          ` : ''}

          <!-- Stein Icon -->
          <div style="display: flex; align-items: center; justify-content: center; width: 34px; height: 34px;">
            ${oreIcon(key, 28)}
          </div>

          <!-- Name -->
          <span class="depot-card-name" style="
            font-size: 10px;
            font-weight: 700;
            color: #f8fafc;
            text-align: center;
            line-height: 1.15;
            margin-top: 6px;
            max-width: 100%;
            white-space: normal;
            overflow: visible;
            text-overflow: clip;
            word-break: break-word;
            hyphens: auto;
          ">${data.name}</span>
        </div>
      `;
    });

    // Leerer Zustand für Erze
    if (filledOresCount === 0) {
      oresItemsHtml = `
        <div style="grid-column: 1 / -1; padding: 20px 12px; text-align: center; color: #64748b; font-size: 11.5px; background: rgba(5, 8, 15, 0.4); border: 1px dashed rgba(255, 255, 255, 0.08); border-radius: 10px;">
          Keine Erze im Depot gelagert
        </div>
      `;
    }

    // 4. UNTERES INVENTAR: WAREN & BAUTEILE
    let goodsItemsHtml = '';
    let filledGoodsCount = 0;

    // Barren im Depot
    const refinedBarKeys = Object.entries(REFINED_ORE_DATA).map(([_, r]) => r.key).filter(k => {
      return (this.depot.products?.[k] || 0) > 0;
    });

    refinedBarKeys.forEach(key => {
      filledGoodsCount++;
      const depotCount = this.depot.products?.[key] || 0;
      const name = getRefinedOreName(key.replace('bar_', ''));

      goodsItemsHtml += `
        <div class="depot-goods-card" data-type="product" data-key="${key}" style="
          position: relative;
          background: #121417;
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 8px 5px 8px 5px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 90px;
          box-sizing: border-box;
          user-select: none;
          cursor: default;
        " title="${name}: ${depotCount}x im Depot">
          <!-- Anzahl Badge -->
          <span style="
            position: absolute;
            top: 5px;
            right: 5px;
            background: #d97706;
            color: #ffffff;
            font-size: 10px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 99px;
            line-height: 1.2;
            box-shadow: 0 2px 5px rgba(0, 0, 0, 0.5);
          ">${depotCount}x</span>

          <!-- Icon -->
          <div style="display: flex; align-items: center; justify-content: center; width: 34px; height: 34px;">
            ${itemDisplayIcon(key, 26)}
          </div>

          <!-- Name -->
          <span class="depot-card-name" style="
            font-size: 10px;
            font-weight: 700;
            color: #f8fafc;
            text-align: center;
            line-height: 1.15;
            margin-top: 6px;
            max-width: 100%;
            white-space: normal;
            overflow: visible;
            text-overflow: clip;
            word-break: break-word;
            hyphens: auto;
          ">${name}</span>
        </div>
      `;
    });

    // Fabrikprodukte im Depot
    const factoryKeys = Object.keys(FACTORY_PRODUCTS).filter(k => {
      return (this.depot.products?.[k] || 0) > 0;
    });

    factoryKeys.forEach(key => {
      filledGoodsCount++;
      const depotCount = this.depot.products?.[key] || 0;
      const name = FACTORY_PRODUCTS[key]?.name || key;

      goodsItemsHtml += `
        <div class="depot-goods-card" data-type="product" data-key="${key}" style="
          position: relative;
          background: #121417;
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 8px 5px 8px 5px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 90px;
          box-sizing: border-box;
          user-select: none;
          cursor: pointer;
          touch-action: manipulation;
          transition: transform 0.1s, border-color 0.15s;
        " title="${name}: ${depotCount}x im Depot (Klicken für Details)">
          <!-- Anzahl Badge -->
          <span style="
            position: absolute;
            top: 5px;
            right: 5px;
            background: #7c3aed;
            color: #ffffff;
            font-size: 10px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 99px;
            line-height: 1.2;
            box-shadow: 0 2px 5px rgba(0, 0, 0, 0.5);
          ">${depotCount}x</span>

          <!-- Icon -->
          <div style="display: flex; align-items: center; justify-content: center; width: 34px; height: 34px;">
            ${itemDisplayIcon(key, 26)}
          </div>

          <!-- Name -->
          <span class="depot-card-name" style="
            font-size: 10px;
            font-weight: 700;
            color: #f8fafc;
            text-align: center;
            line-height: 1.15;
            margin-top: 6px;
            max-width: 100%;
            white-space: normal;
            overflow: visible;
            text-overflow: clip;
            word-break: break-word;
            hyphens: auto;
          ">${name}</span>
        </div>
      `;
    });

    // Bauteile im Depot
    const compKeys = Object.keys(COMPONENT_DATA).filter(k => {
      return (this.player.components?.[k] || 0) > 0;
    });

    compKeys.forEach(key => {
      filledGoodsCount++;
      const count = this.player.components?.[key] || 0;
      const compInfo = COMPONENT_DATA[key] || { name: key, icon: 'box', color: '#c084fc' };

      goodsItemsHtml += `
        <div class="depot-goods-card" data-type="component" data-key="${key}" style="
          position: relative;
          background: #121417;
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 8px 5px 8px 5px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 90px;
          box-sizing: border-box;
          user-select: none;
          cursor: pointer;
          touch-action: manipulation;
          transition: transform 0.1s, border-color 0.15s;
        " title="${compInfo.name}: ${count}x vorhanden (Klicken für Details)">
          <!-- Anzahl Badge -->
          <span style="
            position: absolute;
            top: 5px;
            right: 5px;
            background: #7c3aed;
            color: #ffffff;
            font-size: 10px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 99px;
            line-height: 1.2;
            box-shadow: 0 2px 5px rgba(0, 0, 0, 0.5);
          ">${count}x</span>

          <!-- Icon -->
          <div style="display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; color: ${compInfo.color || '#c084fc'};">
            ${icon(compInfo.icon, '', 24)}
          </div>

          <!-- Name -->
          <span class="depot-card-name" style="
            font-size: 10px;
            font-weight: 700;
            color: #f8fafc;
            text-align: center;
            line-height: 1.15;
            margin-top: 6px;
            max-width: 100%;
            white-space: normal;
            overflow: visible;
            text-overflow: clip;
            word-break: break-word;
            hyphens: auto;
          ">${compInfo.name}</span>
        </div>
      `;
    });

    // Leerer Zustand für Waren
    if (filledGoodsCount === 0) {
      goodsItemsHtml = `
        <div style="grid-column: 1 / -1; padding: 20px 12px; text-align: center; color: #64748b; font-size: 11.5px; background: rgba(5, 8, 15, 0.4); border: 1px dashed rgba(255, 255, 255, 0.08); border-radius: 10px;">
          Keine Barren oder Waren im Depot gelagert
        </div>
      `;
    }

    const barColor = isFull ? '#ef4444' : (occPct > 80 ? '#f59e0b' : '#FA9549');
    const storageStatusBarHtml = `
      <div style="
        background: #121417;
        border: 1px solid ${isFull ? 'rgba(239, 68, 68, 0.35)' : 'rgba(255, 255, 255, 0.12)'};
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.06);
        border-radius: 10px;
        padding: 10px 14px;
        display: flex;
        flex-direction: column;
        gap: 7px;
        box-sizing: border-box;
      ">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 12px; font-weight: 800; color: #f8fafc; letter-spacing: 0.3px; display: inline-flex; align-items: center; gap: 6px;">
              ${icon('warehouse', '', 14)} Depot-Kapazität
            </span>
            <span style="font-size: 10px; font-weight: 800; color: ${barColor}; background: ${isFull ? 'rgba(239, 68, 68, 0.15)' : 'rgba(250, 149, 73, 0.15)'}; padding: 1px 6px; border-radius: 4px;">
              Stufe ${currentTier}/10
            </span>
          </div>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 12px; font-weight: 800; color: ${barColor};">
              ${totalStored} / ${capacity} Plätze (${occPct}%)
            </span>
            ${isFull ? `
              <span style="background: rgba(239, 68, 68, 0.2); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.4); font-size: 9.5px; font-weight: 800; padding: 1px 6px; border-radius: 4px;">
                DEPOT VOLL
              </span>
            ` : `
              <span style="background: rgba(16, 185, 129, 0.15); color: #10b981; font-size: 9.5px; font-weight: 700; padding: 1px 6px; border-radius: 4px;">
                ${freeDepot} frei
              </span>
            `}
          </div>
        </div>

        <!-- Progress bar -->
        <div style="width: 100%; height: 6px; background: rgba(255, 255, 255, 0.08); border-radius: 99px; overflow: hidden; position: relative;">
          <div style="height: 100%; width: ${occPct}%; background: ${barColor}; border-radius: 99px; transition: width 0.3s ease;"></div>
        </div>

        <!-- Breakdown -->
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: #94a3b8; flex-wrap: wrap; gap: 4px;">
          <span>${totalStoredOresCount} Erze · ${totalStoredGoodsCount} Barren & Waren</span>
          <span>Gesamtwert: <strong style="color: #fbbf24;">€${totalVal.toLocaleString()}</strong></span>
        </div>
      </div>
    `;

    const oresSectionHtml = `
      <div style="display: flex; flex-direction: column; gap: 8px;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 11.5px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
            ${icon('stone', '', 12)} Erze (${totalStoredOresCount})
          </span>
        </div>

        <div style="
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
          gap: 8px;
        ">
          ${oresItemsHtml}
        </div>
      </div>
    `;

    const goodsSectionHtml = `
      <div style="display: flex; flex-direction: column; gap: 8px;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 11.5px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
            ${icon('layers', '', 12)} Waren (${totalStoredGoodsCount})
          </span>
        </div>

        <div style="
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
          gap: 8px;
        ">
          ${goodsItemsHtml}
        </div>
      </div>
    `;

    // --- TAB-SYSTEM: 1. LAGER | 2. AUSBAU | 3. SHOP ---
    if (!this.depot.currentTab || !['storage', 'upgrades', 'shop'].includes(this.depot.currentTab)) {
      this.depot.currentTab = 'storage';
    }
    const currentTab = this.depot.currentTab;

    const depotTabs = [
      { id: 'storage', label: 'Lager', icon: 'warehouse', badge: `${totalStored}/${capacity}` },
      { id: 'upgrades', label: 'Ausbau', icon: 'arrow-up-circle', badge: null },
      { id: 'shop', label: 'Ausrüstung', icon: 'backpack', badge: null }
    ];

    const tabNavHtml = `
      <div class="register-tab-bar">
        ${depotTabs.map(t => {
          const isActive = currentTab === t.id;
          return `
            <button class="register-tab depot-tab-btn ${isActive ? 'active' : ''}" data-tab="${t.id}">
              ${icon(t.icon, '', 14)}
              <span>${t.label}</span>
              ${t.badge ? `<span class="tab-badge">${t.badge}</span>` : ''}
            </button>
          `;
        }).join('')}
      </div>
    `;

    let tabContentHtml = '';

    if (currentTab === 'storage') {
      tabContentHtml = `
        <div style="display: flex; flex-direction: column; gap: 14px;">
          ${storageStatusBarHtml}
          ${oresSectionHtml}
          ${goodsSectionHtml}
        </div>
      `;
    } else if (currentTab === 'upgrades') {
      // 1. Kompakter Gebäude-Ausbau (Depot)
      const curTierInfo = DEPOT_TIERS.find(t => t.tier === currentTier) || DEPOT_TIERS[0];
      let depotUpgradeBtnHtml = '';
      if (nextTierData) {
        const compBadgesHtml = nextTierData.costComp ? Object.entries(nextTierData.costComp).map(([compKey, need]) => {
          const have = this.player.components[compKey] || 0;
          const isMet = have >= need;
          const compIconName = COMPONENT_ICONS[compKey] || 'box';
          const cName = COMPONENT_DATA[compKey]?.name || compKey;
          return `
            <span style="background: rgba(192, 132, 252, 0.14); color: ${isMet ? '#c084fc' : '#ef4444'}; font-weight: 700; font-size: 10.5px; padding: 2px 6px; border-radius: 6px; display: inline-flex; align-items: center; gap: 3px; white-space: nowrap;">
              ${icon(compIconName, '', 11)} ${need}x ${cName} <span style="font-size: 9.5px; opacity: 0.85;">(${have}/${need})</span>
            </span>
          `;
        }).join('') : '';

        depotUpgradeBtnHtml = `
          <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
            <span style="background: rgba(251, 191, 36, 0.14); color: ${this.player.cash >= nextTierData.costCash ? '#fbbf24' : '#ef4444'}; font-weight: 800; font-size: 11.5px; padding: 2px 7px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; flex-shrink: 0;">
              ${icon('coins', '', 12)} €${nextTierData.costCash.toLocaleString()}
            </span>
            ${compBadgesHtml}
            <div style="width: 105px; min-width: 105px; flex-shrink: 0;">
              <button id="btn-depot-upgrade" class="btn-buy" style="width: 100%; height: 30px; padding: 0 6px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; box-sizing: border-box;" ${canAffordDepot ? '' : 'disabled'}>
                ${icon('wrench', '', 12)}
                <span>Ausbauen</span>
              </button>
            </div>
          </div>
        `;
      } else {
        depotUpgradeBtnHtml = `
          <div style="width: 105px; min-width: 105px; flex-shrink: 0; display: flex; align-items: center; justify-content: flex-end; margin-left: auto;">
            <span style="color: #10b981; font-weight: 800; font-size: 11px; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.3); padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; width: 100%; box-sizing: border-box; white-space: nowrap;">
              ${icon('award', '', 12)} MAX
            </span>
          </div>
        `;
      }

      const depotSegmentsHtml = DEPOT_TIERS.map(t => {
        const cls = t.tier < currentTier ? 'completed' : (t.tier === currentTier ? 'active' : (t.tier === currentTier + 1 ? 'next' : 'locked'));
        return `<div class="seg-step ${cls}" title="Stufe ${t.tier}: ${t.capacity} Plätze">${t.tier}</div>`;
      }).join('');

      const depotNextCompBadges = nextTierData?.costComp ? Object.entries(nextTierData.costComp).map(([compKey, need]) => {
        const have = this.player.components[compKey] || 0;
        const isMet = have >= need;
        const compIconName = COMPONENT_ICONS[compKey] || 'box';
        const cName = COMPONENT_DATA[compKey]?.name || compKey;
        return `<span class="ind-mono" style="background: rgba(192, 132, 252, 0.14); border: 1px solid ${isMet ? 'rgba(192, 132, 252, 0.4)' : 'rgba(239, 68, 68, 0.4)'}; color: ${isMet ? '#c084fc' : '#f87171'}; font-weight: 700; font-size: 11px; padding: 3px 8px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">${icon(compIconName, '', 11)} ${need}× ${cName} (${have}/${need})</span>`;
      }).join('') : '';

      const compactBuildingHtml = `
        <div class="tech-category-card">
          <div class="cat-header-row">
            <div class="cat-title-wrap">
              ${icon('warehouse', '', 16)}
              <span>DEPOT</span>
            </div>
            <div class="cat-status-pill">Stufe ${currentTier}/${DEPOT_TIERS.length} · <strong style="color: #34d399;">${capacity} Plätze</strong></div>
          </div>
          <div class="segmented-progress-bar">
            ${depotSegmentsHtml}
          </div>
          <div class="cat-action-row" style="padding: 10px 12px; gap: 10px;">
            ${nextTierData ? `
              <div class="cat-next-desc" style="display: flex; flex-direction: row !important; align-items: center; flex-wrap: wrap; gap: 8px; flex: 1 1 auto; min-width: 0;">
                <strong style="color: #F8FAFC; font-size: 13px; white-space: nowrap;">${nextTierData.label || `Depot Stufe ${nextTierData.tier}`}</strong>
                <span class="ind-mono" style="background: rgba(250, 149, 73, 0.14); border: 1px solid rgba(250, 149, 73, 0.35); color: #FA9549; font-weight: 800; font-size: 11px; padding: 3px 8px; border-radius: 2px; white-space: nowrap;">${nextTierData.capacity} Plätze</span>
                <span class="ind-mono" style="background: rgba(251, 191, 36, 0.14); border: 1px solid ${this.player.cash >= nextTierData.costCash ? 'rgba(251, 191, 36, 0.35)' : 'rgba(239, 68, 68, 0.4)'}; color: ${this.player.cash >= nextTierData.costCash ? '#fbbf24' : '#f87171'}; font-weight: 800; font-size: 11px; padding: 3px 8px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">${icon('coins', '', 12)} €${nextTierData.costCash.toLocaleString('de-DE')}</span>
                ${depotNextCompBadges}
              </div>
              <button id="btn-depot-upgrade" class="btn-buy" style="min-width: 116px; height: 32px; padding: 0 12px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; flex-shrink: 0;" ${canAffordDepot ? '' : 'disabled'}>
                ${icon('wrench', '', 12)}
                <span>Ausbauen</span>
              </button>
            ` : `
              <div class="cat-next-desc" style="flex-direction: row !important;"><strong>Maximale Depot-Stufe erreicht</strong></div>
              <span class="ind-mono" style="color: #10b981; font-weight: 800; font-size: 11px; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.35); padding: 4px 10px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px;">${icon('award', '', 12)} MAX</span>
            `}
          </div>
        </div>
      `;

      // 2. Bohrer-Upgrades (alle 6 Tracks)
      const drillerSectionsHtml = this.renderDrillerUpgradeCards('depot');

      tabContentHtml = `
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <!-- Gebäude-Ausbau (Kompakt) -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('building-2', '', 13)} Gebäude-Ausbau
            </span>
          </div>
          ${compactBuildingHtml}

          <!-- Bohrer-Ausbau (Werkstatt) -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #FA9549; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${drillerVehicleIcon(16)} Bohrer-Upgrades
            </span>
            <span style="font-size: 10.5px; color: #94a3b8;">Montiere erforschte Bauteile</span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px;">
            ${drillerSectionsHtml}
          </div>
        </div>
      `;
    } else if (currentTab === 'shop') {
      const currentGadgets = this.player.gadgets || {};
      const gadgetsItems = EXPEDITION_ITEMS.filter(i => i.category === 'gadget');
      const tubeItems = EXPEDITION_ITEMS.filter(i => i.stationType === 'tube');
      const fuelItems = EXPEDITION_ITEMS.filter(i => i.stationType === 'fuel');

      const stationTracks = [
        {
          id: 'station_tube',
          title: 'UNTERTAGE-ERZFÖRDERSCHÄCHTE',
          iconName: 'conveyor-belt',
          items: tubeItems,
          resTier: this.player.researchedStationTube || 0
        },
        {
          id: 'station_fuel',
          title: 'UNTERTAGE-TANKANLAGEN',
          iconName: 'fuel',
          items: fuelItems,
          resTier: this.player.researchedStationFuel || 0
        }
      ];

      const tracksHtml = stationTracks.map(track => {
        const totalTiers = track.items.length;
        const curResTier = Math.min(totalTiers, track.resTier);
        const curItem = curResTier > 0 ? track.items[curResTier - 1] : null;

        let segmentsHtml = '<div class="segmented-progress-bar">';
        for (let s = 1; s <= totalTiers; s++) {
          if (s <= curResTier) {
            segmentsHtml += `
              <div class="seg-step completed${s === curResTier ? ' current' : ''}">
                <span><span class="step-label">Stufe </span>${s}</span>
              </div>
            `;
          } else if (s === curResTier + 1) {
            segmentsHtml += `
              <div class="seg-step active">
                <span><span class="step-label">Stufe </span>${s}</span>
              </div>
            `;
          } else {
            segmentsHtml += `
              <div class="seg-step locked">
                <span><span class="step-label">Stufe </span>${s}</span>
              </div>
            `;
          }
        }
        segmentsHtml += '</div>';

        const unlockedItems = track.items.filter((_, idx) => (idx + 1) <= Math.max(1, curResTier));
        const itemsRowsHtml = unlockedItems.map((item, idx) => {
          const tierNum = idx + 1;
          const isRes = curResTier >= tierNum;
          const count = currentGadgets[item.key] || 0;
          const canAfford = this.player.cash >= item.price;

          return `
            <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(0, 0, 0, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); padding: 7px 12px; border-radius: 8px; gap: 10px; box-sizing: border-box; flex-wrap: nowrap; min-height: 44px; overflow-x: auto; scrollbar-width: none;">
              <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0; flex-wrap: nowrap;">
                <span style="font-size: 11px; font-weight: 800; color: #FA9549; background: rgba(250, 149, 73,0.15); padding: 2px 6px; border-radius: 4px; white-space: nowrap;">Stufe ${tierNum}</span>
                <strong style="color: #f8fafc; font-size: 12.5px; white-space: nowrap; flex-shrink: 0; width: 195px; min-width: 195px;">${item.name}</strong>
                <span style="background: rgba(250, 149, 73, 0.15); border: 1px solid rgba(250, 149, 73, 0.3); color: #FA9549; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 6px; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; width: 68px; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">
                  ${item.badge}
                </span>
                ${!isRes ? `
                  <span style="color: #ef4444; font-size: 10.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.3); padding: 2px 6px; border-radius: 6px; white-space: nowrap; flex-shrink: 0;">
                    ${icon('lock', '', 12)} Im Labor erforschen
                  </span>
                ` : ''}
              </div>
              <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
                ${isRes ? `
                  <span style="font-size: 11px; background: rgba(250, 149, 73,0.15); color: #FA9549; font-weight: 700; padding: 2px 7px; border-radius: 6px; white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">Vorrat: ${count}</span>
                  <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                    <button class="btn-buy-gadget btn-buy" data-gadget="${item.key}" data-price="${item.price}" style="width: 100%; height: 30px; padding: 0 4px; font-size: 11px; font-weight: 800; background: ${canAfford ? '#10B981' : '#2A2F37'}; color: ${canAfford ? '#ffffff' : '#94a3b8'}; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;" ${canAfford ? '' : 'disabled'}>
                      + Kaufen (€${item.price.toLocaleString()})
                    </button>
                  </div>
                ` : `
                  <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                    <button class="btn-buy" disabled style="width: 100%; height: 30px; padding: 0 6px; font-size: 10.5px; font-weight: 700; background: #22262C; border: 1px solid rgba(239, 68, 68, 0.3); color: #ef4444; display: inline-flex; align-items: center; justify-content: center; gap: 4px; opacity: 0.85; white-space: nowrap; box-sizing: border-box;">
                      ${icon('lock', '', 12)}
                      <span>Labor</span>
                    </button>
                  </div>
                `}
              </div>
            </div>
          `;
        }).join('');

        return `
          <div class="tech-category-card" style="margin-bottom: 8px;">
            <div class="cat-header-row" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <div class="cat-title-wrap" style="display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 13px; color: #f8fafc;">
                ${icon(track.iconName, '', 16)}
                <span>${track.title}</span>
              </div>
              <div class="cat-status-pill" style="font-size: 11px; color: #94a3b8; background: rgba(255, 255, 255, 0.06); padding: 3px 8px; border-radius: 6px;">
                Stufe ${curResTier}/${totalTiers} • <strong style="color: ${curResTier > 0 ? '#10b981' : '#94a3b8'};">${curItem ? curItem.badge : 'Nicht erforscht'}</strong>
              </div>
            </div>

            ${segmentsHtml}
            <div style="display: flex; flex-direction: column; gap: 4px; margin-top: 6px;">
              ${itemsRowsHtml}
            </div>
          </div>
        `;
      }).join('');

      const renderShopGadget = (item) => {
        const count = currentGadgets[item.key] || 0;
        const itemPrice = getExpeditionItemPrice(this.player, item);
        const needsCargoSpace = (item.key === 'fuel_canister' || item.key === 'repair_kit');
        const cargoBlocked = needsCargoSpace && this.player.isCargoFull;
        const canAfford = this.player.cash >= itemPrice && !cargoBlocked;
        const isResearched = isExpeditionItemResearched(this.player, item);

        return `
          <div style="
            background: #121417;
            border: 1px solid ${isResearched ? 'rgba(255,255,255,0.12)' : 'rgba(239, 68, 68, 0.25)'};
            box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
            border-radius: 10px;
            padding: 9px 12px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            min-height: 52px;
            box-sizing: border-box;
            opacity: ${isResearched ? '1' : '0.85'};
          ">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 auto;">
              <div style="width: 36px; height: 36px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.35); border-radius: 8px; border: 1px solid rgba(255,255,255,0.06); color: #FA9549;">
                ${icon(item.icon || 'package', '', 20)}
              </div>
              <div style="min-width: 0; flex: 1 1 auto;">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: nowrap;">
                  <span style="font-size: 12.5px; font-weight: 700; color: #f8fafc; white-space: nowrap; width: 220px; min-width: 220px; max-width: 220px; overflow: hidden; text-overflow: ellipsis;">${item.name}</span>
                  <span style="font-size: 9.5px; font-weight: 800; padding: 2px 6px; border-radius: 5px; background: rgba(168,85,247,0.15); color: #a855f7; white-space: nowrap; flex-shrink: 0; width: 76px; min-width: 76px; text-align: center; display: inline-flex; align-items: center; justify-content: center;">${item.badge}</span>
                  ${!isResearched ? `<span style="font-size: 9.5px; font-weight: 800; padding: 2px 6px; border-radius: 5px; background: rgba(239, 68, 68, 0.18); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.3); white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center; gap: 3px;">${icon('lock', '', 11)} Im Labor erforschen</span>` : ''}
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.35; margin-top: 2px;">
                  ${item.desc}${needsCargoSpace ? ' <span style="color:#FA9549;font-weight:700;">(1 Platz im Inventar)</span>' : ''}
                </div>
              </div>
            </div>
            <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
              ${isResearched ? `
                <span style="font-size: 11px; font-weight: 700; color: #FA9549; background: rgba(250, 149, 73,0.15); padding: 2px 7px; border-radius: 6px; white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">
                  Vorrat: ${count}
                </span>
                <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                  <button id="btn-buy-${item.key}" class="btn-buy-gadget btn-buy" data-gadget="${item.key}" data-price="${itemPrice}" style="width: 100%; height: 30px; padding: 0 4px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; box-sizing: border-box; background: ${canAfford ? '#10B981' : '#2A2F37'}; color: ${canAfford ? '#ffffff' : '#94a3b8'};" ${canAfford ? '' : 'disabled'}>
                    ${cargoBlocked ? 'Inventar voll' : `+ Kaufen (€${itemPrice.toLocaleString()})`}
                  </button>
                </div>
              ` : `
                <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                  <button class="btn-buy" disabled style="width: 100%; height: 30px; padding: 0 6px; font-size: 10.5px; font-weight: 700; background: #22262C; border: 1px solid rgba(239, 68, 68, 0.3); color: #ef4444; display: inline-flex; align-items: center; justify-content: center; gap: 4px; opacity: 0.85; white-space: nowrap; box-sizing: border-box;">
                    ${icon('lock', '', 12)}
                    <span>Labor</span>
                  </button>
                </div>
              `}
            </div>
          </div>
        `;
      };

      tabContentHtml = `
        <div style="display: flex; flex-direction: column; gap: 14px;">
          <div style="display: flex; flex-direction: column; gap: 8px;">
            <span style="font-size: 11.5px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('radio-tower', '', 12)} Untertage-Stationen
            </span>
            <div style="display: flex; flex-direction: column; gap: 8px;">
              ${tracksHtml}
            </div>
          </div>

          <div style="display: flex; flex-direction: column; gap: 8px;">
            <span style="font-size: 11.5px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('package', '', 12)} Verbrauchsgüter & Gadgets
            </span>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              ${gadgetsItems.map(renderShopGadget).join('')}
            </div>
          </div>
        </div>
      `;
    }

    // Zusammenbau des scrollbaren Modals mit linker Basis-Rail
    const depotBaseBarHtml = renderBaseTerminalBar(this, 'depot');
    this.modalBodyEl.innerHTML = wrapWithSideRail(
      depotBaseBarHtml,
      `
        ${tabNavHtml}
        <div class="register-tab-panel">
          ${tabContentHtml}
        </div>
      `,
      'register-tab-container'
    );
    bindBaseTerminalBar(this.modalBodyEl, this);

    if (currentTab === 'storage') {
      this.setFloatingAction(`
        <button id="btn-depot-all-ores" class="btn-buy btn-flyover" style="gap: 6px;" ${playerCargoOreLength > 0 && freeDepot > 0 ? '' : 'disabled'}>
          ${icon('arrow-down-to-line', '', 14)}
          <span>Alle Erze einlagern (${playerCargoOreLength})</span>
        </button>
      `, (container) => {
        const btn = container.querySelector('#btn-depot-all-ores');
        if (btn) {
          btn.onclick = (e) => {
            e.stopPropagation();
            this.depositAllOres();
          };
        }
      });
    } else if (currentTab === 'upgrades' && nextTierData && canAffordDepot) {
      this.setFloatingAction(`
        <button id="btn-depot-floating-upgrade" class="btn-buy btn-flyover" style="gap: 6px; background: #10B981;">
          ${icon('wrench', '', 14)}
          <span>Depot ausbauen auf Stufe ${nextTierData.tier}</span>
        </button>
      `, (container) => {
        const btn = container.querySelector('#btn-depot-floating-upgrade');
        if (btn) {
          btn.onclick = (e) => {
            e.stopPropagation();
            this.upgradeDepot();
          };
        }
      });
    } else {
      this.clearFloatingAction();
    }

    try {
      soundFx.stopAllLoops?.();
    } catch (_) {}
    document.body.classList.add('modal-open');
    this.modalEl.style.display = 'flex';
    refreshIcons(this.modalEl);

    // Event Listener anbinden
    this.attachDepotEventListeners();
  }

  attachDepotEventListeners() {
    const body = this.modalBodyEl;
    if (!body) return;

    // Tab-Umschaltung
    body.querySelectorAll('.depot-tab-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tab = btn.getAttribute('data-tab');
        if (tab) {
          this.depot.currentTab = tab;
          this.renderDepotModal();
        }
      };
    });

    // Bulk Aktionen: Nur Erze aus dem Bohrer einlagern
    const btnAllOres = document.getElementById('btn-depot-all-ores');
    if (btnAllOres) {
      btnAllOres.onclick = (e) => {
        e.stopPropagation();
        this.depositAllOres();
      };
    }

    // Klick auf Erz-Kachel öffnet das Info-Popup
    body.querySelectorAll('.depot-ore-card').forEach(card => {
      card.onclick = (e) => {
        e.stopPropagation();
        const key = card.getAttribute('data-key');
        if (key) {
          showOreInfoModal(key, this.scene);
        }
      };
    });

    // Klick auf Waren- & Bauteil-Kachel öffnet das neue Waren-Info-Popup
    body.querySelectorAll('.depot-goods-card').forEach(card => {
      card.onclick = (e) => {
        e.stopPropagation();
        const key = card.getAttribute('data-key');
        if (key) {
          showGoodsInfoModal(key, this.scene);
        }
      };
    });

    // Ausbau (in Tab 2 oder Floating)
    const btnUpgrade = body.querySelector('#btn-depot-upgrade');
    if (btnUpgrade) {
      btnUpgrade.onclick = (e) => {
        e.stopPropagation();
        this.upgradeDepot();
      };
    }
    const btnFloatingUpgrade = document.getElementById('btn-depot-floating-upgrade');
    if (btnFloatingUpgrade) {
      btnFloatingUpgrade.onclick = (e) => {
        e.stopPropagation();
        this.upgradeDepot();
      };
    }

    // Bohrer-Upgrades Montage-Handler im Depot registrieren
    this.bindDrillerMountHandlers('depot', () => this.renderDepotModal());

    // Expeditions-Ausrüstung & Untertage-Stationen kaufen
    body.querySelectorAll('.btn-buy-gadget').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const key = btn.getAttribute('data-gadget');
        const price = parseInt(btn.getAttribute('data-price'), 10);
        if (this.buyGadget(key, price)) {
          this.renderDepotModal();
        }
      };
    });
  }

  depositOre(oreKey, count = 1) {
    if (!this.depot.ores) this.depot.ores = {};
    const capacity = this.getDepotCapacity();
    const freeCapacity = capacity - this.getDepotTotalCount();
    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', `⚠️ Depot ist voll (${capacity}/${capacity})! Baue die Lagerkapazität aus.`);
      return;
    }

    let deposited = 0;
    for (let i = this.player.cargo.length - 1; i >= 0 && deposited < count && deposited < freeCapacity; i--) {
      if (this.player.cargo[i] === oreKey) {
        this.player.cargo.splice(i, 1);
        this.depot.ores[oreKey] = (this.depot.ores[oreKey] || 0) + 1;
        deposited++;
      }
    }

    if (deposited > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
    }
  }

  withdrawOre(oreKey, count = 1) {
    if (!this.depot.ores || (this.depot.ores[oreKey] || 0) <= 0) return;
    if (this.player.freeCargoSlots <= 0) {
      this.scene.events.emit('notify', '⚠️ Bohrer-Laderaum ist voll!');
      return;
    }

    let withdrawn = 0;
    while (withdrawn < count && !this.player.isCargoFull && this.depot.ores[oreKey] > 0) {
      this.depot.ores[oreKey]--;
      this.player.cargo.push(oreKey);
      withdrawn++;
    }

    if (withdrawn > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
    }
  }

  withdrawFillOre(oreKey) {
    if (!this.depot.ores || (this.depot.ores[oreKey] || 0) <= 0) return;
    if (this.player.freeCargoSlots <= 0) {
      this.scene.events.emit('notify', '⚠️ Bohrer-Laderaum ist bereits voll!');
      return;
    }

    let moved = 0;
    while (this.depot.ores[oreKey] > 0 && !this.player.isCargoFull) {
      this.depot.ores[oreKey]--;
      this.player.cargo.push(oreKey);
      moved++;
    }

    if (moved > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `🚜 ${moved}x ${ORE_DATA[oreKey]?.name || oreKey} in den Laderaum geladen!`);
    }
  }

  fillCargoFromDepot() {
    if (!this.depot.ores) return;
    if (this.player.freeCargoSlots <= 0) {
      this.scene.events.emit('notify', '⚠️ Bohrer-Laderaum ist bereits voll!');
      return;
    }

    let moved = 0;
    for (const [oreKey, qty] of Object.entries(this.depot.ores)) {
      while (this.depot.ores[oreKey] > 0 && !this.player.isCargoFull) {
        this.depot.ores[oreKey]--;
        this.player.cargo.push(oreKey);
        moved++;
      }
      if (this.player.isCargoFull) break;
    }

    if (moved > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `🚜 ${moved}x Erze aus dem Depot in den Laderaum geladen!`);
    } else {
      this.scene.events.emit('notify', 'Keine Erze im Depot vorhanden.');
    }
  }

  sellDepotOre(oreKey, count = 1) {
    if (!this.depot.ores || (this.depot.ores[oreKey] || 0) <= 0) return;
    const val = ORE_DATA[oreKey]?.value || 0;
    const available = this.depot.ores[oreKey];
    const toSell = Math.min(available, count);

    this.depot.ores[oreKey] -= toSell;
    const earned = val * toSell;
    this.player.cash += earned;

    soundFx.playPurchase();
    if (this.scene.hud) this.scene.hud.update();
    this.renderDepotModal();
    this.scene.events.emit('notify', `💰 ${toSell}x ${ORE_DATA[oreKey]?.name || oreKey} aus Depot verkauft für +€${earned}!`);
  }

  sellAllDepotOres() {
    if (!this.depot.ores) return;
    let totalEarned = 0;
    let totalCount = 0;

    for (const [oreKey, qty] of Object.entries(this.depot.ores)) {
      if (qty > 0) {
        const val = ORE_DATA[oreKey]?.value || 0;
        totalEarned += val * qty;
        totalCount += qty;
        this.depot.ores[oreKey] = 0;
      }
    }

    if (totalCount > 0) {
      this.player.cash += totalEarned;
      soundFx.playPurchase();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `💰 Alle ${totalCount} Depot-Erze verkauft für +€${totalEarned.toLocaleString()}!`);
    } else {
      this.scene.events.emit('notify', 'Keine Erze im Depot zum Verkaufen.');
    }
  }

  depositProduct(productKey, count = 1) {
    if (!this.depot.products) this.depot.products = {};
    const capacity = this.getDepotCapacity();
    const freeCapacity = capacity - this.getDepotTotalCount();
    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', `⚠️ Depot ist voll (${capacity}/${capacity})! Baue die Lagerkapazität aus.`);
      return;
    }

    let moved = 0;
    // 1. Aus player.factoryProducts
    if (this.player.factoryProducts && (this.player.factoryProducts[productKey] || 0) > 0) {
      const available = this.player.factoryProducts[productKey];
      const toMove = Math.min(available, count, freeCapacity);
      this.player.factoryProducts[productKey] -= toMove;
      this.depot.products[productKey] = (this.depot.products[productKey] || 0) + toMove;
      moved += toMove;
    }

    // 2. Aus player.cargo (falls dort als bar_* gelagert)
    if (moved < count && moved < freeCapacity && this.player.cargo) {
      for (let i = this.player.cargo.length - 1; i >= 0 && moved < count && moved < freeCapacity; i--) {
        if (this.player.cargo[i] === productKey) {
          this.player.cargo.splice(i, 1);
          this.depot.products[productKey] = (this.depot.products[productKey] || 0) + 1;
          moved++;
        }
      }
    }

    if (moved > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
    }
  }

  withdrawProduct(productKey, count = 1) {
    if (!this.depot.products || (this.depot.products[productKey] || 0) <= 0) return;
    if (!this.player.factoryProducts) this.player.factoryProducts = {};

    const available = this.depot.products[productKey] || 0;
    const toMove = Math.min(available, count);
    if (toMove > 0) {
      this.depot.products[productKey] -= toMove;
      this.player.factoryProducts[productKey] = (this.player.factoryProducts[productKey] || 0) + toMove;
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
    }
  }

  withdrawAllProducts() {
    if (!this.depot.products) return;
    if (!this.player.factoryProducts) this.player.factoryProducts = {};
    let count = 0;
    for (const [prodKey, qty] of Object.entries(this.depot.products)) {
      if (qty > 0) {
        this.player.factoryProducts[prodKey] = (this.player.factoryProducts[prodKey] || 0) + qty;
        count += qty;
        this.depot.products[prodKey] = 0;
      }
    }
    if (count > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `📦 ${count}x Waren ins persönliche Inventar übernommen!`);
    }
  }

  sellDepotProduct(productKey, count = 1) {
    if (!this.depot.products || (this.depot.products[productKey] || 0) <= 0) return;
    let val = FACTORY_PRODUCTS[productKey]?.value || 0;
    let name = FACTORY_PRODUCTS[productKey]?.name || productKey;
    if (productKey.startsWith('bar_')) {
      const rawKey = productKey.replace('bar_', '');
      val = getRefinedOreNetValue(rawKey);
      name = getRefinedOreName(rawKey);
    }
    const available = this.depot.products[productKey];
    const toSell = Math.min(available, count);

    this.depot.products[productKey] -= toSell;
    const earned = val * toSell;
    this.player.cash += earned;

    soundFx.playPurchase();
    if (this.scene.hud) this.scene.hud.update();
    this.renderDepotModal();
    this.scene.events.emit('notify', `💰 ${toSell}x ${name} verkauft für +€${earned.toLocaleString()}!`);
  }

  sellAllDepotProducts() {
    if (!this.depot.products) return;
    let totalEarned = 0;
    let totalCount = 0;

    for (const [prodKey, qty] of Object.entries(this.depot.products)) {
      if (qty > 0) {
        let val = FACTORY_PRODUCTS[prodKey]?.value || 0;
        if (prodKey.startsWith('bar_')) {
          const rawKey = prodKey.replace('bar_', '');
          val = getRefinedOreNetValue(rawKey);
        }
        totalEarned += val * qty;
        totalCount += qty;
        this.depot.products[prodKey] = 0;
      }
    }

    if (totalCount > 0) {
      this.player.cash += totalEarned;
      soundFx.playPurchase();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `💰 Alle ${totalCount} Depot-Waren verkauft für +€${totalEarned.toLocaleString()}!`);
    } else {
      this.scene.events.emit('notify', 'Keine Waren im Depot zum Verkaufen.');
    }
  }

  depositAllOres() {
    if (!this.depot.ores) this.depot.ores = {};
    const capacity = this.getDepotCapacity();
    const freeCapacity = capacity - this.getDepotTotalCount();
    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', `⚠️ Depot ist voll (${capacity}/${capacity})! Baue die Lagerkapazität aus.`);
      return;
    }
    if (!this.player.cargo || this.player.cargo.length === 0) {
      this.scene.events.emit('notify', 'Laderaum enthält keine Erze.');
      return;
    }

    let moved = 0;
    const remainingCargo = [];
    for (const item of this.player.cargo) {
      if (typeof item === 'string' && item.startsWith('bar_')) {
        remainingCargo.push(item);
        continue;
      }
      if (moved < freeCapacity) {
        this.depot.ores[item] = (this.depot.ores[item] || 0) + 1;
        moved++;
      } else {
        remainingCargo.push(item);
      }
    }
    this.player.cargo = remainingCargo;
    if (moved > 0) {
      soundFx.playPurchase();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `📦 ${moved}x Erze ins Depot eingelagert!`);
    } else {
      this.scene.events.emit('notify', 'Keine Erze zum Einlagern vorhanden.');
    }
  }

  depositAllProducts() {
    if (!this.depot.products) this.depot.products = {};
    const capacity = this.getDepotCapacity();
    const freeCapacity = capacity - this.getDepotTotalCount();
    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', `⚠️ Depot ist voll (${capacity}/${capacity})! Baue die Lagerkapazität aus.`);
      return;
    }

    let moved = 0;
    // 1. Aus player.factoryProducts
    for (const [key, qty] of Object.entries(this.player.factoryProducts || {})) {
      if (qty > 0 && moved < freeCapacity) {
        const canMove = Math.min(qty, freeCapacity - moved);
        this.player.factoryProducts[key] -= canMove;
        this.depot.products[key] = (this.depot.products[key] || 0) + canMove;
        moved += canMove;
      }
    }

    // 2. Aus player.cargo (falls dort noch Barren lagern)
    if (this.player.cargo && moved < freeCapacity) {
      for (let i = this.player.cargo.length - 1; i >= 0 && moved < freeCapacity; i--) {
        const item = this.player.cargo[i];
        if (typeof item === 'string' && item.startsWith('bar_')) {
          this.player.cargo.splice(i, 1);
          this.depot.products[item] = (this.depot.products[item] || 0) + 1;
          moved++;
        }
      }
    }

    if (moved > 0) {
      soundFx.playPurchase();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `📦 ${moved}x Fabrik-Erzeugnisse ins Depot eingelagert!`);
    } else {
      this.scene.events.emit('notify', 'Keine Fabrik-Erzeugnisse zum Einlagern vorhanden.');
    }
  }

  depositAll() {
    this.depositAllOres();
    this.depositAllProducts();
  }

  upgradeDepot() {
    const currentTier = this.depot.tier || 1;
    const nextTierData = DEPOT_TIERS.find(t => t.tier === currentTier + 1);
    if (!nextTierData) {
      this.scene.events.emit('notify', 'Depot hat bereits die maximale Ausbaustufe erreicht!');
      return;
    }

    if (this.player.cash < nextTierData.costCash) {
      this.scene.events.emit('notify', `Nicht genug Geld! Benötigt: €${nextTierData.costCash}`);
      return;
    }

    if (nextTierData.costComp) {
      for (const [compKey, need] of Object.entries(nextTierData.costComp)) {
        if ((this.player.components[compKey] || 0) < need) {
          this.scene.events.emit('notify', `Fehlendes Bauteil für Ausbau: ${need}x ${compKey}`);
          return;
        }
      }
      for (const [compKey, need] of Object.entries(nextTierData.costComp)) {
        this.player.components[compKey] -= need;
      }
    }

    this.player.cash -= nextTierData.costCash;
    this.depot.tier = nextTierData.tier;
    this.depot.capacity = nextTierData.capacity;

    this.updateBuildingVisuals();
    soundFx.playUpgrade();
    this.renderDepotModal();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `🎉 Depot ausgebaut auf Stufe ${this.depot.tier} (${this.depot.capacity} Plätze)!`);
  }

  // =========================================================
  // 2. STEINSAMMLER / STEINFORSCHER (IM BÜRO INTEGRIERT)
  // =========================================================
  openGeologistModal() {
    if (this.scene?.hud?.missionsModal) {
      this.scene.hud.missionsModal.open('geologist');
    }
  }

  openMarsHqModal() {
    if (this.scene?.hud?.missionsModal) {
      this.scene.hud.missionsModal.open('missions', 'pda');
    }
  }

  // =========================================================
  // 3. TECH-LABOR (KOMPLEXES UPGRADE-SYSTEM OHNE FILTERLEISTE)
  // =========================================================
  openLabModal(tab = null) {
    const p = this.player;
    if (tab && ['vehicle', 'infrastructure', 'infra'].includes(tab)) {
      this.activeLabTab = tab === 'infra' ? 'infrastructure' : tab;
    }
    if (!this.activeLabTab) this.activeLabTab = 'vehicle';
    const activeLabTab = this.activeLabTab;

    const labTabs = [
      { id: 'vehicle', label: 'Bohrfahrzeug-Module', icon: 'wrench' },
      { id: 'infrastructure', label: 'Infrastruktur', icon: 'package' }
    ];

    const tabNavHtml = `
      <div class="register-tab-bar">
        ${labTabs.map(t => {
          const isActive = activeLabTab === t.id;
          return `
            <button class="register-tab lab-tab-btn ${isActive ? 'active' : ''}" data-tab="${t.id}">
              ${icon(t.icon, '', 14)}
              <span>${t.label}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    const earthMax = 10;
    const vehicleTracks = [
      {
        id: 'tank',
        title: 'TREIBSTOFF-TANK',
        iconName: 'fuel',
        currentTier: Math.min(earthMax, p.researchedTankTier || p.tankTier || 1),
        installedTier: Math.min(earthMax, p.tankTier || 1),
        maxTier: earthMax,
        tiers: TANK_TIERS.slice(0, earthMax),
        apply: (tier) => {
          p.researchedTankTier = tier;
        }
      },
      {
        id: 'hull',
        title: 'PANZERUNG',
        iconName: 'shield-cog',
        currentTier: Math.min(earthMax, p.researchedHullTier || p.hullTier || 1),
        installedTier: Math.min(earthMax, p.hullTier || 1),
        maxTier: earthMax,
        tiers: HULL_TIERS.slice(0, earthMax),
        apply: (tier) => {
          p.researchedHullTier = tier;
        }
      },
      {
        id: 'drill',
        title: 'BOHRKOPF',
        iconName: 'pickaxe',
        currentTier: Math.min(earthMax, p.researchedDrillTier || p.drillTier || 1),
        installedTier: Math.min(earthMax, p.drillTier || 1),
        maxTier: earthMax,
        tiers: DRILL_DATA.slice(0, earthMax),
        apply: (tier) => {
          p.researchedDrillTier = tier;
        }
      },
      {
        id: 'engine',
        title: 'ANTRIEB',
        iconName: 'zap',
        currentTier: Math.min(earthMax, p.researchedEngineTier || p.engineTier || 1),
        installedTier: Math.min(earthMax, p.engineTier || 1),
        maxTier: earthMax,
        tiers: ENGINE_TIERS.slice(0, earthMax),
        apply: (tier) => {
          p.researchedEngineTier = tier;
        }
      },
      {
        id: 'cargo',
        title: 'FRACHTRAUM',
        iconName: 'container',
        currentTier: Math.min(earthMax, p.researchedCargoTier || p.cargoTier || 1),
        installedTier: Math.min(earthMax, p.cargoTier || 1),
        maxTier: earthMax,
        tiers: CARGO_TIERS.slice(0, earthMax),
        apply: (tier) => {
          p.researchedCargoTier = tier;
        }
      },
      {
        id: 'sensor',
        title: 'RADAR',
        iconName: 'radio',
        currentTier: Math.min(earthMax, p.researchedSensorTier || p.sensorTier || 1),
        installedTier: Math.min(earthMax, p.sensorTier || 1),
        maxTier: earthMax,
        tiers: SENSOR_TIERS.slice(0, earthMax),
        apply: (tier) => {
          p.researchedSensorTier = tier;
        }
      }
    ];

    const infraTracks = [
      {
        id: 'tnt',
        title: 'SPRENGTECHNIK',
        iconName: 'flame',
        currentTier: Math.min(5, p.researchedTnt || 0),
        installedTier: Math.min(5, p.researchedTnt || 0),
        maxTier: 5,
        tiers: [
          {
            tier: 1,
            name: 'Dynamit-Sprengsatz Stufe 1',
            stat: '3x3 Feld',
            cost: 850,
            level: 1,
            comp: { key: 'iron_tube', name: 'Stahl-Rohr', count: 1 },
            desc: 'Erforscht die kontrollierte Gesteinssprengung per Fernzünder. Schaltet Dynamit im Hangar (Ausrüstung) frei.'
          },
          {
            tier: 2,
            name: 'Verstärkte Ladung Stufe 2',
            stat: '5x5 Feld',
            cost: 2800,
            level: 2,
            comp: { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1 },
            desc: 'Kompaktierter Sprengstoff vergrößert den zentrierten Explosionsradius auf ein 5x5-Feld.'
          },
          {
            tier: 3,
            name: 'Hohlladungs-Sprengstoff Stufe 3',
            stat: '7x7 Feld',
            cost: 7500,
            level: 3,
            comp: { key: 'silver_coil', name: 'Silber-Spule', count: 1 },
            desc: 'Gerichtete Detonationswellen sprengen gigantische 7x7-Kavernen in den Fels.'
          },
          {
            tier: 4,
            name: 'Seismische Megaladung Stufe 4',
            stat: '9x9 Feld',
            cost: 18000,
            level: 4,
            comp: { key: 'crystal_lens', name: 'Kristall-Linse', count: 1 },
            desc: 'Maximale seismische Sprengkraft bis 9x9 Kacheln für massive Durchbrüche im tiefsten Gestein.'
          },
          {
            tier: 5,
            name: 'Thermo-Kavitationsladung Stufe 5',
            stat: '11x11 Feld',
            cost: 42000,
            level: 5,
            comp: { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1 },
            desc: 'Hochenergetische Implosions-Kavitation sprengt ein gewaltiges 11x11-Feld im Gestein frei.'
          }
        ],
        apply: (tier) => {
          p.researchedTnt = tier;
        }
      },
      {
        id: 'emergency_gear',
        title: 'NOTFALL-EXPEDITIONSAUSRÜSTUNG',
        iconName: 'package',
        currentTier: p.researchedEmergency || 0,
        installedTier: p.researchedEmergency || 0,
        maxTier: 1,
        tiers: [
          {
            tier: 1,
            name: 'Notfall-Expeditionsset',
            stat: '+20L / +40HP',
            cost: 550,
            level: 1,
            comp: null,
            desc: 'Schaltet Notfall-Treibstoffkanister und Feld-Reparatur-Kits im Hangar (Ausrüstung) frei.'
          }
        ],
        apply: (tier) => {
          p.researchedEmergency = tier;
        }
      },
      {
        id: 'repeater',
        title: 'VEIN-LINK FUNK-REPEATER',
        iconName: 'router',
        currentTier: p.researchedRepeater || 1,
        installedTier: p.researchedRepeater || 1,
        maxTier: REPEATER_TIERS.length,
        tiers: REPEATER_TIERS,
        apply: (tier) => {
          p.researchedRepeater = tier;
        }
      },
      {
        id: 'station_tube',
        title: 'UNTERTAGE-ERZFÖRDERSCHÄCHTE',
        iconName: 'conveyor-belt',
        currentTier: p.researchedStationTube || 0,
        installedTier: p.researchedStationTube || 0,
        maxTier: 3,
        tiers: [
          {
            tier: 1,
            name: 'Förderschacht (Schicht 1 & 2)',
            stat: '0–180m',
            cost: 850,
            level: 1,
            comp: { key: 'iron_tube', name: 'Stahl-Rohr', count: 1 },
            desc: 'Schaltet pneumatische Förderschächte für Schicht 1 & 2 im Hangar (Ausrüstung) frei.'
          },
          {
            tier: 2,
            name: 'Förderschacht (Schicht 3 & 4)',
            stat: '180–950m',
            cost: 3600,
            level: 2,
            comp: { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1 },
            desc: 'Schaltet druckfeste Förderschächte für Schicht 3 & 4 im Hangar (Ausrüstung) frei.'
          },
          {
            tier: 3,
            name: 'Förderschacht (Schicht 5)',
            stat: '>950m',
            cost: 15000,
            level: 4,
            comp: { key: 'crystal_lens', name: 'Kristall-Linse', count: 1 },
            desc: 'Schaltet Tiefen-Förderschächte für Urgestein (>950m) im Hangar (Ausrüstung) frei.'
          }
        ],
        apply: (tier) => {
          p.researchedStationTube = tier;
        }
      },
      {
        id: 'station_fuel',
        title: 'UNTERTAGE-TANKANLAGEN',
        iconName: 'fuel',
        currentTier: p.researchedStationFuel || 0,
        installedTier: p.researchedStationFuel || 0,
        maxTier: 3,
        tiers: [
          {
            tier: 1,
            name: 'Tankanlage (Schicht 1 & 2)',
            stat: '0–180m',
            cost: 950,
            level: 1,
            comp: { key: 'iron_tube', name: 'Stahl-Rohr', count: 1 },
            desc: 'Schaltet Untertage-Tankanlagen für Schicht 1 & 2 im Hangar (Ausrüstung) frei.'
          },
          {
            tier: 2,
            name: 'Tankanlage (Schicht 3 & 4)',
            stat: '180–950m',
            cost: 4800,
            level: 2,
            comp: { key: 'silver_coil', name: 'Silber-Spule', count: 1 },
            desc: 'Schaltet Hochdruck-Tankanlagen für Schicht 3 & 4 im Hangar (Ausrüstung) frei.'
          },
          {
            tier: 3,
            name: 'Tankanlage (Schicht 5)',
            stat: '>950m',
            cost: 18500,
            level: 4,
            comp: { key: 'crystal_lens', name: 'Kristall-Linse', count: 1 },
            desc: 'Schaltet thermo-resistente Tankanlagen für Urgestein (>950m) im Hangar (Ausrüstung) frei.'
          }
        ],
        apply: (tier) => {
          p.researchedStationFuel = tier;
        }
      }
    ];

    const tracks = activeLabTab === 'infrastructure' ? infraTracks : vehicleTracks;

    // Feste Kategorien mit Segmented Progress Bar
    let cardsHtml = '<div class="tech-lab-categories" style="display: flex; flex-direction: column; gap: 14px;">';

    tracks.forEach((track) => {
      const currentTierData = track.currentTier > 0 ? track.tiers[track.currentTier - 1] : { stat: 'Nicht erforscht' };
      const hasNext = track.currentTier < track.maxTier;
      const nextTier = hasNext ? track.tiers[track.currentTier] : null;

      // Segmented Progress Bar (saubere Blöcke ohne umbrechenden Text)
      let segmentsHtml = '<div class="segmented-progress-bar">';
      for (let s = 1; s <= track.maxTier; s++) {
        if (s <= track.currentTier) {
          segmentsHtml += `
            <div class="seg-step completed${s === track.currentTier ? ' current' : ''}">
              <span><span class="step-label">Stufe </span>${s}</span>
            </div>
          `;
        } else if (s === track.currentTier + 1) {
          segmentsHtml += `
            <div class="seg-step active">
              <span><span class="step-label">Stufe </span>${s}</span>
            </div>
          `;
        } else {
          segmentsHtml += `
            <div class="seg-step locked">
              <span><span class="step-label">Stufe </span>${s}</span>
            </div>
          `;
        }
      }
      segmentsHtml += '</div>';

      // Nächste Stufe Details & Kauf-Button
      let actionHtml = '';
      if (hasNext && nextTier) {
        const isLevelMet = p.level >= nextTier.level;
        const canAffordCash = p.cash >= nextTier.cost;

        let canAffordComp = true;
        if (nextTier.comp) {
          const haveComp = p.components[nextTier.comp.key] || 0;
          if (haveComp < nextTier.comp.count) canAffordComp = false;
        }

        const canBuy = isLevelMet && canAffordCash && canAffordComp;
        const compIconName = nextTier.comp ? (COMPONENT_ICONS[nextTier.comp.key] || 'box') : 'box';
        const haveComp = nextTier.comp ? (p.components[nextTier.comp.key] || 0) : 0;
        const compBadge = nextTier.comp ? `
          <span style="background: rgba(192, 132, 252, 0.12); border: 1px solid ${haveComp >= nextTier.comp.count ? 'rgba(192, 132, 252, 0.3)' : 'rgba(239, 68, 68, 0.4)'}; color: ${haveComp >= nextTier.comp.count ? '#c084fc' : '#ef4444'}; font-weight: 700; font-size: 11px; padding: 2px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;">
            ${icon(compIconName, '', 12)} ${nextTier.comp.count}x ${nextTier.comp.name} (${haveComp}/${nextTier.comp.count})
          </span>
        ` : '';

        const levelBadge = !isLevelMet ? `
          <span style="background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.3); color: #ef4444; font-weight: 700; font-size: 11px; padding: 2px 6px; border-radius: 4px; white-space: nowrap;">
            Lv. ${nextTier.level}
          </span>
        ` : '';

        const costBadge = `
          <span style="background: rgba(251, 191, 36, 0.12); border: 1px solid ${canAffordCash ? 'rgba(251, 191, 36, 0.3)' : 'rgba(239, 68, 68, 0.4)'}; color: ${canAffordCash ? '#fbbf24' : '#ef4444'}; font-weight: 800; font-size: 11.5px; padding: 2px 8px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 3px; width: 100%; box-sizing: border-box; white-space: nowrap;">
            ${icon('coins', '', 11)} €${nextTier.cost}
          </span>
        `;

        actionHtml = `
          <div class="cat-action-row" style="margin-top: 8px; display: flex; align-items: center; justify-content: space-between; background: rgba(18, 20, 23,0.6); padding: 7px 12px; border-radius: 8px; gap: 8px; box-sizing: border-box; flex-wrap: nowrap; min-height: 44px;">
            <!-- Linke Seite: Name, Stat, Level und Komponenten -->
            <div style="display: flex; align-items: center; gap: 8px; flex: 1 1 auto; min-width: 0; flex-wrap: nowrap;">
              <strong style="color: #f8fafc; font-size: 12.5px; white-space: nowrap; flex-shrink: 0; width: 205px; min-width: 205px;">${nextTier.name}</strong>
              <span style="background: rgba(250, 149, 73, 0.15); border: 1px solid rgba(250, 149, 73, 0.3); color: #FA9549; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 6px; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; width: 78px; min-width: 78px; text-align: center; justify-content: center; display: inline-flex;">
                ${nextTier.stat}
              </span>
              <div style="flex-shrink: 0; white-space: nowrap;">
                ${levelBadge}
              </div>
              <div style="display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0; white-space: nowrap;">
                ${compBadge}
              </div>
            </div>

            <!-- Rechte Seite: Preis und Erforschen-Button -->
            <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
              <div style="flex-shrink: 0; white-space: nowrap;">
                ${costBadge}
              </div>
              <div style="width: 105px; min-width: 105px; flex-shrink: 0;">
                <button class="btn-buy" id="btn-buy-track-${track.id}" ${canBuy ? '' : 'disabled'} style="width: 100%; height: 30px; padding: 0 6px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; box-sizing: border-box;">
                  ${icon('cpu', '', 12)}
                  <span>Erforschen</span>
                </button>
              </div>
            </div>
          </div>
        `;
      } else {
        actionHtml = `
          <div class="cat-action-row" style="margin-top: 8px; display: flex; align-items: center; justify-content: space-between; background: rgba(18, 20, 23,0.6); padding: 7px 12px; border-radius: 8px; gap: 8px; box-sizing: border-box; flex-wrap: nowrap; min-height: 44px;">
            <div style="flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
              <strong style="color: #10b981; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;">${icon('award', '', 14)} Vollständig erforscht</strong>
            </div>
            <div style="width: 105px; min-width: 105px; flex-shrink: 0; display: flex; align-items: center; justify-content: flex-end; margin-left: auto;">
              <span style="font-size: 11px; color: #10b981; font-weight: 700; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.3); padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; width: 100%; box-sizing: border-box; white-space: nowrap;">MAX</span>
            </div>
          </div>
        `;
      }

      cardsHtml += `
        <div class="tech-category-card" id="cat-block-${track.id}">
          <div class="cat-header-row" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <div class="cat-title-wrap" style="display: flex; align-items: center; gap: 8px; font-weight: 700;">
              ${icon(track.iconName, '', 16)}
              <span>${track.title}</span>
            </div>
            <div class="cat-status-pill" style="font-size: 11px; color: #94a3b8; display: flex; align-items: center; gap: 8px;">
              <span>Erforscht: Stufe ${track.currentTier}/${track.maxTier} • <strong style="color: ${track.currentTier > 0 ? '#10b981' : '#94a3b8'};">${currentTierData.stat}</strong></span>
            </div>
          </div>

          ${segmentsHtml}
          ${actionHtml}
        </div>
      `;
    });
    cardsHtml += '</div>';

    const fullContent = `
      <div class="register-tab-container" style="display: flex; flex-direction: column; max-width: 760px; margin: 0 auto; width: 100%; box-sizing: border-box; padding: 0 4px 50px 4px; gap: 0 !important; row-gap: 0 !important;">
        ${tabNavHtml}
        <div class="register-tab-panel">
          ${cardsHtml}
        </div>
      </div>
    `;
    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('microscope', '', 18)}
        <span>LABOR</span>
      </div>
    `, fullContent);

    // Tab-Buttons Event Listener
    const modalBody = this.modalBodyEl;
    if (modalBody) {
      modalBody.querySelectorAll('.lab-tab-btn').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const tab = btn.getAttribute('data-tab');
          if (tab) {
            this.activeLabTab = tab;
            this.openLabModal();
          }
        };
      });
    }

    // Kauf-Buttons Event Listener
    tracks.forEach((track) => {
      const btn = document.getElementById(`btn-buy-track-${track.id}`);
      if (btn) {
        const nextTier = track.tiers[track.currentTier];
        btn.onclick = () => {
          let hasComp = true;
          if (nextTier.comp) {
            hasComp = (p.components[nextTier.comp.key] || 0) >= nextTier.comp.count;
          }

          if (p.cash >= nextTier.cost && p.level >= nextTier.level && hasComp) {
            p.cash -= nextTier.cost;
            if (nextTier.comp) {
              p.components[nextTier.comp.key] -= nextTier.comp.count;
            }
            track.apply(track.currentTier + 1);
            this.updateBuildingVisuals();
            soundFx.playPurchase();
            this.openLabModal();

            let notifyMsg = `Bauplan für ${nextTier.name} erforscht! Im HANGAR montieren.`;
            if (track.id === 'tnt') notifyMsg = `Sprengtechnik (${nextTier.name}) erforscht! Jetzt im Hangar (Ausrüstung) erhältlich.`;
            else if (track.id === 'emergency_gear') notifyMsg = `Notfall-Versorgung (${nextTier.name}) erforscht! Jetzt im Hangar (Ausrüstung) erhältlich.`;
            else if (track.id === 'repeater') notifyMsg = `VEIN-Link Repeater (${nextTier.name}) erforscht! Funkradius jetzt ${nextTier.stat}.`;
            else if (track.id === 'station_tube') notifyMsg = `Förderschächte (${nextTier.name}) erforscht! Jetzt im Hangar (Ausrüstung) erhältlich.`;
            else if (track.id === 'station_fuel') notifyMsg = `Tankanlagen (${nextTier.name}) erforscht! Jetzt im Hangar (Ausrüstung) erhältlich.`;
            this.scene.events.emit('notify', notifyMsg);
          }
        };
      }
    });
  }

  // =========================================================
  // 4. KAUFBARE NEUBAUTEN (BAUPLATZ-SYSTEM)
  // =========================================================
  openBuildModal(pb) {
    const p = this.player;
    if (pb.levelReq && (p.level || 1) < pb.levelReq) {
      this.scene.hud?.showToast(`🔒 SPERRGEBIET: Zutritt strengstens untersagt! Dieses Areal ist geheim und wird erst ab Fahrer-Level ${pb.levelReq} freigegeben.`, 'warning');
      soundFx.playError?.();
      return;
    }
    const canAffordCash = p.cash >= pb.costCash;

    let canAffordComp = true;
    let reqCompsHtml = [];
    for (const [key, count] of Object.entries(pb.costComp)) {
      const have = p.components[key] || 0;
      if (have < count) canAffordComp = false;
      const cName = COMPONENT_DATA[key]?.name || key;
      const compIcon = COMPONENT_ICONS[key] || 'box';
      const isMet = have >= count;
      reqCompsHtml.push(`
        <span style="background: ${isMet ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)'}; border: 1px solid ${isMet ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-size: 11.5px; font-weight: 700; padding: 4px 9px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
          ${icon(compIcon, '', 13)} ${cName}: <span style="font-variant-numeric: tabular-nums;">${have}/${count}</span>
        </span>
      `);
    }

    const canBuild = canAffordCash && canAffordComp;

    const content = `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <p style="font-size: 13px; color: var(--text-muted); line-height: 1.5;">
          ${pb.desc}
        </p>

        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
          <strong style="color: #f8fafc; font-size: 12px; text-transform: uppercase;">Baukosten:</strong>
          <div style="font-size: 13px; display: flex; align-items: center; gap: 6px;">
            <span style="color: #94a3b8;">Finanzierung:</span>
            <strong style="color: ${canAffordCash ? '#fbbf24' : '#f87171'};">€${pb.costCash.toLocaleString('de-DE')}</strong>
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <span style="color: #94a3b8; font-size: 12px;">Benötigte Bauteile:</span>
            <div style="display: flex; flex-wrap: wrap; gap: 6px;">
              ${reqCompsHtml.join('')}
            </div>
          </div>
        </div>

        <button id="btn-construct-building" class="btn-buy btn-lg" ${canBuild ? '' : 'disabled'} style="width: 100%;">
          ${icon('wrench', '', 14)}
          <span>${canBuild ? `${pb.title} JETZT ERRICHTEN` : 'RESSOURCEN FEHLEN'}</span>
        </button>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('wrench', '', 18)}
        <span>BAUVORHABEN: ${pb.title}</span>
      </div>
    `, content);

    const btnConstruct = document.getElementById('btn-construct-building');
    if (btnConstruct) {
      btnConstruct.onclick = () => {
        if (!canBuild) return;

        p.cash -= pb.costCash;
        for (const [key, count] of Object.entries(pb.costComp)) {
          p.components[key] -= count;
        }

        pb.isBuilt = true;
        pb.tier = 1;
        pb.sprite.setTexture(pb.spriteKey);
        pb.textLabel.setText(pb.label || pb.title);
        pb.textLabel.setColor('#ffffff');

        soundFx.playPurchase();
        this.closeModal();
        this.scene.events.emit('notify', `${pb.title} erfolgreich errichtet und in Betrieb genommen!`);
      };
    }
  }

  // 4a. Drohnen-Hangar Modal
  openDroneModal() {
    const pb = this.purchasableBuildings.find(b => b.id === 'drone_hangar');
    const curTier = Math.max(1, Math.min(3, pb.tier || 1));
    const tiers = PURCHASABLE_BUILDING_TIERS.drone_hangar;
    const curData = tiers[curTier - 1];
    const hasNext = curTier < 3;
    const nextData = hasNext ? tiers[curTier] : null;

    const ores = pb.storedOres || [];
    let oreList = ores.map(o => `<span style="background: rgba(255,255,255,0.08); padding: 3px 8px; border-radius: 6px; font-size: 12px; display: inline-flex; align-items: center; gap: 5px;">${oreIcon(o, 13)} ${ORE_DATA[o]?.name || o}</span>`).join(' ');
    if (ores.length === 0) oreList = '<span style="color: #94a3b8; font-style: italic;">Drohnen schürfen aktuell unter Tage...</span>';

    // Upgrade-Bedingungen prüfen
    let canAffordUpgrade = false;
    let upgradeCompsHtml = [];
    if (nextData) {
      const canAffordCash = this.player.cash >= nextData.costCash;
      let canAffordComps = true;
      for (const [key, count] of Object.entries(nextData.costComp)) {
        const have = this.player.components[key] || 0;
        if (have < count) canAffordComps = false;
        const cName = COMPONENT_DATA[key]?.name || key;
        const compIcon = COMPONENT_ICONS[key] || 'box';
        const isMet = have >= count;
        upgradeCompsHtml.push(`
          <span style="background: ${isMet ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)'}; border: 1px solid ${isMet ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">
            ${icon(compIcon, '', 12)} ${cName}: <span style="font-variant-numeric: tabular-nums;">${have}/${count}</span>
          </span>
        `);
      }
      canAffordUpgrade = canAffordCash && canAffordComps;
    }

    const content = `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <!-- Aktueller Status & Stufen-Badge -->
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 6px;">
            <span style="font-size: 11px; color: #FA9549; font-weight: 800; background: rgba(250, 149, 73, 0.15); border: 1px solid rgba(250, 149, 73, 0.3); padding: 2px 8px; border-radius: 6px;">Stufe ${curTier}/3: ${curData.name}</span>
          </div>
          <span style="font-size: 11.5px; color: #94a3b8; font-weight: 600;">
            ${curData.drones}x Drohne(n) &bull; Zyklus: ${curData.intervalSec}s &bull; Silo: ${curData.capacity}
          </span>
        </div>

        <p style="font-size: 12.5px; color: var(--text-muted); line-height: 1.45; margin: 0;">
          ${curData.desc}
        </p>

        <!-- Silo & Funde -->
        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <strong style="color: #f8fafc; font-size: 12px; text-transform: uppercase;">Eingelagerte Drohnen-Funde:</strong>
            <span style="font-size: 11.5px; font-weight: 700; color: ${ores.length >= curData.capacity ? '#ef4444' : '#FA9549'}; font-variant-numeric: tabular-nums;">
              ${ores.length} / ${curData.capacity} Erze
            </span>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 6px; min-height: 28px;">
            ${oreList}
          </div>
          <button id="btn-collect-drone-ores" class="btn-buy btn-lg" ${ores.length === 0 ? 'disabled' : ''} style="width: 100%; margin-top: 4px;">
            ${icon('container', '', 14)}
            <span>${ores.length > 0 ? `ALLE FUNDE (${ores.length}) INS FAHRZEUG ÜBERTRAGEN` : 'SILO IST AKTUELL LEER'}</span>
          </button>
        </div>

        <!-- Ausbau-Sektion -->
        ${hasNext ? `
          <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(250, 149, 73, 0.25); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 10px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <strong style="color: #FA9549; font-size: 12px; text-transform: uppercase; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('chevrons-up', '', 14)} Nächster Ausbau: Stufe ${nextData.tier} (${nextData.name})
              </strong>
            </div>
            <p style="font-size: 11.5px; color: #94a3b8; line-height: 1.4; margin: 0;">
              ${nextData.desc}
            </p>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div style="font-size: 12.5px; display: flex; align-items: center; gap: 6px;">
                <span style="color: #94a3b8;">Kosten:</span>
                <strong style="color: ${this.player.cash >= nextData.costCash ? '#fbbf24' : '#f87171'};">€${nextData.costCash.toLocaleString('de-DE')}</strong>
              </div>
              <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                ${upgradeCompsHtml.join('')}
              </div>
            </div>
            <button id="btn-upgrade-drone-hangar" class="btn-buy" ${canAffordUpgrade ? '' : 'disabled'} style="width: 100%; height: 34px; font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${icon('arrow-up-circle', '', 14)}
              <span>DROHNEN-HANGAR AUF STUFE ${nextData.tier} AUSBAUEN</span>
            </button>
          </div>
        ` : `
          <div style="background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 8px; padding: 10px; text-align: center; font-size: 12px; color: #34d399; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
            ${icon('check-circle', '', 15)} Maximale Ausbaustufe 3 erreicht (Quanten-Drohnenmatrix aktiv)
          </div>
        `}
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('bot', '', 18)}
        <span>DROHNEN-HANGAR</span>
      </div>
    `, content);

    const btnCollect = document.getElementById('btn-collect-drone-ores');
    if (btnCollect) {
      btnCollect.onclick = () => {
        let moved = 0;
        while (pb.storedOres.length > 0 && !this.player.isCargoFull) {
          const ore = pb.storedOres.shift();
          this.player.cargo.push(ore);
          moved++;
        }
        soundFx.playPurchase();
        this.openDroneModal();
        this.scene.events.emit('notify', `${moved} Erze aus dem Drohnen-Hangar übernommen!`);
      };
    }

    const btnUpgrade = document.getElementById('btn-upgrade-drone-hangar');
    if (btnUpgrade) {
      btnUpgrade.onclick = () => this.upgradePurchasableBuilding('drone_hangar');
    }
  }

  // 4b. Geothermie-Kraftwerk Modal
  openPowerplantModal() {
    const pb = this.purchasableBuildings.find(b => b.id === 'powerplant');
    const curTier = Math.max(1, Math.min(3, pb.tier || 1));
    const tiers = PURCHASABLE_BUILDING_TIERS.powerplant;
    const curData = tiers[curTier - 1];
    const hasNext = curTier < 3;
    const nextData = hasNext ? tiers[curTier] : null;
    const totalAcc = pb.accumulatedCash || 0;

    // Upgrade-Bedingungen prüfen
    let canAffordUpgrade = false;
    let upgradeCompsHtml = [];
    if (nextData) {
      const canAffordCash = this.player.cash >= nextData.costCash;
      let canAffordComps = true;
      for (const [key, count] of Object.entries(nextData.costComp)) {
        const have = this.player.components[key] || 0;
        if (have < count) canAffordComps = false;
        const cName = COMPONENT_DATA[key]?.name || key;
        const compIcon = COMPONENT_ICONS[key] || 'box';
        const isMet = have >= count;
        upgradeCompsHtml.push(`
          <span style="background: ${isMet ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)'}; border: 1px solid ${isMet ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">
            ${icon(compIcon, '', 12)} ${cName}: <span style="font-variant-numeric: tabular-nums;">${have}/${count}</span>
          </span>
        `);
      }
      canAffordUpgrade = canAffordCash && canAffordComps;
    }

    const content = `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <!-- Aktueller Status & Stufen-Badge -->
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 6px;">
            <span style="font-size: 11px; color: #f59e0b; font-weight: 800; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.3); padding: 2px 8px; border-radius: 6px;">Stufe ${curTier}/3: ${curData.name}</span>
          </div>
          <span style="font-size: 12px; color: #34d399; font-weight: 800;">
            +€${curData.cashPerTick} alle 8s
          </span>
        </div>

        <p style="font-size: 12.5px; color: var(--text-muted); line-height: 1.45; margin: 0;">
          ${curData.desc}
        </p>

        <!-- Energie & Ertrag Info-Card -->
        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div>
              <strong style="color: #10b981; font-size: 12.5px; display: block;">STROMERZEUGUNG AKTIV</strong>
              <span style="font-size: 11px; color: #94a3b8;">Einspeisung: +€${curData.cashPerTick} / 8s ins Basis-Netz</span>
            </div>
            <span style="font-size: 12px; font-weight: 800; color: #fbbf24;">Gesamt: €${totalAcc.toLocaleString('de-DE')}</span>
          </div>
          <div style="background: rgba(250, 149, 73, 0.1); border: 1px solid rgba(250, 149, 73, 0.25); border-radius: 6px; padding: 8px 10px; font-size: 11.5px; color: #FA9549; display: flex; align-items: center; gap: 6px;">
            ${icon('zap', '', 13)}
            <span>Starkstrom-Booster: <strong>${curData.fuelMult}x</strong> Tank- & <strong>${curData.repairMult}x</strong> Reparatur-Geschwindigkeit im Hangar!</span>
          </div>
        </div>

        <!-- Ausbau-Sektion -->
        ${hasNext ? `
          <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(245, 158, 11, 0.25); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 10px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <strong style="color: #f59e0b; font-size: 12px; text-transform: uppercase; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('chevrons-up', '', 14)} Nächster Ausbau: Stufe ${nextData.tier} (${nextData.name})
              </strong>
            </div>
            <p style="font-size: 11.5px; color: #94a3b8; line-height: 1.4; margin: 0;">
              ${nextData.desc}
            </p>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div style="font-size: 12.5px; display: flex; align-items: center; gap: 6px;">
                <span style="color: #94a3b8;">Kosten:</span>
                <strong style="color: ${this.player.cash >= nextData.costCash ? '#fbbf24' : '#f87171'};">€${nextData.costCash.toLocaleString('de-DE')}</strong>
              </div>
              <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                ${upgradeCompsHtml.join('')}
              </div>
            </div>
            <button id="btn-upgrade-powerplant" class="btn-buy" ${canAffordUpgrade ? '' : 'disabled'} style="width: 100%; height: 34px; font-size: 12px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${icon('arrow-up-circle', '', 14)}
              <span>KRAFTWERK AUF STUFE ${nextData.tier} AUSBAUEN</span>
            </button>
          </div>
        ` : `
          <div style="background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 8px; padding: 10px; text-align: center; font-size: 12px; color: #34d399; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
            ${icon('check-circle', '', 15)} Maximale Ausbaustufe 3 erreicht (Quanten-Fusionskraftwerk aktiv)
          </div>
        `}
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('zap', '', 18)}
        <span>KRAFTWERK</span>
      </div>
    `, content);

    const btnUpgrade = document.getElementById('btn-upgrade-powerplant');
    if (btnUpgrade) {
      btnUpgrade.onclick = () => this.upgradePurchasableBuilding('powerplant');
    }
  }

  upgradePurchasableBuilding(buildingId) {
    const pb = this.purchasableBuildings.find(b => b.id === buildingId);
    if (!pb || !pb.isBuilt) return;

    const curTier = Math.max(1, Math.min(3, pb.tier || 1));
    if (curTier >= 3) return;

    const tiers = PURCHASABLE_BUILDING_TIERS[buildingId];
    if (!tiers) return;
    const nextTierData = tiers[curTier];
    if (!nextTierData) return;

    if (this.player.cash < nextTierData.costCash) return;
    for (const [key, count] of Object.entries(nextTierData.costComp)) {
      if (this.getAvailableCompCount(key) < count) return;
    }

    this.player.cash -= nextTierData.costCash;
    for (const [key, count] of Object.entries(nextTierData.costComp)) {
      this.consumeComponent(key, count);
    }

    pb.tier = curTier + 1;
    if (pb.textLabel) {
      pb.textLabel.setText(`${pb.label || pb.title} Lvl ${pb.tier}`);
    }

    soundFx.playPurchase();
    this.scene.events.emit('notify', `⚡ ${pb.title} auf Stufe ${pb.tier} (${nextTierData.name}) ausgebaut!`);

    if (buildingId === 'drone_hangar') {
      this.openDroneModal();
    } else if (buildingId === 'powerplant') {
      this.openPowerplantModal();
    }
  }

  // =========================================================
  // RAKETEN-STARTBASIS & PLANETEN-TRANSIT
  // =========================================================
  getAvailableTransitOres(isEarthDeparture) {
    const counts = {};
    for (const item of (this.player.cargo || [])) {
      if (typeof item === 'string') {
        counts[item] = (counts[item] || 0) + 1;
      }
    }
    const depot = isEarthDeparture ? (this.earthDepotOres || {}) : (this.marsDepotOres || {});
    for (const [key, count] of Object.entries(depot)) {
      if (count > 0) {
        counts[key] = (counts[key] || 0) + count;
      }
    }
    const currentSamples = this.player.waterSamples || 0;
    const depotSamples = isEarthDeparture ? (this.earthDepotWaterSamples || 0) : (this.marsDepotWaterSamples || 0);
    const totalSamples = currentSamples + depotSamples;
    if (totalSamples > 0) {
      counts['tile_mars_water_sample'] = totalSamples;
    }
    return counts;
  }

  getTransitManifestItemInfo(key) {
    if (key === 'tile_mars_water_sample') {
      return {
        name: 'Extraterrestrische Wasserprobe',
        iconHtml: `<i data-lucide="droplets" class="lucide-icon" style="width: 16px; height: 16px; color: #06b6d4;"></i>`,
        badge: 'UR-WASSER',
        badgeColor: '#06b6d4',
        desc: '€25.000 (Erzbörse Erde)'
      };
    }
    if (ORE_DATA[key]) {
      const data = ORE_DATA[key];
      return {
        name: data.name || key,
        iconHtml: oreIcon(key, 16),
        badge: data.isMars ? 'MARS-ERZ' : 'ERD-ERZ',
        badgeColor: data.isMars ? '#f87171' : '#38bdf8',
        desc: `Wert: €${data.value}`
      };
    }
    if (key.startsWith('bar_')) {
      const refinedName = getRefinedOreName(key);
      return {
        name: refinedName,
        iconHtml: itemDisplayIcon(key, 16),
        badge: 'BARREN',
        badgeColor: '#fbbf24',
        desc: 'Schmelzofen-Produkt'
      };
    }
    return {
      name: key,
      iconHtml: itemDisplayIcon(key, 16),
      badge: 'GUT',
      badgeColor: '#94a3b8',
      desc: ''
    };
  }

  renderRocketManifestSection(isEarthDeparture) {
    const available = this.getAvailableTransitOres(isEarthDeparture);
    const keys = Object.keys(available).sort((a, b) => {
      if (a === 'tile_mars_water_sample') return -1;
      if (b === 'tile_mars_water_sample') return 1;
      const vA = ORE_DATA[a]?.value || 0;
      const vB = ORE_DATA[b]?.value || 0;
      return vB - vA;
    });

    const totalAvailable = Object.values(available).reduce((s, v) => s + v, 0);

    let itemsContent = '';
    if (keys.length === 0) {
      itemsContent = `
        <div style="background: rgba(15, 23, 42, 0.45); border: 1px dashed rgba(255, 255, 255, 0.1); border-radius: 8px; padding: 16px; text-align: center; color: #94a3b8; font-size: 12px; line-height: 1.5;">
          ${icon('package', '', 15)} Keine Gesteine oder Erze auf diesem Planeten vorhanden.<br>
          <span style="color: #64748b; font-size: 11px;">Der Frachtraum startet leer ("nix dabei").</span>
        </div>
      `;
    } else {
      itemsContent = keys.map(k => {
        const total = available[k];
        const info = this.getTransitManifestItemInfo(k);
        return `
          <div class="manifest-row" data-key="${k}" style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 7px 10px; transition: border-color 0.15s ease;">
            <div style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1;">
              <div style="display: flex; align-items: center; justify-content: center; width: 26px; height: 26px; background: rgba(255, 255, 255, 0.05); border-radius: 6px; flex-shrink: 0;">
                ${info.iconHtml}
              </div>
              <div style="min-width: 0;">
                <div style="font-size: 12px; font-weight: 700; color: #f8fafc; display: flex; align-items: center; gap: 5px;">
                  <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${info.name}</span>
                  <span style="font-size: 9px; font-weight: 800; padding: 1px 4px; border-radius: 4px; background: ${info.badgeColor}20; color: ${info.badgeColor}; border: 1px solid ${info.badgeColor}40;">${info.badge}</span>
                </div>
                <div style="font-size: 10px; color: #94a3b8; font-family: monospace;">
                  Verfügbar: <strong style="color: #cbd5e1;">${total}</strong> Stk. ${info.desc ? `<span style="color: #64748b;">(${info.desc})</span>` : ''}
                </div>
              </div>
            </div>

            <!-- Stepper & Quick-Buttons: Standard ist 0! -->
            <div style="display: flex; align-items: center; gap: 3px; flex-shrink: 0;">
              <button type="button" class="btn-manifest-zero" data-key="${k}" style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); color: #94a3b8; border-radius: 5px; font-size: 10px; font-weight: 700; padding: 3px 6px; cursor: pointer;">0</button>
              <button type="button" class="btn-manifest-minus" data-key="${k}" style="background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.15); color: #cbd5e1; border-radius: 5px; font-size: 13px; font-weight: 700; width: 25px; height: 25px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">-</button>
              <input type="number" class="manifest-input" data-key="${k}" data-max="${total}" min="0" max="${total}" value="0" style="width: 46px; height: 25px; text-align: center; background: #0b1120; border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 5px; color: #38bdf8; font-family: monospace; font-size: 12px; font-weight: 800; padding: 0; box-sizing: border-box;" />
              <button type="button" class="btn-manifest-plus" data-key="${k}" style="background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.15); color: #cbd5e1; border-radius: 5px; font-size: 13px; font-weight: 700; width: 25px; height: 25px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">+</button>
              <button type="button" class="btn-manifest-max" data-key="${k}" style="background: rgba(56, 189, 248, 0.15); border: 1px solid rgba(56, 189, 248, 0.4); color: #38bdf8; border-radius: 5px; font-size: 10px; font-weight: 700; padding: 3px 6px; cursor: pointer;">Max</button>
            </div>
          </div>
        `;
      }).join('');
    }

    const planetTitle = isEarthDeparture ? 'Erde' : 'Mars';
    const planetTarget = isEarthDeparture ? 'Mars' : 'Erde';

    return `
      <!-- Gesteins- & Nutzlast-Manifest -->
      <div style="background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(56, 189, 248, 0.2); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 9px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <div>
            <div style="font-size: 12px; font-weight: 800; color: #f8fafc; display: flex; align-items: center; gap: 6px; text-transform: uppercase; letter-spacing: 0.5px;">
              ${icon('package', '', 14)} Frachtraum-Mitnahme
            </div>
            <div style="font-size: 11px; color: #94a3b8; margin-top: 2px;">
              Wähle Erze für den Flug zum ${planetTarget}. Rest bleibt im Depot (${planetTitle}).
            </div>
          </div>
          ${keys.length > 0 ? `
          <div style="display: flex; align-items: center; gap: 6px;">
            <button type="button" id="btn-manifest-select-all" style="background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.4); color: #34d399; font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 5px; cursor: pointer; display: flex; align-items: center; gap: 4px;">
              ${icon('check', '', 11)} Alle wählen
            </button>
            <button type="button" id="btn-manifest-select-none" style="background: rgba(148, 163, 184, 0.12); border: 1px solid rgba(148, 163, 184, 0.3); color: #cbd5e1; font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 5px; cursor: pointer; display: flex; align-items: center; gap: 4px;">
              ${icon('x', '', 11)} 0
            </button>
          </div>
          ` : `
          <span style="font-size: 10.5px; color: #64748b; font-family: monospace;">Depot leer</span>
          `}
        </div>

        <!-- Scrollbare Liste -->
        <div style="display: flex; flex-direction: column; gap: 6px; max-height: 180px; overflow-y: auto; padding-right: 4px;">
          ${itemsContent}
        </div>

        ${keys.length > 0 ? `
        <!-- Manifest Zusammenfassung -->
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px; padding: 7px 10px; background: rgba(11, 17, 32, 0.65); border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 6px;">
          <span style="color: #94a3b8;">
            Im Frachtraum: <strong id="manifest-sum-selected" style="color: #38bdf8; font-size: 12px; font-family: monospace;">0</strong> Stk.
          </span>
          <span style="color: #94a3b8;">
            Im Depot (${planetTitle}): <strong id="manifest-sum-depot" style="color: #4ade80; font-size: 12px; font-family: monospace;">${totalAvailable}</strong> Stk.
          </span>
        </div>
        ` : ''}
      </div>
    `;
  }

  setupRocketManifestListeners(isEarthDeparture) {
    const inputs = Array.from(document.querySelectorAll('.manifest-input'));
    const sumSelectedEl = document.getElementById('manifest-sum-selected');
    const sumDepotEl = document.getElementById('manifest-sum-depot');

    const updateTotals = () => {
      let selected = 0;
      let totalAll = 0;
      inputs.forEach(inp => {
        const max = parseInt(inp.dataset.max || '0', 10);
        let val = parseInt(inp.value || '0', 10);
        if (isNaN(val) || val < 0) val = 0;
        if (val > max) val = max;
        inp.value = val;
        selected += val;
        totalAll += max;
      });
      if (sumSelectedEl) sumSelectedEl.textContent = selected;
      if (sumDepotEl) sumDepotEl.textContent = Math.max(0, totalAll - selected);
    };

    inputs.forEach(inp => {
      inp.addEventListener('input', updateTotals);
      inp.addEventListener('change', updateTotals);
    });

    document.querySelectorAll('.btn-manifest-minus').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        const inp = document.querySelector(`.manifest-input[data-key="${k}"]`);
        if (inp) {
          const cur = parseInt(inp.value || '0', 10);
          inp.value = Math.max(0, cur - 1);
          updateTotals();
        }
      };
    });

    document.querySelectorAll('.btn-manifest-plus').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        const inp = document.querySelector(`.manifest-input[data-key="${k}"]`);
        if (inp) {
          const cur = parseInt(inp.value || '0', 10);
          const max = parseInt(inp.dataset.max || '0', 10);
          inp.value = Math.min(max, cur + 1);
          updateTotals();
        }
      };
    });

    document.querySelectorAll('.btn-manifest-zero').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        const inp = document.querySelector(`.manifest-input[data-key="${k}"]`);
        if (inp) {
          inp.value = 0;
          updateTotals();
        }
      };
    });

    document.querySelectorAll('.btn-manifest-max').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        const inp = document.querySelector(`.manifest-input[data-key="${k}"]`);
        if (inp) {
          inp.value = inp.dataset.max || '0';
          updateTotals();
        }
      };
    });

    const btnAll = document.getElementById('btn-manifest-select-all');
    if (btnAll) {
      btnAll.onclick = () => {
        inputs.forEach(inp => {
          inp.value = inp.dataset.max || '0';
        });
        updateTotals();
      };
    }

    const btnNone = document.getElementById('btn-manifest-select-none');
    if (btnNone) {
      btnNone.onclick = () => {
        inputs.forEach(inp => {
          inp.value = 0;
        });
        updateTotals();
      };
    }

    updateTotals();
  }

  applyRocketManifestSelection(isEarthDeparture) {
    const available = this.getAvailableTransitOres(isEarthDeparture);
    const inputs = Array.from(document.querySelectorAll('.manifest-input'));
    const selectedCounts = {};

    inputs.forEach(inp => {
      const k = inp.dataset.key;
      const max = parseInt(inp.dataset.max || '0', 10);
      let val = parseInt(inp.value || '0', 10);
      if (isNaN(val) || val < 0) val = 0;
      if (val > max) val = max;
      if (val > 0) {
        selectedCounts[k] = val;
      }
    });

    const newCargo = [];
    const remainingDepot = {};

    for (const [k, total] of Object.entries(available)) {
      if (k === 'tile_mars_water_sample') {
        const chosenSamples = selectedCounts[k] || 0;
        this.player.waterSamples = chosenSamples;
        const leftSamples = total - chosenSamples;
        if (isEarthDeparture) {
          this.earthDepotWaterSamples = leftSamples;
        } else {
          this.marsDepotWaterSamples = leftSamples;
        }
        continue;
      }

      const chosen = selectedCounts[k] || 0;
      for (let i = 0; i < chosen; i++) {
        newCargo.push(k);
      }
      const leftover = total - chosen;
      if (leftover > 0) {
        remainingDepot[k] = leftover;
      }
    }

    this.player.cargo = newCargo;
    if (isEarthDeparture) {
      this.earthDepotOres = remainingDepot;
    } else {
      this.marsDepotOres = remainingDepot;
    }
  }

  // =========================================================
  // RAKETEN-STARTBASIS & PLANETEN-TRANSIT
  // =========================================================
  openRocketBaseModal() {
    const p = this.player;
    const content = `
      <div style="display: flex; flex-direction: column; gap: 14px; width: 100%; box-sizing: border-box; text-align: left;">
        <!-- Status-Header -->
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(56, 189, 248, 0.2); border-radius: 10px;">
          <div style="display: flex; align-items: center; gap: 9px;">
            <span style="width: 8px; height: 8px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px #10b981; display: inline-block;"></span>
            <span style="font-size: 13px; font-weight: 700; color: #f8fafc;">Ariane 5 startklar</span>
          </div>
          <span style="font-size: 11px; color: #38bdf8; font-weight: 700; font-family: monospace;">Ziel: Mars</span>
        </div>

        <!-- Interaktives Nutzlast- & Gesteins-Manifest -->
        ${this.renderRocketManifestSection(true)}

        <!-- Start-Button -->
        <button id="btn-launch-to-mars" class="btn-buy btn-lg" style="width: 100%; background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%); border: 1px solid #38bdf8; font-size: 14px; padding: 13px 18px; font-weight: 800; letter-spacing: 0.8px; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 18px rgba(2, 132, 199, 0.4); cursor: pointer;">
          ${icon('rocket', '', 18)}
          <span>ZUM MARS STARTEN</span>
        </button>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('rocket', '', 18)}
        <span>RAKETEN-STARTBASIS</span>
      </div>
    `, content, 520);

    this.setupRocketManifestListeners(true);
    refreshIcons();

    const btnLaunch = document.getElementById('btn-launch-to-mars');
    if (btnLaunch) {
      btnLaunch.onclick = () => {
        this.applyRocketManifestSelection(true);
        this.closeModal();
        if (this.scene && this.scene.startInterplanetaryFlight) {
          this.scene.startInterplanetaryFlight('mars');
        }
      };
    }
  }

  // =========================================================
  // MARS-WELTRAUMHAFEN (TRANSIT ZURÜCK ZUR ERDE)
  // =========================================================
  openSpaceportModal() {
    const content = `
      <div style="display: flex; flex-direction: column; gap: 14px; width: 100%; box-sizing: border-box; text-align: left;">
        <!-- Status-Header -->
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(248, 113, 113, 0.2); border-radius: 10px;">
          <div style="display: flex; align-items: center; gap: 9px;">
            <span style="width: 8px; height: 8px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px #10b981; display: inline-block;"></span>
            <span style="font-size: 13px; font-weight: 700; color: #f8fafc;">Raumfähre startklar</span>
          </div>
          <span style="font-size: 11px; color: #60a5fa; font-weight: 700; font-family: monospace;">Ziel: Erde</span>
        </div>

        <!-- Interaktives Nutzlast- & Gesteins-Manifest -->
        ${this.renderRocketManifestSection(false)}

        <!-- Rückflug-Button -->
        <button id="btn-return-to-earth" class="btn-buy btn-lg" style="width: 100%; background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%); border: 1px solid #38bdf8; font-size: 14px; padding: 13px 18px; font-weight: 800; letter-spacing: 0.8px; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 18px rgba(2, 132, 199, 0.4); cursor: pointer;">
          ${icon('globe', '', 18)}
          <span>ZUR HEIMATBASIS ERDE FLIEGEN</span>
        </button>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('globe', '', 18)}
        <span>MARS-WELTRAUMHAFEN</span>
      </div>
    `, content, 520);

    this.setupRocketManifestListeners(false);
    refreshIcons();

    const btnReturn = document.getElementById('btn-return-to-earth');
    if (btnReturn) {
      btnReturn.onclick = () => {
        this.applyRocketManifestSelection(false);
        this.closeModal();
        if (this.scene && this.scene.startInterplanetaryFlight) {
          this.scene.startInterplanetaryFlight('earth');
        }
      };
    }
  }

  getMarsDepotItemCount(key) {
    if (key === 'tile_mars_water_sample') return this.marsDepotWaterSamples || 0;
    return (this.marsDepotOres?.[key] || 0) + (this.marsDepotProducts?.[key] || 0);
  }

  moveMarsDepotItem(key, direction, count = 1) {
    if (!this.marsDepotBuilt) return;
    if (key === 'tile_mars_water_sample') {
      if (direction === 'deposit') {
        if ((this.player.waterSamples || 0) < count) return;
        this.player.waterSamples -= count;
        this.marsDepotWaterSamples += count;
      } else {
        if (this.player.cargoCount + count > this.player.maxCargo || (this.marsDepotWaterSamples || 0) < count) return;
        this.marsDepotWaterSamples -= count;
        this.marsDepotWaterSamples = Math.max(0, this.marsDepotWaterSamples);
        this.player.waterSamples += count;
      }
      this.openMarsDepotModal();
      return;
    }

    if (direction === 'deposit') {
      const available = (this.player.cargo || []).filter(item => item === key).length;
      const accepted = Math.min(count, available, Math.max(0, this.getDepotCapacity() - this.getDepotTotalCount()));
      if (accepted <= 0) return;
      let remaining = accepted;
      this.player.cargo = this.player.cargo.filter(item => {
        if (item === key && remaining > 0) { remaining--; return false; }
        return true;
      });
      if (MARS_REFINED_ORES[key] || MARS_FACTORY_PRODUCTS[key]) this.marsDepotProducts[key] = (this.marsDepotProducts[key] || 0) + accepted;
      else this.marsDepotOres[key] = (this.marsDepotOres[key] || 0) + accepted;
    } else {
      const available = this.getMarsDepotItemCount(key);
      const accepted = Math.min(count, available, this.player.freeCargoSlots);
      if (accepted <= 0) return;
      if (MARS_REFINED_ORES[key] || MARS_FACTORY_PRODUCTS[key]) this.marsDepotProducts[key] -= accepted;
      else this.marsDepotOres[key] = (this.marsDepotOres[key] || 0) - accepted;
      for (let i = 0; i < accepted; i++) this.player.cargo.push(key);
    }
    if (this.scene.hud) this.scene.hud.update();
    this.openMarsDepotModal();
  }

  upgradeMarsDepot() {
    const current = this.marsDepotTier || 1;
    const next = MARS_DEPOT_TIERS.find(t => t.tier === current + 1);
    if (!next || this.player.cash < next.costCash) return;
    for (const [key, count] of Object.entries(next.costComp || {})) {
      if (this.getAvailableCompCount(key) < count) return;
    }
    this.player.cash -= next.costCash;
    for (const [key, count] of Object.entries(next.costComp || {})) this.consumeComponent(key, count);
    this.marsDepotTier = next.tier;
    soundFx.playUpgrade();
    this.openMarsDepotModal();
  }

  openMarsDepotModal() {
    if (!this.marsDepotBuilt) {
      const cost = 250000;
      const canBuild = this.player.cash >= cost;
      this.openModal(`<div style="display:flex;align-items:center;gap:8px">${icon('warehouse', '', 18)}<span>BAUVORHABEN: MARS-DEPOT</span></div>`, `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('warehouse', '', 16)} Hermes-Druckdepot</div><div class="cat-status-pill">€${cost.toLocaleString('de-DE')}</div></div><p style="font-size:12px;color:#94a3b8;margin:0">Hermetisches Großlager (Startkapazität 250), Kapazitätsausbau und Rohstoffhandel auf dem Mars.</p><div class="cat-action-row"><span style="font-size:11px;color:#94a3b8">Bereit: ${canBuild ? 'Finanzierung möglich' : 'Geld fehlt'}</span><button id="btn-build-mars-depot" class="btn-buy" ${canBuild ? '' : 'disabled'}>${icon('wrench', '', 13)} Depot errichten</button></div></div>`);
      document.getElementById('btn-build-mars-depot')?.addEventListener('click', () => {
        if (this.player.cash < cost) return;
        this.player.cash -= cost;
        this.marsDepotBuilt = true;
        const building = this.marsBuildings.find(b => b.id === 'mars_depot');
        if (building) {
          building.spriteKey = 'building_mars_depot';
          building.sprite?.setTexture('building_mars_depot');
          building.textLabel?.setText('MARS-DEPOT');
        }
        soundFx.playPurchase();
        this.openMarsDepotModal();
      });
      return;
    }

    this.activeMarsDepotTab = this.activeMarsDepotTab === 'upgrade' ? 'upgrade' : 'storage';
    const tab = this.activeMarsDepotTab;
    const count = this.getDepotTotalCount();
    const capacity = this.getDepotCapacity();
    const tabs = [
      { id: 'storage', label: 'Lager', icon: 'package' },
      { id: 'upgrade', label: 'Ausbau', icon: 'wrench' }
    ];
    const nav = `<div class="register-tab-bar">${tabs.map(t => `<button class="register-tab mars-depot-tab ${tab === t.id ? 'active' : ''}" data-tab="${t.id}">${icon(t.icon, '', 14)} ${t.label}</button>`).join('')}</div>`;
    let body = '';

    if (tab === 'storage') {
      const oreDefs = [
        { key: 'basalt', name: 'Basalt', value: ORE_DATA.basalt.value },
        { key: 'andesit', name: 'Andesit', value: ORE_DATA.andesit.value },
        { key: 'olivin', name: 'Olivin', value: ORE_DATA.olivin.value },
        { key: 'karbonat', name: 'Karbonat', value: ORE_DATA.karbonat.value },
        { key: 'ares_core', name: 'Ares-Kernkristall', value: ORE_DATA.ares_core.value }
      ];
      const productDefs = [...Object.values(MARS_REFINED_ORES), ...Object.values(MARS_FACTORY_PRODUCTS)];
      const rows = [
        ...oreDefs.map(item => ({ ...item, count: this.marsDepotOres[item.key] || 0, cargo: (this.player.cargo || []).filter(key => key === item.key).length })),
        ...productDefs.map(item => ({ key: item.id, name: item.name, value: item.value || 0, count: this.marsDepotProducts[item.id] || 0, cargo: (this.player.cargo || []).filter(key => key === item.id).length })),
        { key: 'tile_mars_water_sample', name: 'UR-Wasserprobe (Erde: €85.000)', value: 60000, count: this.marsDepotWaterSamples || 0, cargo: this.player.waterSamples || 0 }
      ].filter(item => item.count > 0 || item.cargo > 0 || item.key === 'tile_mars_water_sample');
      const rowHtml = rows.map(item => `<div class="depot-ore-card" data-key="${item.key}" style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:rgba(15,23,42,.65);border:1px solid rgba(255,255,255,.08);border-radius:9px"><div style="flex:1;min-width:0"><strong style="font-size:12.5px;color:#f8fafc">${item.name}</strong><div style="font-size:10.5px;color:#94a3b8">Depot ${item.count} · Fracht ${item.cargo} · Wert €${item.value.toLocaleString('de-DE')}</div></div><button class="btn-buy btn-sm mars-depot-move" data-key="${item.key}" data-dir="deposit" ${item.cargo < 1 || count >= capacity ? 'disabled' : ''}>+1</button><button class="btn-buy btn-sm mars-depot-move" data-key="${item.key}" data-dir="withdraw" ${item.count < 1 || this.player.isCargoFull ? 'disabled' : ''}>−1</button></div>`).join('');
      const hasCargoToDeposit = rows.some(r => r.cargo > 0);
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('boxes', '', 16)} Mars-Lager</div><div style="display:inline-flex;align-items:center;gap:8px;"><div class="cat-status-pill"><strong>${count}/${capacity}</strong></div><button id="btn-mars-deposit-all" class="btn-buy btn-sm" ${hasCargoToDeposit && count < capacity ? '' : 'disabled'}>${icon('arrow-down-to-line', '', 12)} Alles einlagern</button></div></div><div class="segmented-progress-bar"><div class="seg-step active" style="width:${Math.min(100, capacity ? count / capacity * 100 : 0)}%">${count}/${capacity}</div></div></div><div class="mars-menu-grid">${rowHtml || '<div style="color:#94a3b8;text-align:center;padding:18px">Keine Lagerware vorhanden.</div>'}</div>`;
    } else if (tab === 'upgrade') {
      const current = MARS_DEPOT_TIERS.find(t => t.tier === (this.marsDepotTier || 1));
      const next = MARS_DEPOT_TIERS.find(t => t.tier === (this.marsDepotTier || 1) + 1);
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('warehouse', '', 16)} ${current.label}</div><div class="cat-status-pill">Stufe ${current.tier}/${MARS_DEPOT_TIERS.length}</div></div><div class="segmented-progress-bar">${MARS_DEPOT_TIERS.map(t => `<div class="seg-step ${t.tier <= current.tier ? 'completed' : 'active'}">Stufe ${t.tier}</div>`).join('')}</div>${next ? `<div class="cat-action-row"><div class="cat-next-desc"><strong>${next.label}</strong><span>Kapazität ${current.capacity} → ${next.capacity} · €${next.costCash.toLocaleString('de-DE')}</span></div><button class="btn-buy" id="btn-upgrade-mars-depot" ${this.player.cash < next.costCash || Object.entries(next.costComp || {}).some(([key, count]) => this.getAvailableCompCount(key) < count) ? 'disabled' : ''}>Ausbauen</button></div>` : '<div style="color:#34d399;font-weight:800">Maximale Depotstufe erreicht</div>'}</div>`;
    } else {
      const items = EXPEDITION_ITEMS.map(item => ({ ...item, researched: isExpeditionItemResearched(this.player, item), count: this.player.gadgets?.[item.key] || 0 }));
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('backpack', '', 16)} Ares-Ausrüstung</div><div class="cat-status-pill">TNT · Notfall · Stationen</div></div></div>${items.map(item => `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon(item.icon || 'package', '', 15)} ${this.currentPlanet === 'mars' ? (item.key.startsWith('tube') ? 'Mars-Fördermodul' : item.key.startsWith('fuel') ? 'Mars-Tankmodul' : item.key === 'dynamite' ? 'Ares-TNT' : item.name) : item.name}</div><div class="cat-status-pill">Vorrat ${item.count}</div></div><div style="font-size:10.5px;color:#94a3b8">${item.desc}</div><div class="cat-action-row"><span style="font-size:10.5px;color:${item.researched ? '#34d399' : '#f87171'}">${item.researched ? 'Forschung abgeschlossen' : 'Zuerst im Labor erforschen'}</span><button class="btn-buy btn-sm mars-buy-gadget" data-gadget="${item.key}" data-price="${item.price}" ${item.researched && this.player.cash >= item.price ? '' : 'disabled'}>+ Kaufen · €${item.price.toLocaleString('de-DE')}</button></div></div>`).join('')}`;
    }

    this.openModal(`<div style="display:flex;align-items:center;gap:8px">${icon('warehouse', '', 18)}<span>MARS-DEPOT</span></div>`, `<div class="register-tab-container" style="display:flex;flex-direction:column">${nav}<div class="register-tab-panel">${body}</div></div>`, 760);
    this.modalBodyEl.querySelectorAll('.mars-depot-tab').forEach(btn => btn.onclick = () => { this.activeMarsDepotTab = btn.dataset.tab; this.openMarsDepotModal(); });
    this.modalBodyEl.querySelectorAll('.mars-depot-move').forEach(btn => btn.onclick = () => this.moveMarsDepotItem(btn.dataset.key, btn.dataset.dir, 1));
    document.getElementById('btn-mars-deposit-all')?.addEventListener('click', () => {
      const oreKeys = ['basalt', 'andesit', 'olivin', 'karbonat', 'ares_core'];
      const prodKeys = [...Object.keys(MARS_REFINED_ORES), ...Object.keys(MARS_FACTORY_PRODUCTS)];
      let moved = 0;
      const free = () => Math.max(0, this.getDepotCapacity() - this.getDepotTotalCount());
      if ((this.player.waterSamples || 0) > 0 && free() > 0) {
        const take = Math.min(this.player.waterSamples, free());
        this.player.waterSamples -= take;
        this.marsDepotWaterSamples = (this.marsDepotWaterSamples || 0) + take;
        moved += take;
      }
      const remainingCargo = [];
      (this.player.cargo || []).forEach(k => {
        if ((oreKeys.includes(k) || prodKeys.includes(k)) && free() > 0) {
          if (prodKeys.includes(k)) this.marsDepotProducts[k] = (this.marsDepotProducts[k] || 0) + 1;
          else this.marsDepotOres[k] = (this.marsDepotOres[k] || 0) + 1;
          moved++;
        } else {
          remainingCargo.push(k);
        }
      });
      this.player.cargo = remainingCargo;
      if (moved > 0) {
        soundFx.playPurchase();
        this.scene.hud?.update?.();
        this.scene.events?.emit('notify', `${moved}× Mars-Fracht ins Mars-Depot eingelagert!`);
      }
      this.openMarsDepotModal();
    });
    document.getElementById('btn-upgrade-mars-depot')?.addEventListener('click', () => this.upgradeMarsDepot());
    this.modalBodyEl.querySelectorAll('.mars-buy-gadget').forEach(btn => btn.onclick = () => { if (this.buyGadget(btn.dataset.gadget, Number(btn.dataset.price))) this.openMarsDepotModal(); });
  }

  openMarsMarketModal(tab = null) {
    if (tab && ['ores', 'goods'].includes(tab)) this.activeMarsMarketTab = tab;
    this.activeMarsMarketTab = this.activeMarsMarketTab || 'ores';
    const activeTab = this.activeMarsMarketTab;

    const oreDefs = [
      { key: 'basalt', name: 'Basalt', value: ORE_DATA.basalt?.value || 850 },
      { key: 'andesit', name: 'Andesit', value: ORE_DATA.andesit?.value || 1400 },
      { key: 'olivin', name: 'Olivin', value: ORE_DATA.olivin?.value || 2400 },
      { key: 'karbonat', name: 'Karbonat', value: ORE_DATA.karbonat?.value || 4200 },
      { key: 'ares_core', name: 'Ares-Kernkristall', value: ORE_DATA.ares_core?.value || 9500 }
    ];
    const productDefs = [
      ...Object.values(MARS_REFINED_ORES).map(item => ({ key: item.id, name: item.name, value: item.value || 0, isProduct: true })),
      ...Object.values(MARS_FACTORY_PRODUCTS).map(item => ({ key: item.id, name: item.name, value: item.value || 0, isProduct: true })),
      { key: 'tile_mars_water_sample', name: 'UR-Wasserprobe (Erde: €85.000)', value: 60000, isWater: true }
    ];

    const getCounts = (item) => {
      if (item.isWater) {
        const cargo = this.player.waterSamples || 0;
        const depot = this.marsDepotWaterSamples || 0;
        return { cargo, depot, total: cargo + depot };
      }
      const cargo = (this.player.cargo || []).filter(k => k === item.key).length;
      const depot = item.isProduct ? (this.marsDepotProducts[item.key] || 0) : (this.marsDepotOres[item.key] || 0);
      return { cargo, depot, total: cargo + depot };
    };

    const sellItems = (item, qty) => {
      const { cargo, depot } = getCounts(item);
      let toSell = Math.min(qty, cargo + depot);
      if (toSell <= 0) return 0;
      const sold = toSell;
      if (item.isWater) {
        const fromCargo = Math.min(toSell, cargo);
        this.player.waterSamples = Math.max(0, (this.player.waterSamples || 0) - fromCargo);
        toSell -= fromCargo;
        if (toSell > 0) this.marsDepotWaterSamples = Math.max(0, (this.marsDepotWaterSamples || 0) - toSell);
      } else {
        const fromCargo = Math.min(toSell, cargo);
        if (fromCargo > 0) {
          let rem = fromCargo;
          this.player.cargo = (this.player.cargo || []).filter(k => {
            if (k === item.key && rem > 0) { rem--; return false; }
            return true;
          });
        }
        toSell -= fromCargo;
        if (toSell > 0) {
          if (item.isProduct) this.marsDepotProducts[item.key] = Math.max(0, (this.marsDepotProducts[item.key] || 0) - toSell);
          else this.marsDepotOres[item.key] = Math.max(0, (this.marsDepotOres[item.key] || 0) - toSell);
        }
      }
      const revenue = sold * item.value;
      this.player.cash += revenue;
      this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + revenue;
      return revenue;
    };

    const list = activeTab === 'ores' ? oreDefs : productDefs;
    const rows = list.map(item => ({ ...item, ...getCounts(item) })).filter(r => r.total > 0);
    const totalValue = rows.reduce((sum, r) => sum + r.total * r.value, 0);

    const oreTotalCount = oreDefs.reduce((s, i) => s + getCounts(i).total, 0);
    const goodsTotalCount = productDefs.reduce((s, i) => s + getCounts(i).total, 0);

    const nav = `
      <div class="register-tab-bar">
        <button class="register-tab mars-market-tab ${activeTab === 'ores' ? 'active' : ''}" data-tab="ores">
          ${icon('gem', '', 14)} Erze ${oreTotalCount > 0 ? `<span class="tab-badge">${oreTotalCount}</span>` : ''}
        </button>
        <button class="register-tab mars-market-tab ${activeTab === 'goods' ? 'active' : ''}" data-tab="goods">
          ${icon('package', '', 14)} Waren ${goodsTotalCount > 0 ? `<span class="tab-badge">${goodsTotalCount}</span>` : ''}
        </button>
      </div>
    `;

    const summaryCard = `
      <div class="tech-category-card">
        <div class="cat-header-row">
          <div class="cat-title-wrap">${icon('coins', '', 16)} ${activeTab === 'ores' ? 'Mars-Erzbörse' : 'Ares-Warenhandel'}</div>
          <div style="display:inline-flex;align-items:center;gap:8px;">
            <span class="cat-status-pill">Wert €${totalValue.toLocaleString('de-DE')}</span>
            <button id="btn-mars-sell-all" class="btn-buy btn-sm" ${totalValue > 0 ? '' : 'disabled'}>
              ${icon('coins', '', 12)} Alles verkaufen
            </button>
          </div>
        </div>
      </div>
    `;

    const rowsHtml = rows.length > 0
      ? rows.map(r => `
        <div class="depot-ore-card" style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:rgba(15,23,42,.65);border:1px solid rgba(255,255,255,.08);border-radius:9px;">
          <div style="flex:1;min-width:0;">
            <strong style="font-size:12.5px;color:#f8fafc;">${r.name}</strong>
            <div style="font-size:10.5px;color:#94a3b8;">Fracht ${r.cargo} · Depot ${r.depot} · Stückpreis €${r.value.toLocaleString('de-DE')}</div>
          </div>
          <button class="btn-buy btn-sm mars-market-sell-one" data-key="${r.key}">1× (€${r.value.toLocaleString('de-DE')})</button>
          <button class="btn-buy btn-sm mars-market-sell-all-item" data-key="${r.key}" style="background:#10B981;">Alle (${r.total}×)</button>
        </div>
      `).join('')
      : `<div style="color:#94a3b8;text-align:center;padding:24px 12px;font-size:12px;">Keine ${activeTab === 'ores' ? 'Mars-Erze' : 'Mars-Waren oder Proben'} im Laderaum oder Mars-Depot vorhanden.</div>`;

    this.openModal(
      `<div style="display:flex;align-items:center;gap:8px">${icon('coins', '', 18)}<span>MARS-BÖRSE</span></div>`,
      `<div class="register-tab-container" style="display:flex;flex-direction:column">${nav}<div class="register-tab-panel">${summaryCard}<div class="mars-menu-grid">${rowsHtml}</div></div></div>`,
      760
    );

    this.modalBodyEl.querySelectorAll('.mars-market-tab').forEach(btn => {
      btn.onclick = () => this.openMarsMarketModal(btn.dataset.tab);
    });
    this.modalBodyEl.querySelectorAll('.mars-market-sell-one').forEach(btn => {
      btn.onclick = () => {
        const item = list.find(i => i.key === btn.dataset.key);
        if (!item) return;
        const rev = sellItems(item, 1);
        if (rev > 0) {
          soundFx.playPurchase();
          this.scene.hud?.update?.();
          this.scene.events?.emit('notify', `Verkauft: 1× ${item.name} (+€${rev.toLocaleString('de-DE')})`);
          this.openMarsMarketModal(activeTab);
        }
      };
    });
    this.modalBodyEl.querySelectorAll('.mars-market-sell-all-item').forEach(btn => {
      btn.onclick = () => {
        const item = list.find(i => i.key === btn.dataset.key);
        if (!item) return;
        const rev = sellItems(item, 999999);
        if (rev > 0) {
          soundFx.playPurchase();
          this.scene.hud?.update?.();
          this.scene.events?.emit('notify', `Verkauft: alle ${item.name} (+€${rev.toLocaleString('de-DE')})`);
          this.openMarsMarketModal(activeTab);
        }
      };
    });
    document.getElementById('btn-mars-sell-all')?.addEventListener('click', () => {
      let sum = 0;
      list.forEach(item => { sum += sellItems(item, 999999); });
      if (sum > 0) {
        soundFx.playPurchase();
        this.scene.hud?.update?.();
        this.scene.events?.emit('notify', `Alles verkauft! +€${sum.toLocaleString('de-DE')}`);
        this.openMarsMarketModal(activeTab);
      }
    });
  }

  // Veraltete einfache Marsdepot-Ansicht bleibt als Migrationsreferenz erhalten.
  openMarsDepotLegacyModal() {
    const p = this.player;

    if (!this.marsDepotBuilt) {
      // Bauvorhaben Mars-Depot
      const buildCost = 25000;
      const canAfford = p.cash >= buildCost;

      const content = `
        <div style="display: flex; flex-direction: column; gap: 14px;">
          <p style="font-size: 13px; color: #cbd5e1; line-height: 1.5; margin: 0;">
            Errichte ein hermetisches Rohstoff-Depot auf dem Mars, um geförderte kosmische Erze direkt an die Handelsföderation zu verkaufen oder für Alien-Upgrades einzulagern.
          </p>
          <div style="background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 6px;">
            <strong style="color: #f8fafc; font-size: 12px; text-transform: uppercase;">Baukosten:</strong>
            <div style="font-size: 13px; display: flex; align-items: center; gap: 6px;">
              <span style="color: #94a3b8;">Finanzierung:</span>
              <strong style="color: ${canAfford ? '#fbbf24' : '#f87171'};">€${buildCost.toLocaleString('de-DE')}</strong>
            </div>
          </div>
          <button id="btn-build-mars-depot" class="btn-buy btn-lg" ${canAfford ? '' : 'disabled'} style="width: 100%;">
            ${icon('wrench', '', 14)}
            <span>${canAfford ? 'MARS-DEPOT JETZT ERRICHTEN' : 'RESSOURCEN FEHLEN (€25.000)'}</span>
          </button>
        </div>
      `;

      this.openModal(`
        <div style="display: flex; align-items: center; gap: 8px;">
          ${icon('warehouse', '', 18)}
          <span>BAUVORHABEN: MARS-DEPOT</span>
        </div>
      `, content);

      const btnBuild = document.getElementById('btn-build-mars-depot');
      if (btnBuild) {
        btnBuild.onclick = () => {
          if (p.cash < buildCost) return;
          p.cash -= buildCost;
          this.marsDepotBuilt = true;

          const depotPb = (this.marsBuildings || []).find(b => b.id === 'mars_depot');
          if (depotPb) {
            if (depotPb.sprite) depotPb.sprite.setTexture('building_mars_depot');
            if (depotPb.textLabel) depotPb.textLabel.setText('MARS-DEPOT').setColor('#ffffff');
          }

          soundFx.playPurchase();
          this.closeModal();
          this.scene.events.emit('notify', '🏭 Mars-Depot erfolgreich errichtet! Mars-Erze können nun gehandelt werden.');
        };
      }
      return;
    }

    // Mars-Depot ist gebaut: Erze anzeigen & verkaufen
    const MARS_ORES_LIST = [
      { key: 'basalt', name: 'Basalt', val: 480, color: '#64748b' },
      { key: 'andesit', name: 'Andesit', val: 1200, color: '#94a3b8' },
      { key: 'olivin', name: 'Olivin', val: 3600, color: '#84cc16' },
      { key: 'karbonat', name: 'Karbonat', val: 9800, color: '#f59e0b' }
    ];

    let totalOresCount = 0;
    let totalSaleValue = 0;

    const oreRowsHtml = MARS_ORES_LIST.map(ore => {
      // Zähle auch eventuelle Alt-Keys für Abwärtskompatibilität
      const count = Array.isArray(p.cargo) ? p.cargo.filter(item => {
        if (item === ore.key) return true;
        if (ore.key === 'basalt' && item === 'komet') return true;
        if (ore.key === 'andesit' && item === 'nebula') return true;
        if (ore.key === 'olivin' && item === 'pulsar') return true;
        if (ore.key === 'karbonat' && ['supernova', 'quasar', 'kosmos', 'antimaterie'].includes(item)) return true;
        return false;
      }).length : 0;
      const val = count * ore.val;
      totalOresCount += count;
      totalSaleValue += val;

      return `
        <div class="mars-menu-card depot-ore-card" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 14px;">
          <div class="cat-title-wrap">
            <div style="width: 10px; height: 10px; border-radius: 50%; background: ${ore.color}; box-shadow: 0 0 6px ${ore.color};"></div>
            <span>${ore.name}</span>
            <span style="color: #94a3b8; font-size: 11px; font-weight: 500;">(€${ore.val.toLocaleString('de-DE')}/Stk)</span>
          </div>
          <div class="cat-action-row" style="margin: 0; padding: 0; justify-content: flex-end;">
            <span style="font-weight: 800; color: ${count > 0 ? '#38bdf8' : '#64748b'};">${count}x</span>
            <span style="color: #fbbf24; font-weight: 800; min-width: 70px; text-align: right;">€${val.toLocaleString('de-DE')}</span>
          </div>
        </div>
      `;
    }).join('');

    const content = `
      <div class="mars-earth-menu">
        <div class="register-tab-container" style="display: flex; flex-direction: column;">
          <div class="register-tab-bar">
            <button class="register-tab active">${icon('package', '', 14)} Lager</button>
            <button class="register-tab">${icon('coins', '', 14)} Rohstoffhandel</button>
          </div>
          <div class="register-tab-panel" style="display: flex; flex-direction: column; gap: 12px;">
            <div class="tech-category-card">
              <div class="cat-header-row">
                <div class="cat-title-wrap">${icon('boxes', '', 16)} Mars-Rohstofflager</div>
                <div class="cat-status-pill"><strong>${totalOresCount}</strong> Einheiten</div>
              </div>
              <div class="segmented-progress-bar">
                <div class="seg-step completed" style="flex: ${Math.max(1, totalOresCount)};">Frachtraum / Depot</div>
                <div class="seg-step ${totalOresCount > 0 ? 'active' : 'locked'}" style="flex: 1;">Warenwert €${totalSaleValue.toLocaleString('de-DE')}</div>
              </div>
              <div class="cat-action-row">
                <div class="cat-next-desc">
                  <strong style="color: #f8fafc;">Kosmische Rohstoffe</strong>
                  <span style="color: #94a3b8; font-size: 11px;">Lagerbestand und Handelswert werden gemeinsam angezeigt.</span>
                </div>
              </div>
            </div>

            <div class="mars-menu-grid">
              ${oreRowsHtml}
            </div>

            <div class="cat-action-row">
              <div class="cat-next-desc">
                <strong style="color: #f8fafc;">Gesamter Handelswert</strong>
                <span style="color: #fbbf24; font-size: 12px; font-weight: 800;">€${totalSaleValue.toLocaleString('de-DE')}</span>
              </div>
              <button id="btn-sell-all-mars-ores" class="btn-buy" ${totalOresCount > 0 ? '' : 'disabled'}>
                ${icon('coins', '', 14)}
                <span>${totalOresCount > 0 ? 'Alle Mars-Erze verkaufen' : 'Keine Mars-Erze vorhanden'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('warehouse', '', 18)}
        <span>MARS-DEPOT (ROHSTOFFHANDEL)</span>
      </div>
    `, content);

    const btnSell = document.getElementById('btn-sell-all-mars-ores');
    if (btnSell) {
      btnSell.onclick = () => {
        if (totalOresCount <= 0) return;
        p.cash += totalSaleValue;
        const marsOreKeys = new Set(['basalt', 'andesit', 'olivin', 'karbonat', 'komet', 'nebula', 'pulsar', 'supernova', 'quasar', 'kosmos', 'antimaterie']);
        if (Array.isArray(p.cargo)) {
          p.cargo = p.cargo.filter(item => !marsOreKeys.has(item));
        }
        soundFx.playSell();
        this.scene.events.emit('notify', `💰 ${totalOresCount} Mars-Mineralien für €${totalSaleValue.toLocaleString('de-DE')} verkauft!`);
        this.openMarsDepotModal();
      };
    }
  }

  // =========================================================
  // MARS-VEREDELUNGSWERK: 1. ERZ-VEREDELUNG & 2. BAUTEIL-SYNTHESE
  // =========================================================
  openMarsFactoryModal() {
    this.isMarsFactoryModalOpen = true;
    this.activeMarsFactoryTab = this.activeMarsFactoryTab || 'refine';
    this.processMarsFactory(Date.now());

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('factory', '', 18)}
        <span>MARS-FABRIK: VEREDELUNGSWERK</span>
      </div>
    `, `<div id="mars-factory-modal-container"></div>`, 680);

    this.renderMarsFactoryModalBody();

    if (this.marsFactoryUiInterval) clearInterval(this.marsFactoryUiInterval);
    this.marsFactoryUiInterval = setInterval(() => {
      if (!this.isMarsFactoryModalOpen) {
        clearInterval(this.marsFactoryUiInterval);
        this.marsFactoryUiInterval = null;
        return;
      }
      const finishedCount = this.processMarsFactory(Date.now());
      if (finishedCount > 0) {
        soundFx.playSmelt();
        this.renderMarsFactoryModalBody();
      } else {
        this.updateMarsFactoryLiveTimers();
      }
    }, 150);
  }

  getAvailableMarsFactoryFuel() {
    return (this.player.cargo || []).filter(item => item === 'coal').length + (this.depot?.ores?.coal || 0) + (this.earthDepotOres?.coal || 0);
  }

  addMarsFactoryFuel(amount = 1) {
    const available = this.getAvailableMarsFactoryFuel();
    const toAdd = Math.min(amount, available);
    if (toAdd <= 0) return;
    let needed = toAdd;
    if (Array.isArray(this.player.cargo)) {
      const nextCargo = [];
      for (const item of this.player.cargo) {
        if (item === 'coal' && needed > 0) needed--;
        else nextCargo.push(item);
      }
      this.player.cargo = nextCargo;
    }
    if (needed > 0 && this.depot?.ores?.coal) {
      const taken = Math.min(needed, this.depot.ores.coal);
      this.depot.ores.coal -= taken;
      needed -= taken;
    }
    if (needed > 0 && this.earthDepotOres?.coal) {
      this.earthDepotOres.coal -= needed;
    }
    this.marsFactory.fuelCoal += toAdd;
    this.renderMarsFactoryModalBody();
    if (this.scene.hud) this.scene.hud.update();
  }

  getAvailableMarsMaterial(key) {
    if (MARS_REFINED_ORES[key]) return (this.player.factoryProducts?.[key] || 0) + (this.marsFactory.output?.[key] || 0);
    const inCargo = (this.player.cargo || []).filter(item => item === key).length;
    return inCargo + (this.marsDepotOres?.[key] || 0);
  }

  consumeMarsMaterial(key, count) {
    let needed = count;
    if (Array.isArray(this.player.cargo)) {
      const nextCargo = [];
      for (const item of this.player.cargo) {
        if (item === key && needed > 0) needed--;
        else nextCargo.push(item);
      }
      this.player.cargo = nextCargo;
    }
    if (needed > 0 && this.marsDepotOres?.[key]) {
      const taken = Math.min(needed, this.marsDepotOres[key]);
      this.marsDepotOres[key] -= taken;
      needed -= taken;
    }
    if (needed > 0 && MARS_REFINED_ORES[key]) {
      if (!this.marsFactory.output) this.marsFactory.output = {};
      const taken = Math.min(needed, this.marsFactory.output[key] || 0);
      this.marsFactory.output[key] -= taken;
      needed -= taken;
      const playerTake = Math.min(needed, this.player.factoryProducts?.[key] || 0);
      if (this.player.factoryProducts) this.player.factoryProducts[key] -= playerTake;
    }
  }

  buyMarsFactorySlot(line) {
    const isSmelt = line === 'smelt';
    const key = isSmelt ? 'smeltSlots' : 'craftSlots';
    const current = Math.max(1, Math.min(3, Number(this.marsFactory[key]) || 1));
    const next = REFINERY_SLOT_UPGRADES[isSmelt ? 'smelt' : 'craft'].find(item => item.slot === current + 1);
    if (!next || this.player.cash < next.cost) return;
    this.player.cash -= next.cost;
    this.marsFactory[key] = current + 1;
    soundFx.playPurchase();
    this.renderMarsFactoryModalBody();
    if (this.scene.hud) this.scene.hud.update();
  }

  updateMarsFactoryLiveTimers() {
    const queues = {
      smelt: (this.marsFactory.queue || []).filter(j => j.type === 'refine'),
      craft: (this.marsFactory.queue || []).filter(j => j.type === 'synthesize')
    };
    for (const [line, queue] of Object.entries(queues)) {
      for (let i = 0; i < 3; i++) {
        const job = queue[i];
        const timer = document.getElementById(`mars-${line}-timer-${i}`);
        const fill = document.getElementById(`mars-${line}-progress-fill-${i}`);
        if (!job) {
          if (timer) timer.textContent = '--:--';
          if (fill) fill.style.width = '0%';
          continue;
        }
        const pct = Math.min(100, Math.max(0, Math.round(((job.durationMs - job.remainingMs) / job.durationMs) * 100)));
        if (timer) timer.textContent = this.formatRefineryClock(job.remainingMs);
        if (fill) fill.style.width = `${pct}%`;
      }
    }
  }

  processMarsFactory(now = Date.now()) {
    if (!this.marsFactory) {
      this.marsFactory = { queue: [], finished: [], output: {}, fuelCoal: 0, machineTier: 1, smeltSlots: 1, craftSlots: 1, lastTimestamp: now };
      return 0;
    }
    const elapsedMs = Math.max(0, now - (this.marsFactory.lastTimestamp || now));
    this.marsFactory.lastTimestamp = now;
    if (elapsedMs <= 0 || !this.marsFactory.queue?.length) return 0;

    let finishedCount = 0;
    const processLine = (type, maxSlots) => {
      const line = this.marsFactory.queue.filter(item => item.type === type);
      let remaining = elapsedMs;
      while (remaining > 0 && line.length > 0) {
        const activeCount = Math.min(maxSlots, line.length);
        const nextFinish = Math.min(...line.slice(0, activeCount).map(item => item.remainingMs));
        const step = Math.min(remaining, Math.max(1, nextFinish));
        line.slice(0, activeCount).forEach(item => { item.remainingMs -= step; });
        remaining -= step;
        for (let i = activeCount - 1; i >= 0; i--) {
          if (line[i].remainingMs > 0) continue;
          const completed = line.splice(i, 1)[0];
          if (type === 'refine') {
            this.marsFactory.output[completed.productKey] = (this.marsFactory.output[completed.productKey] || 0) + 1;
          } else {
            if (!this.player.components) this.player.components = {};
            this.player.components[completed.productKey] = (this.player.components[completed.productKey] || 0) + 1;
          }
          this.player.discoverProduct?.(completed.productKey);
          if (finishedCount < 3) {
            this.scene.events.emit('notify', type === 'refine' ? `1x ${completed.name} erfolgreich veredelt!` : `1x ${completed.name} erfolgreich montiert!`);
          }
          finishedCount++;
        }
      }
      this.marsFactory.queue = this.marsFactory.queue.filter(item => item.type !== type).concat(line);
    };
    processLine('refine', Math.max(1, Math.min(3, this.marsFactory.smeltSlots || 1)));
    processLine('synthesize', Math.max(1, Math.min(3, this.marsFactory.craftSlots || 1)));
    return finishedCount;
  }

  enqueueMarsFactoryJob(item, type, count = 1) {
    const isRefine = type === 'refine';
    for (const [key, required] of Object.entries(item.recipe)) {
      if (this.getAvailableMarsMaterial(key) < required * count) return;
    }
    for (const [key, required] of Object.entries(item.recipe)) {
      this.consumeMarsMaterial(key, required * count);
    }
    const durationMs = Math.max(300, Math.round((item.durationSec || (isRefine ? 10 : 14)) * getMarsFactorySpeedMultiplier(this.marsFactory.machineTier) * 1000));
    for (let i = 0; i < count; i++) {
      this.marsFactory.queue.push({
        id: `mf_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}`,
        type,
        productId: item.id,
        productKey: isRefine ? item.id : item.compKey,
        name: item.name,
        durationMs,
        remainingMs: durationMs
      });
    }
    soundFx.playSmelt();
    this.renderMarsFactoryModalBody();
  }

  renderMarsFactoryLineLegacy(type, catalog, lineKey, title, iconName) {
    const isRefine = type === 'refine';
    const slotKey = isRefine ? 'smeltSlots' : 'craftSlots';
    const slots = Math.max(1, Math.min(3, Number(this.marsFactory[slotKey]) || 1));
    const queue = this.marsFactory.queue.filter(job => job.type === type);
    const nextSlot = REFINERY_SLOT_UPGRADES[isRefine ? 'smelt' : 'craft'].find(item => item.slot === slots + 1);
    const totalMs = queue.reduce((sum, job, index) => sum + (index < slots ? job.remainingMs : job.durationMs), 0);
    const slotsHtml = Array.from({ length: slots }, (_, index) => {
      const job = queue[index];
      const pct = job ? Math.min(100, Math.max(0, Math.round(((job.durationMs - job.remainingMs) / job.durationMs) * 100))) : 0;
      return `<div class="mars-factory-slot" style="border-color: ${job ? 'rgba(249,115,22,.4)' : 'rgba(255,255,255,.08)'}">
        <div style="display:flex;justify-content:space-between;gap:8px;font-size:11px;"><span style="color:#94a3b8;">${title}-Slot ${index + 1}</span><strong id="mars-${lineKey}-timer-${index}" style="font-family:monospace;color:${job ? '#fbbf24' : '#64748b'};">${job ? this.formatRefineryClock(job.remainingMs) : '--:--'}</strong></div>
        <div style="font-size:11px;color:${job ? '#f8fafc' : '#64748b'};min-height:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${job ? itemDisplayIcon(job.productKey, 13) + ' ' + job.name : 'Bereit'}</div>
        <div style="height:5px;background:#090d16;border-radius:3px;overflow:hidden;"><div id="mars-${lineKey}-progress-fill-${index}" style="height:100%;width:${pct}%;background:linear-gradient(90deg,#ea580c,#f59e0b,#fde047);"></div></div>
      </div>`;
    }).join('');

    const rows = Object.values(catalog).map(item => {
      const requirements = Object.entries(item.recipe).map(([key, count]) => {
        const available = this.getAvailableMarsMaterial(key);
        const name = isRefine ? (ORE_DATA[key]?.name || key) : (MARS_REFINED_ORES[key]?.name || key);
        return `<span class="cat-status-pill" style="color:${available >= count ? '#34d399' : '#f87171'};">${count}x ${name} (${available}/${count})</span>`;
      }).join('');
      const canCraft = this.marsFactory.fuelCoal >= (isRefine ? 1 : 2) && Object.entries(item.recipe).every(([key, count]) => this.getAvailableMarsMaterial(key) >= count);
      return `<div class="tech-category-card" style="gap:6px;">
        <div class="cat-header-row"><div class="cat-title-wrap">${icon(item.iconName || iconName, '', 16)} ${item.name}</div><div class="cat-status-pill"><strong>${item.durationSec}s</strong> Basiszeit</div></div>
        <div style="font-size:10.5px;color:#94a3b8;">${item.desc}</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;">${requirements}</div>
        <div class="cat-action-row"><span style="color:#94a3b8;font-size:10.5px;">Energie: ${isRefine ? 1 : 2}x Kohle</span><button class="btn-buy btn-sm mars-enqueue" data-type="${type}" data-key="${item.id}" ${canCraft ? '' : 'disabled'}>${icon(isRefine ? 'flame' : 'hammer', '', 12)} 1x ${isRefine ? 'veredeln' : 'herstellen'}</button></div>
      </div>`;
    }).join('');

    return `<section class="tech-category-card" style="gap:10px;">
      <div class="cat-header-row"><div class="cat-title-wrap">${icon(iconName, '', 16)} ${title}</div><span class="cat-status-pill"><strong>${slots}/3</strong> Slots aktiv</span></div>
      <div class="cat-action-row"><span style="font-size:10.5px;color:#94a3b8;">${queue.length > slots ? `+${queue.length - slots} in Warteschlange` : 'Warteschlange leer'}</span>${nextSlot ? `<button class="btn-buy btn-sm mars-buy-slot" data-line="${isRefine ? 'smelt' : 'craft'}" ${this.player.cash >= nextSlot.cost ? '' : 'disabled'}>+ Slot ${nextSlot.slot} · €${nextSlot.cost.toLocaleString('de-DE')}</button>` : '<span style="color:#34d399;font-size:10.5px;font-weight:800;">Maximale Slotzahl</span>'}</div>
      <div style="display:grid;grid-template-columns:repeat(${slots},1fr);gap:8px;">${slotsHtml}</div>
      ${queue.length > slots ? `<div style="font-size:10.5px;color:#94a3b8;">Gesamtzeit: ${this.formatRefineryClock(totalMs)}</div>` : ''}
      <div class="mars-menu-grid">${rows}</div>
    </section>`;
  }

  renderMarsFactoryModalBodyLegacy() {
    const container = document.getElementById('mars-factory-modal-container');
    if (!container) return;
    const tier = this.marsFactory.machineTier || 1;
    const tierData = MARS_FACTORY_MACHINE_TIERS.find(item => item.tier === tier) || MARS_FACTORY_MACHINE_TIERS[0];
    const nextTier = MARS_FACTORY_MACHINE_TIERS.find(item => item.tier === tier + 1);
    const availableFuel = this.getAvailableMarsFactoryFuel();
    const outputUnits = Object.values(this.marsFactory.output || {}).reduce((sum, count) => sum + count, 0);

    container.innerHTML = `<div class="mars-earth-menu register-tab-container" style="display:flex;flex-direction:column;">
      <div class="register-tab-bar"><button class="register-tab active">${icon('factory', '', 14)} Produktion</button></div>
      <div class="register-tab-panel" style="display:flex;flex-direction:column;gap:12px;">
        <div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('flame', '', 16)} Maschinenstatus</div><div class="cat-status-pill"><strong>Lvl ${tier}</strong></div></div><div class="cat-action-row"><span style="font-size:11px;color:#94a3b8;">${tierData.name} · ${tierData.speedBonus}% Zeitersparnis</span>${nextTier ? `<button class="btn-buy btn-sm" id="btn-upgrade-mars-machine" ${this.player.cash >= nextTier.costCash ? '' : 'disabled'}>Upgrade Lvl ${nextTier.tier} · €${nextTier.costCash.toLocaleString('de-DE')}</button>` : '<span style="color:#34d399;font-weight:800;">Maximum erreicht</span>'}</div></div>
        <div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('fuel', '', 16)} Brennkammer</div><div class="cat-status-pill"><strong>${this.marsFactory.fuelCoal}x</strong> Kohle geladen</div></div><div class="cat-action-row"><span style="font-size:10.5px;color:#94a3b8;">Veredelung benötigt 1x · Synthese benötigt 2x Kohle pro Auftrag</span><div style="display:flex;gap:6px;"><button class="btn-buy btn-sm" id="btn-add-mars-fuel" ${availableFuel ? '' : 'disabled'}>+1 Kohle</button><button class="btn-buy btn-sm" id="btn-add-mars-fuel-all" ${availableFuel ? '' : 'disabled'}>Alle (${availableFuel})</button></div></div></div>
        ${outputUnits > 0 ? `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('boxes', '', 16)} Veredelte Lagerware</div><div class="cat-status-pill"><strong>${outputUnits}x</strong> bereit</div></div><div class="cat-action-row"><span style="font-size:11px;color:#94a3b8;">Barren werden im Mars-Fabriklager gesammelt.</span><button class="btn-buy btn-sm" id="btn-collect-mars-output">${icon('package-check', '', 12)} Ins Fahrzeug übernehmen</button></div></div>` : ''}
        ${this.renderMarsFactoryLine('refine', MARS_REFINED_ORES, 'smelt', 'Schmelzofen', 'flame')}
        ${this.renderMarsFactoryLine('synthesize', MARS_FACTORY_PRODUCTS, 'craft', 'Industriemaschine', 'anvil')}
      </div>
    </div>`;
    refreshIcons(container);

    container.querySelector('#btn-upgrade-mars-machine')?.addEventListener('click', () => this.upgradeMarsFactoryMachine());
    container.querySelector('#btn-add-mars-fuel')?.addEventListener('click', () => this.addMarsFactoryFuel(1));
    container.querySelector('#btn-add-mars-fuel-all')?.addEventListener('click', () => this.addMarsFactoryFuel(9999));
    container.querySelector('#btn-collect-mars-output')?.addEventListener('click', () => {
      if (!this.player.factoryProducts) this.player.factoryProducts = {};
      for (const [key, count] of Object.entries(this.marsFactory.output || {})) this.player.factoryProducts[key] = (this.player.factoryProducts[key] || 0) + count;
      this.marsFactory.output = {};
      this.renderMarsFactoryModalBody();
    });
    container.querySelectorAll('.mars-buy-slot').forEach(button => button.addEventListener('click', () => this.buyMarsFactorySlot(button.dataset.line)));
    container.querySelectorAll('.mars-enqueue').forEach(button => button.addEventListener('click', () => {
      const type = button.dataset.type;
      const item = type === 'refine' ? MARS_REFINED_ORES[button.dataset.key] : MARS_FACTORY_PRODUCTS[button.dataset.key];
      if (item) this.enqueueMarsFactoryJob(item, type, 1);
    }));
  }

  renderMarsFactoryLine(type, catalog, isRefine) {
    const slots = Math.max(1, Math.min(3, this.marsFactory[isRefine ? 'smeltSlots' : 'craftSlots'] || 1));
    const queue = this.marsFactory.queue.filter(job => job.type === type);
    const slotKey = isRefine ? 'smelt' : 'craft';
    const nextSlot = REFINERY_SLOT_UPGRADES[slotKey].find(item => item.slot === slots + 1);
    const prefix = isRefine ? 'smelt' : 'craft';
    const accent = isRefine ? '249, 115, 22' : '56, 189, 248';
    const lineTitle = isRefine ? 'Schmelzofen' : 'Industriemaschine';
    const lineIcon = isRefine ? 'flame' : 'anvil';
    const fuelCost = isRefine ? 1 : 2;
    const active = queue.length > 0;
    const remainingQueue = Math.max(0, queue.length - slots);
    const totalMs = queue.reduce((sum, job, index) => sum + (index < slots ? job.remainingMs : job.durationMs), 0);

    const slotsHtml = Array.from({ length: slots }, (_, index) => {
      const job = queue[index];
      const pct = job ? Math.min(100, Math.max(0, Math.round(((job.durationMs - job.remainingMs) / job.durationMs) * 100))) : 0;
      return `
        <div style="background: rgba(0,0,0,0.3); border: 1px solid ${job ? `rgba(${accent}, 0.35)` : 'rgba(255,255,255,0.06)'}; border-radius: 8px; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;">
            <span style="font-weight:700;color:#94a3b8;font-size:10.5px;">${isRefine ? 'Ofen' : 'Fertigungs'}-Slot ${index + 1}</span>
            <span id="mars-${prefix}-timer-${index}" style="font-family:monospace;font-size:11.5px;font-weight:800;color:${job ? (isRefine ? '#fbbf24' : '#38bdf8') : '#64748b'};font-variant-numeric:tabular-nums;">${job ? this.formatRefineryClock(job.remainingMs) : '--:--'}</span>
          </div>
          <div style="min-height:18px;display:flex;align-items:center;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            ${job ? `<span style="color:${isRefine ? '#fbbf24' : '#38bdf8'};font-weight:700;">${itemDisplayIcon(job.productKey, 13)} ${job.name}</span>` : `<span style="color:#64748b;font-size:11px;display:inline-flex;align-items:center;gap:4px;"><span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#34d399;"></span>Bereit für ${isRefine ? 'Erz' : 'Fertigung'}</span>`}
          </div>
          <div style="height:5px;background:#090d16;border:1px solid rgba(255,255,255,0.08);border-radius:3px;overflow:hidden;"><div id="mars-${prefix}-progress-fill-${index}" style="width:${pct}%;height:100%;background:${isRefine ? 'linear-gradient(90deg,#ea580c,#f59e0b,#fde047)' : 'linear-gradient(90deg,#0284c7,#38bdf8,#bae6fd)'};"></div></div>
        </div>`;
    }).join('');

    const recipeRows = Object.values(catalog).map(item => {
      const ingredientBadges = Object.entries(item.recipe).map(([key, count]) => {
        const have = this.getAvailableMarsMaterial(key);
        const name = isRefine ? (ORE_DATA[key]?.name || key) : (MARS_REFINED_ORES[key]?.name || key);
        const met = have >= count;
        return `<span style="background:${met ? 'rgba(16,185,129,.12)' : 'rgba(239,68,68,.12)'};border:1px solid ${met ? 'rgba(16,185,129,.35)' : 'rgba(239,68,68,.35)'};color:${met ? '#34d399' : '#f87171'};font-size:11px;font-weight:700;padding:2px 7px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;">${count}x ${name} <span style="font-size:9.5px;opacity:.85;">(${have}/${count})</span></span>`;
      }).join('');
      const enough = Object.entries(item.recipe).every(([key, count]) => this.getAvailableMarsMaterial(key) >= count);
      const enabled = enough;
      const dur = ((item.durationSec || (isRefine ? 10 : 14)) * getMarsFactorySpeedMultiplier(this.marsFactory.machineTier || 1)).toFixed(1);
      return `
        <div style="background:rgba(0,0,0,.3);border:1px solid ${enabled ? 'rgba(255,255,255,.08)' : 'rgba(245,158,11,.2)'};border-radius:8px;padding:10px 14px;display:flex;align-items:center;gap:12px;box-sizing:border-box;opacity:${enabled ? '1' : '.88'};">
          <div style="display:flex;align-items:center;gap:10px;width:225px;min-width:225px;flex-shrink:0;">
            <span style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;background:rgba(${accent},.12);border:1px solid rgba(${accent},.25);border-radius:8px;flex-shrink:0;color:${isRefine ? '#f97316' : '#38bdf8'};">${icon(item.iconName || lineIcon, '', 18)}</span>
            <strong style="color:#f8fafc;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${item.name}</strong>
          </div>
          <div style="flex-shrink:0;"><span style="background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);padding:2px 7px;border-radius:6px;font-size:10.5px;color:#94a3b8;font-weight:600;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;">${icon('clock', '', 10)} ${dur}s</span></div>
          <div style="flex:1;min-width:0;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">${ingredientBadges}</div>
          <div style="width:120px;min-width:120px;flex-shrink:0;display:flex;justify-content:flex-end;">
            <button class="btn-buy btn-sm mars-enqueue" data-type="${type}" data-key="${item.id}" ${enabled ? '' : 'disabled'} style="width:100%;height:32px;padding:0 8px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:5px;">${icon(isRefine ? 'flame' : 'hammer', '', 13)} ${isRefine ? 'Veredeln' : 'Herstellen'}</button>
          </div>
        </div>`;
    }).join('');

    return `
      <div style="background:rgba(15,23,42,.75);border:1px solid ${active ? `rgba(${accent},.4)` : 'rgba(255,255,255,.08)'};border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="color:#f8fafc;font-size:12.5px;letter-spacing:.5px;text-transform:uppercase;display:inline-flex;align-items:center;gap:6px;">${icon(lineIcon, active ? (isRefine ? 'flame-anim' : 'craft-icon-active') : '', 14)} ${lineTitle}</strong>
            <span style="font-size:10px;color:${isRefine ? '#f97316' : '#38bdf8'};font-weight:700;background:rgba(${accent},.15);padding:1px 5px;border-radius:4px;">${slots}/3 Slots aktiv</span>
            ${nextSlot ? `<button class="btn-buy btn-sm mars-buy-slot" data-line="${slotKey}" ${this.player.cash >= nextSlot.cost ? '' : 'disabled'} style="height:24px;font-size:10.5px;font-weight:700;padding:0 8px;gap:4px;border-radius:5px;">${icon('plus-circle', '', 11)} + Slot ${nextSlot.slot} &bull; €${nextSlot.cost.toLocaleString('de-DE')}</button>` : '<span style="font-size:10px;font-weight:700;color:#34d399;background:rgba(16,185,129,.12);padding:2px 6px;border-radius:4px;">Max Slots (3/3)</span>'}
          </div>
          <span style="background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.35);color:#34d399;padding:2px 7px;border-radius:2px;font-size:11px;font-weight:800;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;">${icon('zap', '', 12)} Ares-Reaktor</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(${slots},1fr);gap:8px;">${slotsHtml}</div>
        ${remainingQueue > 0 ? `<div style="font-size:10.5px;color:#94a3b8;background:rgba(0,0,0,.25);border:1px dashed rgba(255,255,255,.1);border-radius:6px;padding:4px 8px;display:flex;align-items:center;justify-content:space-between;"><span style="display:inline-flex;align-items:center;gap:4px;">${icon('list-ordered', '', 12)} +${remainingQueue} weitere Aufträge in Warteschlange (rücken sofort nach)</span><span style="font-family:monospace;font-size:10px;color:#64748b;">Gesamtzeit: ${this.formatRefineryClock(totalMs)}</span></div>` : ''}
        <div style="display:flex;flex-direction:column;gap:8px;">${recipeRows}</div>
      </div>`;
  }

  renderMarsFactoryModalBody() {
    const container = document.getElementById('mars-factory-modal-container');
    if (!container) return;
    const tier = this.marsFactory.machineTier || 1;
    const tierData = MARS_FACTORY_MACHINE_TIERS.find(item => item.tier === tier) || MARS_FACTORY_MACHINE_TIERS[0];
    const nextTier = MARS_FACTORY_MACHINE_TIERS.find(item => item.tier === tier + 1);
    const availableFuel = this.getAvailableMarsFactoryFuel();
    const outputUnits = Object.values(this.marsFactory.output || {}).reduce((sum, count) => sum + count, 0);
    const loadedFuel = this.marsFactory.fuelCoal || 0;

    container.innerHTML = `<div style="display:flex;flex-direction:column;gap:10px;">
      <div style="background:rgba(18,20,23,.75);border:1px solid rgba(255,255,255,.08);border-radius:2px;padding:8px 12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;background:rgba(250,149,73,.12);border:1px solid rgba(250,149,73,.3);border-radius:2px;color:#FA9549;flex-shrink:0;">${icon('zap', '', 15)}</span><strong style="color:#f8fafc;font-size:12px;letter-spacing:.5px;text-transform:uppercase;">Ares-Fusionsreaktor</strong></div>
        <span style="background:rgba(16,185,129,.15);border:1px solid rgba(16,185,129,.35);color:#34d399;font-size:11px;font-weight:700;padding:3px 8px;border-radius:2px;display:inline-flex;align-items:center;gap:4px;">${icon('zap', '', 12)} <span>Autarke Energieversorgung aktiv</span></span>
      </div>
      ${outputUnits > 0 ? `<div style="background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.45);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;"><div style="display:flex;justify-content:space-between;align-items:center;"><strong style="color:#34d399;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;">${icon('check-circle', '', 14)} Veredelte Lagerware (${outputUnits})</strong><button class="btn-buy" id="btn-collect-mars-output" style="height:34px;font-size:11.5px;font-weight:700;padding:0 14px;display:inline-flex;align-items:center;gap:6px;">${icon('warehouse', '', 14)}<span>Waren ins Fahrzeug übernehmen</span></button></div></div>` : ''}
      ${this.renderMarsFactoryLine('refine', MARS_REFINED_ORES, true)}
      <div style="background:rgba(15,23,42,.75);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="color:#f8fafc;font-size:12.5px;letter-spacing:.5px;text-transform:uppercase;display:inline-flex;align-items:center;gap:6px;">${icon('anvil', 'craft-icon-active', 14)} Industriemaschine</strong>
            <span style="font-size:10px;color:#38bdf8;font-weight:700;background:rgba(56,189,248,.15);padding:1px 5px;border-radius:4px;">Lvl ${tier}</span>
            <span style="font-size:10px;color:#34d399;font-weight:700;background:rgba(16,185,129,.15);border:1px solid rgba(16,185,129,.3);padding:1px 6px;border-radius:4px;display:inline-flex;align-items:center;gap:3px;">${icon('zap', '', 10)} -${tierData.speedBonus}% Zeit</span>
            ${nextTier ? `<button id="btn-upgrade-mars-machine" class="btn-buy" ${this.player.cash >= nextTier.costCash ? '' : 'disabled'} style="height:24px;font-size:10.5px;font-weight:700;padding:0 8px;gap:4px;border-radius:5px;" title="${nextTier.desc}">${icon('chevrons-up', '', 11)} Upgrade Lvl ${nextTier.tier} (-${nextTier.speedBonus}%) &bull; €${nextTier.costCash.toLocaleString('de-DE')}</button>` : '<span style="font-size:10px;font-weight:700;color:#34d399;background:rgba(16,185,129,.12);padding:2px 6px;border-radius:4px;">Max Lvl (-${tierData.speedBonus}%)</span>'}
          </div>
        </div>
      </div>
      ${this.renderMarsFactoryLine('synthesize', MARS_FACTORY_PRODUCTS, false)}
    </div>`;
    refreshIcons(container);
    container.querySelector('#btn-upgrade-mars-machine')?.addEventListener('click', () => this.upgradeMarsFactoryMachine());
    container.querySelector('#btn-add-mars-fuel')?.addEventListener('click', () => this.addMarsFactoryFuel(1));
    container.querySelector('#btn-add-mars-fuel-all')?.addEventListener('click', () => this.addMarsFactoryFuel(9999));
    container.querySelector('#btn-collect-mars-output')?.addEventListener('click', () => { if (!this.player.factoryProducts) this.player.factoryProducts = {}; for (const [key,count] of Object.entries(this.marsFactory.output || {})) this.player.factoryProducts[key] = (this.player.factoryProducts[key] || 0) + count; this.marsFactory.output = {}; this.renderMarsFactoryModalBody(); });
    container.querySelectorAll('.mars-buy-slot').forEach(button => button.addEventListener('click', () => this.buyMarsFactorySlot(button.dataset.line)));
    container.querySelectorAll('.mars-enqueue').forEach(button => button.addEventListener('click', () => { const type = button.dataset.type; const item = type === 'refine' ? MARS_REFINED_ORES[button.dataset.key] : MARS_FACTORY_PRODUCTS[button.dataset.key]; if (item) this.enqueueMarsFactoryJob(item, type, 1); }));
  }

  upgradeMarsFactoryMachine() {
    const currentTier = this.marsFactory?.machineTier || 1;
    const nextTierData = MARS_FACTORY_MACHINE_TIERS.find(t => t.tier === currentTier + 1);
    if (!nextTierData) {
      this.scene.events.emit('notify', 'Mars-Fabrik hat bereits die maximale Ausbaustufe erreicht!');
      return;
    }

    if (this.player.cash < nextTierData.costCash) {
      this.scene.events.emit('notify', `Nicht genug Geld! Benötigt: €${nextTierData.costCash.toLocaleString('de-DE')}`);
      return;
    }

    this.player.cash -= nextTierData.costCash;
    const oldMult = getMarsFactorySpeedMultiplier(currentTier);
    if (!this.marsFactory) this.marsFactory = { queue: [], finished: [], output: {}, fuelCoal: 0, machineTier: 1, smeltSlots: 1, craftSlots: 1, lastTimestamp: Date.now() };
    this.marsFactory.machineTier = currentTier + 1;
    const newMult = getMarsFactorySpeedMultiplier(this.marsFactory.machineTier);
    const speedRatio = newMult / oldMult;

    // Laufende Mars-Warteschlange sofort proportional verkürzen
    if (this.marsFactory.queue && this.marsFactory.queue.length > 0) {
      this.marsFactory.queue.forEach(item => {
        item.durationMs = Math.max(300, Math.round(item.durationMs * speedRatio));
        item.remainingMs = Math.max(100, Math.round(item.remainingMs * speedRatio));
      });
    }

    soundFx.playPurchase();
    this.renderMarsFactoryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `⚙️ Mars-Fabrik auf Stufe ${this.marsFactory.machineTier} aufgerüstet (${nextTierData.name})! Herstellungszeit um ${nextTierData.speedBonus}% verkürzt.`);
  }

  renderMarsFactoryLegacyModalBody() {
    const container = document.getElementById('mars-factory-modal-container');
    if (!container) return;

    const p = this.player;
    this.activeMarsFactoryTab = this.activeMarsFactoryTab || 'refine';

    // 1. Frachtraum-Erze zählen
    const cargoCounts = {};
    if (Array.isArray(p.cargo)) {
      p.cargo.forEach(ore => {
        cargoCounts[ore] = (cargoCounts[ore] || 0) + 1;
      });
    }

    // 2. Mars-Depot Erze
    const depotCounts = this.marsDepotOres || {};
    const getAvailableOre = (key) => (cargoCounts[key] || 0) + (depotCounts[key] || 0);

    const consumeOre = (oreKey, count) => {
      let needed = count;
      if (Array.isArray(p.cargo)) {
        const nextCargo = [];
        for (const item of p.cargo) {
          if (item === oreKey && needed > 0) {
            needed--;
          } else {
            nextCargo.push(item);
          }
        }
        p.cargo = nextCargo;
      }
      if (needed > 0 && this.marsDepotOres && this.marsDepotOres[oreKey]) {
        const take = Math.min(needed, this.marsDepotOres[oreKey]);
        this.marsDepotOres[oreKey] -= take;
        needed -= take;
      }
    };

    const getAvailableBar = (barKey) => (p.factoryProducts && p.factoryProducts[barKey]) || 0;

    const consumeBar = (barKey, count) => {
      if (!p.factoryProducts) p.factoryProducts = {};
      p.factoryProducts[barKey] = Math.max(0, (p.factoryProducts[barKey] || 0) - count);
    };

    const getAvailableComp = (compKey) => (p.components && p.components[compKey]) || 0;

    // Maschinen-Ausbaustufe & Multiplikator
    const currentTier = typeof this.marsFactory?.machineTier === 'number' ? this.marsFactory.machineTier : 1;
    const currentTierData = MARS_FACTORY_MACHINE_TIERS.find(t => t.tier === currentTier) || MARS_FACTORY_MACHINE_TIERS[0];
    const nextTierData = MARS_FACTORY_MACHINE_TIERS.find(t => t.tier === currentTier + 1) || null;
    const canAffordUpgrade = nextTierData ? (this.player.cash >= nextTierData.costCash) : false;
    const mult = getMarsFactorySpeedMultiplier(currentTier);

    const machineHeaderHtml = `
      <div style="background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 8px; padding: 8px 12px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
          <strong style="color: #f8fafc; font-size: 12px; letter-spacing: 0.5px; text-transform: uppercase; display: inline-flex; align-items: center; gap: 6px;">
            ${icon('flame', '', 14)} ${currentTierData.name}
          </strong>
          <span style="font-size: 10px; color: #ef4444; font-weight: 700; background: rgba(239, 68, 68, 0.15); padding: 1px 6px; border-radius: 4px;">Lvl ${currentTier}</span>
          ${currentTierData.speedBonus > 0 ? `
            <span style="font-size: 10px; color: #34d399; font-weight: 700; background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.3); padding: 1px 6px; border-radius: 4px; display: inline-flex; align-items: center; gap: 3px;">
              ${icon('zap', '', 10)} -${currentTierData.speedBonus}% Zeit
            </span>
          ` : ''}
        </div>
        ${nextTierData ? `
          <button id="btn-upgrade-mars-machine" class="btn-buy" ${canAffordUpgrade ? '' : 'disabled'} style="height: 26px; font-size: 10.5px; font-weight: 700; padding: 0 10px; gap: 4px; border-radius: 5px;" title="${nextTierData.desc}">
            ${icon('chevrons-up', '', 11)} Upgrade Lvl ${nextTierData.tier} (-${nextTierData.speedBonus}%) &bull; €${nextTierData.costCash.toLocaleString('de-DE')}
          </button>
        ` : `
          <span style="font-size: 10px; font-weight: 700; color: #34d399; background: rgba(16, 185, 129, 0.12); padding: 2px 6px; border-radius: 4px;">Max Lvl (-${currentTierData.speedBonus}%)</span>
        `}
      </div>
    `;

    // Tab Navigation
    const tabNavHtml = `
      <div class="register-tab-bar">
        <button class="register-tab btn-mars-fac-tab ${this.activeMarsFactoryTab === 'refine' ? 'active' : ''}" data-tab="refine">
          ${icon('flame', '', 14)} <span>Erz-Veredelung</span>
        </button>
        <button class="register-tab btn-mars-fac-tab ${this.activeMarsFactoryTab === 'synthesize' ? 'active' : ''}" data-tab="synthesize">
          ${icon('anvil', '', 14)} <span>Bauteil-Synthese</span>
        </button>
      </div>
    `;

    let bodyHtml = '';

    if (this.activeMarsFactoryTab === 'refine') {
      // TAB 1: ERZ-VEREDELUNG
      const refineQueue = (this.marsFactory?.queue || []).filter(j => j.type === 'refine');
      const activeJob = refineQueue[0];
      const queuedCount = Math.max(0, refineQueue.length - 1);

      let activeBannerHtml = '';
      if (activeJob) {
        const pct = Math.min(100, Math.max(0, Math.round(((activeJob.durationMs - activeJob.remainingMs) / activeJob.durationMs) * 100)));
        const clock = this.formatRefineryClock(activeJob.remainingMs);
        activeBannerHtml = `
          <div style="background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(239, 68, 68, 0.45); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <div style="width: 28px; height: 28px; border-radius: 6px; background: rgba(239, 68, 68, 0.2); border: 1px solid rgba(239, 68, 68, 0.4); display: flex; align-items: center; justify-content: center; color: #ef4444;">
                  ${icon('flame', '', 16)}
                </div>
                <div>
                  <div style="font-size: 10.5px; font-weight: 800; color: #fca5a5; letter-spacing: 0.5px; text-transform: uppercase;">Lichtbogenofen in Betrieb:</div>
                  <strong style="font-size: 13px; color: #ffffff;">${activeJob.name}</strong>
                </div>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                ${queuedCount > 0 ? `<span style="font-size: 10.5px; font-weight: 700; color: #f59e0b; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.3); padding: 2px 7px; border-radius: 10px;">+${queuedCount} in Warteschlange</span>` : ''}
                <span id="mars-refine-timer-text" style="font-family: monospace; font-size: 13px; font-weight: 800; color: #fca5a5;">${clock}</span>
              </div>
            </div>
            <div style="width: 100%; height: 8px; background: rgba(0,0,0,0.4); border-radius: 4px; overflow: hidden; border: 1px solid rgba(255,255,255,0.06);">
              <div id="mars-refine-progress-fill" style="width: ${pct}%; height: 100%; background: linear-gradient(90deg, #ef4444, #f97316); border-radius: 4px; transition: width 0.15s ease-out;"></div>
            </div>
          </div>
        `;
      } else {
        activeBannerHtml = `
          <div style="background: rgba(15, 23, 42, 0.5); border: 1px dashed rgba(239, 68, 68, 0.25); border-radius: 10px; padding: 10px 14px; display: flex; align-items: center; justify-content: space-between;">
            <div style="display: flex; align-items: center; gap: 8px; color: #94a3b8; font-size: 12px;">
              ${icon('flame', '', 15)}
              <span>Lichtbogenofen betriebsbereit – Wähle ein Mars-Erz zum Veredeln</span>
            </div>
            <span style="font-family: monospace; font-size: 11px; color: #64748b; background: rgba(255,255,255,0.05); padding: 2px 8px; border-radius: 6px;">Bereit</span>
          </div>
        `;
      }

      const rawStrip = `
        <div style="background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(248, 113, 113, 0.25); border-radius: 10px; padding: 10px 14px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px;">
          <div style="font-size: 11px; font-weight: 800; color: #f87171; letter-spacing: 0.5px; text-transform: uppercase;">
            Rohmineralien (Fracht + Depot):
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 10px; font-size: 11.5px; font-family: monospace;">
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Basalt:</strong> ${getAvailableOre('basalt')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Andesit:</strong> ${getAvailableOre('andesit')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Olivin:</strong> ${getAvailableOre('olivin')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Karbonat:</strong> ${getAvailableOre('karbonat')}</span>
          </div>
        </div>
      `;

      const refinedCards = Object.values(MARS_REFINED_ORES).map(item => {
        const owned = getAvailableBar(item.id);
        let canCraft1 = true;
        let maxCraft = 9999;

        const reqHtml = Object.entries(item.recipe).map(([oreKey, count]) => {
          const avail = getAvailableOre(oreKey);
          if (avail < count) canCraft1 = false;
          maxCraft = Math.min(maxCraft, Math.floor(avail / count));
          const oreName = ORE_DATA[oreKey]?.name || oreKey;
          const ok = avail >= count;
          return `
            <span style="color: ${ok ? '#4ade80' : '#f87171'}; font-size: 11px; background: rgba(0,0,0,0.35); padding: 3px 7px; border-radius: 5px; border: 1px solid ${ok ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.2)'};">
              ${count}x ${oreName} (${avail}/${count})
            </span>
          `;
        }).join('');

        const craftMaxAmount = Math.min(maxCraft, 10);
        const durSec = ((item.durationSec || 10.0) * mult).toFixed(1);

        return `
          <div style="background: rgba(30, 41, 59, 0.65); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px;">
            <div>
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 7px;">
                  <div style="width: 28px; height: 28px; border-radius: 6px; background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.3); display: flex; align-items: center; justify-content: center; color: #ef4444;">
                    ${icon(item.iconName || 'box', '', 16)}
                  </div>
                  <div>
                    <div style="display: flex; align-items: center; gap: 6px;">
                      <strong style="color: #f8fafc; font-size: 13px;">${item.name}</strong>
                      <span style="font-size: 10px; color: #94a3b8; background: rgba(0,0,0,0.3); padding: 1px 5px; border-radius: 4px;">⏱ ${durSec}s${currentTierData.speedBonus > 0 ? ` <span style="color: #34d399;">(-${currentTierData.speedBonus}%)</span>` : ''}</span>
                    </div>
                    <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.3; margin-top: 2px;">${item.desc}</div>
                  </div>
                </div>
                <div style="font-size: 11px; font-weight: 700; color: #38bdf8; background: rgba(56, 189, 248, 0.12); padding: 2px 8px; border-radius: 12px; border: 1px solid rgba(56, 189, 248, 0.25); white-space: nowrap;">
                  Im Lager: ${owned}x
                </div>
              </div>

              <div style="margin-top: 8px; display: flex; flex-wrap: wrap; gap: 6px;">
                ${reqHtml}
              </div>
            </div>

            <div style="display: flex; gap: 6px; margin-top: 4px;">
              <button class="btn-buy btn-sm btn-refine-mars-1" data-key="${item.id}" ${canCraft1 ? '' : 'disabled'} style="flex: 1; height: 32px; font-size: 11px; font-weight: 800;">
                ${icon('flame', '', 12)}
                <span>1x Veredeln (${durSec}s)</span>
              </button>
              ${maxCraft > 1 ? `
                <button class="btn-buy btn-sm btn-refine-mars-max" data-key="${item.id}" data-max="${craftMaxAmount}" style="height: 32px; font-size: 11px; font-weight: 800; padding: 0 10px; background: rgba(51, 65, 85, 0.8);">
                  <span>+${craftMaxAmount}x</span>
                </button>
              ` : ''}
            </div>
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div style="background: rgba(185, 28, 28, 0.18); border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 10px; padding: 12px;">
            <div style="font-size: 13px; font-weight: 700; color: #fca5a5; margin-bottom: 2px;">
              SCHRITT 1: ROHSTOFF-RAFFINATION (ERZE → BARREN)
            </div>
            <p style="font-size: 11.5px; color: #e2e8f0; line-height: 1.4; margin: 0;">
              Schmelze geförderte Mars-Rohmineralien im Hochleistungs-Lichtbogenofen zu reinen Barren und Substraten. Diese werden in <strong>Schritt 2 (Bauteil-Synthese)</strong> für Hangar-Montageteile benötigt.
            </p>
          </div>

          ${activeBannerHtml}
          ${rawStrip}

          <div class="mars-menu-grid">
            ${refinedCards}
          </div>
        </div>
      `;
    } else {
      // TAB 2: BAUTEIL-SYNTHESE
      const synthQueue = (this.marsFactory?.queue || []).filter(j => j.type === 'synthesize');
      const activeJob = synthQueue[0];
      const queuedCount = Math.max(0, synthQueue.length - 1);

      let activeBannerHtml = '';
      if (activeJob) {
        const pct = Math.min(100, Math.max(0, Math.round(((activeJob.durationMs - activeJob.remainingMs) / activeJob.durationMs) * 100)));
        const clock = this.formatRefineryClock(activeJob.remainingMs);
        activeBannerHtml = `
          <div style="background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(56, 189, 248, 0.45); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <div style="width: 28px; height: 28px; border-radius: 6px; background: rgba(56, 189, 248, 0.2); border: 1px solid rgba(56, 189, 248, 0.4); display: flex; align-items: center; justify-content: center; color: #38bdf8;">
                  ${icon('zap', '', 16)}
                </div>
                <div>
                  <div style="font-size: 10.5px; font-weight: 800; color: #7dd3fc; letter-spacing: 0.5px; text-transform: uppercase;">Synthesizer in Betrieb:</div>
                  <strong style="font-size: 13px; color: #ffffff;">${activeJob.name}</strong>
                </div>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                ${queuedCount > 0 ? `<span style="font-size: 10.5px; font-weight: 700; color: #f59e0b; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.3); padding: 2px 7px; border-radius: 10px;">+${queuedCount} in Warteschlange</span>` : ''}
                <span id="mars-synth-timer-text" style="font-family: monospace; font-size: 13px; font-weight: 800; color: #7dd3fc;">${clock}</span>
              </div>
            </div>
            <div style="width: 100%; height: 8px; background: rgba(0,0,0,0.4); border-radius: 4px; overflow: hidden; border: 1px solid rgba(255,255,255,0.06);">
              <div id="mars-synth-progress-fill" style="width: ${pct}%; height: 100%; background: linear-gradient(90deg, #38bdf8, #818cf8); border-radius: 4px; transition: width 0.15s ease-out;"></div>
            </div>
          </div>
        `;
      } else {
        activeBannerHtml = `
          <div style="background: rgba(15, 23, 42, 0.5); border: 1px dashed rgba(56, 189, 248, 0.25); border-radius: 10px; padding: 10px 14px; display: flex; align-items: center; justify-content: space-between;">
            <div style="display: flex; align-items: center; gap: 8px; color: #94a3b8; font-size: 12px;">
              ${icon('layers', '', 15)}
              <span>Synthesizer betriebsbereit – Wähle ein Bauteil zur Fertigung</span>
            </div>
            <span style="font-family: monospace; font-size: 11px; color: #64748b; background: rgba(255,255,255,0.05); padding: 2px 8px; border-radius: 6px;">Bereit</span>
          </div>
        `;
      }

      const barStrip = `
        <div style="background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 10px; padding: 10px 14px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px;">
          <div style="font-size: 11px; font-weight: 800; color: #38bdf8; letter-spacing: 0.5px; text-transform: uppercase;">
            Veredelte Barren & Substrate (Lager):
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 10px; font-size: 11.5px; font-family: monospace;">
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Basalt:</strong> ${getAvailableBar('bar_mars_basalt')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Andesit:</strong> ${getAvailableBar('bar_mars_andesit')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Olivin:</strong> ${getAvailableBar('bar_mars_olivin')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Karbonat:</strong> ${getAvailableBar('bar_mars_karbonat')}</span>
          </div>
        </div>
      `;

      const compCards = Object.values(MARS_FACTORY_PRODUCTS).map(prod => {
        const owned = getAvailableComp(prod.compKey);
        let canCraft1 = true;

        const reqHtml = Object.entries(prod.recipe).map(([barKey, count]) => {
          const avail = getAvailableBar(barKey);
          if (avail < count) canCraft1 = false;
          const barName = MARS_REFINED_ORES[barKey]?.name || barKey;
          const ok = avail >= count;
          return `
            <span style="color: ${ok ? '#4ade80' : '#f87171'}; font-size: 11px; background: rgba(0,0,0,0.35); padding: 3px 7px; border-radius: 5px; border: 1px solid ${ok ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.2)'};">
              ${count}x ${barName} (${avail}/${count})
            </span>
          `;
        }).join('');

        const durSec = ((prod.durationSec || 14.0) * mult).toFixed(1);

        return `
          <div style="background: rgba(30, 41, 59, 0.65); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px;">
            <div>
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 7px;">
                  <div style="width: 28px; height: 28px; border-radius: 6px; background: rgba(56, 189, 248, 0.15); border: 1px solid rgba(56, 189, 248, 0.3); display: flex; align-items: center; justify-content: center; color: #38bdf8;">
                    ${icon(prod.iconName || 'layers', '', 16)}
                  </div>
                  <div>
                    <div style="display: flex; align-items: center; gap: 6px;">
                      <strong style="color: #f8fafc; font-size: 13px;">${prod.name}</strong>
                      <span style="font-size: 10px; color: #94a3b8; background: rgba(0,0,0,0.3); padding: 1px 5px; border-radius: 4px;">⏱ ${durSec}s${currentTierData.speedBonus > 0 ? ` <span style="color: #34d399;">(-${currentTierData.speedBonus}%)</span>` : ''}</span>
                    </div>
                    <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.3; margin-top: 2px;">${prod.desc}</div>
                  </div>
                </div>
                <div style="font-size: 11px; font-weight: 700; color: #a855f7; background: rgba(168, 85, 247, 0.12); padding: 2px 8px; border-radius: 12px; border: 1px solid rgba(168, 85, 247, 0.25); white-space: nowrap;">
                  Im Besitz: ${owned}x
                </div>
              </div>

              <div style="margin-top: 8px; display: flex; flex-wrap: wrap; gap: 6px;">
                ${reqHtml}
              </div>
            </div>

            <div style="display: flex; gap: 6px; margin-top: 4px;">
              <button class="btn-buy btn-sm btn-craft-mars" data-key="${prod.id}" ${canCraft1 ? '' : 'disabled'} style="width: 100%; height: 32px; font-size: 11px; font-weight: 800;">
                ${icon('zap', '', 12)}
                <span>1x Synthetisieren (${durSec}s)</span>
              </button>
            </div>
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div style="background: rgba(14, 165, 233, 0.18); border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 10px; padding: 12px;">
            <div style="font-size: 13px; font-weight: 700; color: #7dd3fc; margin-bottom: 2px;">
              SCHRITT 2: BAUTEIL-SYNTHESE (BARREN → MONTAGETEILE)
            </div>
            <p style="font-size: 11.5px; color: #e2e8f0; line-height: 1.4; margin: 0;">
              Kombiniere veredelte Barren zu hochentwickelten Baugruppen. Diese Komponenten werden im <strong>Exo-Hangar</strong> zur Montage der Stufen 11–15 benötigt, sobald der Bauplan im <strong>Ares-Labor</strong> erforscht ist.
            </p>
          </div>

          ${activeBannerHtml}
          ${barStrip}

          <div class="mars-menu-grid">
            ${compCards}
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="mars-earth-menu register-tab-container" style="display: flex; flex-direction: column;">
        ${machineHeaderHtml}
        ${tabNavHtml}
        <div class="register-tab-panel" style="display: flex; flex-direction: column; gap: 12px;">
          ${bodyHtml}
        </div>
      </div>
    `;

    // Maschinen Upgrade Handler Mars
    const btnUpgradeMars = container.querySelector('#btn-upgrade-mars-machine');
    if (btnUpgradeMars) {
      btnUpgradeMars.onclick = () => {
        this.upgradeMarsFactoryMachine();
      };
    }

    // Tab Wechsel Handler
    const tabButtons = container.querySelectorAll('.btn-mars-fac-tab');
    tabButtons.forEach(btn => {
      btn.onclick = () => {
        this.activeMarsFactoryTab = btn.getAttribute('data-tab');
        this.renderMarsFactoryModalBody();
      };
    });

    // Veredeln 1x Handler
    const refine1Btns = container.querySelectorAll('.btn-refine-mars-1');
    refine1Btns.forEach(btn => {
      btn.onclick = () => {
        const itemKey = btn.getAttribute('data-key');
        const item = MARS_REFINED_ORES[itemKey];
        if (!item) return;

        for (const [oreKey, reqCount] of Object.entries(item.recipe)) {
          if (getAvailableOre(oreKey) < reqCount) return;
        }

        for (const [oreKey, reqCount] of Object.entries(item.recipe)) {
          consumeOre(oreKey, reqCount);
        }

        const curMult = getMarsFactorySpeedMultiplier(this.marsFactory?.machineTier || 1);
        const durMs = Math.max(300, Math.round((item.durationSec || 10.0) * curMult * 1000));
        this.marsFactory.queue.push({
          id: `mf_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
          type: 'refine',
          productKey: item.id,
          name: item.name,
          durationMs: durMs,
          remainingMs: durMs
        });

        soundFx.playSmelt();
        this.scene.events.emit('notify', `⏳ 1x ${item.name} in Auftrag gegeben (${(durMs / 1000).toFixed(1)}s)!`);
        this.renderMarsFactoryModalBody();
      };
    });

    // Veredeln Max Handler
    const refineMaxBtns = container.querySelectorAll('.btn-refine-mars-max');
    refineMaxBtns.forEach(btn => {
      btn.onclick = () => {
        const itemKey = btn.getAttribute('data-key');
        const count = parseInt(btn.getAttribute('data-max'), 10) || 1;
        const item = MARS_REFINED_ORES[itemKey];
        if (!item || count <= 0) return;

        for (const [oreKey, reqCount] of Object.entries(item.recipe)) {
          if (getAvailableOre(oreKey) < reqCount * count) return;
        }

        for (const [oreKey, reqCount] of Object.entries(item.recipe)) {
          consumeOre(oreKey, reqCount * count);
        }

        const curMult = getMarsFactorySpeedMultiplier(this.marsFactory?.machineTier || 1);
        const durMs = Math.max(300, Math.round((item.durationSec || 10.0) * curMult * 1000));
        for (let i = 0; i < count; i++) {
          this.marsFactory.queue.push({
            id: `mf_${Date.now()}_${i}_${Math.random().toString(36).substr(2, 6)}`,
            type: 'refine',
            productKey: item.id,
            name: item.name,
            durationMs: durMs,
            remainingMs: durMs
          });
        }

        soundFx.playSmelt();
        this.scene.events.emit('notify', `⏳ ${count}x ${item.name} in Warteschlange eingereiht!`);
        this.renderMarsFactoryModalBody();
      };
    });

    // Synthetisieren Handler
    const craftBtns = container.querySelectorAll('.btn-craft-mars');
    craftBtns.forEach(btn => {
      btn.onclick = () => {
        const prodId = btn.getAttribute('data-key');
        const prod = MARS_FACTORY_PRODUCTS[prodId];
        if (!prod) return;

        for (const [barKey, reqCount] of Object.entries(prod.recipe)) {
          if (getAvailableBar(barKey) < reqCount) return;
        }

        for (const [barKey, reqCount] of Object.entries(prod.recipe)) {
          consumeBar(barKey, reqCount);
        }

        const curMult = getMarsFactorySpeedMultiplier(this.marsFactory?.machineTier || 1);
        const durMs = Math.max(300, Math.round((prod.durationSec || 14.0) * curMult * 1000));
        this.marsFactory.queue.push({
          id: `mf_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
          type: 'synthesize',
          productKey: prod.compKey,
          name: prod.name,
          durationMs: durMs,
          remainingMs: durMs
        });

        soundFx.playSmelt();
        this.scene.events.emit('notify', `⏳ 1x ${prod.name} in Montage (${(durMs / 1000).toFixed(1)}s)!`);
        this.renderMarsFactoryModalBody();
      };
    });
  }

  // =========================================================
  // ARES-FORSCHUNGSLABOR: 1. EXO-BAUPLÄNE (GELD) & 2. ASTROPHYSIK
  // =========================================================
  openMarsLabModal() {
    const p = this.player;
    this.activeMarsLabTab = this.activeMarsLabTab || 'blueprints';

    if (!p.marsResearch) {
      p.marsResearch = { vacuumThermo: 0, seismicSonar: 0, cryoThermal: 0, shuttleCargo: 0 };
    }

    const tabNavHtml = `
      <div class="register-tab-bar">
        <button class="register-tab btn-mars-lab-tab ${this.activeMarsLabTab === 'blueprints' ? 'active' : ''}" data-tab="blueprints">
          ${icon('cpu', '', 14)} <span>Exo-Baupläne</span>
        </button>
        <button class="register-tab btn-mars-lab-tab ${this.activeMarsLabTab === 'tech' ? 'active' : ''}" data-tab="tech">
          ${icon('atom', '', 14)} <span>Astrophysik & Tech-Module</span>
        </button>
      </div>
    `;

    let bodyHtml = '';

    if (this.activeMarsLabTab === 'blueprints') {
      // TAB 1: EXO-BAUPLÄNE (MIT GELD ERFORSCHEN)
      const tracks = [
        { id: 'drill', title: 'BOHRKOPF', iconName: 'crosshair', resKey: 'researchedDrillTier', curTier: p.drillTier || 1, tiers: DRILL_TIERS },
        { id: 'engine', title: 'FAHRWERK', iconName: 'zap', resKey: 'researchedEngineTier', curTier: p.engineTier || 1, tiers: ENGINE_TIERS },
        { id: 'tank', title: 'TREIBSTOFF-TANK', iconName: 'fuel', resKey: 'researchedTankTier', curTier: p.tankTier || 1, tiers: TANK_TIERS },
        { id: 'hull', title: 'PANZERUNG', iconName: 'shield', resKey: 'researchedHullTier', curTier: p.hullTier || 1, tiers: HULL_TIERS },
        { id: 'cargo', title: 'FRACHTRAUM', iconName: 'package', resKey: 'researchedCargoTier', curTier: p.cargoTier || 1, tiers: CARGO_TIERS },
        { id: 'sensor', title: 'SENSOR-ARRAY', iconName: 'radar', resKey: 'researchedSensorTier', curTier: p.sensorTier || 1, tiers: SENSOR_TIERS }
      ];

      const cardsHtml = tracks.map(track => {
        const curRes = Math.max(10, p[track.resKey] || track.curTier || 10);
        const isMax = curRes >= 15;
        const nextTierNum = curRes + 1;
        const nextData = track.tiers[nextTierNum - 1];
        const cost = MARS_BLUEPRINT_RESEARCH_COSTS[nextTierNum] || 500000;
        const canAffordCash = p.cash >= cost;

        // Segmente für Stufen 11-15
        let segmentsHtml = '<div style="display: flex; gap: 4px; margin: 6px 0;">';
        for (let s = 11; s <= 15; s++) {
          const isDone = curRes >= s;
          const isCurrent = curRes === s;
          segmentsHtml += `
            <div style="flex: 1; height: 16px; border-radius: 4px; font-size: 10px; font-weight: 800; display: flex; align-items: center; justify-content: center; background: ${isDone ? 'rgba(16, 185, 129, 0.25)' : (s === nextTierNum ? 'rgba(168, 85, 247, 0.25)' : 'rgba(15, 23, 42, 0.6)')}; border: 1px solid ${isDone ? '#10b981' : (s === nextTierNum ? '#a855f7' : 'rgba(255,255,255,0.1)')}; color: ${isDone ? '#34d399' : (s === nextTierNum ? '#c084fc' : '#64748b')};">
              T${s}
            </div>
          `;
        }
        segmentsHtml += '</div>';

        return `
          <div class="tech-category-card" style="gap: 8px;">
            <div>
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <div style="display: flex; align-items: center; gap: 7px;">
                  <div style="width: 26px; height: 26px; border-radius: 6px; background: rgba(168, 85, 247, 0.15); border: 1px solid rgba(168, 85, 247, 0.3); display: flex; align-items: center; justify-content: center; color: #c084fc;">
                    ${icon(track.iconName, '', 15)}
                  </div>
                  <strong style="color: #f8fafc; font-size: 13px;">${track.title}</strong>
                </div>
                <span style="font-size: 11px; font-weight: 700; color: #c084fc; background: rgba(168, 85, 247, 0.12); padding: 2px 7px; border-radius: 10px;">
                  Bauplan: Stufe ${curRes}/15
                </span>
              </div>

              ${segmentsHtml}

              <div style="font-size: 11px; color: #cbd5e1; margin-top: 2px;">
                Montiert am Fahrzeug: <strong style="color: #38bdf8;">Stufe ${track.curTier}</strong>
              </div>

              ${isMax ? `
                <div style="font-size: 11.5px; font-weight: 700; color: #10b981; padding: 8px 0; display: flex; align-items: center; gap: 6px;">
                  ${icon('award', '', 15)} ✨ OMEGA-BAUPLAN VOLLSTÄNDIG ERFORSCHT
                </div>
              ` : `
                <div style="background: rgba(15, 23, 42, 0.6); border-radius: 6px; padding: 8px; margin-top: 6px; display: flex; flex-direction: column; gap: 3px;">
                  <div style="font-size: 11px; color: #94a3b8;">NÄCHSTER BAUPLAN: <strong style="color: #c084fc;">${nextData.name}</strong> (${nextData.stat || ''})</div>
                  <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.3;">${nextData.desc}</div>
                  <div style="margin-top: 4px; display: flex; align-items: center; gap: 6px;">
                    <span style="color: ${canAffordCash ? '#fbbf24' : '#f87171'}; font-size: 11.5px; font-weight: 800;">
                      Forschungskosten: €${cost.toLocaleString('de-DE')}
                    </span>
                  </div>
                </div>
              `}
            </div>

            ${!isMax ? `
              <button class="btn-buy btn-sm btn-research-blueprint" data-track="${track.id}" data-tier="${nextTierNum}" ${canAffordCash ? '' : 'disabled'} style="width: 100%; height: 32px; font-size: 11px; font-weight: 800; margin-top: 4px; background: linear-gradient(135deg, #7c3aed, #6d28d9); border-color: #8b5cf6;">
                ${icon('cpu', '', 12)}
                <span>${canAffordCash ? `🔬 STUFE ${nextTierNum} BAUPLAN ERFORSCHEN` : `GELD FEHLT (€${cost.toLocaleString('de-DE')})`}</span>
              </button>
            ` : ''}
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div class="tech-category-card">
            <div class="cat-header-row">
              <div class="cat-title-wrap">${icon('cpu', '', 16)} Exo-Bauplan-Forschung</div>
              <div class="cat-status-pill"><strong>Stufen 11–15</strong></div>
            </div>
          </div>

          <div class="mars-menu-grid mars-blueprint-list">
            ${cardsHtml}
          </div>
        </div>
      `;
    } else {
      // TAB 2: ASTROPHYSIK & TECH-MODULE
      const researchTracks = [
        {
          id: 'vacuumThermo',
          title: 'VAKUUM-THERMODYNAMIK',
          iconName: 'flame',
          curTier: p.marsResearch.vacuumThermo || 0,
          maxTier: 3,
          tiers: [
            { name: 'Subatomare Wärmeregulierung', stat: '-15% Treibstoffverbrauch', desc: 'Optimiert Verbrennung und Plasmafluss im Mars-Vakuum.', cost: 280000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
            { name: 'Kryo-Plasma-Isolation', stat: '-30% Treibstoffverbrauch', desc: 'Verhindert Wärmeverluste der Triebwerke im Marsklima.', cost: 850000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
            { name: 'Zero-Kelvin-Entropiefeld', stat: '-45% Treibstoffverbrauch', desc: 'Nahezu verlustfreie thermodynamische Energiewandlung.', cost: 2100000, comp: { key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2 } }
          ],
          apply: (t) => { p.marsResearch.vacuumThermo = t; }
        },
        {
          id: 'seismicSonar',
          title: 'SEISMISCHER MARS-SONAR',
          iconName: 'radar',
          curTier: p.marsResearch.seismicSonar || 0,
          maxTier: 3,
          tiers: [
            { name: 'Niederfrequenz-Krustenscanner', stat: '+1.0 Kacheln Reichweite', desc: 'Dringt durch dichte Mars-Basalt-Schichten.', cost: 320000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
            { name: 'Resonanz-Adern-Detektor', stat: '+2.0 Kacheln Reichweite', desc: 'Erfasst verborgene Olivin- und Karbonat-Taschen frühzeitig.', cost: 950000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
            { name: 'Subterrane Neutrino-Tomographie', stat: '+3.0 Kacheln Reichweite', desc: 'Röntgt das gesamte Umfeld bis tief in den Mars-Kern.', cost: 2300000, comp: { key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2 } }
          ],
          apply: (t) => { p.marsResearch.seismicSonar = t; }
        },
        {
          id: 'cryoThermal',
          title: 'KRYO-THERMAL-SCHUTZ',
          iconName: 'shield',
          curTier: p.marsResearch.cryoThermal || 0,
          maxTier: 3,
          tiers: [
            { name: 'Schlagdämpfende Basalt-Puffer', stat: '-20% Rumpfschaden', desc: 'Verringert Kollisions- und Fallschäden auf Mars.', cost: 300000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
            { name: 'Silikat-Thermoschock-Schild', stat: '-40% Rumpfschaden', desc: 'Absorbiert Erschütterungen im Tiefengestein.', cost: 900000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
            { name: 'Quanten-Strukturfeld', stat: '-60% Rumpfschaden', desc: 'Schützt den Rumpf selbst vor extremsten Einstürzen.', cost: 2200000, comp: { key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2 } }
          ],
          apply: (t) => { p.marsResearch.cryoThermal = t; }
        },
        {
          id: 'shuttleCargo',
          title: 'SUBATOMARE FRACHTKOMPRESSION',
          iconName: 'package',
          curTier: p.marsResearch.shuttleCargo || 0,
          maxTier: 3,
          tiers: [
            { name: 'Molekular-Kompression Alpha', stat: '+10% Max-Laderaum', desc: 'Erweitert den Fahrzeug-Frachtraum dauerhaft um 10%.', cost: 350000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
            { name: 'Molekular-Kompression Beta', stat: '+20% Max-Laderaum', desc: 'Kompaktlagerung (+20%) für große Bergbau-Expeditionen.', cost: 1100000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
            { name: 'Subraum-Faltkammer', stat: '+35% Max-Laderaum', desc: 'Faltet den Laderaum in höhere Dimensionen (+35%).', cost: 2800000, comp: { key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2 } }
          ],
          apply: (t) => {
            p.marsResearch.shuttleCargo = t;
            p.upgradeCargo(p.cargoTier || 1);
          }
        }
      ];

      const cardsHtml = researchTracks.map(track => {
        const isMax = track.curTier >= track.maxTier;
        const nextTier = track.tiers[track.curTier];
        const curTierData = track.curTier > 0 ? track.tiers[track.curTier - 1] : null;

        let canAffordCash = false;
        let canAffordComp = false;
        let compHtml = '';

        if (nextTier) {
          canAffordCash = p.cash >= nextTier.cost;
          const compCount = (p.components && p.components[nextTier.comp.key]) || 0;
          canAffordComp = compCount >= nextTier.comp.count;
          compHtml = `
            <span style="color: ${canAffordComp ? '#4ade80' : '#f87171'}; font-size: 11px; background: rgba(0,0,0,0.35); padding: 3px 7px; border-radius: 5px; border: 1px solid ${canAffordComp ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.2)'};">
              ${nextTier.comp.count}x ${nextTier.comp.name} (${compCount}/${nextTier.comp.count})
            </span>
          `;
        }

        const canBuy = nextTier && canAffordCash && canAffordComp;

        return `
          <div style="background: rgba(30, 41, 59, 0.65); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px;">
            <div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                <div style="display: flex; align-items: center; gap: 7px;">
                  <div style="width: 26px; height: 26px; border-radius: 6px; background: rgba(96, 165, 250, 0.15); border: 1px solid rgba(96, 165, 250, 0.3); display: flex; align-items: center; justify-content: center; color: #60a5fa;">
                    ${icon(track.iconName, '', 15)}
                  </div>
                  <strong style="color: #f8fafc; font-size: 13px;">${track.title}</strong>
                </div>
                <span style="font-size: 11.5px; font-weight: 700; color: #60a5fa; background: rgba(96,165,250,0.12); padding: 2px 7px; border-radius: 10px;">
                  Stufe ${track.curTier}/${track.maxTier}
                </span>
              </div>

              <div style="font-size: 11.5px; color: #cbd5e1; margin-top: 4px;">
                Aktuell: <strong style="color: ${track.curTier > 0 ? '#10b981' : '#94a3b8'};">${curTierData ? curTierData.stat : 'Kein Effekt'}</strong>
              </div>

              ${isMax ? `
                <div style="font-size: 12px; font-weight: 700; color: #10b981; padding: 10px 0; display: flex; align-items: center; gap: 6px;">
                  ${icon('award', '', 16)} VOLLSTÄNDIG ERFORSCHT
                </div>
              ` : `
                <div style="background: rgba(15, 23, 42, 0.6); border-radius: 6px; padding: 8px; margin-top: 6px; display: flex; flex-direction: column; gap: 4px;">
                  <div style="font-size: 11px; color: #94a3b8;">NÄCHSTE FORSCHUNG: <strong style="color: #93c5fd;">${nextTier.name}</strong> (${nextTier.stat})</div>
                  <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.3;">${nextTier.desc}</div>
                  <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 4px;">
                    <span style="color: ${canAffordCash ? '#fbbf24' : '#f87171'}; font-size: 11px; font-weight: 700;">
                      €${nextTier.cost.toLocaleString('de-DE')}
                    </span>
                    ${compHtml}
                  </div>
                </div>
              `}
            </div>

            ${!isMax ? `
              <button class="btn-buy btn-sm btn-research-tech" data-track="${track.id}" ${canBuy ? '' : 'disabled'} style="width: 100%; height: 32px; font-size: 11px; font-weight: 800; margin-top: 4px;">
                ${icon('atom', '', 12)}
                <span>${canBuy ? `STUFE ${track.curTier + 1} ERFORSCHEN` : 'RESSOURCEN FEHLEN'}</span>
              </button>
            ` : ''}
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div class="tech-category-card">
            <div class="cat-header-row">
              <div class="cat-title-wrap">${icon('atom', '', 16)} Astrophysikalische Technologien</div>
              <div class="cat-status-pill">Mars-Spezialforschung</div>
            </div>
          </div>

          <div class="mars-menu-grid">
            ${cardsHtml}
          </div>
        </div>
      `;
    }

    const content = `
      <div class="mars-earth-menu register-tab-container" style="display: flex; flex-direction: column;">
        ${tabNavHtml}
        <div class="register-tab-panel" style="display: flex; flex-direction: column; gap: 12px;">
          ${bodyHtml}
        </div>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('microscope', '', 18)}
        <span>ARES-FORSCHUNGSLABOR</span>
      </div>
    `, content, 680);

    // Tab Wechsel Handler
    const labTabs = this.modalBodyEl?.querySelectorAll('.btn-mars-lab-tab') || [];
    labTabs.forEach(btn => {
      btn.onclick = () => {
        this.activeMarsLabTab = btn.getAttribute('data-tab');
        this.openMarsLabModal();
      };
    });

    // Bauplan-Forschung Handler (mit Geld)
    const bpBtns = this.modalBodyEl?.querySelectorAll('.btn-research-blueprint') || [];
    bpBtns.forEach(btn => {
      btn.onclick = () => {
        const trackId = btn.getAttribute('data-track');
        const targetTier = parseInt(btn.getAttribute('data-tier'), 10);
        const cost = MARS_BLUEPRINT_RESEARCH_COSTS[targetTier] || 500000;
        if (p.cash < cost) return;

        const tracks = [
          { id: 'drill', resKey: 'researchedDrillTier', tiers: DRILL_TIERS },
          { id: 'engine', resKey: 'researchedEngineTier', tiers: ENGINE_TIERS },
          { id: 'tank', resKey: 'researchedTankTier', tiers: TANK_TIERS },
          { id: 'hull', resKey: 'researchedHullTier', tiers: HULL_TIERS },
          { id: 'cargo', resKey: 'researchedCargoTier', tiers: CARGO_TIERS },
          { id: 'sensor', resKey: 'researchedSensorTier', tiers: SENSOR_TIERS }
        ];
        const track = tracks.find(t => t.id === trackId);
        if (!track) return;

        p.cash -= cost;
        p[track.resKey] = targetTier;

        const tierData = track.tiers[targetTier - 1];
        const tierName = tierData ? tierData.name : `Stufe ${targetTier}`;

        soundFx.playPurchase();
        this.scene.events.emit('notify', `🔬 Bauplan für ${tierName} erforscht! Kann jetzt im Exo-Hangar montiert werden.`);
        this.openMarsLabModal();
      };
    });

    // Tech-Module Forschung Handler
    const techBtns = this.modalBodyEl?.querySelectorAll('.btn-research-tech') || [];
    techBtns.forEach(btn => {
      btn.onclick = () => {
        const trackId = btn.getAttribute('data-track');
        const tracks = [
          {
            id: 'vacuumThermo',
            title: 'Vakuum-Thermodynamik',
            tiers: [
              { cost: 280000, comp: { key: 'mars_basalt_fiber', count: 2 } },
              { cost: 850000, comp: { key: 'mars_andesit_plate', count: 2 } },
              { cost: 2100000, comp: { key: 'mars_olivin_lens', count: 2 } }
            ],
            apply: (t) => { p.marsResearch.vacuumThermo = t; }
          },
          {
            id: 'seismicSonar',
            title: 'Seismischer Mars-Sonar',
            tiers: [
              { cost: 320000, comp: { key: 'mars_basalt_fiber', count: 2 } },
              { cost: 950000, comp: { key: 'mars_andesit_plate', count: 2 } },
              { cost: 2300000, comp: { key: 'mars_olivin_lens', count: 2 } }
            ],
            apply: (t) => { p.marsResearch.seismicSonar = t; }
          },
          {
            id: 'cryoThermal',
            title: 'Kryo-Thermal-Schutz',
            tiers: [
              { cost: 300000, comp: { key: 'mars_basalt_fiber', count: 2 } },
              { cost: 900000, comp: { key: 'mars_andesit_plate', count: 2 } },
              { cost: 2200000, comp: { key: 'mars_carbon_core', count: 2 } }
            ],
            apply: (t) => { p.marsResearch.cryoThermal = t; }
          },
          {
            id: 'shuttleCargo',
            title: 'Subatomare Frachtkompression',
            tiers: [
              { cost: 350000, comp: { key: 'mars_basalt_fiber', count: 2 } },
              { cost: 1100000, comp: { key: 'mars_andesit_plate', count: 2 } },
              { cost: 2800000, comp: { key: 'mars_carbon_core', count: 2 } }
            ],
            apply: (t) => {
              p.marsResearch.shuttleCargo = t;
              p.upgradeCargo(p.cargoTier || 1);
            }
          }
        ];
        const track = tracks.find(t => t.id === trackId);
        if (!track) return;
        const curTier = p.marsResearch[trackId] || 0;
        const nextTier = track.tiers[curTier];
        if (!nextTier || p.cash < nextTier.cost) return;

        const compCount = (p.components && p.components[nextTier.comp.key]) || 0;
        if (compCount < nextTier.comp.count) return;

        p.cash -= nextTier.cost;
        p.components[nextTier.comp.key] -= nextTier.comp.count;
        track.apply(curTier + 1);

        soundFx.playPurchase();
        this.scene.events.emit('notify', `🔬 ${track.title} Stufe ${curTier + 1} erfolgreich erforscht!`);
        this.openMarsLabModal();
      };
    });
  }

  // =========================================================
  // EXO-HANGAR: GEMEINSAME WERKSTATT- UND AUSRÜSTUNGSFUNKTION
  // =========================================================
  openMarsHangarModal(tab = null) {
    if (tab && ['workshop', 'gear', 'insurance'].includes(tab)) this.activeMarsHangarTab = tab;
    this.activeMarsHangarTab = this.activeMarsHangarTab || 'workshop';
    const active = this.activeMarsHangarTab;
    const tiers = [
      { tier: 1, name: 'Exo-Servicebasis I', fuelSpeed: 6, repairSpeed: 12, cost: 0 },
      { tier: 2, name: 'Druckluft-Servicebasis II', fuelSpeed: 14, repairSpeed: 28, cost: 18000 },
      { tier: 3, name: 'Ares-Quantenwerkstatt III', fuelSpeed: 28, repairSpeed: 56, cost: 75000 }
    ];
    const current = tiers.find(t => t.tier === (this.marsHangarTier || 1)) || tiers[0];
    const next = tiers.find(t => t.tier === (this.marsHangarTier || 1) + 1);
    const nav = `<div class="register-tab-bar"><button class="register-tab mars-hangar-tab ${active === 'workshop' ? 'active' : ''}" data-tab="workshop">${icon('wrench', '', 14)} Werkstatt</button><button class="register-tab mars-hangar-tab ${active === 'gear' ? 'active' : ''}" data-tab="gear">${icon('backpack', '', 14)} Ausrüstung</button><button class="register-tab mars-hangar-tab ${active === 'insurance' ? 'active' : ''}" data-tab="insurance">${icon('shield-check', '', 14)} Versicherung</button></div>`;
    let body = '';
    if (active === 'workshop') {
      const canUpgrade = !!next && this.player.cash >= next.cost;
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('wrench', '', 16)} Exo-Hangar</div><div class="cat-status-pill">Stufe ${current.tier}/3</div></div><div class="segmented-progress-bar">${tiers.map(t => `<div class="seg-step ${t.tier <= current.tier ? 'completed' : 'active'}">Stufe ${t.tier}</div>`).join('')}</div><div class="cat-action-row"><div class="cat-next-desc"><strong>Tank ${current.fuelSpeed} L/s · Reparatur ${current.repairSpeed} HP/s</strong><span>${next ? `Nächste Stufe: ${next.name}` : 'Maximale Werkstattstufe erreicht'}</span></div>${next ? `<button class="btn-buy" id="btn-upgrade-mars-hangar" ${canUpgrade ? '' : 'disabled'}>Stufe ${next.tier} · €${next.cost.toLocaleString('de-DE')}</button>` : ''}</div></div>${this.renderVehiclePaintCard()}${this.renderDrillerUpgradeCards('mars-hangar')}`;
    } else if (active === 'insurance') {
      body = this.scene?.hud?.missionsModal?.renderInsuranceTab?.() || '';
    } else {
      const items = EXPEDITION_ITEMS.map(item => ({ item, researched: isExpeditionItemResearched(this.player, item), count: this.player.gadgets?.[item.key] || 0 }));
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('backpack', '', 16)} Ares-Ausrüstung</div><div class="cat-status-pill">TNT · Notfall · Stationen</div></div></div>${items.map(({ item, researched, count }) => { const marsName = item.key.startsWith('tube') ? `Mars-Fördermodul ${item.badge}` : item.key.startsWith('fuel') ? `Mars-Tankmodul ${item.badge}` : item.key === 'vein_repeater' ? 'ARES-Link Repeater' : item.key === 'dynamite' ? 'Ares-TNT-Sprengsatz' : item.key === 'fuel_canister' ? 'Mars-Notfalltreibstoff' : 'Mars-Hüllenreparatur'; const needsCargo = (item.key === 'fuel_canister' || item.key === 'repair_kit'); const cargoBlocked = needsCargo && this.player.isCargoFull; const itemPrice = getExpeditionItemPrice(this.player, item); return `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon(item.icon || 'package', '', 15)} ${marsName}</div><div class="cat-status-pill">Vorrat ${count}</div></div><div style="font-size:10.5px;color:#94a3b8">${item.desc}${needsCargo ? ' <span style="color:#FA9549;font-weight:700;">(1 Platz im Inventar)</span>' : ''}</div><div class="cat-action-row"><span style="font-size:10.5px;color:${researched ? '#34d399' : '#f87171'}">${researched ? 'Erforscht' : 'Zuerst im Labor erforschen'}</span><button class="btn-buy btn-sm mars-hangar-buy" data-gadget="${item.key}" data-price="${itemPrice}" ${researched && this.player.cash >= itemPrice && !cargoBlocked ? '' : 'disabled'}>${cargoBlocked ? 'Inventar voll' : `+ Kaufen · €${itemPrice.toLocaleString('de-DE')}`}</button></div></div>`; }).join('')}`;
    }
    this.openModal(`<div style="display:flex;align-items:center;gap:8px">${icon('wrench', '', 18)}<span>EXO-HANGAR</span></div>`, `<div class="register-tab-container" style="display:flex;flex-direction:column">${nav}<div class="register-tab-panel">${body}</div></div>`, 760);
    if (active === 'insurance') {
      this.scene?.hud?.missionsModal?.attachInsuranceListeners?.(this.modalBodyEl, () => this.openMarsHangarModal('insurance'));
    }
    this.modalBodyEl.querySelectorAll('.mars-hangar-tab').forEach(btn => btn.onclick = () => this.openMarsHangarModal(btn.dataset.tab));
    this.bindDrillerMountHandlers('mars-hangar', () => this.openMarsHangarModal('workshop'));
    this.bindVehiclePaintHandlers(this.modalBodyEl, () => this.openMarsHangarModal('workshop'));
    this.modalBodyEl.querySelectorAll('.mars-hangar-buy').forEach(btn => btn.onclick = () => { if (this.buyGadget(btn.dataset.gadget, Number(btn.dataset.price))) this.openMarsHangarModal('gear'); });
    document.getElementById('btn-upgrade-mars-hangar')?.addEventListener('click', () => { if (!next || this.player.cash < next.cost) return; this.player.cash -= next.cost; this.marsHangarTier = next.tier; soundFx.playUpgrade(); this.openMarsHangarModal('workshop'); });
  }

  openMarsHangarLegacyModal() {
    const p = this.player;

    const categories = [
      {
        id: 'drill',
        title: 'BOHRKOPF',
        iconName: 'crosshair',
        curTier: p.drillTier || 1,
        resKey: 'researchedDrillTier',
        tiers: DRILL_TIERS,
        upgradeFn: (t) => p.upgradeDrill(t)
      },
      {
        id: 'engine',
        title: 'FAHRWERK',
        iconName: 'zap',
        curTier: p.engineTier || 1,
        resKey: 'researchedEngineTier',
        tiers: ENGINE_TIERS,
        upgradeFn: (t) => {
          p.engineTier = t;
          const data = ENGINE_TIERS[t - 1];
          if (data) {
            p.moveDuration = data.moveDuration;
            p.flightSpeed = data.flightSpeed;
          }
        }
      },
      {
        id: 'tank',
        title: 'TREIBSTOFF-TANK',
        iconName: 'fuel',
        curTier: p.tankTier || 1,
        resKey: 'researchedTankTier',
        tiers: TANK_TIERS,
        upgradeFn: (t) => {
          p.tankTier = t;
          const data = TANK_TIERS[t - 1];
          if (data) p.maxFuel = data.maxFuel;
        }
      },
      {
        id: 'hull',
        title: 'PANZERUNG',
        iconName: 'shield',
        curTier: p.hullTier || 1,
        resKey: 'researchedHullTier',
        tiers: HULL_TIERS,
        upgradeFn: (t) => {
          p.hullTier = t;
          const data = HULL_TIERS[t - 1];
          if (data) {
            p.maxHull = data.maxHull;
            p.hull = Math.min(p.hull, p.maxHull);
          }
        }
      },
      {
        id: 'cargo',
        title: 'FRACHTRAUM',
        iconName: 'package',
        curTier: p.cargoTier || 1,
        resKey: 'researchedCargoTier',
        tiers: CARGO_TIERS,
        upgradeFn: (t) => p.upgradeCargo(t)
      },
      {
        id: 'sensor',
        title: 'SENSOR-ARRAY',
        iconName: 'radar',
        curTier: p.sensorTier || 1,
        resKey: 'researchedSensorTier',
        tiers: SENSOR_TIERS,
        upgradeFn: (t) => {
          p.sensorTier = t;
          const data = SENSOR_TIERS[t - 1];
          if (data) p.sensorRadius = data.radius;
        }
      }
    ];

    const cardsHtml = categories.map(cat => {
      const curData = cat.tiers[cat.curTier - 1] || cat.tiers[0];
      const isEarthCapped = cat.curTier < 10;
      const nextTierNum = cat.curTier + 1;
      const nextData = cat.tiers[nextTierNum - 1];
      const isMax = cat.curTier >= 15 || !nextData;

      // 1. Bauplan-Prüfung (im Ares-Labor erforscht?)
      const resTier = Math.max(10, p[cat.resKey] || cat.curTier || 10);
      const isResearched = resTier >= nextTierNum;

      // 2. Gecraftete Bauteile Prüfung
      let reqCompsHtml = [];
      let canAffordComps = true;
      if (nextData && nextData.mountComps) {
        nextData.mountComps.forEach(rc => {
          const compCount = (p.components && p.components[rc.key]) || 0;
          const ok = compCount >= rc.count;
          if (!ok) canAffordComps = false;
          reqCompsHtml.push(`
            <span style="color: ${ok ? '#4ade80' : '#f87171'}; font-size: 11px; background: rgba(0,0,0,0.35); padding: 3px 7px; border-radius: 5px; border: 1px solid ${ok ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.2)'};">
              ${rc.count}x ${rc.name} (${compCount}/${rc.count})
            </span>
          `);
        });
      }

      // 3. Montagegebühr (Geld)
      const mountFee = nextData ? Math.round(nextData.cost * 0.2) : 0;
      const canAffordCash = p.cash >= mountFee;

      const canBuy = !isEarthCapped && !isMax && isResearched && canAffordComps && canAffordCash;

      return `
        <div style="background: rgba(30, 41, 59, 0.65); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px;">
          <div>
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 6px;">
                ${icon(cat.iconName, '', 16)}
                <strong style="color: #f8fafc; font-size: 13px;">${cat.title}</strong>
              </div>
              <span style="font-size: 12px; font-weight: 700; color: #a855f7;">Stufe ${cat.curTier}</span>
            </div>

            <div style="font-size: 11.5px; color: #cbd5e1; margin-top: 4px;">
              Aktuell montiert: <strong style="color: #f8fafc;">${curData.name}</strong> (${curData.stat || ''})
            </div>

            ${isEarthCapped ? `
              <div style="background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.25); border-radius: 6px; padding: 8px; margin-top: 6px;">
                <div style="font-size: 11px; font-weight: 700; color: #fbbf24;">⚠️ ERD-STUFE 10 ERFORDERLICH</div>
                <div style="font-size: 10.5px; color: #cbd5e1; line-height: 1.3; margin-top: 2px;">
                  Rüste zuerst auf der Erde alle 10 Stufen auf, um das Chassis für kosmische Exo-Tiers freizuschalten.
                </div>
              </div>
            ` : isMax ? `
              <div style="font-size: 12px; font-weight: 700; color: #10b981; padding: 8px 0; display: flex; align-items: center; gap: 6px;">
                ${icon('award', '', 16)} ✨ OMEGA-MAXIMUM ERREICHT (TITAN)
              </div>
            ` : `
              <div style="background: rgba(15, 23, 42, 0.6); border-radius: 6px; padding: 8px; margin-top: 6px; display: flex; flex-direction: column; gap: 4px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <div style="font-size: 11px; color: #94a3b8;">NÄCHSTE EXO-STUFE: <strong style="color: #c084fc;">${nextData.name}</strong></div>
                  <span style="font-size: 11px; font-weight: 700; color: #38bdf8;">${nextData.stat || ''}</span>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.3;">${nextData.desc}</div>

                ${!isResearched ? `
                  <div style="background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.3); color: #f87171; font-size: 11px; font-weight: 700; padding: 4px 8px; border-radius: 6px; margin-top: 4px; display: flex; align-items: center; gap: 6px;">
                    ${icon('lock', '', 12)}
                    <span>BAUPLAN FEHLT: Zuerst im Ares-Labor erforschen!</span>
                  </div>
                ` : `
                  <div style="background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.3); color: #34d399; font-size: 10.5px; font-weight: 700; padding: 3px 6px; border-radius: 5px; margin-top: 2px; display: flex; align-items: center; gap: 4px;">
                    ${icon('check', '', 12)}
                    <span>Bauplan erforscht (Ares-Labor)</span>
                  </div>
                `}

                <div style="font-size: 10.5px; color: #94a3b8; margin-top: 4px;">Benötigte Komponenten & Montagegebühr:</div>
                <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                  ${reqCompsHtml.join('')}
                  <span style="color: ${canAffordCash ? '#fbbf24' : '#f87171'}; font-size: 11px; font-weight: 800; background: rgba(0,0,0,0.35); padding: 3px 7px; border-radius: 5px; border: 1px solid ${canAffordCash ? 'rgba(251,191,36,0.2)' : 'rgba(248,113,113,0.2)'};">
                    Montage: €${mountFee.toLocaleString('de-DE')}
                  </span>
                </div>
              </div>
            `}
          </div>

          ${(!isEarthCapped && !isMax) ? `
            ${!isResearched ? `
              <button class="btn-buy btn-sm" disabled style="width: 100%; margin-top: 4px; height: 32px; font-size: 11px; font-weight: 800; background: rgba(30, 41, 59, 0.5); border-color: rgba(239, 68, 68, 0.3); color: #f87171;">
                ${icon('lock', '', 12)}
                <span>BAUPLAN IM ARES-LABOR ERFORSCHEN</span>
              </button>
            ` : `
              <button class="btn-buy btn-sm btn-upgrade-alien" data-cat="${cat.id}" data-tier="${nextTierNum}" data-fee="${mountFee}" ${canBuy ? '' : 'disabled'} style="width: 100%; margin-top: 4px; height: 32px; font-size: 11px; font-weight: 800; background: ${canBuy ? 'linear-gradient(135deg, #9333ea, #7c3aed)' : ''}; border-color: ${canBuy ? '#a855f7' : ''};">
                ${icon('wrench', '', 12)}
                <span>${canBuy ? `EXO-UPGRADE MONTIEREN (STUFE ${nextTierNum})` : 'RESSOURCEN FEHLEN'}</span>
              </button>
            `}
          ` : ''}
        </div>
      `;
    }).join('');

    const content = `
      <div class="mars-earth-menu register-tab-container" style="display: flex; flex-direction: column;">
        <div class="register-tab-bar">
          <button class="register-tab active">${icon('wrench', '', 14)} Exo-Werkstatt</button>
        </div>
        <div class="register-tab-panel" style="display: flex; flex-direction: column; gap: 12px;">
          <div class="tech-category-card">
            <div class="cat-header-row">
              <div class="cat-title-wrap">${icon('cpu', '', 16)} Exo-Hangar</div>
              <div class="cat-status-pill"><strong>Stufen 11–15</strong></div>
            </div>
            <div class="cat-action-row">
              <div class="cat-next-desc">
                <strong style="color: #f8fafc;">Alientechnologie montieren</strong>
                <span style="color: #94a3b8; font-size: 11px;">Erforschte Baupläne und High-Tech-Bauteile werden wie im Erde-Hangar angezeigt.</span>
              </div>
            </div>
          </div>
          <div class="mars-menu-grid">
            ${cardsHtml}
          </div>
        </div>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('cpu', '', 18)}
        <span>EXO-HANGAR (MARS-WERKSTATT)</span>
      </div>
    `, content, 680);

    const buyButtons = this.modalBodyEl?.querySelectorAll('.btn-upgrade-alien') || [];
    buyButtons.forEach(btn => {
      btn.onclick = () => {
        const catId = btn.getAttribute('data-cat');
        const targetTier = parseInt(btn.getAttribute('data-tier'), 10);
        const mountFee = parseInt(btn.getAttribute('data-fee'), 10) || 0;
        const cat = categories.find(c => c.id === catId);
        if (!cat) return;

        const nextData = cat.tiers[targetTier - 1];
        if (!nextData) return;

        // 1. Bauplan-Check
        const resTier = Math.max(10, p[cat.resKey] || cat.curTier || 10);
        if (resTier < targetTier) {
          this.scene.events.emit('notify', `🔬 Bauplan für Stufe ${targetTier} muss zuerst im Ares-Labor erforscht werden!`);
          soundFx.playError?.();
          return;
        }

        // 2. Geld-Check
        if (p.cash < mountFee) {
          this.scene.events.emit('notify', `Nicht genug Credits für die Montagegebühr (€${mountFee.toLocaleString('de-DE')})!`);
          soundFx.playError?.();
          return;
        }

        // 3. Komponenten-Check
        if (nextData.mountComps) {
          for (const rc of nextData.mountComps) {
            const compCount = (p.components && p.components[rc.key]) || 0;
            if (compCount < rc.count) {
              this.scene.events.emit('notify', `Fehlende Komponenten: ${rc.count}x ${rc.name}!`);
              soundFx.playError?.();
              return;
            }
          }
        }

        // Komponenten abziehen
        if (nextData.mountComps) {
          for (const rc of nextData.mountComps) {
            if (p.components && p.components[rc.key]) {
              p.components[rc.key] -= rc.count;
            }
          }
        }

        // Montagegebühr abziehen
        p.cash -= mountFee;

        // Upgrade anwenden
        cat.upgradeFn(targetTier);

        soundFx.playUpgrade();
        this.scene.events.emit('notify', `⚡ ${cat.title}: ${nextData.name} montiert! Auf Mars & Erde aktiv.`);
        this.openMarsHangarModal();
      };
    });
  }

  // =========================================================
  // MARS-GEBÄUDE INITIALISIEREN & PLANETEN-WECHSEL
  // =========================================================
  setRocketBaseEmpty(isEmpty) {
    const pb = this.purchasableBuildings?.find(b => b.id === 'rocket_base');
    if (!pb) return;
    pb.isRocketEmpty = isEmpty;
    pb.spriteKey = isEmpty ? 'building_rocket_base_empty' : 'building_rocket_base';
    if (pb.sprite && pb.isBuilt) {
      pb.sprite.setTexture(pb.spriteKey);
    }
  }

  setSpaceportEmpty(isEmpty) {
    const sp = this.marsBuildings?.find(b => b.id === 'spaceport');
    if (!sp) return;
    sp.isRocketEmpty = isEmpty;
    sp.spriteKey = isEmpty ? 'building_spaceport_empty' : 'building_spaceport';
    if (sp.sprite) {
      sp.sprite.setTexture(sp.spriteKey);
    }
  }

  initMarsBuildings() {
    if (this.marsBuildings && this.marsBuildings.length > 0) return;

    const isMarsRocketDocked = (this.currentPlanet === 'mars' && !this.scene?.isCutsceneActive);
    const spaceportSpriteKey = isMarsRocketDocked ? 'building_spaceport' : 'building_spaceport_empty';

    this.marsBuildings = [
      {
        id: 'mars_market',
        title: 'MARS-BÖRSE',
        label: 'MARS-BÖRSE',
        spriteKey: 'building_market',
        gx: -2,
        height: 68,
        action: () => this.openMarsMarketModal()
      },
      {
        id: 'mars_depot',
        title: 'MARS-DEPOT',
        label: this.marsDepotBuilt ? 'MARS-DEPOT' : 'BAUPLATZ: MARS-DEPOT',
        spriteKey: this.marsDepotBuilt ? 'building_mars_depot' : 'building_plot_mars',
        gx: 4,
        height: 75,
        action: () => this.openMarsDepotModal()
      },
      {
        id: 'mars_factory',
        title: 'MARS-FABRIK',
        label: 'VEREDELUNGSWERK',
        spriteKey: 'building_mars_factory',
        gx: 10,
        height: 75,
        action: () => this.openMarsFactoryModal()
      },
      {
        id: 'spaceport',
        title: 'WELTRAUMHAFEN',
        label: 'WELTRAUMHAFEN',
        spriteKey: spaceportSpriteKey,
        gx: 15,
        height: 224,
        action: () => this.openSpaceportModal()
      },
      {
        id: 'mars_hq',
        title: 'ARES-HQ',
        label: 'ARES-HQ',
        spriteKey: 'building_mars_hq',
        gx: 36,
        height: 82,
        action: () => this.openMarsHqModal()
      },
      {
        id: 'mars_hangar',
        title: 'EXO-HANGAR',
        label: 'EXO-HANGAR',
        spriteKey: 'building_mars_hangar',
        gx: 25,
        height: 75,
        action: () => this.openMarsHangarModal()
      },
      {
        id: 'mars_lab',
        title: 'ARES-LABOR',
        label: 'ARES-LABOR',
        spriteKey: 'building_mars_lab',
        gx: 31,
        height: 75,
        action: () => this.openMarsLabModal()
      }
    ];

    this.marsBuildings.forEach(b => {
      const px = b.gx * TILE_SIZE;
      const py = 0;

      const sprite = this.scene.add.image(px, py, b.spriteKey)
        .setDepth(4)
        .setOrigin(0.5, 1.0)
        .setInteractive({ useHandCursor: true });

      const onTrigger = (pointer) => {
        if (isModalActive()) return;
        const canvas = this.scene.game?.canvas;
        if (pointer && pointer.event) {
          const target = pointer.event.target;
          if (target && canvas && target !== canvas) return;
          if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
            return;
          }
        }
        b.action();
      };

      const text = this.createWorldLabel(px, -b.height - 14, b.label, '#ffffff', () => onTrigger());
      sprite.on('pointerup', (pointer) => {
        if (pointer && pointer.getDistance && pointer.getDistance() > 14) return;
        onTrigger(pointer);
      });

      b.sprite = sprite;
      b.textLabel = text;
    });
  }

  setPlanet(planet) {
    this.currentPlanet = planet;
    const isMars = (planet === 'mars');

    if (isMars) {
      this.initMarsBuildings();
    }

    if (this.missionSystem?.getAvailableCandidates) {
      const activePool = new Set(this.missionSystem.getMissionPool().map(mission => mission.id));
      this.missionSystem.availableMissions = (this.missionSystem.availableMissions || []).filter(mission => activePool.has(mission.id));
      this.missionSystem.ensureAvailableMissions(3);
    }

    // Basen-Status aktualisieren:
    // Wenn Cutscene aktiv ist (Rakete im Flug): BEVOR sie landet, muss die Zielbasis leer sein!
    // Wenn nicht im Flug (gelandet/Normalzustand):
    // - Mars: Rakete steht am Weltraumhafen, Erd-Startbasis ist leer
    // - Erde: Rakete steht an der Startbasis, Mars-Weltraumhafen ist leer
    if (this.scene?.isCutsceneActive) {
      this.setRocketBaseEmpty(true);
      this.setSpaceportEmpty(true);
    } else {
      if (isMars) {
        this.setRocketBaseEmpty(true);
        this.setSpaceportEmpty(false);
      } else {
        this.setRocketBaseEmpty(false);
        this.setSpaceportEmpty(true);
      }
    }

    // Erde-Gebäude ein-/ausblenden & Interaktivität steuern
    this.buildings.forEach(b => {
      if (b.sprite) {
        b.sprite.setVisible(!isMars);
        if (isMars) {
          b.sprite.disableInteractive();
        } else {
          b.sprite.setInteractive({ useHandCursor: true });
        }
      }
      if (b.textLabel && typeof b.textLabel.setVisible === 'function') b.textLabel.setVisible(!isMars);
    });

    // Kaufbare Gebäude Erde ein-/ausblenden & Interaktivität steuern
    this.purchasableBuildings.forEach(pb => {
      if (pb.sprite) {
        pb.sprite.setVisible(!isMars);
        if (isMars) {
          pb.sprite.disableInteractive();
        } else {
          pb.sprite.setInteractive({ useHandCursor: true });
        }
      }
      if (pb.textLabel && typeof pb.textLabel.setVisible === 'function') pb.textLabel.setVisible(!isMars);
    });

    if (this.officeBubble) {
      this.officeBubble.setVisible(!isMars && this.hasGeologistNotification());
      if (isMars) {
        this.officeBubble.disableInteractive?.();
      } else if (this.hasGeologistNotification()) {
        this.officeBubble.setInteractive?.({ useHandCursor: true });
      }
    }

    // Mars-Gebäude ein-/ausblenden & Interaktivität steuern
    if (this.marsBuildings) {
      this.marsBuildings.forEach(b => {
        if (b.sprite) {
          b.sprite.setVisible(isMars);
          if (isMars) {
            b.sprite.setInteractive({ useHandCursor: true });
          } else {
            b.sprite.disableInteractive();
          }
        }
        if (b.textLabel && typeof b.textLabel.setVisible === 'function') b.textLabel.setVisible(isMars);
      });
    }

    if (this.earthMineEntrance) this.earthMineEntrance.setVisible(!isMars);
    if (this.earthVeinLinkBeacon) this.earthVeinLinkBeacon.setVisible(!isMars);
    if (this.earthMineEntranceText && typeof this.earthMineEntranceText.setVisible === 'function') {
      this.earthMineEntranceText.setVisible(!isMars);
    }

    // Straßenlaternen auf dem Mars sofort komplett ausblenden
    this.updateSurfaceVisuals();
  }

  getMarsSaveData() {
    this.processMarsFactory(Date.now());
    return {
      marsDepotBuilt: !!this.marsDepotBuilt,
      marsDepotTier: this.marsDepotTier || 1,
      earthDepotOres: this.earthDepotOres || {},
      marsDepotOres: this.marsDepotOres || {},
      marsDepotProducts: this.marsDepotProducts || {},
      marsDepotCapacityBonus: this.marsDepotCapacityBonus || 0,
      earthDepotWaterSamples: this.earthDepotWaterSamples || 0,
      marsDepotWaterSamples: this.marsDepotWaterSamples || 0,
      marsHangarTier: this.marsHangarTier || 1,
      marsFactory: {
        queue: (this.marsFactory?.queue || []).map(item => ({
          id: item.id,
          type: item.type,
          productId: item.productId || item.productKey,
          productKey: item.productKey,
          name: item.name,
          durationMs: item.durationMs,
          remainingMs: item.remainingMs
        })),
        finished: this.marsFactory?.finished || [],
        output: this.marsFactory?.output || {},
        fuelCoal: this.marsFactory?.fuelCoal || 0,
        machineTier: this.marsFactory?.machineTier || 1,
        smeltSlots: this.marsFactory?.smeltSlots || 1,
        craftSlots: this.marsFactory?.craftSlots || 1,
        lastTimestamp: this.marsFactory?.lastTimestamp || Date.now()
      }
    };
  }

  loadMarsSaveData(data) {
    if (!data) return;
    this.marsDepotBuilt = !!data.marsDepotBuilt;
    this.marsDepotTier = data.marsDepotTier || 1;
    this.earthDepotOres = data.earthDepotOres || {};
    this.marsDepotOres = data.marsDepotOres || {};
    this.marsDepotProducts = data.marsDepotProducts || {};
    this.marsDepotCapacityBonus = Number(data.marsDepotCapacityBonus) || 0;
    this.earthDepotWaterSamples = data.earthDepotWaterSamples || 0;
    this.marsDepotWaterSamples = data.marsDepotWaterSamples || 0;
    this.marsHangarTier = Math.max(1, Math.min(3, Number(data.marsHangarTier) || 1));
    if (data.marsFactory) {
      this.marsFactory = {
        queue: (data.marsFactory.queue || []).map(item => {
          const type = item.type === 'synthesize' ? 'synthesize' : 'refine';
          const savedProductId = item.productId || item.recipeId;
          let productId = savedProductId;
          if (!productId && type === 'synthesize') productId = Object.keys(MARS_FACTORY_PRODUCTS).find(id => MARS_FACTORY_PRODUCTS[id].compKey === item.productKey);
          if (!productId) productId = item.productKey;
          return {
            id: item.id || `mf_${Math.random().toString(36).slice(2, 9)}`,
            type,
            productId,
            productKey: type === 'refine' ? productId : (MARS_FACTORY_PRODUCTS[productId]?.compKey || item.productKey),
            name: MARS_REFINED_ORES[productId]?.name || MARS_FACTORY_PRODUCTS[productId]?.name || item.name,
            durationMs: item.durationMs || 10000,
            remainingMs: item.remainingMs !== undefined ? item.remainingMs : (item.durationMs || 10000)
          };
        }).filter(item => item.type === 'refine' ? !!MARS_REFINED_ORES[item.productId] : !!MARS_FACTORY_PRODUCTS[item.productId]),
        finished: data.marsFactory.finished || [],
        output: data.marsFactory.output || {},
        fuelCoal: Number(data.marsFactory.fuelCoal) || 0,
        machineTier: Math.max(1, Math.min(5, Number(data.marsFactory.machineTier) || 1)),
        smeltSlots: Math.max(1, Math.min(3, Number(data.marsFactory.smeltSlots) || 1)),
        craftSlots: Math.max(1, Math.min(3, Number(data.marsFactory.craftSlots) || 1)),
        lastTimestamp: data.marsFactory.lastTimestamp || Date.now()
      };
      const offlineFinished = this.processMarsFactory(Date.now());
      if (offlineFinished > 0) {
        this.scene.events.emit('notify', `🪐 Mars-Fabrik: ${offlineFinished} Aufträge während deiner Abwesenheit fertiggestellt!`);
      }
    }
  }

  openDockModal(tab = null) {
    if (tab && ['workshop', 'gear', 'insurance'].includes(tab)) {
      this.activeDockTab = tab;
    }
    if (!this.activeDockTab) this.activeDockTab = 'workshop';
    const currentTab = this.activeDockTab;

    // ── Hangar-Infrastruktur (Betankungs- & Reparaturrate) ──
    const curHangarTier = Math.max(1, Math.min(HANGAR_TIERS.length, this.hangarTier || 1));
    const curHangarData = HANGAR_TIERS[curHangarTier - 1] || HANGAR_TIERS[0];
    const hasNextHangar = curHangarTier < HANGAR_TIERS.length;
    const nextHangarData = hasNextHangar ? HANGAR_TIERS[curHangarTier] : null;

    let canAffordHangar = false;
    let missingHangarReason = '';
    let compsBadgeHtml = '';

    if (hasNextHangar && nextHangarData) {
      const hasCash = this.player.cash >= nextHangarData.costCash;
      let hasComps = true;
      const missingComps = [];

      if (nextHangarData.costComps && nextHangarData.costComps.length > 0) {
        compsBadgeHtml = nextHangarData.costComps.map(mc => {
          const count = this.getAvailableCompCount(mc.key);
          const ok = count >= mc.count;
          if (!ok) {
            hasComps = false;
            missingComps.push(`${mc.count}x ${mc.name}`);
          }
          const cData = COMPONENT_DATA[mc.key];
          const iconStr = cData ? icon(cData.icon, '', 11) : '';
          return `
            <span style="background: rgba(16, 185, 129, 0.12); border: 1px solid ${ok ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}; color: ${ok ? '#34d399' : '#f87171'}; font-weight: 700; font-size: 10.5px; padding: 2px 6px; border-radius: 6px; display: inline-flex; align-items: center; gap: 3px; white-space: nowrap;">
              ${iconStr} ${mc.count}x ${mc.name} <span style="font-size: 9.5px; opacity: 0.85;">(${count}/${mc.count})</span>
            </span>
          `;
        }).join(' ');
      }

      canAffordHangar = hasCash && hasComps;
      if (!hasCash) missingHangarReason = `Fehlendes Bargeld (€${nextHangarData.costCash.toLocaleString('de-DE')})`;
      else if (!hasComps) missingHangarReason = `Fehlende Bauteile: ${missingComps.join(', ')}`;
    }

    const pp = this.purchasableBuildings?.find(b => b.id === 'powerplant');
    const hasPowerplant = !!(pp?.isBuilt);
    const ppTier = Math.max(1, Math.min(3, pp?.tier || 1));
    const fuelMult = hasPowerplant ? (ppTier === 3 ? 3.5 : (ppTier === 2 ? 2.5 : 2.0)) : 1;
    const repairMult = hasPowerplant ? (ppTier === 3 ? 3.0 : (ppTier === 2 ? 2.0 : 1.5)) : 1;
    const effFuelSpeed = Math.round(curHangarData.fuelSpeed * fuelMult);
    const effRepairSpeed = Math.round(curHangarData.repairSpeed * repairMult);

    // Register-Tabs: Werkstatt · Ausrüstung · Versicherung
    const dockTabs = [
      { id: 'workshop', label: 'Werkstatt', icon: 'wrench', badge: null },
      { id: 'gear', label: 'Ausrüstung', icon: 'backpack', badge: null },
      { id: 'insurance', label: 'Versicherung', icon: 'shield-check', badge: null }
    ];

    const tabNavHtml = `
      <div class="register-tab-bar">
        ${dockTabs.map(t => {
          const isActive = t.id === currentTab;
          return `
            <button class="register-tab dock-tab-btn ${isActive ? 'active' : ''}" data-tab="${t.id}">
              ${icon(t.icon, '', 14)}
              <span>${t.label}</span>
              ${t.badge ? `<span class="tab-badge">${t.badge}</span>` : ''}
            </button>
          `;
        }).join('')}
      </div>
    `;

    let tabContentHtml = '';

    if (currentTab === 'workshop') {
      // 1. Kompakter Gebäude-Ausbau (Hangar) wie im Depot!
      let hangarUpgradeBtnHtml = '';
      if (hasNextHangar && nextHangarData) {
        hangarUpgradeBtnHtml = `
          <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
            <span style="background: rgba(251, 191, 36, 0.14); color: ${this.player.cash >= nextHangarData.costCash ? '#fbbf24' : '#ef4444'}; font-weight: 800; font-size: 11.5px; padding: 2px 7px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; flex-shrink: 0;">
              ${icon('coins', '', 12)} €${nextHangarData.costCash.toLocaleString('de-DE')}
            </span>
            ${compsBadgeHtml}
            <div style="width: 105px; min-width: 105px; flex-shrink: 0;">
              <button id="btn-upgrade-hangar-dock" class="btn-buy" style="width: 100%; height: 30px; padding: 0 6px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; box-sizing: border-box; ${canAffordHangar ? '' : 'opacity: 0.55; cursor: pointer;'}" title="${!canAffordHangar ? missingHangarReason : `Auf Stufe ${nextHangarData.tier} (${nextHangarData.name}) ausbauen`}">
                ${icon('wrench', '', 12)}
                <span>Ausbauen</span>
              </button>
            </div>
          </div>
        `;
      } else {
        hangarUpgradeBtnHtml = `
          <div style="width: 105px; min-width: 105px; flex-shrink: 0; display: flex; align-items: center; justify-content: flex-end; margin-left: auto;">
            <span style="color: #10b981; font-weight: 800; font-size: 11px; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.3); padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; width: 100%; box-sizing: border-box; white-space: nowrap;">
              ${icon('award', '', 12)} MAX
            </span>
          </div>
        `;
      }

      const hangarSegmentsHtml = HANGAR_TIERS.map(t => {
        const cls = t.tier < curHangarTier ? 'completed' : (t.tier === curHangarTier ? 'active' : (t.tier === curHangarTier + 1 ? 'next' : 'locked'));
        return `<div class="seg-step ${cls}" title="Stufe ${t.tier}: ${t.fuelSpeed} L/s · ${t.repairSpeed} HP/s">${t.tier}</div>`;
      }).join('');

      const compactBuildingHtml = `
        <div class="tech-category-card">
          <div class="cat-header-row">
            <div class="cat-title-wrap">
              ${icon('wrench', '', 16)}
              <span>HANGAR</span>
            </div>
            <div class="cat-status-pill">Stufe ${curHangarTier}/${HANGAR_TIERS.length} · <strong style="color: #34d399;">${effFuelSpeed} L/s · ${effRepairSpeed} HP/s</strong></div>
          </div>
          <div class="segmented-progress-bar">
            ${hangarSegmentsHtml}
          </div>
          <div class="cat-action-row" style="padding: 10px 12px; gap: 10px;">
            ${nextHangarData ? `
              <div class="cat-next-desc" style="display: flex; flex-direction: row !important; align-items: center; flex-wrap: wrap; gap: 8px; flex: 1 1 auto; min-width: 0;">
                <strong style="color: #F8FAFC; font-size: 13px; white-space: nowrap;">${nextHangarData.name}</strong>
                <span class="ind-mono" style="background: rgba(250, 149, 73, 0.14); border: 1px solid rgba(250, 149, 73, 0.35); color: #FA9549; font-weight: 800; font-size: 11px; padding: 3px 8px; border-radius: 2px; white-space: nowrap;">${nextHangarData.fuelSpeed} L/s</span>
                <span class="ind-mono" style="background: rgba(251, 191, 36, 0.14); border: 1px solid ${this.player.cash >= nextHangarData.costCash ? 'rgba(251, 191, 36, 0.35)' : 'rgba(239, 68, 68, 0.4)'}; color: ${this.player.cash >= nextHangarData.costCash ? '#fbbf24' : '#f87171'}; font-weight: 800; font-size: 11px; padding: 3px 8px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">${icon('coins', '', 12)} €${nextHangarData.costCash.toLocaleString('de-DE')}</span>
                ${compsBadgeHtml}
              </div>
              <button id="btn-upgrade-hangar-dock" class="btn-buy" style="min-width: 116px; height: 32px; padding: 0 12px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; flex-shrink: 0; ${canAffordHangar ? '' : 'opacity: 0.55; cursor: pointer;'}" title="${!canAffordHangar ? missingHangarReason : `Auf Stufe ${nextHangarData.tier} (${nextHangarData.name}) ausbauen`}">
                ${icon('wrench', '', 12)}
                <span>Ausbauen</span>
              </button>
            ` : `
              <div class="cat-next-desc" style="flex-direction: row !important;"><strong>Maximale Hangar-Stufe erreicht</strong></div>
              <span class="ind-mono" style="color: #10b981; font-weight: 800; font-size: 11px; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.35); padding: 4px 10px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px;">${icon('award', '', 12)} MAX</span>
            `}
          </div>
        </div>
      `;

      // 2. Bohrer-Upgrades (alle 6 Tracks)
      const drillerSectionsHtml = this.renderDrillerUpgradeCards('dock');

      tabContentHtml = `
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <!-- Gebäude-Ausbau (Kompakt) -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('building-2', '', 13)} Gebäude-Ausbau
            </span>
          </div>
          ${compactBuildingHtml}

          <!-- Lackierung -->
          ${this.renderVehiclePaintCard()}

          <!-- Bohrer-Upgrades -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #FA9549; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('wrench', '', 13)} Bohrer-Upgrades
            </span>
            <span style="font-size: 10.5px; color: #64748b;">Montiere erforschte Bauteile</span>
          </div>
          ${drillerSectionsHtml}
        </div>
      `;
    } else if (currentTab === 'gear') {
      // Ausrüstung / Shop Tab
      const currentGadgets = this.player.gadgets || { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
      const tubeItems = EXPEDITION_ITEMS.filter(i => i.stationType === 'tube');
      const fuelItems = EXPEDITION_ITEMS.filter(i => i.stationType === 'fuel');
      const gadgetItems = EXPEDITION_ITEMS.filter(i => i.category === 'gadget');

      const stationTracks = [
        {
          id: 'station_tube',
          title: 'UNTERTAGE-ERZFÖRDERSCHÄCHTE',
          iconName: 'conveyor-belt',
          items: tubeItems,
          resTier: this.player.researchedStationTube || 0
        },
        {
          id: 'station_fuel',
          title: 'UNTERTAGE-TANKANLAGEN',
          iconName: 'fuel',
          items: fuelItems,
          resTier: this.player.researchedStationFuel || 0
        }
      ];

      const tracksHtml = stationTracks.map(track => {
        const totalTiers = track.items.length;
        const curResTier = Math.min(totalTiers, track.resTier);
        const curItem = curResTier > 0 ? track.items[curResTier - 1] : null;

        // Segmented Progress Bar (wie im Hangar)
        let segmentsHtml = '<div class="segmented-progress-bar">';
        for (let s = 1; s <= totalTiers; s++) {
          if (s <= curResTier) {
            segmentsHtml += `
              <div class="seg-step completed${s === curResTier ? ' current' : ''}">
                <span><span class="step-label">Stufe </span>${s}</span>
              </div>
            `;
          } else if (s === curResTier + 1) {
            segmentsHtml += `
              <div class="seg-step active">
                <span><span class="step-label">Stufe </span>${s}</span>
              </div>
            `;
          } else {
            segmentsHtml += `
              <div class="seg-step locked">
                <span><span class="step-label">Stufe </span>${s}</span>
              </div>
            `;
          }
        }
        segmentsHtml += '</div>';

        // Action-Reihe für die freigeschalteten Module (Vorrat & Kaufen)
        const unlockedItems = track.items.filter((_, idx) => (idx + 1) <= Math.max(1, curResTier));
        const itemsRowsHtml = unlockedItems.map((item, idx) => {
          const tierNum = idx + 1;
          const isRes = curResTier >= tierNum;
          const count = currentGadgets[item.key] || 0;
          const canAfford = this.player.cash >= item.price;

          return `
            <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(0, 0, 0, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); padding: 7px 12px; border-radius: 8px; gap: 10px; box-sizing: border-box; flex-wrap: nowrap; min-height: 44px; overflow-x: auto; scrollbar-width: none;">
              <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0; flex-wrap: nowrap;">
                <span style="font-size: 11px; font-weight: 800; color: #FA9549; background: rgba(250, 149, 73,0.15); padding: 2px 6px; border-radius: 4px; white-space: nowrap;">Stufe ${tierNum}</span>
                <strong style="color: #f8fafc; font-size: 12.5px; white-space: nowrap; flex-shrink: 0; width: 195px; min-width: 195px;">${item.name}</strong>
                <span style="background: rgba(250, 149, 73, 0.15); border: 1px solid rgba(250, 149, 73, 0.3); color: #FA9549; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 6px; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; width: 68px; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">
                  ${item.badge}
                </span>
                ${!isRes ? `
                  <span style="color: #ef4444; font-size: 10.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.3); padding: 2px 6px; border-radius: 6px; white-space: nowrap; flex-shrink: 0;">
                    ${icon('lock', '', 12)} Im Labor erforschen
                  </span>
                ` : ''}
              </div>
              <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
                ${isRes ? `
                  <span style="font-size: 11px; background: rgba(250, 149, 73,0.15); color: #FA9549; font-weight: 700; padding: 2px 7px; border-radius: 6px; white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">Vorrat: ${count}</span>
                  <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                    <button class="btn-buy-gadget btn-buy" data-gadget="${item.key}" data-price="${item.price}" style="width: 100%; height: 30px; padding: 0 4px; font-size: 11px; font-weight: 800; background: ${canAfford ? '#10B981' : '#2A2F37'}; color: ${canAfford ? '#ffffff' : '#94a3b8'}; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;" ${canAfford ? '' : 'disabled'}>
                      + Kaufen (€${item.price.toLocaleString()})
                    </button>
                  </div>
                ` : `
                  <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                    <button class="btn-buy" disabled style="width: 100%; height: 30px; padding: 0 6px; font-size: 10.5px; font-weight: 700; background: #22262C; border: 1px solid rgba(239, 68, 68, 0.3); color: #ef4444; display: inline-flex; align-items: center; justify-content: center; gap: 4px; opacity: 0.85; white-space: nowrap; box-sizing: border-box;">
                      ${icon('lock', '', 12)}
                      <span>Labor</span>
                    </button>
                  </div>
                `}
              </div>
            </div>
          `;
        }).join('');

        return `
          <div class="tech-category-card" style="margin-bottom: 8px;">
            <div class="cat-header-row" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <div class="cat-title-wrap" style="display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 13px; color: #f8fafc;">
                ${icon(track.iconName, '', 16)}
                <span>${track.title}</span>
              </div>
              <div class="cat-status-pill" style="font-size: 11px; color: #94a3b8; background: rgba(255, 255, 255, 0.06); padding: 3px 8px; border-radius: 6px;">
                Stufe ${curResTier}/${totalTiers} • <strong style="color: ${curResTier > 0 ? '#10b981' : '#94a3b8'};">${curItem ? curItem.badge : 'Nicht erforscht'}</strong>
              </div>
            </div>

            ${segmentsHtml}
            <div style="display: flex; flex-direction: column; gap: 4px; margin-top: 6px;">
              ${itemsRowsHtml}
            </div>
          </div>
        `;
      }).join('');

      // Verbrauchsgüter (Dynamit, Treibstoffkanister, Reparatur-Kit)
      const gadgetsCardsHtml = gadgetItems.map(g => {
        const count = currentGadgets[g.key] || 0;
        const gPrice = getExpeditionItemPrice(this.player, g);
        const needsCargoSpace = (g.key === 'fuel_canister' || g.key === 'repair_kit');
        const cargoBlocked = needsCargoSpace && this.player.isCargoFull;
        const canAfford = this.player.cash >= gPrice && !cargoBlocked;
        const isResearched = isExpeditionItemResearched(this.player, g);

        return `
          <div style="
            background: #121417;
            border: 1px solid ${isResearched ? 'rgba(255,255,255,0.12)' : 'rgba(239, 68, 68, 0.25)'};
            box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
            border-radius: 10px;
            padding: 9px 12px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            min-height: 52px;
            box-sizing: border-box;
            opacity: ${isResearched ? '1' : '0.85'};
          ">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 auto;">
              <div style="width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.06); border-radius: 8px; flex-shrink: 0; color: #a855f7;">
                ${icon(g.icon || 'package', '', 20)}
              </div>
              <div style="min-width: 0; flex: 1 1 auto;">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: nowrap;">
                  <span style="font-size: 12.5px; font-weight: 700; color: #f8fafc; white-space: nowrap; width: 220px; min-width: 220px; max-width: 220px; overflow: hidden; text-overflow: ellipsis;">${g.name}</span>
                  <span style="font-size: 9.5px; font-weight: 800; padding: 2px 6px; border-radius: 5px; background: rgba(168,85,247,0.15); color: #a855f7; white-space: nowrap; flex-shrink: 0; width: 76px; min-width: 76px; text-align: center; display: inline-flex; align-items: center; justify-content: center;">${g.badge}</span>
                  ${!isResearched ? `<span style="font-size: 9.5px; font-weight: 800; padding: 2px 6px; border-radius: 5px; background: rgba(239, 68, 68, 0.18); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.3); white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center; gap: 3px;">${icon('lock', '', 11)} Im Labor erforschen</span>` : ''}
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.35; margin-top: 2px;">
                  ${g.desc}${needsCargoSpace ? ' <span style="color:#FA9549;font-weight:700;">(1 Platz im Inventar)</span>' : ''}
                </div>
              </div>
            </div>
            <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
              ${isResearched ? `
                <span style="font-size: 11px; background: rgba(250, 149, 73,0.15); color: #FA9549; font-weight: 700; padding: 2px 7px; border-radius: 6px; white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">Vorrat: ${count}</span>
                <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                  <button class="btn-buy-gadget btn-buy" data-gadget="${g.key}" data-price="${gPrice}" style="width: 100%; height: 30px; padding: 0 4px; font-size: 11px; font-weight: 800; background: ${canAfford ? '#10B981' : '#2A2F37'}; color: ${canAfford ? '#ffffff' : '#94a3b8'}; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;" ${canAfford ? '' : 'disabled'}>
                    ${cargoBlocked ? 'Inventar voll' : `+ Kaufen (€${gPrice.toLocaleString()})`}
                  </button>
                </div>
              ` : `
                <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                  <button class="btn-buy" disabled style="width: 100%; height: 30px; padding: 0 6px; font-size: 10.5px; font-weight: 700; background: #22262C; border: 1px solid rgba(239, 68, 68, 0.3); color: #ef4444; display: inline-flex; align-items: center; justify-content: center; gap: 4px; opacity: 0.85; white-space: nowrap; box-sizing: border-box;">
                    ${icon('lock', '', 12)}
                    <span>Labor</span>
                  </button>
                </div>
              `}
            </div>
          </div>
        `;
      }).join('');

      tabContentHtml = `
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <!-- Stationen als levelbare Strecken mit Segmented Progress Bar -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #FA9549; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('radio-tower', '', 13)} Untertage-Stationen
            </span>
            <span style="font-size: 10.5px; color: #64748b;">Stationen für Tiefenbohrungen</span>
          </div>
          ${tracksHtml}

          <!-- Verbrauchsgüter -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #a855f7; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('package', '', 13)} Verbrauchsgüter & Notfall-Ausrüstung
            </span>
            <span style="font-size: 10.5px; color: #64748b;">Direkt im Cockpit einsetzbar</span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            ${gadgetsCardsHtml}
          </div>
        </div>
      `;
    } else if (currentTab === 'insurance') {
      tabContentHtml = this.scene?.hud?.missionsModal?.renderInsuranceTab?.() || '';
    }

    const fullContent = `
      <div class="register-tab-container" style="display: flex; flex-direction: column; width: 100%; box-sizing: border-box; gap: 0 !important; row-gap: 0 !important;">
        ${tabNavHtml}
        <div class="register-tab-panel">
          ${tabContentHtml}
        </div>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('wrench', '', 18)}
        <span>HANGAR</span>
      </div>
    `, fullContent);

    if (currentTab === 'insurance') {
      this.scene?.hud?.missionsModal?.attachInsuranceListeners?.(this.modalBodyEl, () => this.openDockModal('insurance'));
    }

    const executeHangarUpgrade = () => {
      if (!canAffordHangar) {
        this.scene.events.emit('notify', missingHangarReason || 'Ausbau nicht möglich!');
        soundFx.playError();
        return;
      }
      this.player.cash -= nextHangarData.costCash;
      if (nextHangarData.costComps) {
        for (const c of nextHangarData.costComps) {
          this.consumeComponent(c.key, c.count);
        }
      }
      this.hangarTier = curHangarTier + 1;
      this.updateHangarBuildingLabel();
      this.updateBuildingVisuals();
      this.updateSurfaceVisuals();
      soundFx.playUpgrade();
      this.scene.events.emit('player_updated');
      this.scene.events.emit('notify', `⚡ Hangar auf Stufe ${this.hangarTier} ausgebaut! Tankrate: ${nextHangarData.fuelSpeed} L/s, Reparatur: ${nextHangarData.repairSpeed} HP/s`);
      this.openDockModal();
    };

    // Event-Handler für Hangar-Infrastruktur Ausbau
    const hangarUpgradeBtn = document.getElementById('btn-upgrade-hangar-dock');
    if (hangarUpgradeBtn) {
      hangarUpgradeBtn.onclick = (e) => {
        e.stopPropagation();
        executeHangarUpgrade();
      };
    }

    // Floating Action Button wie im Depot
    if (currentTab === 'workshop' && nextHangarData && canAffordHangar) {
      this.setFloatingAction(`
        <button id="btn-hangar-floating-upgrade" class="btn-buy btn-flyover" style="gap: 6px; background: linear-gradient(135deg, #FA9549, #0369a1);">
          ${icon('wrench', '', 14)}
          <span>Hangar ausbauen auf Stufe ${curHangarTier + 1}</span>
        </button>
      `, (container) => {
        const btn = container.querySelector('#btn-hangar-floating-upgrade');
        if (btn) {
          btn.onclick = (e) => {
            e.stopPropagation();
            executeHangarUpgrade();
          };
        }
      });
    } else {
      this.clearFloatingAction();
    }

    // Tab-Umschaltung
    const modalBody = this.modalBodyEl;
    if (modalBody) {
      modalBody.querySelectorAll('.dock-tab-btn').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const tab = btn.getAttribute('data-tab');
          if (tab) {
            this.activeDockTab = tab;
            this.openDockModal();
          }
        };
      });
    }

    // Event-Handler für alle Montage-Buttons registrieren
    this.bindDrillerMountHandlers('dock', () => this.openDockModal());
    this.bindVehiclePaintHandlers(this.modalBodyEl, () => this.openDockModal());

    // Gadget-Kauf Handler
    const modalEl = document.getElementById('building-modal');
    if (modalEl) {
      modalEl.querySelectorAll('.btn-buy-gadget').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const key = btn.getAttribute('data-gadget');
          const price = parseInt(btn.getAttribute('data-price'), 10);
          if (this.buyGadget(key, price)) {
            this.openDockModal();
          }
        };
      });
    }
  }

  // =========================================================
  // 3. RAFFINERIE (ZEITGESTEUERT & OFFLINE ANHAND GERÄTE-UHRZEIT)
  // =========================================================

  sanitizeRefineryQueue() {
    if (!this.refinery?.queue || this.refinery.queue.length === 0) return;
    const mTier = this.refinery.machineTier || 1;
    this.refinery.queue.forEach(item => {
      const properDuration = (item.isProduct && item.productId)
        ? getFactoryProductDurationMs(item.productId, mTier)
        : getRefinerySmeltDurationMs(item.ore, mTier);
      if (item.durationMs > properDuration) {
        const ratio = item.durationMs > 0 ? (item.remainingMs / item.durationMs) : 1;
        item.durationMs = properDuration;
        item.remainingMs = Math.max(100, Math.min(properDuration, Math.round(properDuration * ratio)));
      }
    });
  }

  processRefinery(now = Date.now()) {
    this.sanitizeRefineryQueue();
    const elapsedMs = Math.max(0, now - this.refinery.lastTimestamp);
    this.refinery.lastTimestamp = now;

    if (elapsedMs <= 0 || this.refinery.queue.length === 0) return 0;

    // Migration: Falls noch unverarbeitete fertige Waren aus vorigem Stand existieren, direkt ins Depot übertragen
    if (this.refinery.finished && this.refinery.finished.length > 0) {
      if (!this.depot) this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
      if (!this.depot.products) this.depot.products = {};
      this.refinery.finished.forEach(item => {
        const key = item.isProduct ? item.productId : ('bar_' + item.ore);
        if (key) this.depot.products[key] = (this.depot.products[key] || 0) + 1;
      });
      this.refinery.finished = [];
    }

    let finishedCount = 0;

    const smeltSlots = Math.max(1, Math.min(3, Number(this.refinery.smeltSlots) || 1));
    const craftSlots = Math.max(1, Math.min(3, Number(this.refinery.craftSlots) || 1));

    // Getrennte Queues für Schmelze und Industrie-Fertigung
    const smeltQueue = this.refinery.queue.filter(item => !item.isProduct);
    const craftQueue = this.refinery.queue.filter(item => item.isProduct);

    // 1. Schmelzofen-Linie: Bis zu smeltSlots Aufträge werden parallel verarbeitet
    let remSmeltTime = elapsedMs;
    while (remSmeltTime > 0 && smeltQueue.length > 0) {
      const activeCount = Math.min(smeltSlots, smeltQueue.length);
      let minActiveRemaining = Infinity;
      for (let i = 0; i < activeCount; i++) {
        if (smeltQueue[i].remainingMs < minActiveRemaining) {
          minActiveRemaining = smeltQueue[i].remainingMs;
        }
      }
      if (!isFinite(minActiveRemaining) || minActiveRemaining <= 0) minActiveRemaining = 1;

      const step = Math.min(remSmeltTime, minActiveRemaining);
      for (let i = 0; i < activeCount; i++) {
        smeltQueue[i].remainingMs -= step;
      }
      remSmeltTime -= step;

      // Fertiggestellte Barren sofort ins Depot übertragen
      for (let i = activeCount - 1; i >= 0; i--) {
        if (smeltQueue[i].remainingMs <= 0) {
          const completed = smeltQueue.splice(i, 1)[0];
          if (!this.depot) this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
          if (!this.depot.products) this.depot.products = {};
          const barKey = 'bar_' + completed.ore;
          this.depot.products[barKey] = (this.depot.products[barKey] || 0) + 1;
          if (this.player && this.player.discoverProduct) this.player.discoverProduct(barKey);
          finishedCount++;
        }
      }
    }

    // 2. Industriemaschine-Linie: Bis zu craftSlots Aufträge werden parallel gefertigt
    let remCraftTime = elapsedMs;
    while (remCraftTime > 0 && craftQueue.length > 0) {
      const activeCount = Math.min(craftSlots, craftQueue.length);
      let minActiveRemaining = Infinity;
      for (let i = 0; i < activeCount; i++) {
        if (craftQueue[i].remainingMs < minActiveRemaining) {
          minActiveRemaining = craftQueue[i].remainingMs;
        }
      }
      if (!isFinite(minActiveRemaining) || minActiveRemaining <= 0) minActiveRemaining = 1;

      const step = Math.min(remCraftTime, minActiveRemaining);
      for (let i = 0; i < activeCount; i++) {
        craftQueue[i].remainingMs -= step;
      }
      remCraftTime -= step;

      // Fertiggestellte Produkte direkt ins Depot oder player.components übertragen
      for (let i = activeCount - 1; i >= 0; i--) {
        if (craftQueue[i].remainingMs <= 0) {
          const completed = craftQueue.splice(i, 1)[0];
          if (!this.depot) this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
          if (!this.depot.products) this.depot.products = {};
          const prodId = completed.productId;
          const prodDef = FACTORY_PRODUCTS[prodId];
          if (prodDef && prodDef.isComponent && prodDef.compKey) {
            this.player.components[prodDef.compKey] = (this.player.components[prodDef.compKey] || 0) + 1;
          } else {
            this.depot.products[prodId] = (this.depot.products[prodId] || 0) + 1;
          }
          if (this.player && this.player.discoverProduct) this.player.discoverProduct(prodId);
          finishedCount++;
        }
      }
    }

    this.refinery.queue = [...smeltQueue, ...craftQueue];
    return finishedCount;
  }

  getRefinerySaveData() {
    this.processRefinery(Date.now());
    return {
      queue: this.refinery.queue.map(item => ({
        id: item.id,
        isProduct: !!item.isProduct,
        productId: item.productId || null,
        ore: item.ore || null,
        name: item.name,
        durationMs: item.durationMs,
        remainingMs: item.remainingMs,
        value: item.value
      })),
      finished: this.refinery.finished.map(item => ({
        id: item.id,
        isProduct: !!item.isProduct,
        productId: item.productId || null,
        ore: item.ore || null,
        name: item.name,
        value: item.value,
        finishedAt: item.finishedAt || Date.now()
      })),
      lastTimestamp: this.refinery.lastTimestamp,
      fuelCoal: typeof this.refinery.fuelCoal === 'number' ? this.refinery.fuelCoal : 0,
      machineTier: typeof this.refinery.machineTier === 'number' ? this.refinery.machineTier : 1,
      smeltSlots: Math.max(1, Math.min(3, Number(this.refinery.smeltSlots) || 1)),
      craftSlots: Math.max(1, Math.min(3, Number(this.refinery.craftSlots) || 1))
    };
  }

  loadRefinerySaveData(savedData) {
    if (!savedData) return;
    this.refinery.fuelCoal = typeof savedData.fuelCoal === 'number' ? savedData.fuelCoal : 0;
    this.refinery.machineTier = typeof savedData.machineTier === 'number' ? savedData.machineTier : 1;
    this.refinery.smeltSlots = Math.max(1, Math.min(3, Number(savedData.smeltSlots) || 1));
    this.refinery.craftSlots = Math.max(1, Math.min(3, Number(savedData.craftSlots) || 1));
    this.refinery.queue = (savedData.queue || []).map(item => {
      const properDuration = (item.isProduct && item.productId)
        ? getFactoryProductDurationMs(item.productId, this.refinery.machineTier)
        : getRefinerySmeltDurationMs(item.ore, this.refinery.machineTier);
      const prevDur = item.durationMs || properDuration;
      const ratio = prevDur > 0 ? Math.min(1, Math.max(0, (item.remainingMs !== undefined ? item.remainingMs : prevDur) / prevDur)) : 1;
      const newRemaining = Math.max(100, Math.min(properDuration, Math.round(properDuration * ratio)));

      return {
        id: item.id || `q_${Math.random().toString(36).substr(2, 9)}`,
        isProduct: !!item.isProduct,
        productId: item.productId || null,
        ore: item.ore,
        name: item.name || (item.productId ? FACTORY_PRODUCTS[item.productId]?.name : ORE_DATA[item.ore]?.name) || 'Produkt',
        durationMs: properDuration,
        remainingMs: newRemaining,
        value: item.value || (item.isProduct && item.productId ? FACTORY_PRODUCTS[item.productId]?.value : getRefinedOreNetValue(item.ore))
      };
    });

    this.refinery.finished = (savedData.finished || []).map(item => ({
      id: item.id || `f_${Math.random().toString(36).substr(2, 9)}`,
      isProduct: !!item.isProduct,
      productId: item.productId || null,
      ore: item.ore,
      name: item.name || (item.productId ? FACTORY_PRODUCTS[item.productId]?.name : ORE_DATA[item.ore]?.name) || 'Produkt',
      value: item.value || (item.isProduct && item.productId ? FACTORY_PRODUCTS[item.productId]?.value : getRefinedOreNetValue(item.ore)),
      finishedAt: item.finishedAt || Date.now()
    }));

    this.refinery.lastTimestamp = savedData.lastTimestamp || Date.now();

    // Sofortige Verrechnung der Offline-Zeit anhand aktueller Geräte-Uhrzeit
    const offlineFinished = this.processRefinery(Date.now());
    if (offlineFinished > 0) {
      this.scene.events.emit('notify', `🏭 Fabrik: ${offlineFinished} Aufträge während deiner Abwesenheit fertiggestellt! (${this.refinery.finished.length} abholbereit)`);
    }
  }

  formatRefineryTime(ms) {
    if (ms <= 0) return '0s';
    const totalSec = Math.ceil(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    if (m > 0) {
      return `${m}m ${s < 10 ? '0' : ''}${s}s`;
    }
    return `${s}s`;
  }

  formatRefineryClock(ms) {
    if (ms <= 0) return '00:00';
    const totalSec = Math.ceil(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  openFactoryModal() {
    this.openRefineryModal();
  }

  openRefineryModal() {
    this.isRefineryModalOpen = true;
    this.processRefinery(Date.now());

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('factory', '', 18)}
        <span>FABRIK</span>
      </div>
    `, `<div id="refinery-modal-container"></div>`);

    this.renderRefineryModalBody();

    // Live-Update Timer für flüssige Fortschrittsbalken und Countdown
    if (this.refineryUiInterval) clearInterval(this.refineryUiInterval);
    this.refineryUiInterval = setInterval(() => {
      if (!this.isRefineryModalOpen) {
        clearInterval(this.refineryUiInterval);
        this.refineryUiInterval = null;
        return;
      }
      const finishedCount = this.processRefinery(Date.now());
      if (finishedCount > 0) {
        soundFx.playSmelt();
        this.renderRefineryModalBody();
      } else {
        this.updateRefineryLiveTimers();
      }
    }, 200);
  }

  updateRefineryLiveTimers() {
    const queue = this.refinery.queue;
    const smeltQueue = queue.filter(item => !item.isProduct);
    const craftQueue = queue.filter(item => item.isProduct);
    const smeltSlots = Math.max(1, Math.min(3, Number(this.refinery.smeltSlots) || 1));
    const craftSlots = Math.max(1, Math.min(3, Number(this.refinery.craftSlots) || 1));

    for (let i = 0; i < smeltSlots; i++) {
      const active = smeltQueue[i];
      const timerEl = document.getElementById(`smelt-timer-${i}`);
      const ringEl = document.getElementById(`smelt-ring-${i}`);
      if (active) {
        const pct = Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100)));
        if (timerEl) timerEl.textContent = this.formatRefineryClock(active.remainingMs);
        if (ringEl) ringEl.style.setProperty('--pct', `${pct}%`);
      } else {
        if (timerEl) timerEl.textContent = '--:--';
        if (ringEl) ringEl.style.setProperty('--pct', '0%');
      }
    }

    for (let i = 0; i < craftSlots; i++) {
      const active = craftQueue[i];
      const timerEl = document.getElementById(`craft-timer-${i}`);
      const ringEl = document.getElementById(`craft-ring-${i}`);
      if (active) {
        const pct = Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100)));
        if (timerEl) timerEl.textContent = this.formatRefineryClock(active.remainingMs);
        if (ringEl) ringEl.style.setProperty('--pct', `${pct}%`);
      } else {
        if (timerEl) timerEl.textContent = '--:--';
        if (ringEl) ringEl.style.setProperty('--pct', '0%');
      }
    }
  }

  buyRefinerySlot(machineType) {
    const isSmelt = machineType === 'smelt';
    const slotKey = isSmelt ? 'smeltSlots' : 'craftSlots';
    const currentSlots = Math.max(1, Math.min(3, Number(this.refinery[slotKey]) || 1));
    const upgrades = REFINERY_SLOT_UPGRADES[machineType] || [];
    const nextSlotData = upgrades.find(u => u.slot === currentSlots + 1);

    if (!nextSlotData) {
      this.scene.events.emit('notify', 'Bereits alle zusätzlichen Produktions-Slots freigeschaltet (3/3)!');
      return;
    }

    if (this.player.cash < nextSlotData.cost) {
      this.scene.events.emit('notify', `Nicht genug Geld! Benötigt: €${nextSlotData.cost.toLocaleString('de-DE')}`);
      return;
    }

    this.player.cash -= nextSlotData.cost;
    this.refinery[slotKey] = currentSlots + 1;

    soundFx.playPurchase();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    const machineName = isSmelt ? 'Schmelzofen' : 'Industriemaschine';
    this.scene.events.emit('notify', `🏭 ${nextSlotData.name} erworben! ${machineName} besitzt nun ${this.refinery[slotKey]} simultane Produktions-Slots.`);
  }

  addFuelCoal(amount = 1) {
    const cargoCoal = this.player.cargo.filter(k => k === 'coal').length;
    const depotCoal = this.depot?.ores?.['coal'] || 0;
    const available = cargoCoal + depotCoal;

    if (available <= 0) {
      this.scene.events.emit('notify', 'Keine Kohle im Frachtraum oder Depot vorhanden!');
      return;
    }

    const toAdd = Math.min(amount, available);
    for (let i = 0; i < toAdd; i++) {
      this.consumeSingleOre('coal');
    }
    this.refinery.fuelCoal = (this.refinery.fuelCoal || 0) + toAdd;

    soundFx.playClick();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `🔥 ${toAdd}x Kohle in die Brennkammer eingefüllt (Aktuell: ${this.refinery.fuelCoal}x).`);
  }

  upgradeRefineryMachine() {
    const currentTier = this.refinery.machineTier || 1;
    const nextTierData = REFINERY_MACHINE_TIERS.find(t => t.tier === currentTier + 1);
    if (!nextTierData) {
      this.scene.events.emit('notify', 'Industrie-Maschine hat bereits die maximale Ausbaustufe erreicht!');
      return;
    }

    if (this.player.cash < nextTierData.costCash) {
      this.scene.events.emit('notify', `Nicht genug Geld! Benötigt: €${nextTierData.costCash.toLocaleString('de-DE')}`);
      return;
    }

    this.player.cash -= nextTierData.costCash;
    const oldMult = getFactorySpeedMultiplier(currentTier);
    this.refinery.machineTier = currentTier + 1;
    const newMult = getFactorySpeedMultiplier(this.refinery.machineTier);
    const speedRatio = newMult / oldMult;

    // Laufende Warteschlange sofort proportional verkürzen
    if (this.refinery.queue && this.refinery.queue.length > 0) {
      this.refinery.queue.forEach(item => {
        item.durationMs = Math.max(300, Math.round(item.durationMs * speedRatio));
        item.remainingMs = Math.max(100, Math.round(item.remainingMs * speedRatio));
      });
    }

    this.updateBuildingVisuals();
    soundFx.playPurchase();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `⚙️ Fabrik auf Stufe ${this.refinery.machineTier} aufgerüstet (${nextTierData.name})! Herstellungszeit um ${nextTierData.speedBonus}% verkürzt.`);
  }

  renderRefineryModalBody() {
    const container = document.getElementById('refinery-modal-container');
    if (!container) return;

    const queue = this.refinery.queue;
    const finished = this.refinery.finished;
    const cargo = this.player.cargo || [];

    const cargoCounts = {};
    cargo.forEach(ore => {
      cargoCounts[ore] = (cargoCounts[ore] || 0) + 1;
    });

    const availableCoal = (cargoCounts['coal'] || 0) + (this.depot?.ores?.['coal'] || 0);
    const loadedCoal = typeof this.refinery.fuelCoal === 'number' ? this.refinery.fuelCoal : 0;
    const currentTier = typeof this.refinery.machineTier === 'number' ? this.refinery.machineTier : 1;
    const currentTierData = REFINERY_MACHINE_TIERS.find(t => t.tier === currentTier) || REFINERY_MACHINE_TIERS[0];
    const nextTierData = REFINERY_MACHINE_TIERS.find(t => t.tier === currentTier + 1) || null;
    const canAffordUpgrade = nextTierData ? (this.player.cash >= nextTierData.costCash) : false;

    const smeltSlots = Math.max(1, Math.min(3, Number(this.refinery.smeltSlots) || 1));
    const craftSlots = Math.max(1, Math.min(3, Number(this.refinery.craftSlots) || 1));
    const nextSmeltSlot = REFINERY_SLOT_UPGRADES.smelt.find(u => u.slot === smeltSlots + 1) || null;
    const nextCraftSlot = REFINERY_SLOT_UPGRADES.craft.find(u => u.slot === craftSlots + 1) || null;
    const canAffordSmeltSlot = nextSmeltSlot ? (this.player.cash >= nextSmeltSlot.cost) : false;
    const canAffordCraftSlot = nextCraftSlot ? (this.player.cash >= nextCraftSlot.cost) : false;

    // Aufteilung in 2 getrennte Produktionslinien
    const smeltQueue = queue.filter(item => !item.isProduct);
    const craftQueue = queue.filter(item => item.isProduct);
    const finishedSmelt = finished.filter(item => !item.isProduct);
    const finishedCraft = finished.filter(item => item.isProduct);

    const totalSmeltMs = smeltQueue.reduce((sum, item, idx) => sum + (idx === 0 ? item.remainingMs : item.durationMs), 0);
    const totalCraftMs = craftQueue.reduce((sum, item, idx) => sum + (idx === 0 ? item.remainingMs : item.durationMs), 0);

    const isSmelting = smeltQueue.length > 0;
    const isCrafting = craftQueue.length > 0;

    const hasSmeltFuel = loadedCoal >= 1;
    const hasCraftFuel = loadedCoal >= 2;

    let html = `
      <div style="display: flex; flex-direction: column; gap: 14px;">

        <!-- 1. FERTIGE WAREN (FALLS VORHANDEN) -->
        ${finished.length > 0 ? (() => {
          const grouped = {};
          finished.forEach(item => {
            const itemKey = item.isProduct ? item.productId : ('bar_' + item.ore);
            if (!grouped[item.name]) grouped[item.name] = { count: 0, value: 0, itemKey };
            grouped[item.name].count++;
            grouped[item.name].value += item.value;
          });

          const finishedBadges = Object.entries(grouped).map(([name, data]) => `
            <span class="ind-mono" style="background: #1A1D21; border: 1px solid rgba(16, 185, 129, 0.45); padding: 4px 9px; border-radius: 1px; font-size: 11px; color: #A7F3D0; font-weight: 700; display: inline-flex; align-items: center; gap: 6px;">
              ${itemDisplayIcon(data.itemKey, 13)}
              <span>${data.count}x ${name}</span>
            </span>
          `).join('');

          return `
            <div class="ind-panel" style="border-color: rgba(16, 185, 129, 0.45);">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span class="ind-section-title" style="color: #10B981;">
                  ${icon('check-circle', '', 14)}
                  Fertiggestellt (${finished.length})
                </span>
              </div>

              <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                ${finishedBadges}
              </div>

              <button id="btn-transfer-to-storage" class="btn-3d-success" style="height: 34px; width: 100%;">
                ${icon('warehouse', '', 14)}
                <span>Waren ins Depot einlagern</span>
              </button>
            </div>
          `;
        })() : ''}

        <!-- 2. SKEUOMORPHER HOCH- / SCHMELZOFEN (KOMPAKT: 3 OBERE KAMMERN + UNTERER KOHLE-SLOT) -->
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <div class="furnace-housing ${isSmelting || loadedCoal > 0 ? 'is-hot' : ''}">
            <span class="furnace-rivet tl"></span>
            <span class="furnace-rivet tr"></span>
            <span class="furnace-rivet bl"></span>
            <span class="furnace-rivet br"></span>

            <!-- Ofen-Kopfplatte / Abzug -->
            <div class="furnace-hood">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="furnace-vents" aria-hidden="true"><span></span><span></span><span></span></span>
                <span class="ind-section-title">
                  ${icon('flame', isSmelting ? 'flame-anim' : '', 14)} Hochofen
                </span>
                ${nextSmeltSlot ? `
                  <button id="btn-buy-smelt-slot" class="btn-action" ${canAffordSmeltSlot ? '' : 'disabled'} style="height: 24px; font-size: 10.5px; padding: 0 8px;" title="${nextSmeltSlot.desc}">
                    ${icon('plus-circle', '', 11)} + Kammer ${nextSmeltSlot.slot} &bull; €${nextSmeltSlot.cost.toLocaleString('de-DE')}
                  </button>
                ` : ''}
              </div>
              <span class="ind-mono" style="background: #121417; border: 1px solid ${hasSmeltFuel ? 'rgba(255, 255, 255, 0.14)' : 'rgba(239, 68, 68, 0.5)'}; color: ${hasSmeltFuel ? '#F3F4F6' : '#EF4444'}; padding: 2px 7px; border-radius: 1px; font-size: 10px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;" title="Brennstoffverbrauch: 1x Kohle pro Barren">
                ${itemDisplayIcon('coal', 12)} 1×/BARREN
              </span>
            </div>

            <!-- Obere 3 Brennkammer-Slots -->
            <div class="furnace-chambers-bay">
              <div class="furnace-chambers-grid">
                ${Array.from({ length: 3 }).map((_, idx) => {
                  const isUnlocked = idx < smeltSlots;
                  const active = isUnlocked ? smeltQueue[idx] : null;
                  const pct = active ? Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100))) : 0;
                  if (!isUnlocked) {
                    return `
                      <div class="furnace-chamber locked">
                        <span class="slot-index-tag">K-0${idx + 1}</span>
                        <div class="slot-radial-ring" style="--pct: 0%;">
                          <div class="slot-radial-inner" style="color: #555C68;">
                            ${icon('lock', '', 14)}
                          </div>
                        </div>
                        <span class="slot-item-label" style="color: #6B7280; font-size: 10.5px;">Gesperrt</span>
                      </div>
                    `;
                  }
                  return `
                    <div class="furnace-chamber ${active ? 'active' : ''}">
                      <span class="slot-index-tag">K-0${idx + 1}</span>
                      <span id="smelt-timer-${idx}" class="slot-timer-tag">${active ? this.formatRefineryClock(active.remainingMs) : '--:--'}</span>
                      <div id="smelt-ring-${idx}" class="slot-radial-ring" style="--pct: ${pct}%;">
                        <div class="slot-radial-inner">
                          ${active ? itemDisplayIcon('bar_' + active.ore, 20) : `<span style="color: ${hasSmeltFuel ? '#8E95A0' : '#EF4444'}; opacity: 0.65;">${icon('flame', '', 16)}</span>`}
                        </div>
                      </div>
                      <span class="slot-item-label" style="font-size: 10.5px; color: ${active ? '#F3F4F6' : 'var(--text-muted)'};">
                        ${active ? active.name : (hasSmeltFuel ? 'Bereit' : 'Keine Kohle')}
                      </span>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>

            <!-- Hitzegitter / Rost zwischen oberen Kammern und unterem Kohle-Slot -->
            <div class="furnace-grate ${isSmelting || loadedCoal > 0 ? 'glowing' : ''}" aria-hidden="true"></div>

            <!-- Unterer Brennstoff-Slot (Kohle-Feuerraum) -->
            <div class="furnace-firebox ${loadedCoal > 0 ? 'has-fuel' : ''}">
              <div style="display: flex; align-items: center; gap: 10px;">
                <div class="furnace-coal-hearth">
                  ${itemDisplayIcon('coal', 18)}
                </div>
                <div style="display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap;">
                  <span class="ind-mono" style="font-size: 13px; font-weight: 800; color: ${loadedCoal > 0 ? 'var(--color-primary)' : '#EF4444'}; display: inline-flex; align-items: center; gap: 4px;">
                    ${icon('flame', loadedCoal > 0 ? 'flame-anim' : '', 13)}
                    ${loadedCoal}× KOHLE
                  </span>
                  <span class="ind-mono" style="font-size: 10.5px; color: #9CA3AF;">
                    Vorrat: ${availableCoal}×
                  </span>
                </div>
              </div>

              <div style="display: flex; align-items: center; gap: 6px; margin-left: auto;">
                <button id="btn-add-fuel-coal" class="btn-3d-secondary" ${availableCoal > 0 ? '' : 'disabled'} style="height: 28px; font-size: 11px; padding: 0 10px;" title="1x Kohle in den Feuerraum laden (${availableCoal}x verfügbar)">
                  +1 Kohle
                </button>
                ${availableCoal > 1 ? `
                  <button id="btn-add-fuel-all" class="btn-buy" style="height: 28px; font-size: 11px; padding: 0 10px;" title="Alle Kohle (${availableCoal}x) einfüllen">
                    Alle (${availableCoal})
                  </button>
                ` : ''}
              </div>
            </div>
          </div>

          ${this.renderRefineryQueueAccordion('smelt', smeltQueue, smeltSlots, totalSmeltMs)}

          <!-- Quadratische Roherz-Kacheln statt langer Tabellenzeilen -->
          ${(() => {
            const totalCargoOres = cargo.length;
            const totalDepotOres = Object.values(this.depot?.ores || {}).reduce((s, v) => s + v, 0);
            const totalAvailableOres = totalCargoOres + totalDepotOres;

            if (totalAvailableOres === 0) {
              return `
                <div style="color: var(--text-muted); font-size: 12px; text-align: center; padding: 14px 0; border: 1px dashed rgba(255,255,255,0.08);">
                  Keine Roherze im Frachtraum oder Depot vorhanden.
                </div>
              `;
            }

            const canSmeltAny = loadedCoal > 0 && totalAvailableOres > 0;
            let oresHtml = `
              <button id="btn-deposit-all-ores" class="btn-buy" ${canSmeltAny ? '' : 'disabled'} style="width: 100%; height: 32px;">
                ${icon('flame', '', 13)}
                <span>Alle Erze schmelzen (${Math.min(totalAvailableOres, loadedCoal)} / ${totalAvailableOres})</span>
              </button>
              <div class="smelt-ore-grid">
            `;

            const allOreKeys = Object.keys(ORE_DATA).filter(k => this.player.isOreDiscovered(k) && ((cargoCounts[k] || 0) > 0 || (this.depot?.ores?.[k] || 0) > 0));

            for (const oreKey of allOreKeys) {
              const oreName = ORE_DATA[oreKey]?.name || oreKey;
              const effectiveDurMs = getRefinerySmeltDurationMs(oreKey, currentTier);
              const effectiveDurSec = (effectiveDurMs / 1000) < 10 && (effectiveDurMs % 1000 !== 0)
                ? (effectiveDurMs / 1000).toFixed(1)
                : Math.round(effectiveDurMs / 1000);
              const inCargo = cargoCounts[oreKey] || 0;
              const inDepot = this.depot?.ores?.[oreKey] || 0;
              const totalThisOre = inCargo + inDepot;

              const hasFuel = loadedCoal >= 1;
              const canSmeltThis = hasFuel && totalThisOre > 0;

              oresHtml += `
                <div class="smelt-ore-tile">
                  <span class="smelt-ore-qty">${totalThisOre}x</span>
                  <span class="smelt-ore-dur">${effectiveDurSec}s</span>
                  <div style="margin-top: 14px; display: flex; align-items: center; gap: 5px;">
                    ${itemDisplayIcon(oreKey, 20)}
                    <span style="color: var(--color-primary); font-size: 10px; font-weight: 700;">›</span>
                    ${itemDisplayIcon('bar_' + oreKey, 18)}
                  </div>
                  <span class="slot-item-label">${oreName}</span>
                  <div class="smelt-ore-actions">
                    <button class="btn-deposit-one btn-3d-secondary" data-ore="${oreKey}" ${canSmeltThis ? '' : 'disabled'}>+1</button>
                    <button class="btn-deposit-all-type btn-action" data-ore="${oreKey}" ${canSmeltThis ? '' : 'disabled'}>Alle</button>
                  </div>
                </div>
              `;
            }
            oresHtml += `</div>`;
            return oresHtml;
          })()}
        </div>

        <!-- 4. INDUSTRIEMASCHINE (QUADRATISCHE FERTIGUNGS-SLOTS) -->
        <div class="ind-panel ${isCrafting ? 'ind-active' : ''}">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; padding-bottom: 8px; border-bottom: 1px solid rgba(255, 255, 255, 0.08);">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span class="ind-section-title">
                ${icon('anvil', isCrafting ? 'craft-icon-active' : '', 14)} Industriemaschine
              </span>
              <span class="ind-mono" style="font-size: 10.5px; color: var(--color-primary); font-weight: 700; background: var(--color-primary-dim); border: 1px solid rgba(250, 149, 73, 0.35); padding: 2px 7px; border-radius: 1px;">LVL ${currentTier}</span>
              ${currentTierData.speedBonus > 0 ? `
                <span class="ind-mono" style="font-size: 10px; color: #10B981; font-weight: 700; border: 1px solid rgba(16, 185, 129, 0.35); padding: 2px 6px; border-radius: 1px;">-${currentTierData.speedBonus}% ZEIT</span>
              ` : ''}
              ${nextTierData ? `
                <button id="btn-upgrade-machine" class="btn-buy" ${canAffordUpgrade ? '' : 'disabled'} style="height: 26px; font-size: 11px; padding: 0 9px;" title="Schnellere Herstellungszeit & tiefere Erze: ${nextTierData.desc}">
                  ${icon('chevrons-up', '', 11)} Lvl ${nextTierData.tier} &bull; €${nextTierData.costCash.toLocaleString('de-DE')}
                </button>
              ` : ''}
              ${nextCraftSlot ? `
                <button id="btn-buy-craft-slot" class="btn-action" ${canAffordCraftSlot ? '' : 'disabled'} style="height: 26px; font-size: 11px; padding: 0 9px;" title="${nextCraftSlot.desc}">
                  ${icon('plus-circle', '', 11)} + Slot ${nextCraftSlot.slot} &bull; €${nextCraftSlot.cost.toLocaleString('de-DE')}
                </button>
              ` : `
                <span class="ind-mono" style="font-size: 10px; font-weight: 700; color: #10B981; border: 1px solid rgba(16, 185, 129, 0.35); padding: 2px 6px; border-radius: 1px;">MAX 3/3</span>
              `}
            </div>
            <span class="ind-mono" style="background: #1A1D21; border: 1px solid ${hasCraftFuel ? 'rgba(255, 255, 255, 0.14)' : 'rgba(239, 68, 68, 0.5)'}; color: ${hasCraftFuel ? '#F3F4F6' : '#EF4444'}; padding: 2px 8px; border-radius: 1px; font-size: 10.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;" title="Brennstoffverbrauch für Handelsgüter: 2x Kohle (Bauteile: 0x)">
              ${itemDisplayIcon('coal', 12)} 2×/WARE
            </span>
          </div>

          <!-- 3 Quadratische Fertigungs-Slot-Kacheln -->
          <div class="factory-slots-grid">
            ${Array.from({ length: 3 }).map((_, idx) => {
              const isUnlocked = idx < craftSlots;
              const active = isUnlocked ? craftQueue[idx] : null;
              const pct = active ? Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100))) : 0;
              if (!isUnlocked) {
                return `
                  <div class="factory-slot-tile locked">
                    <span class="slot-index-tag">0${idx + 1}</span>
                    <div class="slot-radial-ring" style="--pct: 0%;">
                      <div class="slot-radial-inner" style="color: #555C68;">
                        ${icon('lock', '', 16)}
                      </div>
                    </div>
                    <span class="slot-item-label" style="color: #555C68;">Gesperrt</span>
                  </div>
                `;
              }
              return `
                <div class="factory-slot-tile ${active ? 'active' : ''}">
                  <span class="slot-index-tag">0${idx + 1}</span>
                  <span id="craft-timer-${idx}" class="slot-timer-tag">${active ? this.formatRefineryClock(active.remainingMs) : '--:--'}</span>
                  <div id="craft-ring-${idx}" class="slot-radial-ring" style="--pct: ${pct}%;">
                    <div class="slot-radial-inner">
                      ${active ? itemDisplayIcon(active.productId, 22) : `<span style="color: #8E95A0; opacity: 0.6;">${icon('anvil', '', 18)}</span>`}
                    </div>
                  </div>
                  <span class="slot-item-label" style="color: ${active ? '#F3F4F6' : 'var(--text-muted)'};">
                    ${active ? active.name : 'Standby'}
                  </span>
                </div>
              `;
            }).join('')}
          </div>

          ${this.renderRefineryQueueAccordion('craft', craftQueue, craftSlots, totalCraftMs)}

          <!-- Industriemaschine Produkt-Rezepte -->
          <div style="display: flex; flex-direction: column; gap: 8px;">
            ${(() => {
              const visibleFactoryProducts = Object.entries(FACTORY_PRODUCTS).filter(([prodId, prod]) => {
                return Object.keys(prod.recipe).every(matKey => {
                  const rawKey = matKey.startsWith('bar_') ? matKey.replace('bar_', '') : matKey;
                  return this.player.isOreDiscovered(rawKey);
                });
              });

              if (visibleFactoryProducts.length === 0) {
                return `
                  <div style="text-align: center; padding: 16px; color: #94a3b8; font-size: 11.5px; background: rgba(0,0,0,0.25); border-radius: 8px;">
                    Keine Industrie-Rezepte verfügbar. Entdecke neue Erzadern im Schacht und verarbeite sie im Schmelzofen, um Fertigungspläne freizuschalten!
                  </div>
                `;
              }

              let prodsHtml = '';
              for (const [prodId, prod] of visibleFactoryProducts) {
                const isTierLocked = (prod.minTier || 1) > currentTier;
                let canCraft = !isTierLocked && hasCraftFuel;
                const ingBadges = Object.entries(prod.recipe).map(([matKey, need]) => {
                  const have = this.getAvailableMaterialCount(matKey);
                  if (have < need) canCraft = false;
                  const isBar = matKey.startsWith('bar_');
                  const rawKey = isBar ? matKey.replace('bar_', '') : matKey;
                  const ingName = isBar ? getRefinedOreName(rawKey) : (ORE_DATA[rawKey]?.name || matKey);
                  const isMet = have >= need;
                  return `<span style="background: ${isMet ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)'}; border: 1px solid ${isMet ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">${itemDisplayIcon(matKey, 13)} ${need}x ${ingName} <span style="font-size: 9.5px; opacity: 0.85; font-variant-numeric: tabular-nums;">(${have}/${need})</span></span>`;
                }).join('');

                prodsHtml += `
                  <div style="background: rgba(0,0,0,0.3); border: 1px solid ${isTierLocked ? 'rgba(245, 158, 11, 0.2)' : 'rgba(255,255,255,0.06)'}; border-radius: 8px; padding: 10px 14px; display: flex; align-items: center; gap: 12px; box-sizing: border-box; opacity: ${isTierLocked ? '0.75' : '1'};">
                    <!-- Spalte 1: Icon (32px) + Name (185px) -->
                    <div style="display: flex; align-items: center; gap: 10px; width: 185px; min-width: 185px; flex-shrink: 0;">
                      <span style="display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; background: rgba(250, 149, 73,0.12); border: 1px solid rgba(250, 149, 73,0.25); border-radius: 8px; flex-shrink: 0; color: #FA9549;">
                        ${itemDisplayIcon(prodId, 18)}
                      </span>
                      <strong style="color: #f8fafc; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${prod.name}</strong>
                    </div>

                    <!-- Spalte 2: Fertigungs-Dauer -->
                    <div style="display: flex; align-items: center; flex-shrink: 0;">
                      ${(() => {
                        const effectiveProdMs = getFactoryProductDurationMs(prodId, currentTier);
                        const effectiveProdSec = (effectiveProdMs / 1000) < 10 && (effectiveProdMs % 1000 !== 0)
                          ? (effectiveProdMs / 1000).toFixed(1)
                          : Math.round(effectiveProdMs / 1000);
                        return `
                          <span style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.1); padding: 2px 7px; border-radius: 6px; font-size: 10.5px; color: #94a3b8; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 4px; box-sizing: border-box; white-space: nowrap; font-variant-numeric: tabular-nums;">
                            ${icon('clock', '', 10)} ${effectiveProdSec}s${currentTierData.speedBonus > 0 ? ` <span style="color: #34d399; font-size: 9.5px; font-weight: 700;">(-${currentTierData.speedBonus}%)</span>` : ''}
                          </span>
                        `;
                      })()}
                    </div>

                    <!-- Spalte 3: Zutaten / Bauplan-Rezepte (flex: 1) -->
                    <div style="flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                      ${ingBadges}
                    </div>

                    <!-- Spalte 4: Herstellen-Button / Sperre (120px) -->
                    <div style="width: 120px; min-width: 120px; flex-shrink: 0; display: flex; align-items: center; justify-content: flex-end;">
                      ${isTierLocked ? `
                        <span style="font-size: 10px; font-weight: 800; color: #f59e0b; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.4); border-radius: 6px; padding: 4px 8px; display: inline-flex; align-items: center; gap: 4px; text-align: center; line-height: 1.2;">
                          ${icon('lock', '', 11)} Stufe ${prod.minTier}
                        </span>
                      ` : `
                        <button class="btn-craft-product btn-buy" data-prod="${prodId}" ${canCraft ? '' : 'disabled'} style="width: 100%; height: 32px; padding: 0 10px; font-size: 11.5px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;" title="${!hasCraftFuel ? 'Brennkammer benötigt 2x Kohle!' : (canCraft ? 'Produkt herstellen' : 'Nicht genügend Schmelzofen-Barren im Depot oder Frachtraum')}">
                          ${icon('hammer', '', 13)} Herstellen
                        </button>
                      `}
                    </div>
                  </div>
                `;
              }
              return prodsHtml;
            })()}
          </div>
        </div>

      </div>
    `;

    container.innerHTML = html;
    refreshIcons(container);

    // Event Listener
    const btnAddCoal = container.querySelector('#btn-add-fuel-coal');
    if (btnAddCoal) {
      btnAddCoal.onclick = () => this.addFuelCoal(1);
    }

    const btnAddCoalAll = container.querySelector('#btn-add-fuel-all');
    if (btnAddCoalAll) {
      btnAddCoalAll.onclick = () => this.addFuelCoal(9999);
    }

    const btnUpgradeMachine = container.querySelector('#btn-upgrade-machine');
    if (btnUpgradeMachine) {
      btnUpgradeMachine.onclick = () => this.upgradeRefineryMachine();
    }

    const btnBuySmeltSlot = container.querySelector('#btn-buy-smelt-slot');
    if (btnBuySmeltSlot) {
      btnBuySmeltSlot.onclick = () => this.buyRefinerySlot('smelt');
    }

    const btnBuyCraftSlot = container.querySelector('#btn-buy-craft-slot');
    if (btnBuyCraftSlot) {
      btnBuyCraftSlot.onclick = () => this.buyRefinerySlot('craft');
    }

    const btnTransfer = document.getElementById('btn-transfer-to-storage');
    if (btnTransfer) {
      btnTransfer.onclick = () => {
        this.transferFinishedToStorage();
      };
    }

    const btnCollect = document.getElementById('btn-collect-refined');
    if (btnCollect) {
      btnCollect.onclick = () => {
        this.collectRefinedIngots();
      };
    }

    const btnDepositAllOres = document.getElementById('btn-deposit-all-ores');
    if (btnDepositAllOres) {
      btnDepositAllOres.onclick = () => {
        this.depositAllOresToRefinery();
      };
    }

    container.querySelectorAll('.btn-craft-product').forEach(btn => {
      btn.onclick = () => {
        const prodId = btn.getAttribute('data-prod');
        this.craftFactoryProduct(prodId);
      };
    });

    container.querySelectorAll('.btn-deposit-one').forEach(btn => {
      btn.onclick = () => {
        const oreKey = btn.getAttribute('data-ore');
        this.depositOreToRefinery(oreKey, 1);
      };
    });

    container.querySelectorAll('.btn-deposit-all-type').forEach(btn => {
      btn.onclick = () => {
        const oreKey = btn.getAttribute('data-ore');
        this.depositOreToRefinery(oreKey, 9999);
      };
    });

    container.querySelectorAll('.queue-accordion-toggle').forEach(btn => {
      btn.onclick = () => {
        const type = btn.getAttribute('data-queue-type');
        if (!this.refineryQueueExpanded) this.refineryQueueExpanded = { smelt: false, craft: false };
        this.refineryQueueExpanded[type] = !this.refineryQueueExpanded[type];
        soundFx.playClick();
        this.renderRefineryModalBody();
      };
    });

    container.querySelectorAll('.btn-queue-move').forEach(btn => {
      btn.onclick = () => {
        const type = btn.getAttribute('data-queue-type');
        const jobId = btn.getAttribute('data-job-id');
        const dir = Number(btn.getAttribute('data-dir')) || 0;
        this.moveRefineryQueueItem(type, jobId, dir);
      };
    });

    container.querySelectorAll('.btn-queue-cancel').forEach(btn => {
      btn.onclick = () => {
        const jobId = btn.getAttribute('data-job-id');
        this.cancelRefineryQueueItem(jobId);
      };
    });
  }

  renderRefineryQueueAccordion(type, typedQueue, activeSlots, totalMs) {
    const waiting = typedQueue.slice(activeSlots);
    if (waiting.length === 0) return '';
    if (!this.refineryQueueExpanded) this.refineryQueueExpanded = { smelt: false, craft: false };
    const isOpen = !!this.refineryQueueExpanded[type];

    const rowsHtml = isOpen ? `
      <div class="queue-accordion-list">
        ${waiting.map((job, idx) => {
          const iconKey = job.isProduct ? job.productId : ('bar_' + job.ore);
          const durSec = Math.round((job.durationMs || 0) / 1000);
          return `
            <div class="queue-item-row">
              <div style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1;">
                <span class="ind-mono" style="font-size: 10px; color: #6B7280; width: 20px; flex-shrink: 0;">#${idx + 1}</span>
                ${itemDisplayIcon(iconKey, 16)}
                <span style="font-size: 12px; font-weight: 600; color: #F3F4F6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${job.name}</span>
                <span class="ind-mono" style="font-size: 10px; color: #8E95A0; flex-shrink: 0;">${durSec}s</span>
              </div>
              <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
                <button class="queue-ctrl-btn btn-queue-move" data-queue-type="${type}" data-job-id="${job.id}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Nach oben verschieben">
                  ${icon('chevron-up', '', 13)}
                </button>
                <button class="queue-ctrl-btn btn-queue-move" data-queue-type="${type}" data-job-id="${job.id}" data-dir="1" ${idx === waiting.length - 1 ? 'disabled' : ''} title="Nach unten verschieben">
                  ${icon('chevron-down', '', 13)}
                </button>
                <button class="queue-ctrl-btn danger btn-queue-cancel" data-job-id="${job.id}" title="Auftrag abbrechen &amp; Material erstatten">
                  ${icon('x', '', 13)}
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    return `
      <div class="queue-accordion">
        <button type="button" class="queue-accordion-toggle" data-queue-type="${type}">
          <span style="display: inline-flex; align-items: center; gap: 7px;">
            ${icon('list-ordered', '', 13)}
            <span class="queue-count-badge">+${waiting.length}</span>
            <span style="color: #CBD5E1; font-weight: 600;">in Warteschlange</span>
            <span style="display: inline-flex; color: #8E95A0;">${icon(isOpen ? 'chevron-up' : 'chevron-down', '', 14)}</span>
          </span>
          <span class="ind-mono" style="font-size: 12px; font-weight: 700; color: var(--color-primary);">
            ${this.formatRefineryClock(totalMs)}
          </span>
        </button>
        ${rowsHtml}
      </div>
    `;
  }

  moveRefineryQueueItem(type, jobId, delta) {
    if (!this.refinery?.queue || !delta) return;
    const isCraft = type === 'craft';
    const slots = Math.max(1, Math.min(3, Number(isCraft ? this.refinery.craftSlots : this.refinery.smeltSlots) || 1));

    // Indizes aller wartenden Jobs dieses Typs im Gesamt-Queue-Array ermitteln
    const matchingIndices = [];
    this.refinery.queue.forEach((item, i) => {
      if (Boolean(item.isProduct) === isCraft) matchingIndices.push(i);
    });
    const waitingIndices = matchingIndices.slice(slots);
    const pos = waitingIndices.findIndex(qIdx => this.refinery.queue[qIdx]?.id === jobId);
    const targetPos = pos + delta;
    if (pos < 0 || targetPos < 0 || targetPos >= waitingIndices.length) return;

    const a = waitingIndices[pos];
    const b = waitingIndices[targetPos];
    const tmp = this.refinery.queue[a];
    this.refinery.queue[a] = this.refinery.queue[b];
    this.refinery.queue[b] = tmp;

    soundFx.playClick();
    this.renderRefineryModalBody();
  }

  cancelRefineryQueueItem(jobId) {
    if (!this.refinery?.queue) return;
    const idx = this.refinery.queue.findIndex(item => item.id === jobId);
    if (idx < 0) return;

    const [removed] = this.refinery.queue.splice(idx, 1);
    if (!this.depot) this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
    if (!this.depot.ores) this.depot.ores = {};
    if (!this.depot.products) this.depot.products = {};

    if (removed.isProduct) {
      const prod = FACTORY_PRODUCTS[removed.productId];
      if (prod) {
        const fuelRefund = prod.fuelCoal ?? 2;
        this.refinery.fuelCoal = (this.refinery.fuelCoal || 0) + fuelRefund;
        for (const [matKey, count] of Object.entries(prod.recipe || {})) {
          if (matKey.startsWith('bar_') || FACTORY_PRODUCTS[matKey]) {
            this.depot.products[matKey] = (this.depot.products[matKey] || 0) + count;
          } else {
            this.depot.ores[matKey] = (this.depot.ores[matKey] || 0) + count;
          }
        }
      }
    } else if (removed.ore) {
      this.refinery.fuelCoal = (this.refinery.fuelCoal || 0) + 1;
      if (!this.player.isCargoFull) {
        this.player.cargo.push(removed.ore);
      } else {
        this.depot.ores[removed.ore] = (this.depot.ores[removed.ore] || 0) + 1;
      }
    }

    soundFx.playClick();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `Auftrag "${removed.name}" aus Warteschlange entfernt (Material & Kohle erstattet).`);
  }

  getAvailableMaterialCount(matKey) {
    const inCargo = (this.player.cargo || []).filter(item => item === matKey).length;
    const inDepotProducts = this.depot?.products?.[matKey] || 0;
    const inPlayerProducts = this.player?.factoryProducts?.[matKey] || 0;
    const inDepotBars = this.depot?.bars?.[matKey] || 0;
    const inDepotOres = this.depot?.ores?.[matKey] || 0;
    return inCargo + inDepotProducts + inPlayerProducts + inDepotBars + inDepotOres;
  }

  consumeSingleMaterial(matKey) {
    // 1. Aus player.cargo
    const cargoIdx = this.player.cargo.indexOf(matKey);
    if (cargoIdx !== -1) {
      this.player.cargo.splice(cargoIdx, 1);
      return true;
    }
    // 2. Aus depot.products (Standard-Lagerort für Schmelzofen-Barren)
    if (this.depot?.products?.[matKey] > 0) {
      this.depot.products[matKey]--;
      return true;
    }
    // 3. Aus player.factoryProducts
    if (this.player.factoryProducts?.[matKey] > 0) {
      this.player.factoryProducts[matKey]--;
      return true;
    }
    // 4. Aus depot.bars (falls vorhanden)
    if (this.depot?.bars?.[matKey] > 0) {
      this.depot.bars[matKey]--;
      return true;
    }
    // 5. Aus depot.ores (Fallback)
    if (this.depot?.ores?.[matKey] > 0) {
      this.depot.ores[matKey]--;
      return true;
    }
    return false;
  }

  consumeSingleOre(oreKey) {
    return this.consumeSingleMaterial(oreKey);
  }

  craftFactoryProduct(productId) {
    const prod = FACTORY_PRODUCTS[productId];
    if (!prod) return;

    const currentTier = this.refinery.machineTier || 1;
    if (prod.minTier && prod.minTier > currentTier) {
      this.scene.events.emit('notify', `🔒 Industrie-Maschine Stufe ${prod.minTier} erforderlich! (Aktuell: Stufe ${currentTier})`);
      return;
    }

    const fuelNeeded = prod.fuelCoal ?? 2;
    const loadedFuel = this.refinery.fuelCoal || 0;
    if (loadedFuel < fuelNeeded) {
      this.scene.events.emit('notify', `⚠️ Brennkammer benötigt ${fuelNeeded}x Kohle! Bitte erst oben in die Brennkammer einfüllen.`);
      return;
    }

    for (const [matKey, needed] of Object.entries(prod.recipe)) {
      const have = this.getAvailableMaterialCount(matKey);
      if (have < needed) {
        const isBar = matKey.startsWith('bar_');
        const rawKey = isBar ? matKey.replace('bar_', '') : matKey;
        const matName = isBar ? getRefinedOreName(rawKey) : (ORE_DATA[rawKey]?.name || matKey);
        this.scene.events.emit('notify', `Nicht genug ${matName}! Erze müssen erst im Schmelzofen zu Barren verarbeitet werden.`);
        return;
      }
    }

    // 1. Rezept-Materialien verbrauchen
    for (const [matKey, needed] of Object.entries(prod.recipe)) {
      for (let i = 0; i < needed; i++) {
        this.consumeSingleMaterial(matKey);
      }
    }

    // 2. Brennkammer-Brennstoff verbrauchen
    this.refinery.fuelCoal = Math.max(0, (this.refinery.fuelCoal || 0) - fuelNeeded);

    const durationMs = getFactoryProductDurationMs(prod.id, this.refinery?.machineTier || 1);
    this.refinery.queue.push({
      id: `q_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`,
      isProduct: true,
      productId: prod.id,
      name: prod.name,
      durationMs,
      remainingMs: durationMs,
      value: prod.value
    });

    soundFx.playFurnace();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `Fertigung von "${prod.name}" gestartet!`);
  }

  transferFinishedToStorage() {
    if (!this.refinery.finished || this.refinery.finished.length === 0) return;
    if (!this.depot) {
      this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
    }
    if (!this.depot.ores) this.depot.ores = {};
    if (!this.depot.products) this.depot.products = {};

    const depotCap = this.getDepotCapacity();
    let currentDepotCount = this.getDepotTotalCount();
    let freeCapacity = Math.max(0, depotCap - currentDepotCount);

    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', `⚠️ Depot ist voll (${depotCap}/${depotCap})! Bitte Lagerkapazität im Depot ausbauen.`);
      return;
    }

    const remainingFinished = [];
    let transferredBars = 0;
    let transferredProducts = 0;

    for (const item of this.refinery.finished) {
      if (freeCapacity > 0) {
        if (item.isProduct && item.productId) {
          this.depot.products[item.productId] = (this.depot.products[item.productId] || 0) + 1;
          transferredProducts++;
          freeCapacity--;
        } else if (item.ore) {
          const barKey = 'bar_' + item.ore;
          this.depot.products[barKey] = (this.depot.products[barKey] || 0) + 1;
          transferredBars++;
          freeCapacity--;
        }
      } else {
        remainingFinished.push(item);
      }
    }

    this.refinery.finished = remainingFinished;
    soundFx.playPurchase();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();

    const totalTransferred = transferredBars + transferredProducts;
    if (totalTransferred > 0) {
      let msg = `📦 ${totalTransferred}x Waren direkt ins Depot eingelagert!`;
      if (remainingFinished.length > 0) {
        msg += ` (${remainingFinished.length}x verbleiben in der Fabrik - Depot voll)`;
      }
      this.scene.events.emit('notify', msg);
    }
  }

  depositOreToRefinery(oreKey, count = 1) {
    const loadedFuel = this.refinery.fuelCoal || 0;
    if (loadedFuel <= 0) {
      this.scene.events.emit('notify', '⚠️ Brennkammer ist leer! Bitte erst oben rechts Kohle mit dem Button einfüllen.');
      return;
    }

    const availableTarget = (this.player.cargo.filter(k => k === oreKey).length) + (this.depot?.ores?.[oreKey] || 0);
    const toSmelt = Math.min(count, availableTarget, loadedFuel);
    if (toSmelt <= 0) {
      this.scene.events.emit('notify', `Kein ${ORE_DATA[oreKey]?.name || oreKey} zum Einschmelzen vorhanden.`);
      return;
    }

    for (let i = 0; i < toSmelt; i++) {
      this.consumeSingleOre(oreKey);
      this.refinery.fuelCoal--;
      const durationMs = getRefinerySmeltDurationMs(oreKey, this.refinery?.machineTier || 1);
      const netVal = getRefinedOreNetValue(oreKey);
      this.refinery.queue.push({
        id: `q_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`,
        ore: oreKey,
        name: getRefinedOreName(oreKey),
        durationMs,
        remainingMs: durationMs,
        value: netVal
      });
    }

    soundFx.playFurnace();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    const oreDisplayName = oreKey === 'coal' ? 'Kohle-Brikett' : (ORE_DATA[oreKey]?.name || oreKey);
    this.scene.events.emit('notify', `${toSmelt}x ${oreDisplayName} im Ofen (${toSmelt}x Kohle aus Brennkammer verbraucht).`);
  }

  depositAllOresToRefinery() {
    const loadedFuel = this.refinery.fuelCoal || 0;
    if (loadedFuel <= 0) {
      this.scene.events.emit('notify', '⚠️ Brennkammer ist leer! Bitte erst oben rechts Kohle mit dem Button einfüllen.');
      return;
    }

    // Liste aller Erze sammeln (Fracht + Depot)
    const cargoCopy = [...this.player.cargo];
    const depotOres = this.depot?.ores || {};
    const depotList = [];
    for (const [oreKey, count] of Object.entries(depotOres)) {
      for (let i = 0; i < count; i++) {
        depotList.push(oreKey);
      }
    }

    const allOres = [...cargoCopy, ...depotList];
    // Kohle zuletzt, damit wertvollere Erze Vorrang bei der Schmelze haben
    allOres.sort((a, b) => (a === 'coal' ? 1 : 0) - (b === 'coal' ? 1 : 0));

    let smelted = 0;
    for (const oreKey of allOres) {
      if ((this.refinery.fuelCoal || 0) <= 0) break;

      const consumed = this.consumeSingleOre(oreKey);
      if (!consumed) continue;

      this.refinery.fuelCoal--;

      const durationMs = getRefinerySmeltDurationMs(oreKey, this.refinery?.machineTier || 1);
      const netVal = getRefinedOreNetValue(oreKey);
      this.refinery.queue.push({
        id: `q_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`,
        ore: oreKey,
        name: getRefinedOreName(oreKey),
        durationMs,
        remainingMs: durationMs,
        value: netVal
      });
      smelted++;
    }

    if (smelted > 0) {
      soundFx.playFurnace();
      this.renderRefineryModalBody();
      if (this.scene.hud) this.scene.hud.update();
      this.scene.events.emit('notify', `${smelted} Erze in den Schmelzofen gegeben (${smelted}x Kohle aus Brennkammer verbraucht)!`);
    } else {
      this.scene.events.emit('notify', 'Keine Erze zum Einschmelzen vorhanden.');
    }
  }

  // Alias-Methoden für Abwärtskompatibilität
  depositAllCargoToRefinery() {
    this.depositAllOresToRefinery();
  }

  depositAllDepotToRefinery() {
    this.depositAllOresToRefinery();
  }

  collectRefinedIngots() {
    const totalGain = this.refinery.finished.reduce((sum, item) => sum + item.value, 0);
    const count = this.refinery.finished.length;
    if (count === 0) return;

    this.player.cash += totalGain;
    this.refinery.finished = [];
    soundFx.playPurchase();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `🔥 ${count} Einheiten direkt verkauft für +€${totalGain}!`);
  }
}
