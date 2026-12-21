import { describe, it, expect } from 'vitest';
import { countCargoItems, getCombinedOreCount, hasAllRequiredOres } from './inventory.js';
import { formatEuro, formatClockMs, formatDepthMeters } from './formatters.js';

describe('utils/inventory', () => {
  it('zählt Cargo-Einträge sicher auch bei leeren oder ungültigen Eingaben', () => {
    expect(countCargoItems(null)).toEqual({});
    expect(countCargoItems([])).toEqual({});
    expect(countCargoItems(['coal', 'iron', 'coal', '', null, 'iron'])).toEqual({ coal: 2, iron: 2 });
  });

  it('summiert Frachtraum + Depot ohne negative Ausreißer', () => {
    expect(getCombinedOreCount({ iron: 3 }, { iron: 5 }, 'iron')).toBe(8);
    expect(getCombinedOreCount({ iron: -2 }, { iron: 4 }, 'iron')).toBe(4);
    expect(getCombinedOreCount(null, null, 'iron')).toBe(0);
  });

  it('prüft komplette Rezept-/Quest-Anforderungen', () => {
    const cargo = { coal: 2, iron: 1 };
    const depot = { coal: 1, iron: 2 };
    expect(hasAllRequiredOres({ coal: 3, iron: 3 }, cargo, depot)).toBe(true);
    expect(hasAllRequiredOres({ coal: 4, iron: 2 }, cargo, depot)).toBe(false);
    expect(hasAllRequiredOres(null, cargo, depot)).toBe(true);
  });
});

describe('utils/formatters', () => {
  it('formatiert Euro-Beträge, Zeiten und Tiefen sauber', () => {
    expect(formatEuro(15000)).toBe('€15.000');
    expect(formatEuro(0)).toBe('€0');
    expect(formatClockMs(0)).toBe('00:00');
    expect(formatClockMs(65000)).toBe('01:05');
    expect(formatClockMs(-500)).toBe('00:00');
    expect(formatDepthMeters(1750.9)).toBe('1.750 m');
    expect(formatDepthMeters(-10)).toBe('0 m');
  });
});
