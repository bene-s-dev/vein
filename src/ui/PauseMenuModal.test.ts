import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

const toastSpies = vi.hoisted(() => ({
  show: vi.fn()
}));

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: {
    stopAllLoops: vi.fn(),
    playClick: vi.fn(),
    playError: vi.fn(),
    playPurchase: vi.fn(),
    soundMuted: false,
    musicMuted: false,
    sfxVolume: 1,
    musicVolume: 1,
    toggleSoundMute: vi.fn(),
    toggleMusicMute: vi.fn(),
    setSfxVolume: vi.fn(),
    setMusicVolume: vi.fn()
  }
}));
vi.mock('../core/Haptics.js', () => ({
  haptics: {
    isEnabled: vi.fn(() => true),
    toggle: vi.fn(() => false),
    tap: vi.fn(),
    error: vi.fn(),
    levelUp: vi.fn()
  }
}));
vi.mock('../core/SaveSystem.js', () => ({
  SaveSystem: {
    getActiveSlotId: vi.fn(() => 1),
    listSlots: vi.fn(() => []),
    clear: vi.fn(),
    save: vi.fn(() => true),
    saveToSlot: vi.fn(() => true),
    setActiveSlotId: vi.fn(),
    loadSlot: vi.fn(() => true),
    resetToNewGame: vi.fn(),
    deleteSlot: vi.fn(),
    loadDevPreset: vi.fn(),
    exportSlotEncrypted: vi.fn(() => ''),
    importSlotJSON: vi.fn(() => true),
    decodeSaveCode: vi.fn(() => ({})),
    getSlotInfo: vi.fn(() => null),
    hasLoadedSuccessfully: true,
    lastSaveError: null,
    lastImportError: null,
    isClearing: false
  }
}));
vi.mock('../core/BaseSystem.js', () => ({
  closeActiveModal: vi.fn(),
  isModalActive: vi.fn(() => false)
}));
vi.mock('./IconHelper.js', () => ({
  icon: (name: string) => `<i data-icon="${name}"></i>`,
  refreshIcons: vi.fn()
}));
vi.mock('./ToastManager.js', () => ({
  toastManager: {
    show: toastSpies.show,
    showToast: toastSpies.show
  }
}));
vi.mock('./MenuShell.js', () => ({
  showInGameConfirm: vi.fn(() => Promise.resolve(false))
}));

import {
  PauseMenuModal,
  isResetConfirmationMatch,
  isTouchPointerDevice,
  getClipboardBlockedMessage
} from './PauseMenuModal.js';
import { SaveSystem } from '../core/SaveSystem.js';

const origDocument = (globalThis as any).document;
const origWindow = (globalThis as any).window;
const origLocalStorage = (globalThis as any).localStorage;

function makeEl(id: string, extra: Record<string, any> = {}) {
  const listeners = new Map<string, Array<(e: any) => void>>();
  const el: any = {
    id,
    value: '',
    textContent: '',
    innerText: '',
    innerHTML: '',
    className: '',
    disabled: false,
    style: {},
    parentNode: null as any,
    children: [] as any[],
    classList: {
      contains: () => false,
      add: vi.fn(),
      remove: vi.fn(),
      toggle: vi.fn()
    },
    focus: vi.fn(),
    select: vi.fn(),
    setAttribute: vi.fn(),
    getAttribute: vi.fn(() => null),
    addEventListener: vi.fn((type: string, fn: (e: any) => void) => {
      const list = listeners.get(type) || [];
      list.push(fn);
      listeners.set(type, list);
    }),
    removeEventListener: vi.fn(),
    dispatch(type: string, event: any = {}) {
      for (const fn of [...(listeners.get(type) || [])]) fn(event);
    },
    appendChild: vi.fn((child: any) => {
      child.parentNode = el;
      el.children.push(child);
      return child;
    }),
    removeChild: vi.fn((child: any) => {
      const idx = el.children.indexOf(child);
      if (idx >= 0) el.children.splice(idx, 1);
      child.parentNode = null;
      return child;
    }),
    remove: vi.fn(() => {
      if (el.parentNode?.removeChild) el.parentNode.removeChild(el);
    }),
    querySelector: vi.fn(() => null),
    querySelectorAll: vi.fn(() => []),
    ...extra
  };
  return el;
}

