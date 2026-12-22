import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), stopAllLoops: vi.fn(), stopOverclockCharge: vi.fn() }
}));

import {
  closeActiveModal,
  isModalActive,
  notifyModalClosed,
  hasOpenModalOverlay,
  wasModalJustClosed
} from './ModalManager.js';

class FakeClassList {
  private set: Set<string>;
  constructor(initial: string[] = []) {
    this.set = new Set(initial);
  }
  add(...names: string[]) { names.forEach(n => this.set.add(n)); }
  remove(...names: string[]) { names.forEach(n => this.set.delete(n)); }
  contains(name: string) { return this.set.has(name); }
  toggle(name: string, force?: boolean) {
    const want = force ?? !this.set.has(name);
    if (want) this.set.add(name); else this.set.delete(name);
    return want;
  }
}

function makeEl(id: string, opts: { display?: string; classes?: string[] } = {}) {
  const el: any = {
    id,
    style: { display: opts.display ?? '' },
    classList: new FakeClassList(opts.classes),
    parentNode: null,
    hidden: false,
    innerHTML: '',
    clicked: 0,
    click() { this.clicked += 1; this.onclick?.(); },
    onclick: null as null | (() => void),
    removeChild(child: any) { child.parentNode = null; }
  };
  return el;
}

function installFakeDocument(elements: Record<string, any>, bodyClasses: string[] = []) {
  const map = new Map<string, any>(Object.entries(elements));
  const body = makeEl('body', { classes: bodyClasses });
  body.parentNode = null;
  body.removeChild = (child: any) => {
    if (child?.id) map.delete(child.id);
    child.parentNode = null;
    return child;
  };
  for (const el of map.values()) el.parentNode = body;
  const doc: any = {
    body,
    getElementById: (id: string) => map.get(id) || null,
    querySelector: (sel: string) => (sel.startsWith('#') ? map.get(sel.slice(1)) || null : null),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    createElement: (tag: string) => makeEl(tag),
    contains: () => true
  };
  (globalThis as any).document = doc;
  return { map, body, doc };
}

let fakeNow = Date.UTC(2030, 0, 1);

