import { describe, it, expect } from 'vitest';
import { dedupeLeaderboardScores } from './LeaderboardService.js';

describe('LeaderboardService – dedupeLeaderboardScores', () => {
  it('entfernt doppelte Spielernamen (auch bei Groß-/Kleinschreibung & Leerzeichen) und behält den höchsten Rekord', () => {
    const raw = [
      { name: 'Benedikt', depth: 320, level: 6 },
      { name: '  benedikt ', depth: 890, level: 10 },
      { name: 'BENEDIKT', depth: 450, level: 8 },
      { name: 'Elena', depth: 600, level: 9 },
      { name: 'Elena', depth: 600, level: 11 }
    ];
    const result = dedupeLeaderboardScores(raw, 10);
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ name: 'benedikt', depth: 890, level: 10 });
    expect(result[1]).toMatchObject({ name: 'Elena', depth: 600, level: 11 });
  });

  it('sortiert absteigend nach Tiefe und begrenzt auf limit', () => {
    const raw = [
      { name: 'A', depth: 100, level: 2 },
      { name: 'B', depth: 500, level: 5 },
      { name: 'C', depth: 300, level: 4 }
    ];
    const result = dedupeLeaderboardScores(raw, 2);
    expect(result.map(r => r.name)).toEqual(['B', 'C']);
  });
});