function installDocument(elements: Map<string, any>, createElement?: (tag: string) => any) {
  const body = makeEl('body');
  const doc: any = {
    body,
    activeElement: null,
    fullscreenElement: null,
    documentElement: {},
    getElementById: vi.fn((id: string) => elements.get(id) || null),
    createElement: vi.fn((tag: string) => (createElement ? createElement(tag) : makeEl(tag))),
    querySelector: vi.fn(() => null),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  };
  (globalThis as any).document = doc;
  return { doc, body };
}

function createHost() {
  return {
    scene: {
      currentPlanet: 'earth',
      surfaceTheme: 'day',
      isPaused: false,
      baseSystem: {}
    },
    player: { gy: 0 },
    mapModal: { isOpen: false },
    minerBookModal: { open: vi.fn() },
    isPauseMenuOpen: false,
    devModeUnlocked: false,
    update: vi.fn()
  };
}

describe('PauseMenuModal – Hilfsfunktionen', () => {
  it('validiert die deutsche Bestätigung "löschen" case-insensitive und lehnt das alte "delete" ab', () => {
    expect(isResetConfirmationMatch('löschen')).toBe(true);
    expect(isResetConfirmationMatch('LÖSCHEN')).toBe(true);
    expect(isResetConfirmationMatch('  Löschen  ')).toBe(true);
    expect(isResetConfirmationMatch('Lo\u0308schen')).toBe(true); // zerlegtes Umlaut-Zeichen (NFC)
    expect(isResetConfirmationMatch('delete')).toBe(false);
    expect(isResetConfirmationMatch('Delete')).toBe(false);
    expect(isResetConfirmationMatch('loeschen')).toBe(false);
    expect(isResetConfirmationMatch('löschen!')).toBe(false);
    expect(isResetConfirmationMatch('')).toBe(false);
  });

  it('liefert unterschiedliche Hinweise für Touch- und Desktop-Geräte', () => {
    expect(getClipboardBlockedMessage(true)).toContain('Touch-Gerät');
    expect(getClipboardBlockedMessage(true)).not.toContain('Strg+V');
    expect(getClipboardBlockedMessage(false)).toContain('Strg+V');
    expect(getClipboardBlockedMessage(false)).not.toContain('Touch-Gerät');
  });

  it('erkennt Touch-Geräte über matchMedia("(pointer: coarse)")', () => {
    (globalThis as any).window = { matchMedia: vi.fn(() => ({ matches: true })) };
    expect(isTouchPointerDevice()).toBe(true);
    (globalThis as any).window = { matchMedia: vi.fn(() => ({ matches: false })) };
    expect(isTouchPointerDevice()).toBe(false);
  });
});

