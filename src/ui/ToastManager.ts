import { soundFx } from '../core/SoundEffects.js';
import { escapeHtml } from '../utils/escape.js';

export type ToastType = 'danger' | 'warning' | 'info' | 'success';

export interface ToastOptions {
  id?: string;
  text?: string;
  title?: string;
  type?: ToastType;
  duration?: number;
  sound?: boolean | 'cockpit' | 'collision';
  emoji?: string;
}

interface ToastEntry {
  element: HTMLElement;
  timeoutId: ReturnType<typeof setTimeout> | null;
  cleanText: string;
}

/**
 * Entfernt System-Emojis und normalisiert Whitespace für einheitliche VEIN-Toasts.
 */
export function sanitizeToastText(text: string): string {
  return String(text)
    .replace(/[\p{Extended_Pictographic}\u2600-\u27BF\uFE0F\u200D]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim() || String(text);
}

/**
 * Leitet den passenden Toast-Typ aus einem reinen String-Hinweis ab.
 */
export function inferToastType(text: string): ToastType {
  const low = text.toLowerCase();
  if (low.includes('fehler') || low.includes('ungültig') || low.includes('beschädigt') || low.includes('kein ')) {
    return 'warning';
  }
  if (
    low.includes('erfolgreich') ||
    low.includes('gespeichert') ||
    low.includes('kopiert') ||
    low.includes('geladen') ||
    low.includes('freigeschaltet')
  ) {
    return 'success';
  }
  return 'info';
}

/**
 * ToastManager
 * Schlanke Warnungs- & Info-Toasts oben zentriert.
 */
export class ToastManager {
  container: HTMLElement | null;
  toasts: Map<string, ToastEntry>;

  constructor() {
    this.container = null;
    this.toasts = new Map();
  }

  private ensureLiveRegion(container: HTMLElement): void {
    if (!container || typeof container.setAttribute !== 'function') return;
    try {
      if (!container.getAttribute || !container.getAttribute('role')) {
        container.setAttribute('role', 'status');
      }
      if (!container.getAttribute || !container.getAttribute('aria-live')) {
        container.setAttribute('aria-live', 'polite');
      }
      if (!container.getAttribute || !container.getAttribute('aria-atomic')) {
        container.setAttribute('aria-atomic', 'false');
      }
    } catch (_) {}
  }

  getContainer(): HTMLElement | null {
    if (typeof document === 'undefined') return null;
    if (!this.container || !document.contains(this.container)) {
      this.container = document.getElementById('toast-container');
      if (!this.container) {
        this.container = document.createElement('div');
        this.container.id = 'toast-container';
        const gameContainer = document.getElementById('game-container') || document.body;
        gameContainer.appendChild(this.container);
      }
    }
    this.ensureLiveRegion(this.container);
    return this.container;
  }

  show(options: ToastOptions | string = {}): void {
    let opts: ToastOptions;
    if (typeof options === 'string') {
      opts = { text: options, type: inferToastType(options), sound: false };
    } else {
      opts = options;
    }

    const {
      id = 'toast_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      text = opts.text || opts.title || 'Hinweis',
      type = 'info',
      duration = 3500,
      sound = false
    } = opts;

    const container = this.getContainer();
    if (!container) return;

    const cleanText = sanitizeToastText(text);

    const layerBanner = document.getElementById('vein-layer-banner');
    if (layerBanner && layerBanner.parentNode) {
      layerBanner.parentNode.removeChild(layerBanner);
    }

    // Deduplizierung: Identische Meldung nicht doppelt stapeln, sondern Timer frisch starten
    for (const [existingId, entry] of this.toasts.entries()) {
      if (entry.cleanText === cleanText && existingId !== id) {
        if (entry.timeoutId) clearTimeout(entry.timeoutId);
        if (duration > 0) {
          entry.timeoutId = setTimeout(() => this.dismiss(existingId), duration);
        }
        return;
      }
    }

    if (this.toasts.has(id)) {
      this.dismiss(id, false);
    }

    const toastEl = document.createElement('div');
    toastEl.className = `game-toast toast-${type}`;
    toastEl.id = `toast-item-${id}`;

    let svgIcon = '';
    if (type === 'success') {
      svgIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter"><polyline points="20 6 9 17 4 12"/></svg>';
    } else if (type === 'info') {
      svgIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter"><rect x="3" y="3" width="18" height="18"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    } else {
      svgIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="square" stroke-linejoin="miter"><path d="M12 3L2 20h20L12 3z"/><line x1="12" y1="9" x2="12" y2="14"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
    }

    toastEl.innerHTML = `
      <span class="toast-emoji">${svgIcon}</span>
      <span class="toast-label">${escapeHtml(cleanText)}</span>
    `;

    container.appendChild(toastEl);

    if (sound && soundFx) {
      if (sound === 'cockpit' || sound === 'collision') {
        soundFx.playCockpitAlarm();
      } else {
        soundFx.playError();
      }
    }

    requestAnimationFrame(() => {
      toastEl.classList.add('show');
    });

    toastEl.onclick = (e) => {
      e.stopPropagation();
      this.dismiss(id);
    };

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    if (duration > 0) {
      timeoutId = setTimeout(() => {
        this.dismiss(id);
      }, duration);
    }

    this.toasts.set(id, { element: toastEl, timeoutId, cleanText });

    if (this.toasts.size > 2) {
      const oldestKey = this.toasts.keys().next().value;
      if (oldestKey !== undefined) {
        this.dismiss(oldestKey);
      }
    }
  }

  dismiss(id: string, animate = true): void {
    const entry = this.toasts.get(id);
    if (!entry) return;

    this.toasts.delete(id);
    if (entry.timeoutId) clearTimeout(entry.timeoutId);

    const el = entry.element;
    if (!el || !el.parentNode) return;

    if (animate) {
      el.classList.remove('show');
      el.classList.add('hide');
      setTimeout(() => {
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
      }, 250);
    } else {
      el.parentNode.removeChild(el);
    }
  }

  showToast(text: string, type: ToastType = 'info', duration = 3500): void {
    const sound = type === 'danger' || type === 'warning';
    this.show({ text, type, duration, sound });
  }

  clearAll(): void {
    for (const id of Array.from(this.toasts.keys())) {
      this.dismiss(id, false);
    }
  }
}

export const toastManager = new ToastManager();
if (typeof window !== 'undefined') {
  (window as any).toastManager = toastManager;
}
