import { describe, it, expect, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../../core/SoundEffects.js', () => ({
  soundFx: {
    stopAllLoops: vi.fn(),
    playClick: vi.fn(),
    playError: vi.fn(),
    playPurchase: vi.fn(),
    playUpgrade: vi.fn()
  }
}));

import { BaseSystem } from '../../core/BaseSystem.js';
import {
  getResearchDurationSec,
  getResearchDepotTarget,
  formatResearchDuration
} from './LabAndBuildModal.js';

describe('Tech-Labor zeitgesteuerte Forschung & Dr. E. H. Moment E-Mails', () => {
  it('berechnet gestaffelte Forschungszeiten von 2 min bis 2h für Fahrzeugmodule und Infrastruktur', () => {
    expect(getResearchDurationSec('tank', 2)).toBe(120);
    expect(getResearchDurationSec('drill', 8)).toBe(3600);
    expect(getResearchDurationSec('hull', 10)).toBe(7200);

    expect(getResearchDurationSec('tnt', 1)).toBe(120);
    expect(getResearchDurationSec('station_tube', 3)).toBe(1200);
    expect(getResearchDurationSec('tnt', 5)).toBe(5400);

    expect(formatResearchDuration(45)).toBe('45s');
    expect(formatResearchDuration(120)).toBe('2:00');
    expect(formatResearchDuration(3600)).toBe('1h');
    expect(formatResearchDuration(3665)).toBe('1:01:05');
    expect(formatResearchDuration(7200)).toBe('2h');
  });

  it('ordnet jeden Forschungs-Track dem richtigen Depot-Tab und Scroll-Ziel zu', () => {
    expect(getResearchDepotTarget('tank')).toEqual({ depotTab: 'upgrades', scrollTargetId: 'depot-card-tank' });
    expect(getResearchDepotTarget('sensor')).toEqual({ depotTab: 'upgrades', scrollTargetId: 'depot-card-sensor' });
    expect(getResearchDepotTarget('station_tube')).toEqual({ depotTab: 'shop', scrollTargetId: 'depot-card-station_tube' });
    expect(getResearchDepotTarget('station_fuel')).toEqual({ depotTab: 'shop', scrollTargetId: 'depot-card-station_fuel' });
    expect(getResearchDepotTarget('tnt')).toEqual({ depotTab: 'shop', scrollTargetId: 'depot-item-dynamite' });
    expect(getResearchDepotTarget('emergency_gear')).toEqual({ depotTab: 'shop', scrollTargetId: 'depot-item-fuel_canister' });
    expect(getResearchDepotTarget('repeater')).toEqual({ depotTab: 'shop', scrollTargetId: 'depot-item-vein_repeater' });
  });

  it('schließt abgelaufene Forschungsaufträge ab, schaltet die Stufe frei und erzeugt eine Mail von Dr. E. H. Moment', () => {
    const emit = vi.fn();
    const hudUpdate = vi.fn();
    const bs = Object.create(BaseSystem.prototype) as any;
    bs.scene = {
      events: { emit },
      hud: { update: hudUpdate }
    };
    bs.updateBuildingVisuals = vi.fn();
    bs.player = {
      researchedTankTier: 1,
      researchedTnt: 0,
      activeResearchJobs: [
        {
          trackId: 'tank',
          targetTier: 2,
          tierName: 'Hochdruck-Tank',
          stat: '140 L',
          startedAt: 1000,
          endsAt: 16000,
          depotTab: 'upgrades',
          scrollTargetId: 'depot-card-tank',
          planet: 'earth'
        },
        {
          trackId: 'tnt',
          targetTier: 1,
          tierName: 'Dynamit-Sprengsatz Stufe 1',
          stat: '3x3 Feld',
          startedAt: 1000,
          endsAt: 25000,
          depotTab: 'shop',
          scrollTargetId: 'depot-item-dynamite',
          planet: 'earth'
        }
      ],
      researchMails: [],
      mailReceivedAt: {}
    };

    // Vor Ablauf passiert nichts
    expect(bs.processResearch(15999)).toBe(0);
    expect(bs.player.researchedTankTier).toBe(1);
    expect(bs.player.researchMails).toHaveLength(0);

    // Nach Ablauf des ersten Jobs wird nur Tank T2 freigeschaltet + Mail erstellt
    expect(bs.processResearch(16000)).toBe(1);
    expect(bs.player.researchedTankTier).toBe(2);
    expect(bs.player.researchedTnt).toBe(0);
    expect(bs.player.activeResearchJobs).toHaveLength(1);
    expect(bs.player.researchMails).toHaveLength(1);
    expect(bs.player.researchMails[0]).toMatchObject({
      trackId: 'tank',
      targetTier: 2,
      tierName: 'Hochdruck-Tank',
      depotTab: 'upgrades',
      scrollTargetId: 'depot-card-tank'
    });
    expect(emit).toHaveBeenCalledWith(
      'notify',
      expect.stringContaining('Dr. E. H. Moment')
    );

    // Nach Ablauf des zweiten Jobs wird TNT Stufe 1 freigeschaltet + zweite Mail erstellt
    expect(bs.processResearch(25000)).toBe(1);
    expect(bs.player.researchedTnt).toBe(1);
    expect(bs.player.activeResearchJobs).toHaveLength(0);
    expect(bs.player.researchMails).toHaveLength(2);
    expect(bs.player.researchMails[0]).toMatchObject({
      trackId: 'tnt',
      targetTier: 1,
      depotTab: 'shop',
      scrollTargetId: 'depot-item-dynamite'
    });
  });
});