describe('PauseMenuModal – Reset-Bestätigung & Clipboard-Hinweis im DOM', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as any).localStorage = {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (origDocument === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = origDocument;
    if (origWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWindow;
    if (origLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = origLocalStorage;
  });

  it('zeigt den deutschen Prompt und sperrt die Löschaktion bis "löschen" korrekt eingegeben wurde', () => {
    const elements = new Map<string, any>();
    const modalEl = makeEl('building-modal');
    const titleEl = makeEl('modal-title');
    const bodyEl = makeEl('modal-body');
    const resetBtn = makeEl('btn-reset-save');
    const deleteBox = makeEl('box-delete-confirm');
    const deleteInput = makeEl('input-confirm-delete');
    const deleteConfirmBtn = makeEl('btn-confirm-delete-action');
    deleteConfirmBtn.disabled = true;
    const deleteCancelBtn = makeEl('btn-cancel-delete');
    [modalEl, titleEl, bodyEl, resetBtn, deleteBox, deleteInput, deleteConfirmBtn, deleteCancelBtn]
      .forEach(el => elements.set(el.id, el));
    installDocument(elements);
    (globalThis as any).window = { location: { reload: vi.fn() } };

    const modal = new PauseMenuModal(createHost() as any);
    modal.openSettingsView();

    expect(bodyEl.innerHTML).toContain('placeholder="löschen"');
    expect(bodyEl.innerHTML).toContain('Tippe zur Bestätigung');
    expect(bodyEl.innerHTML).not.toContain('placeholder="delete"');
    expect(bodyEl.innerHTML).not.toContain('>delete<');

    resetBtn.onclick();
    expect(deleteBox.style.display).toBe('flex');
    expect(resetBtn.style.display).toBe('none');
    expect(deleteInput.value).toBe('');
    expect(deleteInput.focus).toHaveBeenCalled();

    const type = (value: string) => {
      deleteInput.value = value;
      deleteInput.dispatch('input');
    };

    type('delete');
    expect(deleteConfirmBtn.disabled).toBe(true);
    expect(deleteConfirmBtn.style.opacity).toBe('0.35');
    expect(deleteConfirmBtn.style.cursor).toBe('not-allowed');

    type('LÖSCHEN');
    expect(deleteConfirmBtn.disabled).toBe(false);
    expect(deleteConfirmBtn.style.opacity).toBe('1');
    expect(deleteConfirmBtn.style.cursor).toBe('pointer');

    type('  Löschen  ');
    expect(deleteConfirmBtn.disabled).toBe(false);

    type('löschen!');
    expect(deleteConfirmBtn.disabled).toBe(true);

    // Enter mit ungültigem Alt-Wort "delete" löst kein Löschen aus.
    type('delete');
    deleteInput.dispatch('keydown', { key: 'Enter', stopPropagation: vi.fn() });
    expect(SaveSystem.clear).not.toHaveBeenCalled();

    // Abbrechen blendet die Abfrage wieder aus und leert die Eingabe.
    type('löschen');
    deleteCancelBtn.onclick();
    expect(deleteBox.style.display).toBe('none');
    expect(resetBtn.style.display).toBe('flex');
    expect(deleteInput.value).toBe('');

    resetBtn.onclick();
    type('löschen');
    deleteConfirmBtn.onclick();
    expect(SaveSystem.clear).toHaveBeenCalledTimes(1);
    expect((globalThis as any).window.location.reload).toHaveBeenCalledTimes(1);
  });

  it('zeigt bei blockierter Zwischenablage den Desktop- bzw. Touch-Hinweis im Save-Code-Modal', async () => {
    const children = new Map<string, any>();
    const overlay = makeEl('vein-save-code-modal');
    const addChild = (id: string) => {
      const child = makeEl(id);
      children.set('#' + id, child);
      return child;
    };
    const errEl = addChild('vein-save-code-error');
    errEl.style.display = 'none';
    addChild('vein-save-code-textarea');
    const clipBtn = addChild('btn-paste-from-clipboard');
    addChild('btn-close-save-code-modal');
    addChild('btn-confirm-save-code-import');
    overlay.querySelector = vi.fn((sel: string) => children.get(sel) || null);

    installDocument(new Map(), () => overlay);
    vi.stubGlobal('navigator', {
      clipboard: { readText: vi.fn().mockRejectedValue(new Error('blocked')) }
    });

    const modal = new PauseMenuModal(createHost() as any);

    (globalThis as any).window = { matchMedia: vi.fn(() => ({ matches: false })) };
    modal.openSaveCodeModal('import');
    await clipBtn.onclick();
    expect(errEl.style.display).toBe('block');
    expect(errEl.textContent).toContain('Strg+V');
    expect(errEl.textContent).not.toContain('Touch-Gerät');

    errEl.textContent = '';
    errEl.style.display = 'none';
    (globalThis as any).window = { matchMedia: vi.fn(() => ({ matches: true })) };
    modal.openSaveCodeModal('import');
    await clipBtn.onclick();
    expect(errEl.style.display).toBe('block');
    expect(errEl.textContent).toContain('Touch-Gerät');
    expect(errEl.textContent).not.toContain('Strg+V');
  });
});
