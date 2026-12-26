import { describe, it, expect, vi } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), playPurchase: vi.fn(), playError: vi.fn() }
}));
vi.mock('./IconHelper.js', () => ({
  icon: (name: string) => `<i data-icon="${name}"></i>`,
  refreshIcons: vi.fn()
}));
vi.mock('../core/SaveSystem.js', () => ({
  SaveSystem: { save: vi.fn() }
}));
vi.mock('./MinerBookModal.js', () => ({
  GEOLOGICAL_LAYERS: [
    { name: 'Oberboden', minDepth: 0 },
    { name: 'Kalkstein', minDepth: 50 },
    { name: 'Granit', minDepth: 200 }
  ],
  MARS_GEOLOGICAL_LAYERS: [
    { name: 'Mars-Regolith', minDepth: 0 },
    { name: 'Basalt-Kruste', minDepth: 80 }
  ]
}));

import { EmergencyRescueModal, calculateUninsuredRescueFee, calculateInsuranceDeductible } from './EmergencyRescueModal.js';

describe('EmergencyRescueModal', () => {
  it('calculates uninsured rescue fee with minimum floor independent of cash (allows debt)', () => {
    expect(calculateUninsuredRescueFee(1000, 5)).toBe(250);
    expect(calculateUninsuredRescueFee(1000, 30)).toBe(900);
    expect(calculateUninsuredRescueFee(200, 50)).toBe(1500);
    expect(calculateUninsuredRescueFee(0, 100)).toBe(3000);
    expect(calculateUninsuredRescueFee(-500, 10)).toBe(300);
    expect(calculateUninsuredRescueFee(0, 50, true)).toBe(15000);
    expect(calculateUninsuredRescueFee(0, 200, true)).toBe(30000);
  });

  it('calculates insurance deductible from policy or falls back to 20% of price', () => {
    expect(calculateInsuranceDeductible({ deductible: 500, price: 2700 })).toBe(500);
    expect(calculateInsuranceDeductible({ price: 2700 })).toBe(540);
    expect(calculateInsuranceDeductible(null)).toBe(0);
  });

  it('resolves geological layer for Earth and Mars depths', () => {
    const earthModal = new EmergencyRescueModal({ currentPlanet: 'earth' }, {});
    expect(earthModal.getCurrentLayer(0).name).toBe('Oberboden');
    expect(earthModal.getCurrentLayer(75).name).toBe('Kalkstein');
    expect(earthModal.getCurrentLayer(350).name).toBe('Granit');

    const marsModal = new EmergencyRescueModal({ currentPlanet: 'mars' }, {});
    expect(marsModal.getCurrentLayer(20).name).toBe('Mars-Regolith');
    expect(marsModal.getCurrentLayer(120).name).toBe('Basalt-Kruste');
  });

  it('validates insurance coverage against planet and maxDepth', () => {
    const scene = { currentPlanet: 'earth' };
    const player: any = { activeInsurance: null };
    const modal = new EmergencyRescueModal(scene, player);

    expect(modal.checkInsuranceValid(20)).toBe(false);

    player.activeInsurance = { planet: 'earth', maxDepth: 150, layerName: 'Kalkstein' };
    expect(modal.checkInsuranceValid(150)).toBe(true);
    expect(modal.checkInsuranceValid(151)).toBe(false);

    scene.currentPlanet = 'mars';
    expect(modal.checkInsuranceValid(20)).toBe(false);

    player.activeInsurance = { planet: 'mars', maxDepth: 300, layerName: 'Basalt' };
    expect(modal.checkInsuranceValid(250)).toBe(true);
  });
});
