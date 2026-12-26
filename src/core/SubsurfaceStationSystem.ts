import Phaser from "phaser";
import { TILE_SIZE } from "./GridSystem.js";
import { soundFx } from "./SoundEffects.js";
import { icon, refreshIcons } from "../ui/IconHelper.js";
import { isModalActive } from "../ui/ModalManager.js";
import {
  getPneumaticStationCost,
  getGeothermalStationCost,
  findNearbyStation,
  computeVeinLinkSignal,
  purchaseExpeditionGadget,
  getStationPlanet
} from "./VeinLinkSystem.js";
import {
  getRepeaterRange,
  EXPEDITION_ITEMS,
  getAvailableStationCount,
  getUsableStationKey,
  getStationDismantleRefund
} from "../config/baseConfig.js";
import type { BuildingEntry, SubsurfaceStation, WorldLabel } from "./BaseSystem.js";
import { escapeHtml, toSafeInt, toSafeNumber } from "../utils/escape.js";

const ALLOWED_STATION_NAMES = new Set(['VEIN-Link Repeater', 'ARES-Link Repeater', 'Förder-Schacht', 'Tankanlage']);
const ALLOWED_STATION_ITEMS = new Set(['vein_repeater', 'tube_s1', 'tube_s2', 'tube_s3', 'fuel_s1', 'fuel_s2', 'fuel_s3']);

function getActivePlanet(host: { currentPlanet?: 'earth' | 'mars'; scene?: { currentPlanet?: string } }): 'earth' | 'mars' {
  return (host.currentPlanet === 'mars' || host.scene?.currentPlanet === 'mars') ? 'mars' : 'earth';
}

function sanitizeStationId(value: unknown, index: number): string {
  if (typeof value === 'string') {
    const clean = value.trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 128);
    if (clean) return clean;
  }
  return `station_${index}`;
}

function resolveStationName(value: unknown, fallback: string): string {
  const clean = typeof value === 'string' ? value.trim() : '';
  return ALLOWED_STATION_NAMES.has(clean) ? clean : fallback;
}

function safeStationDepth(station: { depth?: unknown; gy?: unknown }): number {
  const rawDepth = toSafeNumber(station.depth, NaN, 0, 1000000);
  if (Number.isFinite(rawDepth) && rawDepth > 0) return Math.trunc(rawDepth);
  const gy = toSafeInt(station.gy, 0, -1000000, 1000000);
  return Math.max(0, gy);
}

function getFallbackTubePrice(_depth: number): number {
  return 650;
}

function getFallbackFuelPrice(_depth: number): number {
  return 650;
}

function resolveStationPurchasePrice(station: { usedItem?: string; costCash?: unknown }, fallbackPrice: number): number {
  const item = EXPEDITION_ITEMS.find(i => i.key === station.usedItem);
  if (item && item.price > 0) return item.price;
  const costCash = toSafeNumber(station.costCash, 0, 0, 1e12);
  return costCash > 0 ? costCash : fallbackPrice;
}

class _SubsurfaceStationMixin {
  declare scene: any;
  declare player: any;
  declare currentPlanet: 'earth' | 'mars';
  declare buildings: BuildingEntry[];
  declare purchasableBuildings: BuildingEntry[];
  declare marsBuildings: BuildingEntry[];
  declare subsurfaceStations: SubsurfaceStation[];
  declare depot: {
    ores: Record<string, number>;
    products: Record<string, number>;
    bars?: Record<string, number>;
    capacity: number;
    tier: number;
    currentTab: string;
  };
  declare getPneumaticCapacityBonus: (planet?: 'earth' | 'mars') => number;

  declare createWorldLabel: (worldX: number, worldY: number, text: string, color?: string, onClick?: (() => void) | null) => WorldLabel;
  declare showFloatingText: (worldX: number, worldY: number, message: string, color?: string) => void;
  declare openModal: (title: string, contentHtml: string, maxWidth?: number) => void;
  declare closeModal: () => void;
  declare openBuildModal: (pb: BuildingEntry) => void;
  declare updateSurfaceVisuals: () => void;
  declare getActiveDepot: () => any;
  declare getDepotCapacity: () => number;
  declare getDepotTotalCount: () => number;

