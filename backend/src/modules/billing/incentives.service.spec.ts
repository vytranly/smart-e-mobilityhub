import { BadRequestException } from '@nestjs/common';
import { IncentivesService } from './incentives.service';

describe('IncentivesService', () => {
  const mockPrisma = {
    incentive_rules: {
      findMany: jest.fn(),
    },
  };
  const service = new IncentivesService(mockPrisma as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('validates RETURN_LOW_HUB and OFF_PEAK_CHARGE condition_json via Zod', () => {
    expect(service.validateConditionJson('RETURN_LOW_HUB', { max_occupancy_pct: 30 })).toEqual({
      max_occupancy_pct: 30,
    });
    expect(() => service.validateConditionJson('RETURN_LOW_HUB', {})).toThrow(BadRequestException);
    expect(() => service.validateConditionJson('RETURN_LOW_HUB', { max_occupancy_pct: 150 })).toThrow(
      BadRequestException,
    );

    expect(service.validateConditionJson('OFF_PEAK_CHARGE', { start_hour: 22, end_hour: 6 })).toEqual({
      start_hour: 22,
      end_hour: 6,
    });
    expect(() => service.validateConditionJson('OFF_PEAK_CHARGE', { start_hour: 22, end_hour: 22 })).toThrow(
      BadRequestException,
    );
  });

  it('evaluates overnight OFF_PEAK_CHARGE (22h-06h UTC+7) and caps discount at 50%', async () => {
    mockPrisma.incentive_rules.findMany.mockResolvedValue([
      { id: 1n, rule_name: 'OffPeak 1', discount_pct: 35, reward_points: 10, condition_json: { start_hour: 22, end_hour: 6 } },
      { id: 2n, rule_name: 'OffPeak 2', discount_pct: 30, reward_points: 5, condition_json: { start_hour: 22, end_hour: 6 } },
    ]);

    // 16:00 UTC = 23:00 VN (UTC+7) -> inside 22..06
    const vn23 = new Date('2026-12-26T16:00:00.000Z');
    const resMatch = await service.evaluateChargingIncentives(undefined, vn23);
    expect(resMatch.discount_pct).toBe(50);
    expect(resMatch.bonus_points).toBe(15);

    // 07:00 UTC = 14:00 VN -> outside 22..06
    const vn14 = new Date('2026-12-26T07:00:00.000Z');
    const resNoMatch = await service.evaluateChargingIncentives(undefined, vn14);
    expect(resNoMatch.discount_pct).toBe(0);
    expect(resNoMatch.bonus_points).toBe(0);
  });
});
