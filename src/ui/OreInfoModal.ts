import { ORE_DATA } from '../core/GridSystem.js';
import { soundFx } from '../core/SoundEffects.js';
import { icon, refreshIcons, oreIcon, itemDisplayIcon, getRefinedOreName } from './IconHelper.js';
import { ORE_DESCRIPTIONS, GEOLOGICAL_LAYERS, MARS_GEOLOGICAL_LAYERS, BOOK_PRODUCTS } from './MinerBookModal.js';
import { notifyModalClosed, FACTORY_PRODUCTS, COMPONENT_DATA, EXPEDITION_ITEMS, getRefinedOreNetValue, MARS_REFINED_ORES, MARS_FACTORY_PRODUCTS } from '../core/BaseSystem.js';
import { launchConfetti } from './HUD.js';
import { escapeHtml } from '../utils/escape.js';
import { hasOpenModalOverlay } from './ModalManager.js';

export interface SpecialTileStat {
  label: string;
  val: string;
  color: string;
}

export interface SpecialTileInfo {
  id: string;
  name: string;
  badge: string;
  badgeColor: string;
  depth?: string;
  icon: string;
  sprite: string;
  stats: SpecialTileStat[];
  desc: string;
  hint: string;
}

export const ORE_USAGE_INFO: Record<string, string> = {
  coal: 'Brennstoff im Schmelzofen, Herstellung von Kohle-Briketts & Graphit-Dichtungen.',
  copper: 'Schmelzofen (Kupfer-Barren), Grundstoff für Bronze-Legierungen & Kupferkabel.',
  iron: 'Schmelzofen (Eisen-Barren), Stahlrohre, Träger und Strukturbauteile.',
  tin: 'Schmelzofen (Zinn-Barren), essenzielle Zutat zur Schmelze robuster Bronze.',
  silver: 'Schmelzofen (Silber-Barren), Präzisions-Sensoren & hochleitende Kontakte.',
  gold: 'Schmelzofen (Gold-Barren), High-Tech Leiterplatinen & Spitzenpreise an der Börse.',
  emerald: 'Kristallbörse, hoher Sammlerwert & optische Sensorkerne.',
  sapphire: 'Schleiferei & Hitzeschilde für extreme Tiefenbohrungen.',
  ruby: 'Laser-Fokuslinsen, verstärkte Schneidköpfe & Edelsteinhandel.',
  diamond: 'Diamant-Bohrspitzen & unzerbrechliche Fräsköpfe für härtestes Tiefengestein.',
  titanium: 'Schmelzofen (Titan-Barren), Titan-Panzerung & Schachtverstärkung.',
  platinum: 'Schmelzofen (Platin-Barren), Katalysatoren & Fusionskammern.',
  uranium: 'Reaktorbrennstoff & Nuklearantriebe für tiefste Expeditionen.',
  obsidian_gem: 'Druckfeste Schutzschilde für den extremen Tiefenkern.',
  dark_matter: 'Exotische Energiequelle höchster Stufe & absolut höchste Erlöse an der Börse.',
  basalt: 'Vulkanisches Gestein der oberen Marskruste. Grundstoff für Hüllenpanzerungen und Mars-Lager.',
  andesit: 'Kieselsäurereiches Tiefengestein. Essentiell für aufgerüstete Mars-Triebwerke und Fräsen.',
  olivin: 'Extrem hartes, magnesiumreiches Nesosilikat. Hochwertiges Rohmaterial für Laser- und Radar-Sensoren.',
  karbonat: 'Sedimentäre Evaporitschichten aus prähistorischen Seen. Erzielt Spitzenpreise an der Erzbörse und im Mars-Depot.',
  komet: 'Extraterrestrische Eis- und Kohlenstoffverbindungen aus dem Marskrustengestein.',
  nebula: 'Seltenes interplanetares Silikat-Gasgemisch mit hoher Leuchtkraft.',
  pulsar: 'Hochdichtes magnetisches Mineral aus den Mars-Tiefenschichten.',
  supernova: 'Energetisches Spaltmaterial aus der tiefen Olivin-Zone.',
  quasar: 'Kosmischer Kristallisationskern mit extrem starker Gravitationsresonanz.',
  kosmos: 'Urmaterie aus den sedimentären Evaporitbecken des urzeitlichen Mars.',
  antimaterie: 'Instabile exotische Partikel aus tiefsten prähistorischen Kraterseen.'
};

