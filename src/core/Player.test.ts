import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('./SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), playError: vi.fn(), stopAllLoops: vi.fn() }
}));

import { Player } from './Player.js';

describe('Player – Robustheit bei blockiertem Speicher', () => {
  const origLocalStorage = (globalThis as any).localStorage;

  afterEach(() => {
    if (origLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = origLocalStorage;
  });

  function createPlayerForReset(): Player {
    const player = Object.create(Player.prototype) as any;
    player.scene = null;
    player.sprite = null;
    player.frontLightSprite = null;
    player.scannerRing = null;
    player.applyCustomization = vi.fn();
    player.upgradeDrill = vi.fn();
    player.upgradeEngine = vi.fn();
    player.upgradeHull = vi.fn();
    player.upgradeCargo = vi.fn();
    player.upgradeTank = vi.fn();
    player.upgradeSensor = vi.fn();
    player.syncAttachments = vi.fn();
    return player;
  }

  it('resetToDefault stürzt bei blockiertem localStorage nicht ab und nutzt Fallback-Namen', () => {
    (globalThis as any).localStorage = {
      getItem: () => { throw new Error('SecurityError'); },
      setItem: () => { throw new Error('SecurityError'); },
      removeItem: () => { throw new Error('SecurityError'); }
    };
    const player = createPlayerForReset();
    expect(() => player.resetToDefault()).not.toThrow();
    expect(player.name).toBe('Fahrer_01');
  });

  it('resetToDefault übernimmt den gespeicherten Spielernamen, wenn Storage verfügbar ist', () => {
    (globalThis as any).localStorage = {
      getItem: (key: string) => (key === 'vein_player_name' ? 'TestPilot' : null),
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    const player = createPlayerForReset();
    player.resetToDefault();
    expect(player.name).toBe('TestPilot');
  });
});

describe('Player – Frachtkapazität inklusive Wasserproben', () => {
  function createPlayerForCargo(): any {
    const player = Object.create(Player.prototype) as any;
    player.cargo = [];
    player.waterSamples = 0;
    player.maxCargo = 4;
    player.gadgets = { fuel_canister: 0, repair_kit: 0 };
    return player;
  }

  it('zählt Wasserproben in cargoItemCount/cargoCount und damit in freeCargoSlots/isCargoFull', () => {
    const player = createPlayerForCargo();
    player.cargo = ['coal', 'iron'];
    player.gadgets = { fuel_canister: 1, repair_kit: 0 };
    player.waterSamples = 1;

    expect(player.cargoItemCount).toBe(2);
    expect(player.cargoCount).toBe(4);
    expect(player.freeCargoSlots).toBe(0);
    expect(player.isCargoFull).toBe(true);
  });

  it('simuliert Sample-Pickup: eine zusätzliche Probe füllt den letzten Platz und blockiert weitere Aufnahme', () => {
    const player = createPlayerForCargo();
    player.cargo = ['coal', 'coal', 'iron'];
    expect(player.freeCargoSlots).toBe(1);
    expect(player.isCargoFull).toBe(false);

    // Pickup-Pfad erhöht waterSamples direkt
    player.waterSamples += 1;
    expect(player.cargoCount).toBe(4);
    expect(player.freeCargoSlots).toBe(0);
    expect(player.isCargoFull).toBe(true);
  });

  it('gibt beim Verkauf/Abgeben von Wasserproben die Kapazität wieder frei', () => {
    const player = createPlayerForCargo();
    player.cargo = ['coal'];
    player.waterSamples = 2;
    expect(player.cargoCount).toBe(3);
    expect(player.freeCargoSlots).toBe(1);
    expect(player.isCargoFull).toBe(false);

    player.waterSamples -= 2;
    expect(player.cargoItemCount).toBe(0);
    expect(player.cargoCount).toBe(1);
    expect(player.freeCargoSlots).toBe(3);
    expect(player.isCargoFull).toBe(false);
  });
});