describe('ModalManager', () => {
  const origDocument = (globalThis as any).document;

  beforeEach(() => {
    vi.useFakeTimers();
    fakeNow += 60_000;
    vi.setSystemTime(fakeNow);
  });

  afterEach(() => {
    vi.useRealTimers();
    if (origDocument === undefined) {
      delete (globalThis as any).document;
    } else {
      (globalThis as any).document = origDocument;
    }
  });

  it('resettet Scene-Flags & Timer beim Schließen sauber', () => {
    const stopLoop = vi.fn();
    const autoSaveNow = vi.fn();
    const timer = setInterval(() => {}, 10000);
    const scene = {
      isPaused: true,
      hud: {
        isPauseMenuOpen: true,
        mapModal: { isOpen: true, stopLoop }
      },
      baseSystem: {
        isRefineryModalOpen: true,
        isDepotModalOpen: true,
        isMarsFactoryModalOpen: true,
        refineryUiInterval: timer,
        marsFactoryUiInterval: null
      },
      autoSaveNow
    };

    closeActiveModal(scene);

    expect(scene.isPaused).toBe(false);
    expect(scene.hud.isPauseMenuOpen).toBe(false);
    expect(scene.hud.mapModal.isOpen).toBe(false);
    expect(stopLoop).toHaveBeenCalledOnce();
    expect(scene.baseSystem.isRefineryModalOpen).toBe(false);
    expect(scene.baseSystem.refineryUiInterval).toBeNull();
    expect(autoSaveNow).toHaveBeenCalledOnce();
  });

  it('hält nach notifyModalClosed eine kurze 100ms-Schutzfrist in isModalActive', () => {
    notifyModalClosed();
    expect(isModalActive()).toBe(true);
    expect(wasModalJustClosed()).toBe(true);
    vi.advanceTimersByTime(101);
    expect(isModalActive()).toBe(false);
    expect(wasModalJustClosed()).toBe(true);
    vi.advanceTimersByTime(60);
    expect(wasModalJustClosed()).toBe(false);
  });

  it('erkennt an document.body angehängte Overlays in isModalActive und hasOpenModalOverlay', () => {
    const ids = [
      'vein-confirm-modal',
      'vein-victory-certificate-modal',
      'vein-machine-upgrade-modal',
      'vein-save-code-modal',
      'action-fab-intro-modal',
      'interactive-tutorial-choice'
    ];
    for (const id of ids) {
      const { map } = installFakeDocument({ [id]: makeEl(id) });
      expect(hasOpenModalOverlay()).toBe(true);
      expect(isModalActive()).toBe(true);
      map.clear();
      expect(hasOpenModalOverlay()).toBe(false);
      expect(isModalActive()).toBe(false);
    }
  });

  it('schließt bei gestapelten Modals nur die oberste Ebene (Ore-Info über Depot)', () => {
    const building = makeEl('building-modal', { display: 'flex' });
    const oreBackdrop = makeEl('ore-info-backdrop', { display: 'flex' });
    const okBtn = makeEl('btn-ore-info-ok');
    const autoSaveNow = vi.fn();
    const scene = {
      isPaused: true,
      baseSystem: { isRefineryModalOpen: true, isDepotModalOpen: true },
      autoSaveNow
    };

    installFakeDocument(
      { 'building-modal': building, 'ore-info-backdrop': oreBackdrop, 'btn-ore-info-ok': okBtn },
      ['modal-open']
    );
    okBtn.onclick = () => { oreBackdrop.style.display = 'none'; notifyModalClosed(); };

    // Erster Back/ESC: nur Ore-Info schließen, Depot bleibt offen & pausiert.
    closeActiveModal(scene);
    expect(okBtn.clicked).toBe(1);
    expect(oreBackdrop.style.display).toBe('none');
    expect(building.style.display).toBe('flex');
    expect(scene.isPaused).toBe(true);
    expect(scene.baseSystem.isDepotModalOpen).toBe(true);
    expect(autoSaveNow).not.toHaveBeenCalled();

    // Zweiter Back/ESC: jetzt erst das Basis-Modal inkl. Aufräumen schließen.
    closeActiveModal(scene);
    expect(building.style.display).toBe('none');
    expect(scene.isPaused).toBe(false);
    expect(scene.baseSystem.isDepotModalOpen).toBe(false);
    expect(autoSaveNow).toHaveBeenCalledOnce();
  });

  it('legt Confirm-Dialog nicht über das darunterliegende Modal und bricht mit Cancel ab', () => {
    const building = makeEl('building-modal', { display: 'flex' });
    const confirm = makeEl('vein-confirm-modal', { display: 'flex' });
    const cancelBtn = makeEl('btn-vein-confirm-cancel');
    const scene = { isPaused: true, autoSaveNow: vi.fn() };

    const { map } = installFakeDocument(
      { 'building-modal': building, 'vein-confirm-modal': confirm, 'btn-vein-confirm-cancel': cancelBtn },
      ['modal-open']
    );
    cancelBtn.onclick = () => { map.delete('vein-confirm-modal'); confirm.parentNode = null; };

    closeActiveModal(scene);
    expect(cancelBtn.clicked).toBe(1);
    expect(map.has('vein-confirm-modal')).toBe(false);
    expect(building.style.display).toBe('flex');
    expect(scene.isPaused).toBe(true);
    expect(scene.autoSaveNow).not.toHaveBeenCalled();
  });

  it('schließt Tutorial-Auswahl ohne Orphan-Overlay und hebt die Pause auf', () => {
    const choice = makeEl('interactive-tutorial-choice');
    const scene = { isPaused: true, autoSaveNow: vi.fn() };
    const { map, body } = installFakeDocument({ 'interactive-tutorial-choice': choice }, ['tutorial-open']);

    closeActiveModal(scene);
    expect(map.has('interactive-tutorial-choice')).toBe(false);
    expect(body.classList.contains('tutorial-open')).toBe(false);
    expect(scene.isPaused).toBe(false);
  });

  it('lässt ein Rescue-Modal bei Game Over offen und pausiert dahinter nichts weg', () => {
    const rescue = makeEl('emergency-rescue-modal', { display: 'flex' });
    const close = vi.fn();
    const scene = { isPaused: true, player: { isGameOver: true }, rescueModal: { isOpen: true, close } };
    installFakeDocument({ 'emergency-rescue-modal': rescue }, ['modal-open']);

    closeActiveModal(scene);
    expect(close).not.toHaveBeenCalled();
    expect(rescue.style.display).toBe('flex');
    expect(scene.isPaused).toBe(true);
  });
});