export const SPECIAL_TILE_DATA: Record<string, SpecialTileInfo> = {
  tile_boulder: {
    id: 'tile_boulder',
    name: 'Felsbrocken & Geröll',
    badge: 'GEFAHR & BEUTE',
    badgeColor: '#f59e0b',
    depth: 'Ab 12m Tiefe',
    icon: 'mountain',
    sprite: 'tile_boulder',
    stats: [
      { label: 'Eigenschaft', val: 'Instabil (stürzt)', color: '#ef4444' },
      { label: 'Gesteinshärte', val: '110 HP', color: '#FA9549' },
      { label: 'Ertrag', val: '+€25 & +8 XP', color: '#10b981' }
    ],
    desc: 'Ein massiver, schwerer Felsbrocken im Schacht. Wenn du den Boden direkt unter ihm wegbohrst, stürzt er ungebremst herab und zerschmettert alles darunter! Kann mit starkem Bohrkopf abgebaut oder mit Dynamit gesprengt werden.',
    hint: '💡 Tipp: Stehe niemals unter einem untergrabenen Felsbrocken! Nutze Dynamit, um Schächte schnell freizusprengen.'
  },
  tile_cache: {
    id: 'tile_cache',
    name: 'Ammonit-Fossil',
    badge: 'GEOLOGISCHER FUND',
    badgeColor: '#10b981',
    icon: 'shell',
    sprite: 'tile_cache',
    stats: [
      { label: 'Ertrag', val: 'Forschungsprämie (€) oder XP', color: '#10b981' },
      { label: 'Gestein', val: '45 HP', color: '#FA9549' },
      { label: 'Herkunft', val: 'Sediment- & Tiefenschichten', color: '#a855f7' }
    ],
    desc: 'Ein hervorragend erhaltenes, versteinertes Ammonit-Fossil im Gestein. Beim Freilegen erfassen deine Scanner den Fund automatisch und sichern entweder eine sofortige Forschungsprämie in Euro oder wertvolle Erfahrungs-XP.',
    hint: 'Tipp: Halte beim Bohren und beim seismischen Sonar nach versteinerten Spiralen im Fels Ausschau!'
  },
  tile_lava: {
    id: 'tile_lava',
    name: 'Glühende Lava-Ader',
    badge: 'EXTREME HITZE',
    badgeColor: '#ef4444',
    icon: 'flame',
    sprite: 'tile_lava',
    stats: [
      { label: 'Gefahr', val: 'Hitzeschaden (-16 HP)', color: '#ef4444' },
      { label: 'Zone', val: 'Tiefengestein (> 160m)', color: '#fbbf24' },
      { label: 'Schutz', val: 'Panzerungs-Upgrades', color: '#FA9549' }
    ],
    desc: 'Unterirdische Adern aus flüssigem Magma unter gewaltigem Druck. Das Anbohren von Lava führt zu plötzlichen Hitzewallungen und beschädigt die Panzerung deines Bohrers!',
    hint: '💡 Tipp: Umgehe Lava-Adern großräumig oder rüste hitzeresistente Panzerungs-Upgrades aus.'
  },
  tile_mars_water_sample: {
    id: 'tile_mars_water_sample',
    name: 'Extraterrestrische Wasserprobe',
    badge: 'UR-WASSERFUND',
    badgeColor: '#06b6d4',
    depth: 'Ab 40m Tiefe (Mars)',
    icon: 'droplets',
    sprite: 'tile_mars_water_sample',
    stats: [
      { label: 'Wert', val: '€85.000 (Forschung)', color: '#06b6d4' },
      { label: 'Härte', val: '650 HP', color: '#38bdf8' },
      { label: 'Abgabe', val: 'Forscher-Mail (Erde)', color: '#10b981' }
    ],
    desc: 'Eine hermetisch versiegelte kryogene Probe von urzeitlichem Marswasser. Bringt im Schacht kein Sofortgeld, sondern wird im Probenbehälter gesichert und kann nach dem Marsflug per Mail im Postfach für €85.000 pro Probe an den Forscher übergeben werden.',
    hint: '💡 Tipp: Bringe die Wasserproben mit der Rakete zur Erde zurück und übergib sie im Postfach per Mail an Prof. Dr. A. Tomkern!'
  },
  tile_mars_probe: {
    id: 'tile_mars_probe',
    name: 'Verschüttete Mars-Sonde',
    badge: 'DATENKERN-FUND',
    badgeColor: '#f59e0b',
    depth: 'Ab 60m Tiefe (Mars)',
    icon: 'cpu',
    sprite: 'tile_mars_probe',
    stats: [
      { label: 'Prämie', val: '€18.000 – €65.000', color: '#fbbf24' },
      { label: 'Bonus', val: '+120 XP & Bauteile', color: '#c084fc' },
      { label: 'Härte', val: '750 HP', color: '#38bdf8' }
    ],
    desc: 'Überreste einer verschollenen Mars-Aufklärungssonde aus einer früheren Mission. Der intakte Datenkern bringt sofortige Bergungsprämie, Erfahrungspunkte und mit etwas Glück ein hochwertiges Spezialteil.',
    hint: '💡 Tipp: Halte tief im Mars-Gestein nach der goldenen Thermalfolie und dem blauen Solarflügel Ausschau!'
  },
  tile_mars_alien_blueprint: {
    id: 'tile_mars_alien_blueprint',
    name: 'Seltsamer Monolith',
    badge: 'ANOMALIE',
    badgeColor: '#10b981',
    depth: 'Ab 680m Tiefe (Mars · weit rechts)',
    icon: 'sparkles',
    sprite: 'tile_mars_alien_blueprint',
    stats: [
      { label: 'Signatur', val: 'Unbekannt', color: '#34d399' },
      { label: 'Auswertung', val: 'Mars-Labor', color: '#c084fc' },
      { label: 'Härte', val: '950 HP', color: '#38bdf8' }
    ],
    desc: 'Ein verdächtig präzise geschliffener Obsidian-Monolith mit leuchtenden, unleserlichen Symbolen. Was genau sich darin verbirgt, lässt sich erst nach dem Abbau im Mars-Labor herausfinden.',
    hint: '💡 Tipp: Abbauen und anschließend im Mars-Labor (Spezialforschung) untersuchen!'
  }
};

/**
 * Ermittelt die primäre geologische Fundschicht anhand der Mindest-Tiefe des Erzes.
 */
export function getLayerForOre(_oreKey: string, oreData: { minDepth?: number; isMars?: boolean } | null | undefined): any {
  const depth = oreData?.minDepth != null ? oreData.minDepth : 0;
  const isMars = Boolean(oreData?.isMars);
  const layers = isMars ? MARS_GEOLOGICAL_LAYERS : GEOLOGICAL_LAYERS;
  let matched = layers[0];
  for (const layer of layers) {
    if (depth >= layer.minDepth) {
      matched = layer;
    }
  }
  return matched;
}

let activeKeydownListener: ((e: KeyboardEvent) => void) | null = null;