  initSubsurfaceStations() {
    if (!this.subsurfaceStations) this.subsurfaceStations = [];
    const activePlanet = getActivePlanet(this);
    this.subsurfaceStations.forEach(st => {
      if (st.isBuilt && !st.sprite) {
        this.spawnStationInWorld(st);
      } else if (st.sprite || st.textLabel) {
        const visible = getStationPlanet(st) === activePlanet;
        st.sprite?.setVisible?.(visible);
        if (!visible) {
          st.sprite?.disableInteractive?.();
        } else {
          st.sprite?.setInteractive?.({ useHandCursor: true });
        }
        if (st.textLabel && typeof st.textLabel.setVisible === 'function') {
          st.textLabel.setVisible(visible);
        }
      }
    });
  }

  getPneumaticCost(depthMeters: number) {
    return getPneumaticStationCost(depthMeters);
  }

  getGeothermalCost(depthMeters: number) {
    return getGeothermalStationCost(depthMeters);
  }

  getAvailableStationCount(player: any, type: 'tube' | 'fuel', depthMeters: number) {
    return getAvailableStationCount(player || this.player, type, depthMeters);
  }

  getUsableStationKey(player: any, type: 'tube' | 'fuel', depthMeters: number) {
    return getUsableStationKey(player || this.player, type, depthMeters);
  }

  buyGadget(key: string, price: number) {
    return purchaseExpeditionGadget(this.player, this.scene, key, price);
  }

  getNearbyStation(gx: number, gy: number, maxDist = 2.4) {
    return findNearbyStation(this.subsurfaceStations, gx, gy, maxDist, getActivePlanet(this));
  }

