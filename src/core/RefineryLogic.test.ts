import { describe, it, expect, vi } from 'vitest';
import { processRefineryTick, sanitizeRefineryQueueState, type RefineryHostLike } from './RefineryLogic.js';

describe('RefineryLogic – Parallele Slots, Offline-Catchup & Routings', () => {
  it('verarbeitet bis zu smeltSlots Aufträge parallel und lagert fertige Barren ins Depot ein', () => {
    const discoverProduct = vi.fn();
    const host: RefineryHostLike = {
      refinery: {
        lastTimestamp: 1000,
        furnaceTier: 1,
        machineTier: 1,
        smeltSlots: 2,
        craftSlots: 1,
        queue: [
          { isProduct: false, ore: 'coal', durationMs: 8000, remainingMs: 5000 },
          { isProduct: false, ore: 'iron', durationMs: 10000, remainingMs: 6000 },
          { isProduct: false, ore: 'copper', durationMs: 10000, remainingMs: 10000 }
        ]
      },
      depot: { ores: {}, products: {} },
      player: { components: {}, discoverProduct }
    };

    // Nach 6000ms: coal (5000ms) & iron (6000ms) fertig, copper lief 1000ms an (9000ms übrig)
    const finished = processRefineryTick(host, 7000);
    expect(finished).toBe(2);
    expect(host.depot!.products.bar_coal).toBe(1);
    expect(host.depot!.products.bar_iron).toBe(1);
    expect(host.refinery.queue).toHaveLength(1);
    expect(host.refinery.queue[0].ore).toBe('copper');
    expect(host.refinery.queue[0].remainingMs).toBe(9000);
    expect(discoverProduct).toHaveBeenCalledWith('bar_coal');
    expect(discoverProduct).toHaveBeenCalledWith('bar_iron');
  });

  it('routet Montage-Bauteile in player.components und Handelsgüter in depot.products', () => {
    const host: RefineryHostLike = {
      refinery: {
        lastTimestamp: 0,
        furnaceTier: 1,
        machineTier: 1,
        smeltSlots: 1,
        craftSlots: 2,
        queue: [
          { isProduct: true, productId: 'iron_tube', durationMs: 10000, remainingMs: 4000 },
          { isProduct: true, productId: 'steel_beam', durationMs: 10000, remainingMs: 4000 }
        ]
      },
      depot: { ores: {}, products: {} },
      player: { components: {} }
    };

    const finished = processRefineryTick(host, 5000);
    expect(finished).toBe(2);
    expect(host.player!.components.iron_tube).toBe(1);
    expect(host.depot!.products.steel_beam).toBe(1);
    expect(host.depot!.products.iron_tube).toBeUndefined();
  });

  it('kappt veraltete zu lange Job-Dauern proportional zum neuen Tier in sanitizeRefineryQueueState', () => {
    const refinery = {
      lastTimestamp: 0,
      furnaceTier: 5, // 0.25x -> coal = 2000ms statt 8000ms
      machineTier: 1,
      queue: [{ isProduct: false, ore: 'coal', durationMs: 8000, remainingMs: 4000 }]
    };
    sanitizeRefineryQueueState(refinery);
    expect(refinery.queue[0].durationMs).toBe(2000);
    expect(refinery.queue[0].remainingMs).toBe(1000);
  });

  it('hält fertige Schmelzaufträge bei vollem Depot zurück und schließt sie automatisch ab, sobald Platz frei wird', () => {
    const discoverProduct = vi.fn();
    const depot = { ores: {} as Record<string, number>, products: { bar_coal: 2 } as Record<string, number>, capacity: 2, tier: 1 };
    const host: RefineryHostLike = {
      refinery: {
        lastTimestamp: 1000,
        furnaceTier: 1,
        machineTier: 1,
        smeltSlots: 1,
        craftSlots: 1,
        queue: [
          { isProduct: false, ore: 'iron', durationMs: 10000, remainingMs: 4000 },
          { isProduct: true, productId: 'iron_tube', durationMs: 10000, remainingMs: 4000 }
        ]
      },
      depot,
      player: { components: {}, discoverProduct },
      getDepotCapacity: () => depot.capacity,
      getDepotTotalCount: () =>
        Object.values(depot.ores).reduce((s, v) => s + v, 0) +
        Object.values(depot.products).reduce((s, v) => s + v, 0)
    };

    // Depot ist voll (2/2): Schmelzauftrag bleibt bei remainingMs=0 mit waitingForDepot=true stehen;
    // Bauteil-Fertigung (player.components) läuft unbeeinträchtigt durch.
    const finishedWhileFull = processRefineryTick(host, 6000);
    expect(finishedWhileFull).toBe(1);
    expect(host.player!.components.iron_tube).toBe(1);
    expect(depot.products.bar_iron).toBeUndefined();
    expect(host.refinery.queue).toHaveLength(1);
    expect(host.refinery.queue[0].ore).toBe('iron');
    expect(host.refinery.queue[0].remainingMs).toBe(0);
    expect(host.refinery.queue[0].waitingForDepot).toBe(true);
    expect(host.refinery.depotFullBlocked).toBe(true);

    // Platz im Depot freimachen (1/2) -> nächster Tick schließt den wartenden Schmelzauftrag ab
    depot.products.bar_coal = 1;
    const finishedAfterFree = processRefineryTick(host, 6200);
    expect(finishedAfterFree).toBe(1);
    expect(depot.products.bar_iron).toBe(1);
    expect(host.refinery.queue).toHaveLength(0);
    expect(host.refinery.depotFullBlocked).toBe(false);
    expect(discoverProduct).toHaveBeenCalledWith('bar_iron');
  });

  it('nutzt bei aktiver Mars-Präsenz die Erd-Depot-Kapazität', () => {
    let marsCap = 250;
    let marsUsed = 250;
    let earthCap = 10;
    let earthUsed = 0;
    const host: RefineryHostLike = {
      refinery: {
        lastTimestamp: 0,
        furnaceTier: 1,
        machineTier: 1,
        smeltSlots: 1,
        craftSlots: 1,
        queue: [{ isProduct: false, ore: 'coal', durationMs: 1000, remainingMs: 1000 }]
      },
      depot: { ores: {}, products: {} },
      player: { components: {} },
      getDepotCapacity: () => marsCap,
      getDepotTotalCount: () => marsUsed,
      getDepotCapacityFor: (planet) => (planet === 'earth' ? earthCap : marsCap),
      getDepotTotalCountFor: (planet) => (planet === 'earth' ? earthUsed : marsUsed)
    };

    // Mars-Depot ist voll, Erd-Depot leer -> Erd-Schmelzauftrag muss trotzdem fertig werden.
    const finished = processRefineryTick(host, 2000);
    expect(finished).toBe(1);
    expect(host.depot!.products.bar_coal).toBe(1);
    expect(host.refinery.queue).toHaveLength(0);

    // Erd-Depot ist voll, Mars-Depot leer -> darf Erd-Kapazität nicht überschreiten.
    earthCap = 1;
    earthUsed = 1;
    marsCap = 250;
    marsUsed = 0;
    host.refinery.lastTimestamp = 2000;
    host.refinery.queue = [{ isProduct: false, ore: 'iron', durationMs: 1000, remainingMs: 500 }];
    const blocked = processRefineryTick(host, 3000);
    expect(blocked).toBe(0);
    expect(host.depot!.products.bar_iron).toBeUndefined();
    expect(host.refinery.queue[0].waitingForDepot).toBe(true);
  });

  it('hält Handelsgüter-Fertigung bei vollem Depot zurück, Bauteile laufen weiter', () => {
    const depot = {
      ores: {} as Record<string, number>,
      products: { bar_coal: 1 } as Record<string, number>,
      capacity: 1,
      tier: 1
    };
    const host: RefineryHostLike = {
      refinery: {
        lastTimestamp: 0,
        furnaceTier: 1,
        machineTier: 1,
        smeltSlots: 1,
        craftSlots: 2,
        queue: [
          { isProduct: true, productId: 'steel_beam', durationMs: 1000, remainingMs: 1000 },
          { isProduct: true, productId: 'iron_tube', durationMs: 1000, remainingMs: 1000 }
        ]
      },
      depot,
      player: { components: {} },
      getDepotCapacity: () => depot.capacity,
      getDepotTotalCount: () =>
        Object.values(depot.ores).reduce((s, v) => s + v, 0) +
        Object.values(depot.products).reduce((s, v) => s + v, 0)
    };

    const finishedWhileFull = processRefineryTick(host, 1000);
    expect(finishedWhileFull).toBe(1);
    expect(host.player!.components.iron_tube).toBe(1);
    expect(depot.products.steel_beam).toBeUndefined();
    expect(host.refinery.queue).toHaveLength(1);
    expect(host.refinery.queue[0].productId).toBe('steel_beam');
    expect(host.refinery.queue[0].remainingMs).toBe(0);
    expect(host.refinery.queue[0].waitingForDepot).toBe(true);
    expect(host.refinery.depotFullBlocked).toBe(true);

    // Platz freigeben -> Handelsgut wird beim nächsten Tick eingelagert.
    depot.products.bar_coal = 0;
    const finishedAfterFree = processRefineryTick(host, 1200);
    expect(finishedAfterFree).toBe(1);
    expect(depot.products.steel_beam).toBe(1);
    expect(host.refinery.queue).toHaveLength(0);
    expect(host.refinery.depotFullBlocked).toBe(false);
  });
});
