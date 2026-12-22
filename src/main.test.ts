import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    AUTO: 0,
    Scale: { RESIZE: 0, NO_CENTER: 0 }
  }
}));
vi.mock('./scenes/BootScene.js', () => ({ BootScene: class {} }));
vi.mock('./scenes/MenuScene.js', () => ({ MenuScene: class {} }));
vi.mock('./scenes/MiningScene.js', () => ({ MiningScene: class {} }));
vi.mock('./ui/IconHelper.js', () => ({ refreshIcons: vi.fn() }));
vi.mock('./core/BaseSystem.js', () => ({
  closeActiveModal: vi.fn(),
  isModalActive: vi.fn(() => false)
}));
vi.mock('./ui/ModalManager.js', () => ({
  hasOpenModalOverlay: vi.fn(() => false)
}));

import { createModalHistoryController } from './main.js';

class FakeHistory {
  state: any = null;
  entries: any[] = [null];
  index = 0;
  backCalls = 0;

  pushState(data: any): void {
    this.entries = this.entries.slice(0, this.index + 1);
    this.entries.push(data);
    this.index = this.entries.length - 1;
    this.state = data;
  }

  replaceState(data: any): void {
    this.entries[this.index] = data;
    this.state = data;
  }

  back(): void {
    this.backCalls += 1;
    if (this.index > 0) {
      this.index -= 1;
      this.state = this.entries[this.index];
    }
  }

  /** Simuliert eine echte Zurück-Geste des Nutzers (ohne Cleanup-Flag). */
  userBack(): void {
    if (this.index > 0) {
      this.index -= 1;
      this.state = this.entries[this.index];
    }
  }

  get activeEntries(): any[] {
    return this.entries.slice(0, this.index + 1);
  }
}

function setup(initialActive = false) {
  const history = new FakeHistory();
  let active = initialActive;
  const closeTopModal = vi.fn(() => {
    active = false;
  });
  const controller = createModalHistoryController(
    history,
    () => active,
    closeTopModal
  );
  return {
    history,
    controller,
    closeTopModal,
    setActive: (value: boolean) => {
      active = value;
    }
  };
}

describe('Modal-History-Controller', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('pusht beim Öffnen genau einen Sentinel-Eintrag und entfernt ihn beim Schließen', () => {
    const { history, controller, setActive } = setup();
    setActive(true);
    controller.sync();
    controller.sync();
    expect(history.entries).toHaveLength(2);
    expect(history.state.veinModal).toBe(true);
    expect(history.backCalls).toBe(0);

    setActive(false);
    controller.sync();
    expect(history.backCalls).toBe(1);
    expect(history.state).toBeNull();
    expect(history.activeEntries).toHaveLength(1);

    // Cleanup-popstate darf nichts mehr schließen.
    controller.handlePopState();
    expect(history.state).toBeNull();
    expect(history.activeEntries).toHaveLength(1);
  });

  it('lässt einen verspäteten Cleanup-popstate kein neu geöffnetes Modal schließen', () => {
    const { history, controller, closeTopModal, setActive } = setup();
    setActive(true);
    controller.sync();
    const firstSentinel = history.state;

    // Modal A wird per Button/ESC geschlossen -> history.back() ist unterwegs.
    setActive(false);
    controller.sync();
    expect(history.backCalls).toBe(1);
    expect(history.state).toBeNull();

    // Modal B öffnet sich, bevor der popstate von A eintrifft.
    setActive(true);
    controller.sync();
    // Kein neuer Eintrag, solange der Cleanup-popstate noch aussteht.
    expect(history.activeEntries).toHaveLength(1);
    expect(history.state).toBeNull();

    // Verspäteter popstate von A: darf B nicht schließen, pusht aber B-Sentinel.
    controller.handlePopState();
    expect(closeTopModal).not.toHaveBeenCalled();
    expect(history.state?.veinModal).toBe(true);
    expect(history.state?.veinModalToken).not.toBe(firstSentinel?.veinModalToken);

    // Nächste echte Zurück-Geste schließt B.
    history.userBack();
    controller.handlePopState();
    expect(closeTopModal).toHaveBeenCalledOnce();
    expect(history.state).toBeNull();
  });

  it('schließt bei Zurück-Geste nur das oberste Modal und hält einen Sentinel für darunterliegende Ebenen', () => {
    const history = new FakeHistory();
    let overlays = 2;
    const closeTopModal = vi.fn(() => {
      overlays -= 1;
    });
    const controller = createModalHistoryController(
      history,
      () => overlays > 0,
      closeTopModal
    );

    controller.sync();
    expect(history.entries).toHaveLength(2);
    const firstToken = history.state.veinModalToken;

    history.userBack();
    controller.handlePopState();

    expect(closeTopModal).toHaveBeenCalledOnce();
    expect(overlays).toBe(1);
    expect(history.state?.veinModal).toBe(true);
    expect(history.state?.veinModalToken).not.toBe(firstToken);

    history.userBack();
    controller.handlePopState();
    expect(closeTopModal).toHaveBeenCalledTimes(2);
    expect(overlays).toBe(0);
    expect(history.state).toBeNull();
  });

  it('räumt einen stehengebliebenen Sentinel nach Timeout ohne Endlosschleife auf', () => {
    const history = new FakeHistory();
    history.pushState({ veinModal: true, veinModalToken: 99 });
    // Simuliere back(), das keinen popstate liefert / No-Op ist.
    history.back = vi.fn();
    const controller = createModalHistoryController(history, () => false, vi.fn());

    controller.sync();
    expect(history.back).toHaveBeenCalledOnce();
    expect(history.state?.veinModal).toBe(true);

    vi.advanceTimersByTime(400);
    expect(history.state?.veinModal).toBeUndefined();
    expect(history.state?.veinModalToken).toBeUndefined();
  });
});