/**
 * Nur unpausieren, wenn wirklich kein anderes Modal/Overlay mehr offen ist.
 * Verhindert, dass ein verspäteter Ore-Info-Close die Simulation hinter einem
 * weiterhin geöffneten Menü wieder startet.
 */
function releasePauseIfNoOverlay(scene: any, wasAlreadyPaused: boolean): void {
  if (!scene || wasAlreadyPaused) return;
  let overlayOpen = false;
  try {
    overlayOpen = typeof hasOpenModalOverlay === 'function' ? hasOpenModalOverlay() : false;
  } catch (_) {
    overlayOpen = false;
  }
  if (overlayOpen) return;
  scene.isPaused = false;
}

/**
 * Registriert den Escape-Listener für das Ore-Info-Overlay. Der Listener wird
 * beim Schließen sauber entfernt und ignoriert/detached sich selbst, falls das
 * Backdrop extern (z. B. durch ModalManager-Fallback) bereits versteckt wurde.
 */
function attachEscapeCloser(backdropEl: HTMLElement, closeModal: () => void): () => void {
  if (activeKeydownListener) {
    window.removeEventListener('keydown', activeKeydownListener);
    activeKeydownListener = null;
  }
  const detach = () => {
    window.removeEventListener('keydown', listener);
    if (activeKeydownListener === listener) activeKeydownListener = null;
  };
  const listener = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    if (!backdropEl || backdropEl.style.display === 'none') {
      detach();
      return;
    }
    e.preventDefault?.();
    e.stopPropagation?.();
    e.stopImmediatePropagation?.();
    closeModal();
  };
  activeKeydownListener = listener;
  window.addEventListener('keydown', listener);
  return detach;
}


// Verhindert Klick-Durchgriff auf den Phaser-Canvas
function shieldBackdrop(el: (HTMLElement & { __shielded?: boolean }) | null): void {
  if (!el || el.__shielded) return;
  el.__shielded = true;
  const events = ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend'];
  events.forEach((eventType) => {
    el.addEventListener(eventType, (e) => {
      // Wenn das Event auf dem Schließen-Button oder innerhalb des Dialogs liegt, normales Verhalten erlauben
      e.stopPropagation();
    }, { passive: false });
  });
}

/**
 * Zeigt das detailreiche Erz-Informations-Popup an (unter Tage, im Depot oder im Bohrermenü).
 */
