import { describe, it, expect } from 'vitest';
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
    expect(itemDisplayIcon('totally_unknown', 18)).toContain('data-lucide="box"');
  });

  it('renders SVG helpers and icon tags with requested sizes and classes', () => {
    expect(icon('wrench', 'my-cls', 20)).toContain('width: 20px');
    expect(oreIcon('bar_copper', 16, 'raw')).toContain('ore-icon-copper raw');
    expect(ingotIcon('#fbbf24', 16)).toContain('stroke="#fbbf24"');
    expect(briquetteIcon(16)).toContain('briquette-icon');
    expect(refinedItemIcon('bar_uranium', 16)).toContain('data-lucide="zap"');
    expect(drillerVehicleIcon(28, 'veh')).toContain('width="28"');
  });

  it('does not throw when refreshIcons is called without a DOM', () => {
    expect(() => refreshIcons()).not.toThrow();
  });
});
