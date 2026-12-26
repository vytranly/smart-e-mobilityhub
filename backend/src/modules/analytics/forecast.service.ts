import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../common/prisma/prisma.service';

interface HistoricalSlotRow {
  hub_id: bigint;
  dow_vn: number;
  hour_vn: number;
  weeks_ago: number;
  cnt: bigint;
}

const WEEK_WEIGHTS = [0.4, 0.3, 0.2, 0.1] as const;

@Injectable()
export class ForecastService {
  private readonly logger = new Logger(ForecastService.name);
  private isGenerating = false;

  constructor(private readonly prisma: PrismaService) {}

  /** Hàm thuần tính trung bình trượt có trọng số 4 tuần cùng thứ & khung giờ */
  computeWeightedMovingAverage(weeklyCounts: [number, number, number, number]): number {
    let weightedSum = 0;
    for (let i = 0; i < WEEK_WEIGHTS.length; i++) {
      weightedSum += (weeklyCounts[i] ?? 0) * WEEK_WEIGHTS[i];
    }
    return Math.round(weightedSum);
  }

  private buildLookupMap(rows: HistoricalSlotRow[]): Map<string, [number, number, number, number]> {
    const map = new Map<string, [number, number, number, number]>();
    for (const r of rows) {
      const weekIdx = Math.min(3, Math.max(0, r.weeks_ago));
      const key = `${r.hub_id.toString()}:${r.dow_vn}:${r.hour_vn}`;
      const arr = map.get(key) ?? [0, 0, 0, 0];
      arr[weekIdx] += Number(r.cnt);
      map.set(key, arr);
    }
    return map;
  }

  @Cron('0 0 * * * *')
  async handleHourlyForecastCron() {
    if (this.isGenerating) {
      this.logger.warn('Bỏ qua Cron Forecast vì lượt trước chưa hoàn tất.');
      return;
    }
    this.isGenerating = true;
    try {
      await this.generateForecasts(24);
    } catch (err) {
      this.logger.error('Lỗi sinh dự báo nhu cầu:', err);
    } finally {
      this.isGenerating = false;
    }
  }

  async generateForecasts(hours = 24) {
    const safeHours = Math.min(Math.max(1, hours), 168);
    const now = new Date();
    const fourWeeksAgo = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000);