export function showOreInfoModal(oreKey: string, scene: any): void {
  if (!oreKey || !scene) return;
  const oreData = (ORE_DATA as Record<string, any>)[oreKey];
  if (!oreData) {
    // Falls es kein Roherz ist, als Ware / Produkt / Bauteil anzeigen
    return showGoodsInfoModal(oreKey, scene);
  }

  const desc = (ORE_DESCRIPTIONS as Record<string, string>)[oreKey] || 'Ein seltenes Mineral aus den Tiefen des Schachts.';
  const layer = getLayerForOre(oreKey, oreData);

  // Sound abspielen
  soundFx.playClick();
  soundFx.stopAllLoops?.();

  // Spiel pausieren, falls es lief (unter Tage)
  const wasAlreadyPaused = Boolean(scene.isPaused);
  if (!wasAlreadyPaused) {
    scene.isPaused = true;
  }

  // Aktuellen Besitz ermitteln
  const player = scene.player;
  const cargoCount = player?.cargo ? player.cargo.filter((k: string) => k === oreKey).length : 0;
  const depotCount = scene.baseSystem?.depot?.ores?.[oreKey] || 0;

  // Prüfen, ob das Depot-Modal gerade geöffnet ist
  const buildingModal = document.getElementById('building-modal');
  const modalTitle = document.getElementById('modal-title');
  const isDepotOpen = buildingModal && buildingModal.style.display !== 'none' && modalTitle && modalTitle.innerText.includes('DEPOT');

  try {
    // DOM Container erstellen oder wiederverwenden
    let backdropEl = document.getElementById('ore-info-backdrop');
    if (!backdropEl) {
      backdropEl = document.createElement('div');
      backdropEl.id = 'ore-info-backdrop';
      backdropEl.style.cssText = `
        display: none;
        position: fixed;
        inset: 0;
        justify-content: center;
        align-items: center;
        padding: 16px;
        background: rgba(3, 7, 18, 0.78);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        z-index: 10050;
        box-sizing: border-box;
      `;
      document.body.appendChild(backdropEl);
    }
    shieldBackdrop(backdropEl);

    let closed = false;
    let detachKeydown: () => void = () => {};
    const closeModal = () => {
      if (closed) return;
      closed = true;
      backdropEl.style.display = 'none';
      detachKeydown();
      releasePauseIfNoOverlay(scene, wasAlreadyPaused);
      notifyModalClosed();
    };

    backdropEl.innerHTML = `
    <div class="ore-info-window" style="
      width: 95%;
      max-width: 520px;
      background: rgba(18, 20, 23, 0.96);
      backdrop-filter: blur(24px) saturate(180%);
      -webkit-backdrop-filter: blur(24px) saturate(180%);
      border-radius: 18px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.85), 0 0 30px ${layer.color}20;
      padding: 18px 22px;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 14px;
      position: relative;
      animation: oreInfoPopIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    ">
      <!-- Schließen X-Button oben rechts -->
      <button id="btn-ore-info-x" style="
        position: absolute;
        top: 12px;
        right: 12px;
        background: rgba(255, 255, 255, 0.08);
        border: none;
        border-radius: 99px;
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #94a3b8;
        cursor: pointer;
        touch-action: manipulation;
        transition: all 0.15s;
        z-index: 5;
      ">
        ${icon('x', '', 16)}
      </button>

      <!-- Obere Zeile: Icon + Name + Schicht-Badge + Badges horizontal -->
      <div style="display: flex; align-items: center; gap: 16px;">
        <div style="width: 56px; height: 56px; border-radius: 14px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 4px 14px rgba(0,0,0,0.4);">
          ${oreIcon(oreKey, 38)}
        </div>

        <div style="display: flex; flex-direction: column; gap: 5px; flex: 1; min-width: 0;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <h2 style="margin: 0; font-size: 20px; font-weight: 800; color: #f8fafc; letter-spacing: 0.5px;">
              ${escapeHtml(oreData.name).toUpperCase()}
            </h2>
            <span style="font-size: 10px; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; color: ${layer.color}; background: ${layer.color}18; padding: 2px 9px; border-radius: 9999px; border: 1px solid ${layer.color}35; display: inline-flex; align-items: center; gap: 4px;">
              ${icon('layers', '', 11)} ${escapeHtml(layer.name)} (${escapeHtml(layer.depthRange)})
            </span>
          </div>

          <!-- Wichtige Kennzahlen Badges horizontal -->
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            <span style="background: rgba(251, 191, 36, 0.14); border: 1px solid rgba(251, 191, 36, 0.3); color: #fbbf24; font-weight: 800; font-size: 11.5px; padding: 2px 9px; border-radius: 6px; font-variant-numeric: tabular-nums;">
              €${oreData.value}
            </span>
            <span style="background: rgba(250, 149, 73, 0.12); border: 1px solid rgba(250, 149, 73, 0.25); color: #FA9549; font-weight: 700; font-size: 11.5px; padding: 2px 9px; border-radius: 6px;">
              ab ${oreData.minDepth}m
            </span>
            <span style="background: rgba(148, 163, 184, 0.12); border: 1px solid rgba(148, 163, 184, 0.25); color: #cbd5e1; font-weight: 700; font-size: 11.5px; padding: 2px 9px; border-radius: 6px;">
              Härte ${oreData.hardness}x
            </span>
          </div>
        </div>
      </div>

      <!-- Mittlerer Bereich: Minimalistische Beschreibung & Bestand -->
      <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.07); border-radius: 10px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; gap: 14px;">
        <div style="font-size: 12px; line-height: 1.45; color: #94a3b8; flex: 1;">
          ${escapeHtml(desc)}
        </div>
        <div style="display: flex; flex-direction: column; gap: 3px; align-items: flex-end; flex-shrink: 0; border-left: 1px solid rgba(255,255,255,0.08); padding-left: 14px; font-size: 11.5px;">
          <span style="color: #cbd5e1;">Laderaum: <strong style="color: #FA9549;">${cargoCount}x</strong></span>
          <span style="color: #cbd5e1;">Depot: <strong style="color: #a855f7;">${depotCount}x</strong></span>
        </div>
      </div>

      <!-- Fußleiste / Aktionen -->
      <div style="display: flex; gap: 8px; justify-content: flex-end; align-items: center;">
        ${isDepotOpen && cargoCount > 0 ? `
          <button id="btn-ore-info-deposit" class="btn-buy" style="height: 34px; padding: 0 14px; font-size: 12px; font-weight: 800; border-radius: 8px; background: #FA9549;">
            ${icon('arrow-down-to-line', '', 13)} 1x Einlagern
          </button>
        ` : ''}
        <button id="btn-ore-info-ok" class="btn-buy" style="height: 34px; padding: 0 20px; font-size: 12px; font-weight: 800; border-radius: 8px;">
          OK
        </button>
      </div>
    </div>
  `;

  backdropEl.style.display = 'flex';
  refreshIcons(backdropEl);

  // Klick auf Backdrop schließt Modal
  backdropEl.onclick = (e) => {
    e.stopPropagation();
    if (e.target === backdropEl) {
      closeModal();
    }
  };

  const btnOk = document.getElementById('btn-ore-info-ok');
  if (btnOk) {
    btnOk.onclick = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      soundFx.playClick();
      closeModal();
    };
  }

  const btnX = document.getElementById('btn-ore-info-x');
  if (btnX) {
    btnX.onclick = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      soundFx.playClick();
      closeModal();
    };
  }

  const btnDeposit = document.getElementById('btn-ore-info-deposit');
  if (btnDeposit) {
    btnDeposit.onclick = (e) => {
      e.stopPropagation();
      if (scene.baseSystem && typeof scene.baseSystem.depositOre === 'function') {
        scene.baseSystem.depositOre(oreKey, 1);
        // Nach Einlagern Info aktualisieren
        showOreInfoModal(oreKey, scene);
      }
    };
  }

    // Escape-Taste schließt das Modal (nur oberste Ebene, kein Doppel-Handling)
    detachKeydown = attachEscapeCloser(backdropEl, closeModal);
  } catch (err) {
    console.error('Error in showOreInfoModal:', err);
    const backdropEl = document.getElementById('ore-info-backdrop');
    if (backdropEl) backdropEl.style.display = 'none';
    releasePauseIfNoOverlay(scene, wasAlreadyPaused);
  }
}

/**
 * Zeigt das minimalistische Informations-Popup für Waren, Fabrikprodukte, Barren und Bauteile an.
 */
