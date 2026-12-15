import { Injectable, NotFoundException } from '@nestjs/common';
import { incentive_rules, Prisma } from '@prisma/client';
import { BILLING_CONSTANTS } from '../../common/constants/business.constants';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateIncentiveRuleDto } from './dto/create-incentive-rule.dto';
import { UpdateIncentiveRuleDto } from './dto/update-incentive-rule.dto';

export interface IncentiveEvaluationResult {
  discount_pct: number;
  bonus_points: number;
  applied_rules: Array<{ id: string; rule_name: string; discount_pct: number; reward_points: number }>;
}

const VN_UTC_OFFSET_HOURS = 7;

@Injectable()
export class IncentivesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(onlyActive = false) {
    return this.prisma.incentive_rules.findMany({
      where: onlyActive ? { is_active: true } : undefined,
      orderBy: { created_at: 'desc' },
    });
  }

  async create(dto: CreateIncentiveRuleDto) {
    return this.prisma.incentive_rules.create({
      data: {
        rule_name: dto.rule_name,
        rule_type: dto.rule_type,
        condition_json: dto.condition_json as Prisma.InputJsonValue,
        reward_points: dto.reward_points ?? 0,
        discount_pct: dto.discount_pct ?? 0,
        is_active: dto.is_active ?? true,
      },
    });
  }

  async update(id: bigint, dto: UpdateIncentiveRuleDto) {
    const existing = await this.prisma.incentive_rules.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy luật khuyến khích.');

    return this.prisma.incentive_rules.update({
      where: { id },
      data: {
        ...(dto.rule_name !== undefined && { rule_name: dto.rule_name }),
        ...(dto.condition_json !== undefined && { condition_json: dto.condition_json as Prisma.InputJsonValue }),
        ...(dto.reward_points !== undefined && { reward_points: dto.reward_points }),
        ...(dto.discount_pct !== undefined && { discount_pct: dto.discount_pct }),
        ...(dto.is_active !== undefined && { is_active: dto.is_active }),
      },
    });
  }

  /** Hàm dùng chung để lọc và cộng dồn ưu đãi từ danh sách incentive_rules */
  private evaluateRules(
    rules: incentive_rules[],
    isMatch: (cond: Record<string, unknown>) => boolean,
  ): IncentiveEvaluationResult {
    let totalDiscount = 0;
    let totalBonusPoints = 0;
    const applied: IncentiveEvaluationResult['applied_rules'] = [];

    for (const rule of rules) {
      const cond = (rule.condition_json ?? {}) as Record<string, unknown>;
      if (!isMatch(cond)) continue;

      const dPct = Number(rule.discount_pct);
      totalDiscount += dPct;
      totalBonusPoints += rule.reward_points;
      applied.push({
        id: rule.id.toString(),
        rule_name: rule.rule_name,
        discount_pct: dPct,
        reward_points: rule.reward_points,
      });
    }

    return {
      discount_pct: Math.min(BILLING_CONSTANTS.MAX_DISCOUNT_PCT, totalDiscount),
      bonus_points: totalBonusPoints,
      applied_rules: applied,
    };
  }

  /** Đánh giá luật RETURN_LOW_HUB dựa trên tỷ lệ lấp đầy & số xe sẵn sàng của Hub trả xe */
  async evaluateTripIncentives(
    tx: Prisma.TransactionClient | undefined,
    endHubId: bigint,
  ): Promise<IncentiveEvaluationResult> {
    const db = tx ?? this.prisma;
    const [hub, totalVehiclesAtHub, availableShared, rules] = await Promise.all([
      db.hubs.findUnique({ where: { id: endHubId } }),
      db.vehicles.count({ where: { current_hub_id: endHubId } }),
      db.vehicles.count({ where: { current_hub_id: endHubId, ownership_type: 'SHARED', status: 'AVAILABLE' } }),
      db.incentive_rules.findMany({ where: { rule_type: 'RETURN_LOW_HUB', is_active: true } }),
    ]);

    if (!hub || rules.length === 0) {
      return { discount_pct: 0, bonus_points: 0, applied_rules: [] };
    }

    const occupancyPct = hub.max_parking_capacity > 0 ? (totalVehiclesAtHub / hub.max_parking_capacity) * 100 : 0;

    return this.evaluateRules(rules, (cond) => {
      const matchOccupancy =
        typeof cond.max_occupancy_pct === 'number' ? occupancyPct <= cond.max_occupancy_pct : false;
      const matchAvailable =
        typeof cond.max_available_vehicles === 'number' ? availableShared <= cond.max_available_vehicles : false;
      return matchOccupancy || matchAvailable;
    });
  }

  /** Đánh giá luật OFF_PEAK_CHARGE theo giờ Việt Nam (UTC+7) */
  async evaluateChargingIncentives(
    tx: Prisma.TransactionClient | undefined,
    startedAt: Date,
  ): Promise<IncentiveEvaluationResult> {
    const db = tx ?? this.prisma;
    const rules = await db.incentive_rules.findMany({
      where: { rule_type: 'OFF_PEAK_CHARGE', is_active: true },
    });

    if (rules.length === 0) {
      return { discount_pct: 0, bonus_points: 0, applied_rules: [] };
    }

    const vnHour = (startedAt.getUTCHours() + VN_UTC_OFFSET_HOURS) % 24;

    return this.evaluateRules(rules, (cond) => {
      const startHour = typeof cond.start_hour === 'number' ? cond.start_hour : -1;
      const endHour = typeof cond.end_hour === 'number' ? cond.end_hour : -1;
      if (startHour < 0 || endHour < 0) return false;

      return startHour < endHour
        ? vnHour >= startHour && vnHour < endHour
        : vnHour >= startHour || vnHour < endHour;
    });
  }

  async previewHubReturnIncentive(hubId: bigint) {
    const evaluation = await this.evaluateTripIncentives(undefined, hubId);
    return {
      hub_id: hubId.toString(),
      ...evaluation,
    };
  }
}