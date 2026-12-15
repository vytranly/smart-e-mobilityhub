import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CHARGING_CONSTANTS, OPERATIONS_CONSTANTS } from '../../common/constants/business.constants';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RunSimulationDto } from './dto/run-simulation.dto';

export interface HubSnapshot {
  hub_id: string;
  name: string;
  hub_type: string;
  max_parking_capacity: number;
  warning_threshold_pct: number;
  total_vehicles: number;
  available_shared_vehicles: number;
  total_chargers: number;
  available_chargers: number;
  charging_queue_len: number;
  occupancy_pct: number;
}

export interface Recommendation {
  type: 'REDISTRIBUTE_IN' | 'REDISTRIBUTE_OUT' | 'REDIRECT_USERS' | 'ADJUST_CHARGING_SCHEDULE';
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  detail: string;
  suggested_hub_id?: string;
  suggested_hub_name?: string;
  suggested_vehicle_count?: number;
}

@Injectable()
export class SimulationService {
  constructor(private readonly prisma: PrismaService) {}

  /** Chụp trạng thái hiện tại của toàn mạng lưới Hub (Read-only, không ghi DB) */
  private async captureNetworkSnapshot(): Promise<HubSnapshot[]> {
    const [hubs, vehicleGroups, chargerGroups, queuedSessions] = await Promise.all([
      this.prisma.hubs.findMany({ where: { status: 'ACTIVE' }, orderBy: { id: 'asc' } }),
      this.prisma.vehicles.groupBy({
        by: ['current_hub_id', 'status', 'ownership_type'],
        _count: { _all: true },
      }),
      this.prisma.charging_points.groupBy({
        by: ['hub_id', 'status'],
        _count: { _all: true },
      }),
      this.prisma.charging_sessions.findMany({
        where: { status: 'QUEUED' },
        select: { vehicles: { select: { current_hub_id: true } } },
      }),
    ]);

    const vMap = new Map<bigint, { total: number; sharedAvailable: number }>();
    for (const g of vehicleGroups) {
      if (g.current_hub_id === null) continue;
      const cur = vMap.get(g.current_hub_id) ?? { total: 0, sharedAvailable: 0 };
      cur.total += g._count._all;
      if (g.ownership_type === 'SHARED' && g.status === 'AVAILABLE') {
        cur.sharedAvailable += g._count._all;
      }
      vMap.set(g.current_hub_id, cur);
    }

    const cMap = new Map<bigint, { total: number; available: number }>();
    for (const g of chargerGroups) {
      const cur = cMap.get(g.hub_id) ?? { total: 0, available: 0 };
      cur.total += g._count._all;
      if (g.status === 'AVAILABLE') cur.available += g._count._all;
      cMap.set(g.hub_id, cur);
    }

    const qMap = new Map<bigint, number>();
    for (const s of queuedSessions) {
      const hId = s.vehicles.current_hub_id;
      if (hId !== null) qMap.set(hId, (qMap.get(hId) ?? 0) + 1);
    }

    return hubs.map((h) => {
      const v = vMap.get(h.id) ?? { total: 0, sharedAvailable: 0 };
      const c = cMap.get(h.id) ?? { total: 0, available: 0 };
      const qLen = qMap.get(h.id) ?? 0;
      const occupancyPct =
        h.max_parking_capacity > 0
          ? Number(((v.total / h.max_parking_capacity) * 100).toFixed(2))
          : 0;

      return {
        hub_id: h.id.toString(),
        name: h.name,
        hub_type: h.hub_type,
        max_parking_capacity: h.max_parking_capacity,
        warning_threshold_pct: h.warning_threshold_pct,
        total_vehicles: v.total,
        available_shared_vehicles: v.sharedAvailable,
        total_chargers: c.total,
        available_chargers: c.available,
        charging_queue_len: qLen,
        occupancy_pct: occupancyPct,
      };
    });
  }

