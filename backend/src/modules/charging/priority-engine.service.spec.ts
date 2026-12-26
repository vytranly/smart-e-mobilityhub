import { PriorityEngineService } from './priority-engine.service';

describe('PriorityEngineService', () => {
  const engine = new PriorityEngineService({} as never);

  it('gives low battery (<15%) +20 bonus in S_battery', () => {
    const now = new Date();
    const score10 = engine.computeScoreSync({
      batteryPct: 10,
      ownershipType: 'SHARED',
      isVip: false,
      requestedAt: now,
      hasUpcomingReservation: false,
      isHubLowFleet: false,
    });
    const score20 = engine.computeScoreSync({
      batteryPct: 20,
      ownershipType: 'SHARED',
      isVip: false,
      requestedAt: now,
      hasUpcomingReservation: false,
      isHubLowFleet: false,
    });
    expect(score10).toBeGreaterThan(score20);
  });

  it('preserves VIP bonus and +30 fault recovery bonus, capped at 130', () => {
    const now = new Date();
    const basePrivate = engine.computeScoreSync({
      batteryPct: 50,
      ownershipType: 'PRIVATE',
      isVip: false,
      requestedAt: now,
      hasUpcomingReservation: false,
      isHubLowFleet: false,
      bonusPriority: 0,
    });
    const vipFaultRecovered = engine.computeScoreSync({
      batteryPct: 50,
      ownershipType: 'PRIVATE',
      isVip: true,
      requestedAt: now,
      hasUpcomingReservation: false,
      isHubLowFleet: false,
      bonusPriority: 30,
    });
    expect(vipFaultRecovered).toBeCloseTo(basePrivate + 0.15 * 20 + 30, 3);

    const capped = engine.computeScoreSync({
      batteryPct: 5,
      ownershipType: 'SHARED',
      isVip: false,
      requestedAt: new Date(Date.now() - 120 * 60000),
      hasUpcomingReservation: true,
      isHubLowFleet: true,
      bonusPriority: 60,
    });
    expect(capped).toBe(130);
  });
});