  ensureRepeaterTexture() {
    if (!this.scene?.textures) return;

    // 1. Erd-Repeater (VEIN-Link: verzinkter Wandhalter + Richtfunk-Panel)
    if (!this.scene.textures.exists('station_vein_repeater')) {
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

    // 2. Mars-Repeater (ARES-Link: Weltraumtechnik mit gebürstetem Alu, Parabolschüssel & Gold-Thermofolie)
    if (!this.scene.textures.exists('station_ares_repeater')) {
      const marsTex = this.scene.textures.createCanvas('station_ares_repeater', 32, 32);
      const mctx = marsTex.context;
      mctx.clearRect(0, 0, 32, 32);

      // Alu-Dreibein-Stützen (Raumsonden-Landefüße)
      mctx.strokeStyle = '#64748b';
      mctx.lineWidth = 2.4;
      mctx.lineCap = 'round';
      mctx.beginPath();
      mctx.moveTo(16, 22); mctx.lineTo(8, 30);
      mctx.moveTo(16, 22); mctx.lineTo(24, 30);
      mctx.moveTo(16, 22); mctx.lineTo(16, 30);
      mctx.stroke();

      // Gebürstetes Alu-Highlight auf den Stützen
      mctx.strokeStyle = '#e2e8f0';
      mctx.lineWidth = 1.0;
      mctx.beginPath();
      mctx.moveTo(15.5, 22); mctx.lineTo(8.5, 29.5);
      mctx.moveTo(16.5, 22); mctx.lineTo(23.5, 29.5);
      mctx.stroke();

      // Alu-Fußplatten
      mctx.fillStyle = '#cbd5e1';
      mctx.fillRect(6, 29, 4, 2);
      mctx.fillRect(14, 29, 4, 2);
      mctx.fillRect(22, 29, 4, 2);

      // Zentrales Transceiver-Gehäuse (Alu-Rahmen + goldene MLI-Raumfahrt-Thermofolie)
      mctx.fillStyle = '#475569';
      mctx.fillRect(10, 16, 12, 8);
      mctx.fillStyle = '#cbd5e1';
      mctx.fillRect(10, 16, 12, 1.5);
      mctx.fillRect(10, 22.5, 12, 1.5);
      // Goldfolie-Einsatz mit Knitter-Highlights
      mctx.fillStyle = '#d97706';
      mctx.fillRect(11.5, 17.5, 9, 5);
      mctx.fillStyle = '#fbbf24';
      mctx.fillRect(12, 18, 3.5, 2);
      mctx.fillRect(16.5, 20, 3.5, 2);
      // Cyan Status-LED
      mctx.fillStyle = '#22d3ee';
      mctx.fillRect(19, 18, 1.8, 1.8);

      // Alu-Gelenkmast zur Parabolantenne
      mctx.fillStyle = '#94a3b8';
      mctx.fillRect(14.8, 10, 2.4, 6.5);
      mctx.fillStyle = '#f8fafc';
      mctx.fillRect(15.2, 10, 0.9, 6.5);

      // Parabol-Aluschüssel (leicht nach oben-rechts geneigt)
      mctx.save();
      mctx.translate(16, 9);
      mctx.rotate(-0.32);

      // Schüssel-Rückseite (dunkles Alu)
      mctx.fillStyle = '#64748b';
      mctx.beginPath();
      mctx.ellipse(0, 1.2, 9.5, 4.2, 0, 0, Math.PI * 2);
      mctx.fill();

      // Schüssel-Vorderseite (gebürstetes helles Alu)
      const dishGrad = mctx.createLinearGradient(-9, -3, 9, 3);
      dishGrad.addColorStop(0, '#cbd5e1');
      dishGrad.addColorStop(0.45, '#f8fafc');
      dishGrad.addColorStop(1, '#94a3b8');
      mctx.fillStyle = dishGrad;
      mctx.beginPath();
      mctx.ellipse(0, 0, 9.2, 3.8, 0, 0, Math.PI * 2);
      mctx.fill();

      // Schüssel-Innenring & Alu-Rand
      mctx.strokeStyle = '#e2e8f0';
      mctx.lineWidth = 0.8;
      mctx.beginPath();
      mctx.ellipse(0, 0, 9.2, 3.8, 0, 0, Math.PI * 2);
      mctx.stroke();

      mctx.strokeStyle = '#94a3b8';
      mctx.lineWidth = 0.7;
      mctx.beginPath();
      mctx.ellipse(0, 0.2, 5.2, 2.0, 0, 0, Math.PI * 2);
      mctx.stroke();

      // Feedhorn-Streben & LNB-Empfänger mittig über der Schüssel
      mctx.strokeStyle = '#475569';
      mctx.lineWidth = 0.9;
      mctx.beginPath();
      mctx.moveTo(-5, 0); mctx.lineTo(0, -5.5);
      mctx.moveTo(5, 0); mctx.lineTo(0, -5.5);
      mctx.stroke();

      mctx.fillStyle = '#e2e8f0';
      mctx.fillRect(-1.5, -6.5, 3, 2.2);
      mctx.fillStyle = '#22d3ee';
      mctx.beginPath();
      mctx.arc(0, -6.6, 1.3, 0, Math.PI * 2);
      mctx.fill();

      mctx.restore();
      marsTex.refresh();
    }
  }

  getRepeaterRange() {
    return getRepeaterRange(this.player);
  }

  /**
   * Berechnet die realistische VEIN-Link Funkverbindung zwischen Oberfläche, Repeater-Kette und Tablet.
   * Oberfläche: 65 m · Repeater: dynamisch nach Labor-Forschungsstufe (65 / 110 / 175 / 260 m).
   */
  getVeinLinkSignal() {
    const activePlanet = getActivePlanet(this);
    return computeVeinLinkSignal({
      player: this.player,
      stations: this.subsurfaceStations,
      isMars: activePlanet === 'mars',
      currentPlanet: activePlanet
    });
  }

  buildRepeaterAtPlayer() {
    if (!this.player) return;
    const activePlanet = getActivePlanet(this);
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
    const exactOccupied = (this.subsurfaceStations || []).find(
      s => getStationPlanet(s) === activePlanet && Math.round(s.gx) === targetGx && Math.round(s.gy) === targetGy
    );
    if (exactOccupied) {
      this.scene.events.emit('notify', 'Diese Position ist bereits belegt – wähle eine freie Schachtkachel.');
      soundFx.playError?.();
      return;
    }

    this.player.gadgets.vein_repeater = Math.max(0, have - 1);
    const newStation: SubsurfaceStation = {
      id: 'rep_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      type: 'repeater',
      name: 'VEIN-Link Repeater',
      depth: depthMeters,
      gx: targetGx,
      gy: targetGy,
      usedItem: 'vein_repeater',
      costCash: 220,
      isBuilt: true,
      planet: activePlanet
    };

    this.subsurfaceStations.push(newStation);
    this.spawnStationInWorld(newStation);
    soundFx.playUpgrade?.();

    const sig = this.getVeinLinkSignal();
    const repRange = this.getRepeaterRange();
    const linkName = activePlanet === 'mars' ? 'ARES-Link' : 'VEIN-Link';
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

  spawnStationInWorld(st: SubsurfaceStation) {
    let px = st.gx * TILE_SIZE + TILE_SIZE / 2;
    const py = st.gy * TILE_SIZE + TILE_SIZE / 2;
    const stationPlanet = getStationPlanet(st);
    const activePlanet = getActivePlanet(this);
    const isVisible = stationPlanet === activePlanet;

    const isTube = (st.type === 'pneumatic' || st.type === 'tube');
    const isRepeater = (st.type === 'repeater');
    // Falls am selben Feld mehrere Stationen stehen (z.B. aus Altspeicherstand), horizontal staffeln
    const overlapping = (this.subsurfaceStations || []).filter(
      s => getStationPlanet(s) === stationPlanet && Math.round(s.gx) === Math.round(st.gx) && Math.round(s.gy) === Math.round(st.gy)
    );
    if (overlapping.length > 1) {
      const idx = overlapping.indexOf(st);
      if (idx === 0) px -= 10;
      else if (idx === 1) px += 10;
    }

    if (isRepeater) {
      this.ensureRepeaterTexture();
    }
    const spriteKey = isRepeater
      ? (stationPlanet === 'mars' ? 'station_ares_repeater' : 'station_vein_repeater')
      : (isTube ? 'station_pneumatic_tube' : 'station_fuel');
    const sprite = this.scene.add.image(px, py, spriteKey)
      .setDepth(6)
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });

    sprite.setVisible?.(isVisible);
    if (!isVisible) {
      sprite.disableInteractive?.();
    }

    const linkLabel = stationPlanet === 'mars' ? 'ARES-Link' : 'VEIN-Link';
    const labelText = isRepeater ? linkLabel : (isTube ? 'Förder-Schacht' : 'Tankanlage');
    const textColor = isRepeater ? '#10b981' : (isTube ? '#FA9549' : '#fb923c');

    const onTrigger = (pointer?: Phaser.Input.Pointer) => {
      if (isModalActive()) return;
      const canvas = this.scene.game?.canvas;
      if (pointer && pointer.event) {
        const target = pointer.event.target as HTMLElement | null;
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
    if (text && typeof text.setVisible === 'function') {
      text.setVisible(isVisible);
    }
    sprite.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pointer && pointer.getDistance && pointer.getDistance() > 28) return;
      onTrigger(pointer);
    });