    const [hubs, depRows, arrRows, chargeRows] = await Promise.all([
      this.prisma.hubs.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true } }),
      this.prisma.$queryRaw<HistoricalSlotRow[]>`
        SELECT start_hub_id AS hub_id,
               EXTRACT(DOW FROM (start_time AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS dow_vn,
               EXTRACT(HOUR FROM (start_time AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS hour_vn,
               LEAST(3, GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (${now} - start_time)) / 604800)))::int AS weeks_ago,
               COUNT(*)::bigint AS cnt
        FROM trips
        WHERE start_time >= ${fourWeeksAgo} AND start_time <= ${now}
        GROUP BY start_hub_id, dow_vn, hour_vn, weeks_ago
      `,
      this.prisma.$queryRaw<HistoricalSlotRow[]>`
        SELECT end_hub_id AS hub_id,
               EXTRACT(DOW FROM (end_time AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS dow_vn,
               EXTRACT(HOUR FROM (end_time AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS hour_vn,
               LEAST(3, GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (${now} - end_time)) / 604800)))::int AS weeks_ago,
               COUNT(*)::bigint AS cnt
        FROM trips
        WHERE end_hub_id IS NOT NULL AND end_time IS NOT NULL
          AND end_time >= ${fourWeeksAgo} AND end_time <= ${now}
        GROUP BY end_hub_id, dow_vn, hour_vn, weeks_ago
      `,
      this.prisma.$queryRaw<HistoricalSlotRow[]>`
        SELECT v.current_hub_id AS hub_id,
               EXTRACT(DOW FROM (cs.requested_at AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS dow_vn,
               EXTRACT(HOUR FROM (cs.requested_at AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS hour_vn,
               LEAST(3, GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (${now} - cs.requested_at)) / 604800)))::int AS weeks_ago,
               COUNT(*)::bigint AS cnt
        FROM charging_sessions cs
        JOIN vehicles v ON v.id = cs.vehicle_id
        WHERE v.current_hub_id IS NOT NULL
          AND cs.requested_at >= ${fourWeeksAgo} AND cs.requested_at <= ${now}
        GROUP BY v.current_hub_id, dow_vn, hour_vn, weeks_ago
      `,
    ]);

    const depMap = this.buildLookupMap(depRows);
    const arrMap = this.buildLookupMap(arrRows);
    const chargeMap = this.buildLookupMap(chargeRows);

    // Làm tròn về đầu giờ kế tiếp
    const baseSlot = new Date(now);
    baseSlot.setMinutes(0, 0, 0);
    baseSlot.setHours(baseSlot.getHours() + 1);

    const rowsToUpsert: Array<{
      hub_id: bigint;
      forecast_slot: Date;
      predicted_arrivals: number;
      predicted_departures: number;
      predicted_charge_demand: number;
    }> = [];

    for (const hub of hubs) {
      for (let h = 0; h < safeHours; h++) {
        const slot = new Date(baseSlot.getTime() + h * 3600 * 1000);
        // Tính thứ & giờ theo UTC+7
        const vnDate = new Date(slot.getTime() + 7 * 3600 * 1000);
        const dowVn = vnDate.getUTCDay();
        const hourVn = vnDate.getUTCHours();
        const key = `${hub.id.toString()}:${dowVn}:${hourVn}`;

        rowsToUpsert.push({
          hub_id: hub.id,
          forecast_slot: slot,
          predicted_arrivals: this.computeWeightedMovingAverage(arrMap.get(key) ?? [0, 0, 0, 0]),
          predicted_departures: this.computeWeightedMovingAverage(depMap.get(key) ?? [0, 0, 0, 0]),
          predicted_charge_demand: this.computeWeightedMovingAverage(chargeMap.get(key) ?? [0, 0, 0, 0]),
        });
      }
    }

    if (rowsToUpsert.length > 0) {
      const jsonPayload = JSON.stringify(
        rowsToUpsert.map((r) => ({
          hub_id: r.hub_id.toString(),
          forecast_slot: r.forecast_slot.toISOString(),
          predicted_arrivals: r.predicted_arrivals,
          predicted_departures: r.predicted_departures,
          predicted_charge_demand: r.predicted_charge_demand,
        })),
      );

      await this.prisma.$executeRaw`
        INSERT INTO demand_forecasts (hub_id, forecast_slot, predicted_arrivals, predicted_departures, predicted_charge_demand)
        SELECT
          (item->>'hub_id')::bigint,
          (item->>'forecast_slot')::timestamptz,
          (item->>'predicted_arrivals')::int,
          (item->>'predicted_departures')::int,
          (item->>'predicted_charge_demand')::int
        FROM jsonb_array_elements(${jsonPayload}::jsonb) AS item
        ON CONFLICT (hub_id, forecast_slot)
        DO UPDATE SET
          predicted_arrivals = EXCLUDED.predicted_arrivals,
          predicted_departures = EXCLUDED.predicted_departures,
          predicted_charge_demand = EXCLUDED.predicted_charge_demand
      `;
    }

    const upserted = rowsToUpsert.length;
    this.logger.log(`Đã sinh/cập nhật ${upserted} bản ghi dự báo cho ${hubs.length} Hub (${safeHours}h).`);
    return { hubs_count: hubs.length, hours: safeHours, upserted, generated_at: new Date() };
  }

  async getForecasts(params: { hubId?: bigint; hours?: number }) {
    const hours = Math.min(Math.max(1, params.hours ?? 24), 168);
    const now = new Date();
    const until = new Date(now.getTime() + hours * 3600 * 1000);

    let rows = await this.prisma.demand_forecasts.findMany({
      where: {
        ...(params.hubId ? { hub_id: params.hubId } : {}),
        forecast_slot: { gte: now, lte: until },
      },
      include: { hubs: { select: { id: true, name: true, hub_type: true } } },
      orderBy: [{ forecast_slot: 'asc' }, { hub_id: 'asc' }],
    });

    if (rows.length === 0) {
      await this.generateForecasts(hours);
      rows = await this.prisma.demand_forecasts.findMany({
        where: {
          ...(params.hubId ? { hub_id: params.hubId } : {}),
          forecast_slot: { gte: now, lte: until },
        },
        include: { hubs: { select: { id: true, name: true, hub_type: true } } },
        orderBy: [{ forecast_slot: 'asc' }, { hub_id: 'asc' }],
      });
    }

    return rows;
  }
}
