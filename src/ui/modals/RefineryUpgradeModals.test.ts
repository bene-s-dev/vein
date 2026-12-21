import { describe, it, expect, vi } from 'vitest';

vi.mock('../../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), playPurchase: vi.fn() }
}));
vi.mock('../IconHelper.js', () => ({
  icon: () => '',
  refreshIcons: vi.fn(),
  itemDisplayIcon: () => ''
}));

import { performFurnaceUpgrade, performMachineUpgrade, type RefineryUpgradeHost } from './RefineryUpgradeModals.js';

function createHost(cash: number): RefineryUpgradeHost {
  return {
    refinery: {
      furnaceTier: 1,
      machineTier: 1,
      queue: [
        { isProduct: false, durationMs: 10000, remainingMs: 8000 },
        { isProduct: true, durationMs: 12000, remainingMs: 10000 }
      ]
    },
    player: { cash },
    scene: {
      events: { emit: vi.fn() },
      hud: { update: vi.fn() }
    },
    updateBuildingVisuals: vi.fn(),
    renderRefineryModalBody: vi.fn()
  };
}

describe('RefineryUpgradeModals – Hochofen & Fertigungs-Upgrades', () => {
  it('wertet nur den Hochofen auf und verkürzt ausschließlich Schmelz-Aufträge', () => {
    const host = createHost(5000);
    performFurnaceUpgrade(host);

    expect(host.refinery.furnaceTier).toBe(2);
    expect(host.refinery.machineTier).toBe(1);
    expect(host.player.cash).toBe(5000 - 1200);
    // Schmelz-Job wurde um 25% verkürzt, Fertigungs-Job blieb unverändert
    expect(host.refinery.queue![0].durationMs).toBe(7500);
    expect(host.refinery.queue![0].remainingMs).toBe(6000);
    expect(host.refinery.queue![1].durationMs).toBe(12000);
  });

  it('wertet nur die Fertigung auf und verkürzt ausschließlich Fertigungs-Aufträge', () => {
    const host = createHost(5000);
    performMachineUpgrade(host);

    expect(host.refinery.machineTier).toBe(2);
    expect(host.refinery.furnaceTier).toBe(1);
    expect(host.player.cash).toBe(5000 - 1500);
    expect(host.refinery.queue![0].durationMs).toBe(10000);
    expect(host.refinery.queue![1].durationMs).toBe(9000);
    expect(host.refinery.queue![1].remainingMs).toBe(7500);
  });

  it('lehnt Upgrade bei zu wenig Geld ab ohne Zustand zu verändern', () => {
    const host = createHost(100);
    performFurnaceUpgrade(host);
    expect(host.refinery.furnaceTier).toBe(1);
    expect(host.player.cash).toBe(100);
  });
});