    st.sprite = sprite;
    st.textLabel = text;
    return st;
  }

  buildPneumaticStationAtPlayer() {
    if (!this.player) return;
    const activePlanet = getActivePlanet(this);
    const depthMeters = Math.max(0, Math.floor(this.player.gy));
    if (depthMeters < 5) {
      this.scene.events.emit('notify', '⚠️ Förderstationen können nur unter Tage errichtet werden!');
      soundFx.playError();
      return;
    }

    const targetGx = Math.round(this.player.gx);
    const targetGy = Math.round(this.player.gy);
    const exactOccupied = (this.subsurfaceStations || []).find(
      s => getStationPlanet(s) === activePlanet && Math.round(s.gx) === targetGx && Math.round(s.gy) === targetGy
    );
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

    const itemData = EXPEDITION_ITEMS.find(i => i.key === usableKey);
    const cost = itemData ? itemData.price : 350;
    const newStation: SubsurfaceStation = {
      id: 'tube_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      type: 'pneumatic',
      name: 'Förder-Schacht',
      depth: depthMeters,
      gx: targetGx,
      gy: targetGy,
      usedItem: usableKey,
      costCash: cost,
      isBuilt: true,
      planet: activePlanet
    };

    const bonusBefore = this.getPneumaticCapacityBonus(activePlanet);
    this.subsurfaceStations.push(newStation);
    this.spawnStationInWorld(newStation);
    const bonusAfter = this.getPneumaticCapacityBonus(activePlanet);
    const bonusGained = Math.max(0, bonusAfter - bonusBefore);

    soundFx.playUpgrade();
    this.showFloatingText(newStation.gx * TILE_SIZE + 16, newStation.gy * TILE_SIZE - 20, '🏗️ Förderstation zementiert!', '#FA9549');
    this.scene.events.emit(
      'notify',
      bonusGained > 0
        ? `🏗️ Förderstation errichtet! (+${bonusGained} Depot-Kapazität, max. +40 pro Planet)`
        : '🏗️ Förderstation errichtet! (Depot-Bonus bereits bei max. +40 pro Planet – Schacht dient weiter als Erzförderung)'
    );
    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();
  }

  buildFuelStationAtPlayer() {
    if (!this.player) return;
    const activePlanet = getActivePlanet(this);
    const depthMeters = Math.max(0, Math.floor(this.player.gy));
    if (depthMeters < 5) {
      this.scene.events.emit('notify', '⚠️ Tankanlagen können nur unter Tage gebaut werden!');
      soundFx.playError();
      return;
    }

    const targetGx = Math.round(this.player.gx);
    const targetGy = Math.round(this.player.gy);
    const exactOccupied = (this.subsurfaceStations || []).find(
      s => getStationPlanet(s) === activePlanet && Math.round(s.gx) === targetGx && Math.round(s.gy) === targetGy
    );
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

    const itemData = EXPEDITION_ITEMS.find(i => i.key === usableKey);
    const cost = itemData ? itemData.price : 500;
    const newStation: SubsurfaceStation = {
      id: 'fuel_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      type: 'fuel',
      name: 'Tankanlage',
      depth: depthMeters,
      gx: targetGx,
      gy: targetGy,
      usedItem: usableKey,
      costCash: cost,
      isBuilt: true,
      planet: activePlanet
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

  depositOresAtStation(station: SubsurfaceStation) {
    if (station && getStationPlanet(station) !== getActivePlanet(this)) return;
    const cargo: string[] = this.player.cargo || [];
    const ores: string[] = [];
    const kept: string[] = [];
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
    const depotName = this.currentPlanet === 'mars' ? 'Mars-Depot' : 'Depot';
    const remaining = ores.length - accepted.length;
    if (remaining > 0) {
      this.showFloatingText(stX, stY - 30, `▲ ${accepted.length}/${ores.length} Erze (Depot voll!)`, '#f59e0b');
      this.scene.events.emit(
        'notify',
        `⚠️ ${accepted.length} von ${ores.length} Erzen ins ${depotName} befördert – ${depotName} ist voll (${remaining}× im Fahrzeug verblieben)!`
      );
    } else {
      this.showFloatingText(stX, stY - 30, `▲ ${accepted.length}x Erze nach oben gesaugt!`, '#FA9549');
      this.scene.events.emit('notify', `${accepted.length}x Erze durch Förder-Schacht direkt ins ${depotName} befördert!`);
    }
    if (this.scene.hud) this.scene.hud.update();
  }

  updateSubsurfaceStations(_delta: number) {
    // Untertage-Betankung wird vollautomatisch in Player.js (checkDocking)
    // inklusive mechanischer Roboterarm-Animation, Schlauch-Physik & Audio gesteuert!
  }

  handleStationInteraction(targetStation?: SubsurfaceStation) {
    if (!this.player) return;
    const playerGx = this.player.gx;
    const playerGy = this.player.gy;

    // 1. Unter Tage: Station prüfen
    if (playerGy > 0) {
      let station = targetStation || this.getNearbyStation(playerGx, playerGy, 2.5);
      if (station && station.isBuilt !== false) {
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

  openSubsurfaceStationModal(station: SubsurfaceStation) {
    if (!station || station.isBuilt === false || !this.player) return;

    if (station.type === 'repeater') {
      const sig = this.getVeinLinkSignal();
      const isMars = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars');
      const repTitle = isMars ? 'ARES-Link Repeater' : 'VEIN-Link Repeater';
      const depth = safeStationDepth(station);
      const safeRepTitle = escapeHtml(repTitle);
      const safeDepth = escapeHtml(String(depth));
      const safeRange = escapeHtml(String(toSafeInt(this.getRepeaterRange(), 0, 0, 100000)));
      const dist = Math.hypot(this.player.gx - station.gx, this.player.gy - station.gy);
      const isNearby = dist <= 3.5;

      this.openModal(
        `<div style="display:flex;align-items:center;gap:8px;color:#22d3ee;">${icon('router', '', 18)}<span>${safeRepTitle.toUpperCase()}</span></div>`,
        `
          <div style="background:#14171B;border:1px solid rgba(34,211,238,0.28);border-radius:10px;padding:14px 16px;display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:10px;">
                <div style="width:38px;height:38px;border-radius:8px;background:rgba(34,211,238,0.12);border:1px solid rgba(34,211,238,0.3);color:#22d3ee;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                  ${icon('router', '', 20)}
                </div>
                <div>
                  <div style="font-size:14px;font-weight:800;color:#f8fafc;">${safeRepTitle}</div>
                  <div style="font-size:11.5px;color:#94a3b8;">Tiefe: ${safeDepth} m · Radius: +${safeRange} m</div>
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
    const stationPlanet = getStationPlanet(station);
    const partnerStation = (this.subsurfaceStations || []).find(s =>
      s.id !== station.id &&
      getStationPlanet(s) === stationPlanet &&
      Math.hypot(s.gx - station.gx, s.gy - station.gy) <= 1.5 &&
      ((isTube && (s.type === 'fuel' || s.type === 'geothermal')) || (isFuel && (s.type === 'pneumatic' || s.type === 'tube')))
    );

    const tubeStation = isTube ? station : (partnerStation && (partnerStation.type === 'pneumatic' || partnerStation.type === 'tube') ? partnerStation : null);
    const fuelStation = isFuel ? station : (partnerStation && (partnerStation.type === 'fuel' || partnerStation.type === 'geothermal') ? partnerStation : null);
    const isCombined = !!(tubeStation && fuelStation);

    const titleIcon = isCombined ? icon('layers', '', 18) : (isTube ? icon('conveyor-belt', '', 18) : icon('fuel', '', 18));
    const titleColor = isCombined ? '#a855f7' : (isTube ? '#FA9549' : '#fb923c');
    const stationName = isCombined ? 'Versorgungs-Knotenpunkt' : (isTube ? 'Pneumatische Erzförderung' : 'Untertage-Tankanlage');
    const safeStationName = escapeHtml(stationName);
    const safeStationGy = toSafeInt(station.gy, 0, -1000000, 1000000);

    const dist = Math.hypot(this.player.gx - station.gx, this.player.gy - station.gy);
    const isNearby = dist <= 3.5;

    // Fuel data
    const curFuel = Math.round(this.player.fuel);
    const maxFuel = Math.round(this.player.maxFuel);
    const fuelPct = Math.min(100, Math.round((curFuel / maxFuel) * 100));

    // Cargo data
    const cargo: string[] = this.player.cargo || [];
    const rawOres = cargo.filter(item => typeof item === 'string' && !item.startsWith('bar_'));
    const rawOreCount = rawOres.length;
    const maxCargo = this.player.maxCargo || 10;

    const renderFuelCard = (targetFuelSt: SubsurfaceStation) => {
      const isAlreadyFull = curFuel >= maxFuel;
      const fuelDepth = safeStationDepth(targetFuelSt);
      const fuelPurchasePrice = resolveStationPurchasePrice(targetFuelSt, getFallbackFuelPrice(fuelDepth));
      const fuelRefund = getStationDismantleRefund(fuelPurchasePrice);
      const safeFuelRefund = escapeHtml(fuelRefund.toLocaleString('de-DE'));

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
            ${icon('trash-2', '', 11)} Tankanlage abbauen (+${safeFuelRefund} € · 50 %)
          </button>
        </div>
      `;
    };

    const renderTubeCard = (targetTubeSt: SubsurfaceStation) => {
      const tubeDepth = safeStationDepth(targetTubeSt);
      const tubePurchasePrice = resolveStationPurchasePrice(targetTubeSt, getFallbackTubePrice(tubeDepth));
      const tubeRefund = getStationDismantleRefund(tubePurchasePrice);
      const safeTubeRefund = escapeHtml(tubeRefund.toLocaleString('de-DE'));
      const depotCap = this.getDepotCapacity();
      const depotUsed = this.getDepotTotalCount();
      const depotFree = Math.max(0, depotCap - depotUsed);
      const depotWarnColor = depotFree === 0 ? '#f87171' : (depotFree < rawOreCount ? '#fbbf24' : '#94a3b8');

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
          <div style="display: flex; justify-content: space-between; align-items: center; font-size: 10.5px; color: ${depotWarnColor}; font-weight: 700;">
            <span>Ziel-Depot: ${depotUsed} / ${depotCap}</span>
            <span>${depotFree > 0 ? `${depotFree} Plätze frei` : 'Depot voll!'}</span>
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
              ${icon('upload-cloud', '', 15)} ${depotFree > 0 ? `${Math.min(rawOreCount, depotFree)}x Erze nach oben befördern` : 'Depot voll – erst Platz schaffen'}
            </button>
          `}
          <button id="btn-station-dismantle-tube" class="btn-buy" style="width: 100%; height: 26px; font-size: 10.5px; font-weight: 700; background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.2); color: #fca5a5; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer; margin-top: 2px;">
            ${icon('trash-2', '', 11)} Förderschacht abbauen (+${safeTubeRefund} € · 50 %)
          </button>
        </div>
      `;
    };

    let cardsHtml = '';
    if (isCombined && fuelStation && tubeStation) {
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
            Tiefe: <strong style="color: #f8fafc;">${escapeHtml(String(Math.round(safeStationGy)))}m</strong>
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
        ${titleIcon} ${safeStationName}
      </span>
    `, contentHtml, 420);

    // Event Listeners: Refuel
    const useFuelBtn = document.getElementById('btn-station-use-fuel');
    if (useFuelBtn) {
      useFuelBtn.onclick = () => {
        this.player.fuel = this.player.maxFuel;
        const sfxAny = soundFx as { playRefuel?: () => void };
        if (sfxAny.playRefuel) sfxAny.playRefuel();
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
      const fuelDepth = safeStationDepth(fuelStation);
      const fuelPurchasePrice = resolveStationPurchasePrice(fuelStation, getFallbackFuelPrice(fuelDepth));
      const fuelRefund = getStationDismantleRefund(fuelPurchasePrice);
      const safeFuelRefund = escapeHtml(fuelRefund.toLocaleString('de-DE'));

      dismantleFuelBtn.onclick = () => {
        if (!isConfirming) {
          isConfirming = true;
          dismantleFuelBtn.style.background = 'linear-gradient(135deg, #dc2626, #b91c1c)';
          dismantleFuelBtn.style.borderColor = '#ef4444';
          dismantleFuelBtn.style.color = '#ffffff';
          dismantleFuelBtn.innerHTML = `⚠️ Wirklich für ${safeFuelRefund} € abbauen? (nur 50 % Erstattung, erneut tippen)`;
          refreshIcons(dismantleFuelBtn);
        } else {
          this.dismantleSubsurfaceStation(fuelStation, fuelPurchasePrice);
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
      const tubeDepth = safeStationDepth(tubeStation);
      const tubePurchasePrice = resolveStationPurchasePrice(tubeStation, getFallbackTubePrice(tubeDepth));
      const tubeRefund = getStationDismantleRefund(tubePurchasePrice);
      const safeTubeRefund = escapeHtml(tubeRefund.toLocaleString('de-DE'));

      dismantleTubeBtn.onclick = () => {
        if (!isConfirming) {
          isConfirming = true;
          dismantleTubeBtn.style.background = 'linear-gradient(135deg, #dc2626, #b91c1c)';
          dismantleTubeBtn.style.borderColor = '#ef4444';
          dismantleTubeBtn.style.color = '#ffffff';
          dismantleTubeBtn.innerHTML = `⚠️ Wirklich für ${safeTubeRefund} € abbauen? (nur 50 % Erstattung, erneut tippen)`;
          refreshIcons(dismantleTubeBtn);
        } else {
          this.dismantleSubsurfaceStation(tubeStation, tubePurchasePrice);
          if (fuelStation && fuelStation.id !== tubeStation.id) {
            this.openSubsurfaceStationModal(fuelStation);
          }
        }
      };
    }
  }

  pickupRepeaterStation(station: SubsurfaceStation) {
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

  dismantleSubsurfaceStation(station: SubsurfaceStation, purchasePrice: number) {
    if (!station || station.isBuilt === false) return;

    // 1. Sprite & World Label entfernen
    if (station.sprite) {
      station.sprite.destroy();
      station.sprite = null;
    }
    if (station.textLabel && typeof station.textLabel.destroy === 'function') {
      station.textLabel.destroy();
      station.textLabel = null;
    }

    // 2. Aus Liste subsurfaceStations entfernen
    this.subsurfaceStations = (this.subsurfaceStations || []).filter(s => s !== station && s.id !== station.id);

    // 3. Nur 50 % des Kaufpreises erstatten (keine volle Erstattung, kein Umsatz-Credit)
    const refundPrice = getStationDismantleRefund(purchasePrice);
    if (this.player) {
      this.player.cash = (this.player.cash || 0) + refundPrice;
    }

    // 4. Sound & Text
    soundFx.playUpgrade();
    const posX = station.gx * TILE_SIZE + 16;
    const posY = station.gy * TILE_SIZE + 16;
    this.showFloatingText(posX, posY - 20, `+${refundPrice.toLocaleString('de-DE')} € (Abgebaut, 50 %)`, '#4ade80');
    const safeStationName = resolveStationName(station.name, 'Station');
    const safeRefundPrice = toSafeNumber(refundPrice, 0, 0, 1e12);
    this.scene.events.emit('notify', `🏗️ ${safeStationName} abgebaut und für ${safeRefundPrice.toLocaleString('de-DE')} € verkauft (50 % Erstattung).`);

    // 5. Visuals & HUD
    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();

    // 6. Modal schließen
    this.closeModal();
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
      usedItem: st.usedItem,
      planet: getStationPlanet(st)
    }));
  }

  loadSubsurfaceSaveData(data: any) {
    if (!Array.isArray(data)) return;
    if (this.subsurfaceStations) {
      this.subsurfaceStations.forEach(st => {
        if (st.sprite) st.sprite.destroy();
        if (st.textLabel) st.textLabel.destroy();
      });
    }
    this.subsurfaceStations = [];
    data.forEach((saved: any, index: number) => {
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return;
      const id = sanitizeStationId(saved.id, index);
      const usedItem = typeof saved.usedItem === 'string' && ALLOWED_STATION_ITEMS.has(saved.usedItem)
        ? saved.usedItem
        : undefined;
      const isRepeater = saved.type === 'repeater'
        || usedItem === 'vein_repeater'
        || id.startsWith('rep_');
      const isFuel = !isRepeater && (
        saved.type === 'fuel'
        || saved.type === 'geothermal'
        || id.startsWith('geo')
        || id.startsWith('fuel')
      );
      const resolvedType = isRepeater ? 'repeater' : (isFuel ? 'fuel' : 'pneumatic');
      const resolvedName = isRepeater ? 'VEIN-Link Repeater' : (isFuel ? 'Tankanlage' : 'Förder-Schacht');
      const resolvedPlanet: 'earth' | 'mars' = saved.planet === 'mars' ? 'mars' : 'earth';
      const gy = toSafeInt(saved.gy, 0, -1000000, 1000000);
      const gx = toSafeInt(saved.gx, 0, -1000000, 1000000);
      const depth = toSafeInt(saved.depth, Math.max(0, gy), 0, 1000000);
      const costFallback = isRepeater ? 220 : (isFuel ? 500 : 350);
      const savedCost = toSafeNumber(saved.costCash, 0, 0, 1e12);
      const st: SubsurfaceStation = {
        id,
        type: resolvedType,
        name: resolveStationName(saved.name, resolvedName),
        depth,
        gx,
        gy,
        costCash: savedCost > 0 ? savedCost : costFallback,
        usedItem: isRepeater ? 'vein_repeater' : usedItem,
        isBuilt: saved.isBuilt === true,
        planet: resolvedPlanet
      };
      this.subsurfaceStations.push(st);
      if (st.isBuilt) {
        this.spawnStationInWorld(st);
      }
    });
    this.updateSurfaceVisuals();
  }
}

export function applySubsurfaceStationMixin(BaseSystemClass: any) {
  const { constructor: _ctor, ...descs } = Object.getOwnPropertyDescriptors(_SubsurfaceStationMixin.prototype);
  Object.defineProperties(BaseSystemClass.prototype, descs);
}
