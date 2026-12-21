import { describe, it, expect, vi } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), stopAllLoops: vi.fn() }
}));
vi.mock('./IconHelper.js', () => ({
  icon: (name: string) => `<i data-icon="${name}"></i>`,
  refreshIcons: vi.fn(),
  oreIcon: vi.fn(() => ''),
  itemDisplayIcon: vi.fn(() => ''),
  getRefinedOreName: vi.fn((k: string) => k),
  drillerVehicleIcon: vi.fn(() => '')
}));
vi.mock('../core/BaseSystem.js', () => ({
  notifyModalClosed: vi.fn(),
  closeActiveModal: vi.fn()
}));
vi.mock('./MenuShell.js', () => ({
  renderPdaBar: vi.fn(() => ''),
  bindPdaBar: vi.fn(),
  wrapTabletShell: vi.fn(() => ''),
  armModalGhostClickGuard: vi.fn()
}));
vi.mock('./OreInfoModal.js', () => ({
  showOreInfoModal: vi.fn()
}));
vi.mock('../core/Player.js', () => ({
  LIGHT_STYLES: [],
  SENSOR_TIERS: [{ name: 'Basis-Sensor' }]
}));
vi.mock('../assets/AssetLoader.js', () => ({
  AssetLoader: { renderDrillerPreviewDataUrl: vi.fn(() => '') }
}));

import { wrapDiagnosticNameLines } from './DrillerMenuModal.js';

describe('DrillerMenuModal – wrapDiagnosticNameLines', () => {
  it('keeps short names on a single line', () => {
    expect(wrapDiagnosticNameLines('Standard-Bohrer', 22)).toEqual(['Standard-Bohrer']);
  });

  it('splits long hyphenated names near the middle preserving the hyphen', () => {
    expect(wrapDiagnosticNameLines('Titan-Hochleistungs-Bohrkopf', 22)).toEqual([
      'Titan-Hochleistungs-',
      'Bohrkopf'
    ]);
  });

  it('splits long space-separated names near the middle', () => {
    expect(wrapDiagnosticNameLines('Super Heavy Plasma Drill MK4', 22)).toEqual([
      'Super Heavy',
      'Plasma Drill MK4'
    ]);
  });

  it('returns single line when no valid split point exists', () => {
    expect(wrapDiagnosticNameLines('Supercalifragilisticexpialidocious', 10)).toEqual([
      'Supercalifragilisticexpialidocious'
    ]);
  });
});