  /** Chạy mô phỏng What-if trên snapshot và sinh đề xuất điều phối */
  async runSimulation(operatorId: bigint, dto: RunSimulationDto) {
    const snapshot = await this.captureNetworkSnapshot();
    const targetHub = snapshot.find((h) => h.hub_id === dto.target_hub_id);
    if (!targetHub) {
      throw new NotFoundException('Không tìm thấy Hub đang hoạt động với target_hub_id đã chọn.');
    }

    const extraArrivals = dto.extra_arrivals ?? 0;
    const extraDepartures = dto.extra_departures ?? 0;
    const extraChargeReq = dto.extra_charge_requests ?? 0;
    const faultyChargers = dto.faulty_chargers_count ?? 0;
    const forceFull = dto.force_hub_full ?? false;

    // 1. Tính trạng thái sau mô phỏng tại Target Hub
    const fulfilledDepartures = Math.min(targetHub.available_shared_vehicles, extraDepartures);
    const unmetRentalDemand = Math.max(0, extraDepartures - targetHub.available_shared_vehicles);
    const projectedAvailableVehicles = Math.max(0, targetHub.available_shared_vehicles - fulfilledDepartures);

    const rawProjectedVehicles = forceFull
      ? targetHub.max_parking_capacity + extraArrivals
      : Math.max(0, targetHub.total_vehicles + extraArrivals - fulfilledDepartures);

    const overflowVehicles = Math.max(0, rawProjectedVehicles - targetHub.max_parking_capacity);
    const projectedOccupancyPct =
      targetHub.max_parking_capacity > 0
        ? Number(((Math.min(rawProjectedVehicles, targetHub.max_parking_capacity) / targetHub.max_parking_capacity) * 100).toFixed(2))
        : 0;

    const projectedWorkingChargers = Math.max(0, targetHub.total_chargers - faultyChargers);
    const projectedAvailableChargers = Math.max(0, targetHub.available_chargers - faultyChargers);
    const projectedQueueLen = targetHub.charging_queue_len + extraChargeReq + (faultyChargers > 0 ? Math.min(faultyChargers, targetHub.total_chargers - targetHub.available_chargers) : 0);

    const estimatedChargeWaitMin =
      projectedWorkingChargers > 0
        ? Math.ceil(projectedQueueLen / projectedWorkingChargers) * CHARGING_CONSTANTS.ESTIMATED_WAIT_MIN_PER_SLOT
        : projectedQueueLen > 0
          ? 999
          : 0;

    // 2. Tính tỷ lệ đáp ứng dịch vụ (Service Level %) & Mức độ ảnh hưởng
    const totalDemand = extraDepartures + extraArrivals + extraChargeReq;
    const unmetTotal = unmetRentalDemand + overflowVehicles + (projectedWorkingChargers === 0 ? extraChargeReq : 0);
    const serviceLevelPct =
      totalDemand > 0 ? Number((Math.max(0, 1 - unmetTotal / totalDemand) * 100).toFixed(1)) : 100;

    const isOverloaded = projectedOccupancyPct >= targetHub.warning_threshold_pct || overflowVehicles > 0;
    const isLowFleet = projectedAvailableVehicles <= OPERATIONS_CONSTANTS.LOW_FLEET_AVAILABLE_THRESHOLD || unmetRentalDemand > 0;
    const isChargingCongested =
      projectedWorkingChargers === 0 && projectedQueueLen > 0
        ? true
        : projectedQueueLen > Math.max(1, projectedWorkingChargers) * OPERATIONS_CONSTANTS.CHARGING_CONGESTION_MULTIPLIER;

    let impactLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW';
    if (serviceLevelPct < 50 || (isOverloaded && isChargingCongested)) impactLevel = 'CRITICAL';
    else if (serviceLevelPct < 75 || overflowVehicles > 0 || unmetRentalDemand >= 5) impactLevel = 'HIGH';
    else if (isOverloaded || isLowFleet || isChargingCongested) impactLevel = 'MEDIUM';

    // 3. Sinh các phương án điều phối cụ thể từ các Hub khác trong mạng lưới
    const otherHubs = snapshot.filter((h) => h.hub_id !== targetHub.hub_id);
    const recommendations: Recommendation[] = [];

    if (isLowFleet) {
      const needed = Math.max(unmetRentalDemand, 3 - projectedAvailableVehicles);
      const donorHubs = [...otherHubs]
        .filter((h) => h.available_shared_vehicles > 3)
        .sort((a, b) => b.available_shared_vehicles - a.available_shared_vehicles);

      if (donorHubs.length > 0) {
        const bestDonor = donorHubs[0];
        const transferable = Math.min(needed, bestDonor.available_shared_vehicles - 2);
        recommendations.push({
          type: 'REDISTRIBUTE_IN',
          priority: 'HIGH',
          title: `Điều chuyển ${transferable} xe từ ${bestDonor.name} về ${targetHub.name}`,
          detail: `Đáp ứng nhu cầu thuê tăng đột biến (thiếu ${unmetRentalDemand} xe). ${bestDonor.name} hiện còn dư ${bestDonor.available_shared_vehicles} xe sẵn sàng.`,
          suggested_hub_id: bestDonor.hub_id,
          suggested_hub_name: bestDonor.name,
          suggested_vehicle_count: transferable,
        });
      }
    }

    if (isOverloaded) {
      const receiverHubs = [...otherHubs]
        .filter((h) => h.occupancy_pct < h.warning_threshold_pct - 10)
        .sort((a, b) => a.occupancy_pct - b.occupancy_pct);

      if (receiverHubs.length > 0) {
        const bestReceiver = receiverHubs[0];
        const freeSlots = Math.max(0, bestReceiver.max_parking_capacity - bestReceiver.total_vehicles);
        const moveOutCount = Math.max(overflowVehicles, Math.ceil(targetHub.max_parking_capacity * 0.15));

        recommendations.push({
          type: 'REDISTRIBUTE_OUT',
          priority: 'HIGH',
          title: `Giải tỏa ${Math.min(moveOutCount, freeSlots)} xe sang ${bestReceiver.name}`,
          detail: `${targetHub.name} đạt ${projectedOccupancyPct}% sức chứa (tràn ${overflowVehicles} xe). ${bestReceiver.name} còn trống ${freeSlots} chỗ (${bestReceiver.occupancy_pct}%).`,
          suggested_hub_id: bestReceiver.hub_id,
          suggested_hub_name: bestReceiver.name,
          suggested_vehicle_count: Math.min(moveOutCount, freeSlots),
        });

        recommendations.push({
          type: 'REDIRECT_USERS',
          priority: 'MEDIUM',
          title: `Điều hướng sinh viên trả xe sang ${bestReceiver.name}`,
          detail: `Bật ưu đãi RETURN_LOW_HUB cho ${bestReceiver.name} để giảm áp lực đỗ xe tại ${targetHub.name}.`,
          suggested_hub_id: bestReceiver.hub_id,
          suggested_hub_name: bestReceiver.name,
        });
      }
    }

    if (isChargingCongested || faultyChargers > 0) {
      const altChargerHub = [...otherHubs]
        .filter((h) => h.available_chargers > 0)
        .sort((a, b) => b.available_chargers - a.available_chargers)[0];

      recommendations.push({
        type: 'ADJUST_CHARGING_SCHEDULE',
        priority: projectedWorkingChargers === 0 ? 'HIGH' : 'MEDIUM',
        title: 'Kích hoạt Peak Shaving (mục tiêu 80%) & tái điều phối hàng đợi sạc',
        detail:
          `Hàng đợi sạc dự kiến ${projectedQueueLen} xe, thời gian chờ ~${estimatedChargeWaitMin} phút.` +
          (altChargerHub
            ? ` Có thể hướng xe cá nhân sang ${altChargerHub.name} (còn ${altChargerHub.available_chargers} trụ trống).`
            : ''),
        ...(altChargerHub && {
          suggested_hub_id: altChargerHub.hub_id,
          suggested_hub_name: altChargerHub.name,
        }),
      });
    }

    const resultMetrics = {
      target_hub_id: targetHub.hub_id,
      target_hub_name: targetHub.name,
      impact_level: impactLevel,
      service_level_pct: serviceLevelPct,
      before: {
        occupancy_pct: targetHub.occupancy_pct,
        available_vehicles: targetHub.available_shared_vehicles,
        available_chargers: targetHub.available_chargers,
        charging_queue_len: targetHub.charging_queue_len,
      },
      after: {
        occupancy_pct: projectedOccupancyPct,
        overflow_vehicles: overflowVehicles,
        available_vehicles: projectedAvailableVehicles,
        unmet_rental_demand: unmetRentalDemand,
        working_chargers: projectedWorkingChargers,
        available_chargers: projectedAvailableChargers,
        charging_queue_len: projectedQueueLen,
        estimated_charge_wait_min: estimatedChargeWaitMin,
      },
      flags: {
        is_overloaded: isOverloaded,
        is_low_fleet: isLowFleet,
        is_charging_congested: isChargingCongested,
      },
    };

    const inputParameters = {
      target_hub_id: dto.target_hub_id,
      extra_arrivals: extraArrivals,
      extra_departures: extraDepartures,
      extra_charge_requests: extraChargeReq,
      faulty_chargers_count: faultyChargers,
      force_hub_full: forceFull,
    };

    if (dto.save_scenario === false) {
      return {
        saved: false,
        scenario_name: dto.scenario_name,
        input_parameters: inputParameters,
        result_metrics: resultMetrics,
        recommendations,
      };
    }

    const saved = await this.prisma.simulation_scenarios.create({
      data: {
        operator_id: operatorId,
        scenario_name: dto.scenario_name,
        base_snapshot: snapshot as unknown as Prisma.InputJsonValue,
        input_parameters: inputParameters as unknown as Prisma.InputJsonValue,
        result_metrics: resultMetrics as unknown as Prisma.InputJsonValue,
        recommendations: recommendations as unknown as Prisma.InputJsonValue,
      },
    });

    return { saved: true, ...saved };
  }

  async findAll() {
    return this.prisma.simulation_scenarios.findMany({
      include: {
        users: { select: { id: true, full_name: true, phone: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 30,
    });
  }

  async findOne(id: bigint) {
    const scenario = await this.prisma.simulation_scenarios.findUnique({
      where: { id },
      include: {
        users: { select: { id: true, full_name: true, phone: true } },
      },
    });
    if (!scenario) throw new NotFoundException('Không tìm thấy kịch bản mô phỏng.');
    return scenario;
  }

  async remove(id: bigint) {
    const existing = await this.prisma.simulation_scenarios.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Không tìm thấy kịch bản mô phỏng.');
    await this.prisma.simulation_scenarios.delete({ where: { id } });
    return { deleted: true };
  }
}