export function showGoodsInfoModal(itemKey: string, scene: any): void {
  if (!itemKey || !scene) return;

  // Sonderkacheln (z. B. UR-Wasserprobe) und Roherze direkt an ihr spezialisiertes Info-Modal delegieren
  if (Object.prototype.hasOwnProperty.call(SPECIAL_TILE_DATA, itemKey)) {
    showSpecialTileInfoModal(itemKey, scene, false);
    return;
  }
  if (Object.prototype.hasOwnProperty.call(ORE_DATA, itemKey)) {
    showOreInfoModal(itemKey, scene);
    return;
  }

  const bookItem = (BOOK_PRODUCTS as any[])?.find((p: any) => p.id === itemKey);
  const factoryItem = (FACTORY_PRODUCTS as Record<string, any>)?.[itemKey];
  const marsRefinedItem = (MARS_REFINED_ORES as Record<string, any>)?.[itemKey];
  const marsFactoryItem = (MARS_FACTORY_PRODUCTS as Record<string, any>)?.[itemKey];
  const compItem = (COMPONENT_DATA as Record<string, any>)?.[itemKey];
  const expItem = (EXPEDITION_ITEMS as any[])?.find((i: any) => i.key === itemKey);
  const isBar = typeof itemKey === 'string' && itemKey.startsWith('bar_') && !marsRefinedItem;
  const rawKey = isBar ? itemKey.replace('bar_', '') : null;

  // Name
  const isKnownBar = !!(isBar && rawKey && Object.prototype.hasOwnProperty.call(ORE_DATA, rawKey));
  // Unbekannte Fracht-/Produktschlüssel nie ungeprüft als Anzeigenamen durchreichen.
  const name = bookItem?.name || factoryItem?.name || marsRefinedItem?.name || marsFactoryItem?.name || compItem?.name || expItem?.name || (isKnownBar ? getRefinedOreName(itemKey) : 'Unbekanntes Produkt');

  // Kategorie
  let categoryColor = '#FA9549';

  if (isBar || marsRefinedItem) {
    categoryColor = '#f59e0b';
  } else if (bookItem?.category === 'goods' || (factoryItem && !factoryItem.isComponent) || (marsFactoryItem && !marsFactoryItem.isComponent)) {
    categoryColor = '#10b981';
  } else if (bookItem?.category === 'component' || factoryItem?.isComponent || marsFactoryItem?.isComponent || compItem) {
    categoryColor = bookItem?.category === 'research' ? '#60a5fa' : '#a855f7';
  } else if (expItem) {
    categoryColor = '#ef4444';
  }

  // Wert
  let value = 0;
  if (typeof bookItem?.value === 'number') value = bookItem.value;
  else if (typeof factoryItem?.value === 'number') value = factoryItem.value;
  else if (typeof marsRefinedItem?.value === 'number') value = marsRefinedItem.value;
  else if (typeof marsFactoryItem?.value === 'number') value = marsFactoryItem.value;
  else if (typeof expItem?.price === 'number') value = expItem.price;
  else if (isBar && rawKey && (ORE_DATA as Record<string, any>)[rawKey]) value = getRefinedOreNetValue(rawKey);

  // Rezeptur & Herkunft (spoilerfrei: unentdeckte Erze werden als "??? (ab X m)" maskiert)
  const playerRef = scene.player;
  const isOreKnown = (oreKey: string): boolean => {
    if (!playerRef || typeof playerRef.isOreDiscovered !== 'function') return true;
    return playerRef.isOreDiscovered(oreKey);
  };

  let recipeText = '';
  let hasUndiscoveredIngredient = false;
  if (factoryItem?.recipe) {
    const parts = Object.entries(factoryItem.recipe).map(([k, count]) => {
      const isB = k.startsWith('bar_');
      const rKey = isB ? k.replace('bar_', '') : k;
      if (!isOreKnown(rKey)) {
        hasUndiscoveredIngredient = true;
        const minDepth = (ORE_DATA as Record<string, any>)[rKey]?.minDepth || 0;
        return `${count}× ???${minDepth > 0 ? ` (ab ${minDepth} m)` : ''}`;
      }
      const oreN = isB ? (Object.prototype.hasOwnProperty.call(ORE_DATA, rKey) ? getRefinedOreName(rKey) : 'Barren') : ((ORE_DATA as Record<string, any>)[rKey]?.name || 'Erz');
      return `${count}× ${oreN}`;
    });
    const reqTier = factoryItem.minTier || 1;
    recipeText = `${parts.join(' + ')} · Fabrik (Fertigung Stufe ${reqTier})`;
  } else if (marsRefinedItem?.rawKey) {
    const rawOreName = (ORE_DATA as Record<string, any>)[marsRefinedItem.rawKey]?.name || marsRefinedItem.rawKey;
    recipeText = `${marsRefinedItem.rawAmount || 2}× ${rawOreName} · Mars-Verarbeitungswerk`;
  } else if (marsFactoryItem?.recipe) {
    const parts = Object.entries(marsFactoryItem.recipe).map(([k, count]) => {
      const matName = (MARS_REFINED_ORES as Record<string, any>)[k]?.name
        || (MARS_FACTORY_PRODUCTS as Record<string, any>)[k]?.name
        || (ORE_DATA as Record<string, any>)[k]?.name
        || (COMPONENT_DATA as Record<string, any>)[k]?.name
        || k;
      return `${count}× ${matName}`;
    });
    const reqTier = marsFactoryItem.minTier || 1;
    recipeText = `${parts.join(' + ')} · Mars-Verarbeitungswerk (Stufe ${reqTier})`;
  } else if (bookItem?.req) {
    recipeText = bookItem.req;
  } else if (isBar && rawKey) {
    const rawN = isOreKnown(rawKey) ? ((ORE_DATA as Record<string, any>)[rawKey]?.name || 'Erz') : '???';
    recipeText = `1× ${rawN} (im Hochofen)`;
  } else if (expItem) {
    recipeText = 'Im Depot / Hangar (Ausrüstung) erhältlich';
  } else if (compItem) {
    recipeText = 'Belohnung über Geologen-Anfragen im Postfach (Prof. Dr. A. Tomkern)';
  }

  // Zweck / Verwendung
  let usageText = bookItem?.usage || '';
  if (!usageText) {
    if (isBar) usageText = 'Börsen-Verkauf (+50% Erlös) & Legierungen';
    else if (marsRefinedItem) usageText = 'Mars-Börse & Hochtechnologie im Mars-Verarbeitungswerk';
    else if (marsFactoryItem) usageText = 'Mars-Börse, Exo-Hangar & Mars-Labor-Forschung';
    else if (factoryItem && !factoryItem.isComponent) usageText = 'Börsen-Verkauf (Spitzenpreis)';
    else if (compItem || factoryItem?.isComponent) usageText = 'Werkstatt, Labor & Gebäude-Upgrades';
    else if (expItem) usageText = 'Expeditionen & Schacht-Einsatz';
    else usageText = 'Weiterverarbeitung & Handel';
  }

  // Beschreibung (spoilerfrei halten, wenn noch ein Zutatenerz unentdeckt ist)
  const desc = hasUndiscoveredIngredient
    ? 'Industrielles Bauteil aus der Basis-Fabrik. Für die Herstellung wird noch mindestens ein unentdecktes Erz aus tieferen Schichten benötigt.'
    : (bookItem?.desc || factoryItem?.desc || marsFactoryItem?.desc || (marsRefinedItem ? 'Veredeltes Mars-Mineral aus dem Mars-Verarbeitungswerk.' : '') || expItem?.desc || 'Ein wertvolles Bauteil für Upgrades und Ausbauten deiner Basis.');
  const safeGoodsName = escapeHtml(name);

  // Sound abspielen
  soundFx.playClick();
  soundFx.stopAllLoops?.();

  // Spiel pausieren falls nötig
  const wasAlreadyPaused = Boolean(scene.isPaused);
  if (!wasAlreadyPaused) {
    scene.isPaused = true;
  }

  // Bestände ermitteln
  const player = scene.player;
  const cargoCount = player?.cargo ? player.cargo.filter((k: string) => k === itemKey).length : 0;
  const depotCount = (scene.baseSystem?.depot?.products?.[itemKey] || 0) + (isBar && scene.baseSystem?.depot?.ores?.[itemKey] ? scene.baseSystem.depot.ores[itemKey] : 0);
  const inventoryCount = (player?.components?.[itemKey] || 0) + (player?.gadgets?.[itemKey] || 0);

  // Prüfen, ob das Depot-Modal gerade geöffnet ist
  const buildingModal = document.getElementById('building-modal');
  const modalTitle = document.getElementById('modal-title');
  const isDepotOpen = buildingModal && buildingModal.style.display !== 'none' && modalTitle && modalTitle.innerText.includes('DEPOT');

  try {
    let backdropEl = document.getElementById('ore-info-backdrop');
    if (!backdropEl) {
      backdropEl = document.createElement('div');
      backdropEl.id = 'ore-info-backdrop';
      backdropEl.style.cssText = `
        display: none;
        position: fixed;
        inset: 0;
        justify-content: center;
        align-items: center;
        padding: 16px;
        background: rgba(3, 7, 18, 0.78);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        z-index: 10050;
        box-sizing: border-box;
      `;
      document.body.appendChild(backdropEl);
    }
    shieldBackdrop(backdropEl);

    let closed = false;
    let detachKeydown: () => void = () => {};
    const closeModal = () => {
      if (closed) return;
      closed = true;
      backdropEl.style.display = 'none';
      detachKeydown();
      releasePauseIfNoOverlay(scene, wasAlreadyPaused);
      notifyModalClosed();
    };

    backdropEl.innerHTML = `
    <div class="ore-info-window" style="
      width: 95%;
      max-width: 520px;
      background: rgba(18, 20, 23, 0.96);
      backdrop-filter: blur(24px) saturate(180%);
      -webkit-backdrop-filter: blur(24px) saturate(180%);
      border-radius: 18px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.85), 0 0 30px ${categoryColor}20;
      padding: 18px 22px;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 14px;
      position: relative;
      animation: oreInfoPopIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    ">
      <!-- Schließen X-Button oben rechts -->
      <button id="btn-goods-info-x" style="
        position: absolute;
        top: 12px;
        right: 12px;
        background: rgba(255, 255, 255, 0.08);
        border: none;
        border-radius: 99px;
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #94a3b8;
        cursor: pointer;
        touch-action: manipulation;
        transition: all 0.15s;
        z-index: 5;
      ">
        ${icon('x', '', 16)}
      </button>

      <!-- Obere Zeile: Icon + Name + Kategorie-Badge + Badges horizontal -->
      <div style="display: flex; align-items: center; gap: 16px;">
        <div style="width: 56px; height: 56px; border-radius: 14px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 4px 14px rgba(0,0,0,0.4); color: ${categoryColor};">
          ${itemDisplayIcon(itemKey, 38)}
        </div>

        <div style="display: flex; flex-direction: column; gap: 5px; flex: 1; min-width: 0;">
          <h2 style="margin: 0; font-size: 20px; font-weight: 800; color: #f8fafc; letter-spacing: 0.5px;">
            ${safeGoodsName.toUpperCase()}
          </h2>

          <!-- Nur Verkaufspreis Badge oben -->
          ${value > 0 ? `
            <div>
              <span style="background: rgba(251, 191, 36, 0.14); border: 1px solid rgba(251, 191, 36, 0.3); color: #fbbf24; font-weight: 800; font-size: 11.5px; padding: 2px 9px; border-radius: 6px; font-variant-numeric: tabular-nums; display: inline-block;">
                €${value.toLocaleString('de-DE')}
              </span>
            </div>
          ` : ''}
        </div>
      </div>

      <!-- Mittlerer Bereich: Herkunft / Rezept, Beschreibung & Bestand -->
      ${recipeText ? `
        <div style="background: rgba(56, 189, 248, 0.08); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 10px; padding: 9px 14px; display: flex; flex-direction: column; gap: 3px;">
          <span style="font-size: 10px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: #38bdf8;">Herkunft &amp; Rezept</span>
          <strong style="font-size: 12.5px; color: #f8fafc; line-height: 1.35;">${escapeHtml(recipeText)}</strong>
        </div>
      ` : ''}

      <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.07); border-radius: 10px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; gap: 14px;">
        <div style="font-size: 12px; line-height: 1.45; color: #94a3b8; flex: 1;">
          ${escapeHtml(desc)}
        </div>
        <div style="display: flex; flex-direction: column; gap: 3px; align-items: flex-end; flex-shrink: 0; border-left: 1px solid rgba(255,255,255,0.08); padding-left: 14px; font-size: 11.5px;">
          <span style="color: #cbd5e1;">Laderaum: <strong style="color: #FA9549;">${cargoCount}x</strong></span>
          <span style="color: #cbd5e1;">Depot: <strong style="color: #a855f7;">${depotCount}x</strong></span>
          ${inventoryCount > 0 ? `<span style="color: #cbd5e1;">Inventar: <strong style="color: #34d399;">${inventoryCount}x</strong></span>` : ''}
        </div>
      </div>

      <!-- Fußleiste / Aktionen -->
      <div style="display: flex; gap: 8px; justify-content: flex-end; align-items: center;">
        ${isDepotOpen && cargoCount > 0 ? `
          <button id="btn-goods-info-deposit" class="btn-buy" style="height: 34px; padding: 0 14px; font-size: 12px; font-weight: 800; border-radius: 8px; background: #FA9549; display: inline-flex; align-items: center; gap: 5px;">
            ${icon('arrow-down-to-line', '', 13)} 1x Einlagern
          </button>
        ` : ''}
        <button id="btn-goods-info-ok" class="btn-buy" style="height: 34px; padding: 0 20px; font-size: 12px; font-weight: 800; border-radius: 8px;">
          OK
        </button>
      </div>
    </div>
    `;

    backdropEl.style.display = 'flex';
    refreshIcons(backdropEl);

    backdropEl.onclick = (e) => {
      e.stopPropagation();
      if (e.target === backdropEl) {
        closeModal();
      }
    };

    const btnOk = document.getElementById('btn-goods-info-ok');
    if (btnOk) {
      btnOk.onclick = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        soundFx.playClick();
        closeModal();
      };
    }

    const btnX = document.getElementById('btn-goods-info-x');
    if (btnX) {
      btnX.onclick = (e) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        soundFx.playClick();
        closeModal();
      };
    }

    const btnDeposit = document.getElementById('btn-goods-info-deposit');
    if (btnDeposit) {
      btnDeposit.onclick = (e) => {
        e.stopPropagation();
        if (scene.baseSystem) {
          if (isBar && typeof scene.baseSystem.depositOre === 'function') {
            scene.baseSystem.depositOre(itemKey, 1);
          } else {
            const idx = player.cargo.indexOf(itemKey);
            if (idx >= 0) {
              player.cargo.splice(idx, 1);
              scene.baseSystem.depot.products = scene.baseSystem.depot.products || {};
              scene.baseSystem.depot.products[itemKey] = (scene.baseSystem.depot.products[itemKey] || 0) + 1;
              scene.events?.emit('player_updated');
              soundFx.playPurchase();
            }
          }
          if (scene.baseSystem.renderDepotModal) {
            scene.baseSystem.renderDepotModal();
          }
          showGoodsInfoModal(itemKey, scene);
        }
      };
    }


    // Escape-Taste schließt das Modal (nur oberste Ebene, kein Doppel-Handling)
    detachKeydown = attachEscapeCloser(backdropEl, closeModal);
  } catch (err) {
    console.error('Error in showGoodsInfoModal:', err);
    const backdropEl = document.getElementById('ore-info-backdrop');
    if (backdropEl) backdropEl.style.display = 'none';
    releasePauseIfNoOverlay(scene, wasAlreadyPaused);
  }
}

