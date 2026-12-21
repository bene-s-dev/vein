import { describe, it, expect } from 'vitest';
import { InteractiveTutorial } from './InteractiveTutorial.js';
import { TANK_TIERS } from '../config/vehicleTiers.js';

describe('InteractiveTutorial', () => {
  it('keeps the first upgrade cash goal in sync with TANK_TIERS[1].cost', () => {
    const tut = new InteractiveTutorial({});
    const sellStep = tut.steps.find((s) => s.id === 'sell')!;
    const researchStep = tut.steps.find((s) => s.id === 'research')!;
    const expectedCost = TANK_TIERS[1].cost;
    const formatted = `€${expectedCost.toLocaleString('de-DE')}`;

    expect(sellStep.title).toContain(formatted);
    expect(researchStep.hint).toContain(formatted);
    expect(sellStep.isDone({ cash: expectedCost - 1, stats: { totalCashEarned: 5000 } })).toBe(false);
    expect(sellStep.isDone({ cash: expectedCost, stats: { totalCashEarned: 5000 } })).toBe(true);
  });

  it('treats missing save data as done so legacy saves are not interrupted', () => {
    const tut = new InteractiveTutorial({});
    tut.loadSaveData(null);
    expect(tut.state).toBe('done');
    expect(tut.stepIndex).toBe(tut.steps.length);
  });

  it('separates Brennkammer coal loading from smelting and finishes on mounting the first upgrade', () => {
    const tut = new InteractiveTutorial({});
    const ids = tut.steps.map((s) => s.id);
    expect(ids).toEqual(['dig', 'mine_ore', 'surface', 'fuel_burner', 'refine', 'sell', 'research', 'mount']);

    const fuelStep = tut.steps.find((s) => s.id === 'fuel_burner')!;
    expect(fuelStep.isDone({}, { refinery: { fuelCoal: 0 } })).toBe(false);
    expect(fuelStep.isDone({}, { refinery: { fuelCoal: 2 } })).toBe(true);

    const refineStep = tut.steps.find((s) => s.id === 'refine')!;
    expect(refineStep.getProgress({}, { refinery: { activeProcesses: [{}] } }).pct).toBe(65);
    expect(refineStep.isDone({ factoryProducts: { bar_coal: 1 } }, {})).toBe(true);
  });

  it('activates a contextual stall hint after 12s without progress', () => {
    const scene = {
      player: { gy: 0, fuel: 40, maxFuel: 40, cargo: [], cash: 0, stats: { totalTilesMined: 0, totalOresMined: {}, totalCashEarned: 0 } },
      baseSystem: {},
      hud: { showToast: () => {}, update: () => {} }
    };
    const tut = new InteractiveTutorial(scene);
    tut.state = 'active';
    tut.stepIndex = 0;

    // First check initializes progress signature
    tut.update(200);
    expect(tut._stallHintVisible).toBe(false);

    // 12 seconds without progress activates stall hint
    for (let i = 0; i < 65; i++) {
      tut.update(200);
    }
    expect(tut._stallHintVisible).toBe(true);
    expect(tut.getStallHint('surface')).toContain('Tipp:');
  });

  it('advances steps via update() and protects player from running dry during surface step', () => {
    const scene = {
      player: {
        gy: 4,
        fuel: 1.0,
        maxFuel: 40,
        cargo: [],
        cash: 0,
        stats: { totalTilesMined: 4, totalOresMined: {}, totalCashEarned: 0 }
      },
      baseSystem: {},
      hud: { showToast: () => {}, update: () => {} }
    };
    const tut = new InteractiveTutorial(scene);
    tut.state = 'active';
    tut.stepIndex = 0;

    // Step 0 ('dig') completes because gy = 4 >= 3
    tut.update(200);
    expect(tut.stepIndex).toBe(1);

    // Jump to 'surface' step with critically low fuel -> safety net lifts fuel to 2.5
    tut.stepIndex = 2;
    tut.update(200);
    expect(scene.player.fuel).toBeGreaterThanOrEqual(2.5);
  });
});
