import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn() }
}));
vi.mock('./IconHelper.js', () => ({
  icon: (name: string) => `<i data-icon="${name}"></i>`,
  refreshIcons: vi.fn(),
  drillerVehicleIcon: () => '<svg></svg>'
}));

import { isPlayerOnSurface, getGeothermalTemperature, renderTabletSignalBars, showInGameConfirm } from './MenuShell.js';

describe('MenuShell – Oberfläche, Geothermie & Signal-Balken', () => {
  it('erkennt Oberflächenposition korrekt', () => {
    expect(isPlayerOnSurface({ player: { gy: 0 } })).toBe(true);
    expect(isPlayerOnSurface({ player: { gy: -1 } })).toBe(true);
    expect(isPlayerOnSurface({ player: { gy: 12 } })).toBe(false);
    expect(isPlayerOnSurface(null)).toBe(true);
  });

  it('berechnet geothermische Temperaturen für Erde & Mars inkl. Tag/Nacht & Farbstufen', () => {
    const earthDay = getGeothermalTemperature({ currentPlanet: 'earth', surfaceTheme: 'day', player: { gy: 0 } });
    const earthNight = getGeothermalTemperature({ currentPlanet: 'earth', surfaceTheme: 'night', player: { gy: 0 } });
    const earthDeep = getGeothermalTemperature({ currentPlanet: 'earth', surfaceTheme: 'day', player: { gy: 1200 } });
    const marsSurface = getGeothermalTemperature({ currentPlanet: 'mars', surfaceTheme: 'night', player: { gy: 0 } });

    expect(earthDay.tempC).toBe(16);
    expect(earthNight.tempC).toBe(9);
    expect(earthDeep.tempC).toBeGreaterThan(220);
    expect(earthDeep.color).toBe('#f87171');
    expect(marsSurface.tempC).toBe(-88);
    expect(marsSurface.color).toBe('#38bdf8');
  });

  it('rendert Signalbalken mit korrekter Qualitätsklasse', () => {
    expect(renderTabletSignalBars(4)).toContain('active-good');
    expect(renderTabletSignalBars(2)).toContain('active-warn');
    expect(renderTabletSignalBars(1)).toContain('active-crit');
  });
});


class FakeClassList {
  private set: Set<string>;
  constructor(initial: string[] = []) { this.set = new Set(initial); }
  add(...names: string[]) { names.forEach(n => this.set.add(n)); }
  remove(...names: string[]) { names.forEach(n => this.set.delete(n)); }
  contains(name: string) { return this.set.has(name); }
}

class FakeElement {
  tagName: string;
  id: string;
  style: Record<string, string> = {};
  classList = new FakeClassList();
  parentNode: FakeElement | null = null;
  hidden = false;
  disabled = false;
  children: FakeElement[] = [];
  private listeners = new Map<string, Array<(e: any) => void>>();
  private _innerHTML = '';

  constructor(tagName: string, id = '') {
    this.tagName = tagName.toUpperCase();
    this.id = id;
  }

  get innerHTML(): string { return this._innerHTML; }
  set innerHTML(html: string) {
    this._innerHTML = html;
    this.children = [];
    const buttonRe = /<button\b([^>]*)>/g;
    let match: RegExpExecArray | null;
    while ((match = buttonRe.exec(html)) !== null) {
      const attrs = match[1];
      const idMatch = /id="([^"]+)"/.exec(attrs);
      const child = new FakeElement('button', idMatch ? idMatch[1] : '');
      child.disabled = /\bdisabled\b/.test(attrs);
      child.parentNode = this;
      this.children.push(child);
    }
  }

  appendChild(child: FakeElement): FakeElement {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child: FakeElement): FakeElement {
    const idx = this.children.indexOf(child);
    if (idx >= 0) this.children.splice(idx, 1);
    child.parentNode = null;
    return child;
  }

  addEventListener(type: string, fn: (e: any) => void): void {
    const list = this.listeners.get(type) || [];
    list.push(fn);
    this.listeners.set(type, list);
  }

  removeEventListener(type: string, fn: (e: any) => void): void {
    const list = this.listeners.get(type) || [];
    this.listeners.set(type, list.filter(f => f !== fn));
  }

  dispatch(type: string, event: any): void {
    for (const fn of [...(this.listeners.get(type) || [])]) fn(event);
  }

  click(): void {
    this.dispatch('click', { target: this, preventDefault: vi.fn(), stopPropagation: vi.fn() });
  }

  focus(): void {
    const doc = (globalThis as any).document;
    if (doc) doc.activeElement = this;
  }

  querySelector(selector: string): FakeElement | null {
    if (selector.startsWith('#')) {
      const id = selector.slice(1);
      return this.children.find(c => c.id === id) || null;
    }
    return null;
  }

  querySelectorAll(_selector: string): FakeElement[] {
    return this.children.filter(c => c.tagName === 'BUTTON' && !c.disabled);
  }
}