/**
 * Zeigt das Informations-Popup für Spezialfelder (Felsbrocken, Kapseln, Lava).
 */
export function showSpecialTileInfoModal(tileType: string, scene: any, isDiscovery: boolean = false): void {
  if (!tileType || !scene) return;
  const tileInfo = SPECIAL_TILE_DATA[tileType];
  if (!tileInfo) return;

  if (isDiscovery) {
    soundFx.playPurchase();
    try {
      launchConfetti();
    } catch (e) {}
  } else {
    soundFx.playClick();
  }

  soundFx.stopAllLoops?.();

  // Spiel pausieren, falls es lief (unter Tage)
  const wasAlreadyPaused = Boolean(scene.isPaused);
  if (!wasAlreadyPaused) {
    scene.isPaused = true;
  }

  try {
    // DOM Container erstellen oder wiederverwenden
    let backdropEl = document.getElementById('ore-info-backdrop');
    if (!backdropEl) {
      backdropEl = document.createElement('div');
      backdropEl.id = 'ore-info-backdrop';
      backdropEl.style.cssText = `
        display: none;
        position: fixed;
        inset: 0;
        justify-content: center;
        align-items: center;
        padding: 16px;
        background: rgba(3, 7, 18, 0.78);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        z-index: 10050;
        box-sizing: border-box;
      `;
      document.body.appendChild(backdropEl);
    }
    shieldBackdrop(backdropEl);

    let closed = false;
    let detachKeydown: () => void = () => {};
    const closeModal = () => {
      if (closed) return;
      closed = true;
      backdropEl.style.display = 'none';
      detachKeydown();
      releasePauseIfNoOverlay(scene, wasAlreadyPaused);
      notifyModalClosed();
    };

  // Textur-DataURL für kristallklares Pixelart im Popup
  let textureImgHtml = '';
  try {
    if (scene.textures && scene.textures.exists(tileInfo.sprite)) {
      const tex = scene.textures.get(tileInfo.sprite);
      const frame = tex ? tex.get() : null;
      const srcCanvas = tex ? tex.getSourceImage() : null;
      if (srcCanvas && srcCanvas.toDataURL) {
        const dataUrl = srcCanvas.toDataURL();
        textureImgHtml = `<img src="${dataUrl}" style="width: 44px; height: 44px; image-rendering: pixelated; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,0.6);" alt="${escapeHtml(tileInfo.name)}" />`;
      } else if (srcCanvas && frame) {
        const offCanvas = document.createElement('canvas');
        offCanvas.width = frame.cutWidth || 32;
        offCanvas.height = frame.cutHeight || 32;
        const offCtx = offCanvas.getContext('2d');
        if (offCtx) {
          offCtx.imageSmoothingEnabled = false;
          offCtx.drawImage(srcCanvas, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, 0, 0, offCanvas.width, offCanvas.height);
          const dataUrl = offCanvas.toDataURL();
          textureImgHtml = `<img src="${dataUrl}" style="width: 44px; height: 44px; image-rendering: pixelated; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,0.6);" alt="${escapeHtml(tileInfo.name)}" />`;
        }
      }
    }
  } catch (e) {}

  if (!textureImgHtml) {
    textureImgHtml = `<div style="color: ${tileInfo.badgeColor};">${icon(tileInfo.icon, '', 36)}</div>`;
  }

  const statsPills = tileInfo.stats.map(s => `
    <span style="background: ${s.color}15; border: 1px solid ${s.color}35; color: ${s.color}; font-weight: 700; padding: 4px 10px; border-radius: 8px; font-size: 11.5px;">
      <strong>${escapeHtml(s.label)}:</strong> ${escapeHtml(s.val)}
    </span>
  `).join('');

  backdropEl.innerHTML = `
    <div class="ore-info-window" style="
      width: 95%;
      max-width: 520px;
      background: rgba(18, 20, 23, 0.96);
      backdrop-filter: blur(24px) saturate(180%);
      -webkit-backdrop-filter: blur(24px) saturate(180%);
      border-radius: 18px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.85), 0 0 30px ${tileInfo.badgeColor}20;
      padding: 18px 22px;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 14px;
      position: relative;
      animation: oreInfoPopIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    ">
      <!-- Schließen X-Button oben rechts -->
      <button id="btn-ore-info-x" style="
        position: absolute;
        top: 12px;
        right: 12px;
        background: rgba(255, 255, 255, 0.08);
        border: none;
        border-radius: 99px;
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #94a3b8;
        cursor: pointer;
        touch-action: manipulation;
        transition: all 0.15s;
        z-index: 5;
      ">
        ${icon('x', '', 16)}
      </button>

      <!-- Obere Zeile: Icon + Name + Badges -->
      <div style="display: flex; align-items: center; gap: 16px;">
        <div style="width: 56px; height: 56px; border-radius: 14px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.1); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 4px 14px rgba(0,0,0,0.4);">
          ${textureImgHtml}
        </div>

        <div style="display: flex; flex-direction: column; gap: 5px; flex: 1; min-width: 0;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <h2 style="margin: 0; font-size: 19px; font-weight: 800; color: #f8fafc; letter-spacing: 0.5px;">
              ${escapeHtml(tileInfo.name).toUpperCase()}
            </h2>
            <span style="font-size: 10px; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; color: ${tileInfo.badgeColor}; background: ${tileInfo.badgeColor}18; padding: 2px 9px; border-radius: 9999px; border: 1px solid ${tileInfo.badgeColor}35; display: inline-flex; align-items: center; gap: 4px;">
              ${icon(isDiscovery ? 'sparkles' : tileInfo.icon, '', 11)} ${isDiscovery ? 'Neu · ' : ''}${escapeHtml(tileInfo.badge)}
            </span>
          </div>

          <!-- Stat Pills -->
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            ${statsPills}
          </div>
        </div>
      </div>

      <!-- Beschreibung -->
      <div style="background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.07); border-radius: 10px; padding: 10px 14px; font-size: 12px; line-height: 1.45; color: #94a3b8;">
        ${escapeHtml(tileInfo.desc)}
      </div>

      <!-- Fußleiste -->
      <div style="display: flex; justify-content: flex-end;">
        <button id="btn-ore-info-ok" class="btn-buy" style="height: 34px; padding: 0 20px; font-size: 12px; font-weight: 800; border-radius: 8px;">
          OK
        </button>
      </div>
    </div>
  `;

  backdropEl.style.display = 'flex';
  refreshIcons(backdropEl);

  backdropEl.onclick = (e) => {
    e.stopPropagation();
    if (e.target === backdropEl) {
      closeModal();
    }
  };

  const btnOk = document.getElementById('btn-ore-info-ok');
  if (btnOk) {
    btnOk.onclick = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      soundFx.playClick();
      closeModal();
    };
  }

  const btnX = document.getElementById('btn-ore-info-x');
  if (btnX) {
    btnX.onclick = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      soundFx.playClick();
      closeModal();
    };
  }

    // Escape-Taste schließt das Modal (nur oberste Ebene, kein Doppel-Handling)
    detachKeydown = attachEscapeCloser(backdropEl, closeModal);
  } catch (err) {
    console.error('Error in showSpecialTileInfoModal:', err);
    const backdropEl = document.getElementById('ore-info-backdrop');
    if (backdropEl) backdropEl.style.display = 'none';
    releasePauseIfNoOverlay(scene, wasAlreadyPaused);
  }
}
