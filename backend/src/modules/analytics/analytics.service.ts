import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

export type HeatmapMetric = 'departures' | 'arrivals' | 'charging';

interface RawBucketRow {
  hub_id: bigint;
  hour_vn: number;
  cnt: bigint;
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getHeatmap(params: { metric?: HeatmapMetric; from?: Date; to?: Date }) {
    const metric: HeatmapMetric = params.metric ?? 'departures';
    const to = params.to ?? new Date();
    const from = params.from ?? new Date(to.getTime() - 28 * 24 * 60 * 60 * 1000);

    const hubs = await this.prisma.hubs.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, name: true, hub_type: true },
      orderBy: { id: 'asc' },
    });

    let rows: RawBucketRow[] = [];

    if (metric === 'departures') {
      rows = await this.prisma.$queryRaw<RawBucketRow[]>`
        SELECT start_hub_id AS hub_id,
               EXTRACT(HOUR FROM (start_time AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS hour_vn,
               COUNT(*)::bigint AS cnt
        FROM trips
        WHERE start_time >= ${from} AND start_time <= ${to}
        GROUP BY start_hub_id, hour_vn
      `;
    } else if (metric === 'arrivals') {
      rows = await this.prisma.$queryRaw<RawBucketRow[]>`
        SELECT end_hub_id AS hub_id,
               EXTRACT(HOUR FROM (end_time AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS hour_vn,
               COUNT(*)::bigint AS cnt
        FROM trips
        WHERE end_hub_id IS NOT NULL AND end_time IS NOT NULL
          AND end_time >= ${from} AND end_time <= ${to}
        GROUP BY end_hub_id, hour_vn
      `;
    } else {
      rows = await this.prisma.$queryRaw<RawBucketRow[]>`
        SELECT v.current_hub_id AS hub_id,
               EXTRACT(HOUR FROM (cs.requested_at AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS hour_vn,
               COUNT(*)::bigint AS cnt
        FROM charging_sessions cs
        JOIN vehicles v ON v.id = cs.vehicle_id
        WHERE v.current_hub_id IS NOT NULL
          AND cs.requested_at >= ${from} AND cs.requested_at <= ${to}
        GROUP BY v.current_hub_id, hour_vn
      `;
    }

    const countsMap = new Map<string, number>();
    let maxValue = 0;

    for (const r of rows) {
      const val = Number(r.cnt);
      const key = `${r.hub_id.toString()}:${r.hour_vn}`;
      countsMap.set(key, val);
      if (val > maxValue) maxValue = val;
    }

    const matrix = hubs.map((h) => {
      const hours = Array.from({ length: 24 }, (_, hour) => ({
        hour,
        count: countsMap.get(`${h.id.toString()}:${hour}`) ?? 0,
      }));
      const total = hours.reduce((acc, item) => acc + item.count, 0);
      return {
        hub_id: h.id.toString(),
        hub_name: h.name,
        hub_type: h.hub_type,
        total,
        hours,
      };
    });

    return {
      metric,
      from: from.toISOString(),
      to: to.toISOString(),
      max_value: maxValue,
      matrix,
    };
  }

  async getSummary(days = 7) {
    const to = new Date();
    const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);

    const [tripCount, chargingCount, heatmap, offPeakRows] = await Promise.all([
      this.prisma.trips.count({ where: { start_time: { gte: from, lte: to } } }),
      this.prisma.charging_sessions.count({ where: { requested_at: { gte: from, lte: to } } }),
      this.getHeatmap({ metric: 'departures', from, to }),
      this.prisma.$queryRaw<Array<{ cnt: bigint }>>`
        SELECT COUNT(*)::bigint AS cnt
        FROM charging_sessions
        WHERE requested_at >= ${from} AND requested_at <= ${to}
          AND (
            EXTRACT(HOUR FROM (requested_at AT TIME ZONE 'Asia/Ho_Chi_Minh')) >= 22
            OR EXTRACT(HOUR FROM (requested_at AT TIME ZONE 'Asia/Ho_Chi_Minh')) < 6
          )
      `,
    ]);

    const hourTotals = new Array<number>(24).fill(0);
    let busiestHub: { hub_id: string; hub_name: string; total: number } | null = null;

    for (const row of heatmap.matrix) {
      if (!busiestHub || row.total > busiestHub.total) {
        busiestHub = { hub_id: row.hub_id, hub_name: row.hub_name, total: row.total };
      }
      for (const cell of row.hours) {
        hourTotals[cell.hour] += cell.count;
      }
    }

    let peakHour = 8;
    let peakHourTrips = -1;
    for (let h = 0; h < 24; h++) {
      if (hourTotals[h] > peakHourTrips) {
        peakHourTrips = hourTotals[h];
        peakHour = h;
      }
    }

    const offPeakCount = Number(offPeakRows[0]?.cnt ?? 0n);
    const offPeakRatioPct = chargingCount > 0 ? Number(((offPeakCount / chargingCount) * 100).toFixed(1)) : 0;

    return {
      period_days: days,
      total_trips: tripCount,
      total_charging_sessions: chargingCount,
      peak_hour_vn: peakHour,
      peak_hour_trips: Math.max(0, peakHourTrips),
      busiest_hub: busiestHub,
      off_peak_charge_ratio_pct: offPeakRatioPct,
    };
  }
}