function installConfirmDocument() {
  const elements = new Map<string, FakeElement>();
  const docListeners = new Map<string, Array<(e: any) => void>>();
  const trigger = new FakeElement('button', 'trigger');
  const body = new FakeElement('body');

  const doc: any = {
    body,
    activeElement: trigger,
    createElement: (tag: string) => new FakeElement(tag),
    getElementById: (id: string) => elements.get(id) || null,
    addEventListener: (type: string, fn: (e: any) => void) => {
      const list = docListeners.get(type) || [];
      list.push(fn);
      docListeners.set(type, list);
    },
    removeEventListener: (type: string, fn: (e: any) => void) => {
      const list = docListeners.get(type) || [];
      docListeners.set(type, list.filter(f => f !== fn));
    },
    contains: (el: any) => Boolean(el),
    dispatchKeyDown: (key: string, opts: { shiftKey?: boolean } = {}) => {
      const event = {
        key,
        shiftKey: Boolean(opts.shiftKey),
        preventDefault: vi.fn(),
        stopPropagation: vi.fn()
      };
      for (const fn of [...(docListeners.get('keydown') || [])]) fn(event);
      return event;
    }
  };

  const origAppend = body.appendChild.bind(body);
  body.appendChild = (child: FakeElement) => {
    origAppend(child);
    if (child.id) elements.set(child.id, child);
    return child;
  };
  const origRemove = body.removeChild.bind(body);
  body.removeChild = (child: FakeElement) => {
    if (child.id) elements.delete(child.id);
    return origRemove(child);
  };

  (globalThis as any).document = doc;
  return { doc, trigger, elements };
}

describe('MenuShell – showInGameConfirm', () => {
  const origDocument = (globalThis as any).document;

  afterEach(() => {
    if (origDocument === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = origDocument;
  });

  it('fokussiert standardmäßig Abbrechen und stellt den Fokus nach dem Schließen wieder her', async () => {
    const { doc, trigger, elements } = installConfirmDocument();
    let resolved: boolean | undefined;
    const promise = showInGameConfirm({ title: 'Löschen?', message: 'Slot löschen' });
    promise.then(v => { resolved = v; });

    const overlay = elements.get('vein-confirm-modal')!;
    const cancel = overlay.querySelector('#btn-vein-confirm-cancel')!;
    const ok = overlay.querySelector('#btn-vein-confirm-ok')!;

    expect(doc.activeElement).toBe(cancel);

    cancel.click();
    await promise;
    expect(resolved).toBe(false);
    expect(elements.has('vein-confirm-modal')).toBe(false);
    expect(doc.activeElement).toBe(trigger);
    expect(ok).toBeTruthy();
  });

  it('Enter löst nicht pauschal „Bestätigen“ aus (Abbrechen + Enter bleibt Abbruch)', async () => {
    const { doc, elements } = installConfirmDocument();
    let resolved: boolean | undefined;
    const promise = showInGameConfirm({ title: 'Überschreiben?', confirmLabel: 'Ja' });
    promise.then(v => { resolved = v; });

    const overlay = elements.get('vein-confirm-modal')!;
    const cancel = overlay.querySelector('#btn-vein-confirm-cancel')!;

    expect(doc.activeElement).toBe(cancel);
    doc.dispatchKeyDown('Enter');
    await Promise.resolve();
    expect(resolved).toBeUndefined();

    cancel.click();
    await promise;
    expect(resolved).toBe(false);
  });

  it('bestätigt per Klick auf den Bestätigen-Button und bricht per Escape ab', async () => {
    const { doc, elements } = installConfirmDocument();
    const p1 = showInGameConfirm({ title: 'A' });
    let overlay = elements.get('vein-confirm-modal')!;
    overlay.querySelector('#btn-vein-confirm-ok')!.click();
    await expect(p1).resolves.toBe(true);

    const p2 = showInGameConfirm({ title: 'B' });
    overlay = elements.get('vein-confirm-modal')!;
    doc.dispatchKeyDown('Escape');
    await expect(p2).resolves.toBe(false);
    expect(elements.has('vein-confirm-modal')).toBe(false);
  });

  it('hält Tab-Fokus innerhalb des Dialogs gefangen', async () => {
    const { doc, elements } = installConfirmDocument();
    const promise = showInGameConfirm({ title: 'Fokusfalle' });
    const overlay = elements.get('vein-confirm-modal')!;
    const close = overlay.querySelector('#btn-vein-confirm-close')!;
    const cancel = overlay.querySelector('#btn-vein-confirm-cancel')!;
    const ok = overlay.querySelector('#btn-vein-confirm-ok')!;

    expect(doc.activeElement).toBe(cancel);

    ok.focus();
    const tabEvent = doc.dispatchKeyDown('Tab');
    expect(tabEvent.preventDefault).toHaveBeenCalled();
    expect(doc.activeElement).toBe(close);

    const shiftTabEvent = doc.dispatchKeyDown('Tab', { shiftKey: true });
    expect(shiftTabEvent.preventDefault).toHaveBeenCalled();
    expect(doc.activeElement).toBe(ok);

    cancel.click();
    await expect(promise).resolves.toBe(false);
  });
});
