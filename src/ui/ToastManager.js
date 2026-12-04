import { soundFx } from '../core/SoundEffects.js';

/**
 * ToastManager
 * Schlanke, rote Warnungs-Toasts oben zentriert mit Achtung-Emoji.
 */
class ToastManager {
  constructor() {
    this.container = null;
    this.toasts = new Map();
  }

  getContainer() {
    if (!this.container || !document.contains(this.container)) {
      this.container = document.getElementById('toast-container');
      if (!this.container) {
        this.container = document.createElement('div');
        this.container.id = 'toast-container';
        const gameContainer = document.getElementById('game-container') || document.body;
        gameContainer.appendChild(this.container);
      }
    }
    return this.container;
  }

  /**
   * Zeigt einen kompakten Toast oben mittig an.
   * @param {Object} options
   * @param {string} [options.id] - Eindeutige ID
   * @param {string} [options.text] - Angezeigter Begriff
   * @param {string} [options.type='danger'] - 'danger' | 'warning' | 'info' | 'success'
   * @param {number} [options.duration=4000] - Anzeigedauer in ms
   * @param {boolean} [options.sound=true] - Ob ein Warnton ertönen soll
   * @param {string} [options.emoji] - Optionales Emoji
   */
  show(options = {}) {
    const {
      id = 'toast_' + Date.now(),
      text = options.text || options.title || 'Warnung',
      type = 'danger',
      duration = 4000,
      sound = true,
      emoji = null
    } = options;

    const container = this.getContainer();
    if (!container) return;

    if (this.toasts.has(id)) {
      this.dismiss(id, false);
    }

    const toastEl = document.createElement('div');
    toastEl.className = `game-toast toast-${type}`;
    toastEl.id = `toast-item-${id}`;

    // System-Emojis aus dem Text entfernen (reines Vektor-Icon HUD)
    const cleanText = String(text)
      .replace(/^[\s\uFE0F\u200D]*(?:[\u2600-\u27BF]|[\uD83C-\uDBFF][\uDC00-\uDFFF])+[\s\uFE0F\u200D]*/u, '')
      .trim();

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
      <span class="toast-label">${cleanText || text}</span>
    `;

    container.appendChild(toastEl);

    // Audio-Feedback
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

    let timeoutId = null;
    if (duration > 0) {
      timeoutId = setTimeout(() => {
        this.dismiss(id);
      }, duration);
    }

    this.toasts.set(id, { element: toastEl, timeoutId });

    if (this.toasts.size > 2) {
      const oldestKey = this.toasts.keys().next().value;
      this.dismiss(oldestKey);
    }
  }

  dismiss(id, animate = true) {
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

  /**
   * Universeller Kurzaufruf für Toasts
   * @param {string} text
   * @param {'info'|'success'|'warning'|'danger'} [type='info']
   * @param {number} [duration=3500]
   */
  showToast(text, type = 'info', duration = 3500) {
    const sound = (type === 'danger' || type === 'warning');
    this.show({ text, type, duration, sound });
  }

  clearAll() {
    for (const id of Array.from(this.toasts.keys())) {
      this.dismiss(id, false);
    }
  }
}

export const toastManager = new ToastManager();
if (typeof window !== 'undefined') {
  window.toastManager = toastManager;
}
