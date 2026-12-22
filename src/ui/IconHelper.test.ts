import { describe, it, expect, vi } from 'vitest';
import {
  getRefinedOreName,
  icon,
  oreIcon,
  ingotIcon,
  briquetteIcon,
  refinedItemIcon,
  itemDisplayIcon,
  drillerVehicleIcon,
  refreshIcons
} from './IconHelper.js';

describe('IconHelper', () => {
  it('resolves refined ore names with and without bar_ prefix and falls back gracefully', () => {
    expect(getRefinedOreName('coal')).toBe('Kohle-Brikett');
    expect(getRefinedOreName('bar_iron')).toBe('Eisen-Barren');
    expect(getRefinedOreName('bar_diamond')).toBe('Brillant-Diamant');
    expect(getRefinedOreName('unknown_ore')).toBe('unknown_ore-Barren');
  });

  it('renders distinct icons for raw ores, briquettes, ingots, gems, and factory items', () => {
    expect(itemDisplayIcon('iron', 18)).toContain('ore-icon-iron');
    expect(itemDisplayIcon('bar_coal', 18)).toContain('briquette-icon');
    expect(itemDisplayIcon('bar_iron', 18)).toContain('ingot-icon');
    expect(itemDisplayIcon('bar_emerald', 18)).toContain('data-lucide="gem"');
    expect(itemDisplayIcon('bronze_ingot', 18)).toContain('ingot-icon');
    expect(itemDisplayIcon('steel_beam', 18)).toContain('data-lucide="circle-pile"');
    expect(itemDisplayIcon('iron_tube', 18)).toContain('data-lucide="pipe"');
    expect(itemDisplayIcon('bar_mars_ares', 18)).toContain('data-lucide="orbit"');
    expect(itemDisplayIcon('bar_mars_ares', 18)).toContain('#c084fc');
    expect(itemDisplayIcon('bar_mars_basalt', 18)).toContain('data-lucide="box"');
    expect(itemDisplayIcon('totally_unknown', 18)).toContain('data-lucide="box"');
  });

  it('renders SVG helpers and icon tags with requested sizes and classes', () => {
    expect(icon('wrench', 'my-cls', 20)).toContain('width: 20px');
    expect(oreIcon('bar_copper', 16, 'raw')).toContain('ore-icon-copper raw');
    expect(ingotIcon('#fbbf24', 16)).toContain('stroke="#fbbf24"');
    expect(briquetteIcon(16)).toContain('briquette-icon');
    expect(refinedItemIcon('bar_uranium', 16)).toContain('data-lucide="zap"');
    expect(refinedItemIcon('bar_mars_ares', 16)).toContain('data-lucide="orbit"');
    expect(refinedItemIcon('bar_mars_ares', 16)).toContain('#c084fc');
    expect(drillerVehicleIcon(28, 'veh')).toContain('width="28"');
  });

  it('does not throw when refreshIcons is called without a DOM', () => {
    expect(() => refreshIcons()).not.toThrow();
  });

  it('reicht eine explizite root an Lucide weiter, statt das gesamte Dokument neu zu scannen', () => {
    const root = { querySelectorAll: vi.fn(() => []) } as unknown as Element;
    expect(() => refreshIcons(root)).not.toThrow();
    expect(root.querySelectorAll).toHaveBeenCalledWith('[data-lucide]');
    expect(root.querySelectorAll).toHaveBeenCalledWith('[icon-name]');
  });

  it('löst das Katalog-Icon „pipe“ über refreshIcons auf', () => {
    const replaced: unknown[] = [];
    const pipeEl = {
      attributes: [{ name: 'data-lucide', value: 'pipe' }],
      outerHTML: '<i data-lucide="pipe"></i>',
      getAttribute: (name: string) => (name === 'data-lucide' ? 'pipe' : null),
      parentNode: {
        replaceChild: (svg: unknown) => {
          replaced.push(svg);
          return svg;
        }
      }
    };
    const root = {
      querySelectorAll: vi.fn((selector: string) => (selector === '[data-lucide]' ? [pipeEl] : []))
    } as unknown as Element;
    const origDocument = (globalThis as any).document;
    const fakeDocument = {
      createElementNS: () => ({ setAttribute: vi.fn(), appendChild: vi.fn() })
    };
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      (globalThis as any).document = fakeDocument;
      refreshIcons(root);
    } finally {
      if (origDocument === undefined) delete (globalThis as any).document;
      else (globalThis as any).document = origDocument;
      warnSpy.mockRestore();
    }
    expect(replaced).toHaveLength(1);
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
