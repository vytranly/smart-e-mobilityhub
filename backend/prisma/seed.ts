import { PrismaClient, hub_type, vehicle_type } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const DEMO_HUBS: Array<{
  name: string;
  hub_type: hub_type;
  latitude: number;
  longitude: number;
  max_parking_capacity: number;
  warning_threshold_pct: number;
}> = [
  { name: 'Ga Metro Suối Tiên', hub_type: 'METRO', latitude: 10.8662, longitude: 106.8029, max_parking_capacity: 30, warning_threshold_pct: 85 },
  { name: 'Ký túc xá Khu A', hub_type: 'DORM', latitude: 10.8781, longitude: 106.8065, max_parking_capacity: 25, warning_threshold_pct: 85 },
  { name: 'Ký túc xá Khu B', hub_type: 'DORM', latitude: 10.8825, longitude: 106.7825, max_parking_capacity: 25, warning_threshold_pct: 85 },
  { name: 'ĐH Bách Khoa (Cơ sở 2)', hub_type: 'CAMPUS', latitude: 10.8805, longitude: 106.8054, max_parking_capacity: 20, warning_threshold_pct: 85 },
  { name: 'ĐH Khoa học Tự nhiên', hub_type: 'CAMPUS', latitude: 10.8758, longitude: 106.7991, max_parking_capacity: 20, warning_threshold_pct: 85 },
  { name: 'Nhà Văn hóa Sinh viên', hub_type: 'SERVICE', latitude: 10.8752, longitude: 106.8007, max_parking_capacity: 20, warning_threshold_pct: 85 },
];

async function main() {
  console.log('🌱 Bắt đầu seed dữ liệu Smart E-Mobility Hub (Idempotent)...');

  // 1. Tài khoản demo (1 OPERATOR + 3 STUDENT)
  const passwordHash = await bcrypt.hash('Password123', 10);
  const demoUsers = [
    { phone: '0912345678', email: 'operator@vnuhcm.edu.vn', full_name: 'Vận hành viên ĐHQG', role: 'OPERATOR' as const, wallet_balance: 500000, green_points: 100 },
    { phone: '0901112221', email: 'sv1@vnuhcm.edu.vn', full_name: 'Nguyễn Minh Khoa', role: 'STUDENT' as const, wallet_balance: 150000, green_points: 120 },
    { phone: '0901112222', email: 'sv2@vnuhcm.edu.vn', full_name: 'Trần Thảo Vy', role: 'STUDENT' as const, wallet_balance: 200000, green_points: 85 },
    { phone: '0901112223', email: 'sv3@vnuhcm.edu.vn', full_name: 'Lê Hoàng Nam', role: 'STUDENT' as const, wallet_balance: 100000, green_points: 40 },
  ];

  const seededUsers = [];
  for (const u of demoUsers) {
    const user = await prisma.users.upsert({
      where: { phone: u.phone },
      update: {},
      create: {
        phone: u.phone,
        email: u.email,
        full_name: u.full_name,
        password_hash: passwordHash,
        role: u.role,
        wallet_balance: u.wallet_balance,
        green_points: u.green_points,
      },
    });
    seededUsers.push(user);
  }
  console.log(`✔ Tài khoản demo: ${seededUsers.length} user`);

  // 2. Tạo 6 Hubs nếu chưa có
  const existingHubs = await prisma.hubs.findMany();
  const existingHubNames = new Set(existingHubs.map((h) => h.name));

  for (const h of DEMO_HUBS) {
    if (!existingHubNames.has(h.name)) {
      await prisma.hubs.create({ data: { ...h, status: 'ACTIVE' } });
    }
  }
  const allHubs = await prisma.hubs.findMany({ orderBy: { id: 'asc' } });
  console.log(`✔ Tổng số Hubs hiện có: ${allHubs.length}`);

  // 3. Với mỗi Hub, đảm bảo có ít nhất 16 slot, 4 trụ sạc và 8 xe dùng chung
  for (const hub of allHubs) {
    const slotCount = await prisma.parking_slots.count({ where: { hub_id: hub.id } });
    if (slotCount < 16) {
      for (let i = 1; i <= 20; i++) {
        const slotCode = `S-${String(i).padStart(2, '0')}`;
        const hasCharger = i <= 4;
        const slot = await prisma.parking_slots.upsert({
          where: { hub_id_slot_code: { hub_id: hub.id, slot_code: slotCode } },
          update: {},
          create: { hub_id: hub.id, slot_code: slotCode, has_charger: hasCharger, status: 'AVAILABLE' },
        });

        if (hasCharger) {
          const existingCharger = await prisma.charging_points.findUnique({
            where: { parking_slot_id: slot.id },
          });
          if (!existingCharger) {
            await prisma.charging_points.create({
              data: {
                hub_id: hub.id,
                parking_slot_id: slot.id,
                power_kw: i <= 2 ? 7.4 : 3.7,
                status: 'AVAILABLE',
              },
            });
          }
        }
      }
    }

    const vehicleCount = await prisma.vehicles.count({
      where: { current_hub_id: hub.id, ownership_type: 'SHARED' },
    });
    if (vehicleCount < 8) {
      for (let i = 1; i <= 10; i++) {
        const code = `VNU-H${hub.id}-${String(i).padStart(2, '0')}`;
        const vType: vehicle_type = i <= 6 ? 'E_BIKE' : 'E_MOTO';
        const batteryPct = 55 + ((Number(hub.id) * 7 + i * 9) % 46);
        await prisma.vehicles.upsert({
          where: { code },
          update: {},
          create: {
            code,
            vehicle_type: vType,
            ownership_type: 'SHARED',
            current_hub_id: hub.id,
            battery_pct: batteryPct,
            status: 'AVAILABLE',
          },
        });
      }
    }
  }

  // 4. Tạo 1 xe cá nhân mẫu cho sinh viên 1 nếu chưa có
  const sv1 = seededUsers.find((u) => u.phone === '0901112221');
  if (sv1) {
    await prisma.vehicles.upsert({
      where: { code: '59X3-999.01' },
      update: {},
      create: {
        code: '59X3-999.01',
        vehicle_type: 'E_MOTO',
        ownership_type: 'PRIVATE',
        owner_id: sv1.id,
        current_hub_id: allHubs[0]?.id ?? null,
        battery_pct: 42,
        status: 'AVAILABLE',
      },
    });
  }

  // 5. Luật khuyến khích xanh
  const defaultRules = [
    {
      rule_name: 'Trả xe tại Hub thiếu xe',
      rule_type: 'RETURN_LOW_HUB' as const,
      condition_json: { max_occupancy_pct: 30, max_available_vehicles: 3 },
      reward_points: 15,
      discount_pct: 20,
    },
    {
      rule_name: 'Sạc điện khung giờ thấp điểm',
      rule_type: 'OFF_PEAK_CHARGE' as const,
      condition_json: { start_hour: 22, end_hour: 6 },
      reward_points: 10,
      discount_pct: 25,
    },
  ];
  for (const r of defaultRules) {
    const exists = await prisma.incentive_rules.findFirst({ where: { rule_name: r.rule_name } });
    if (!exists) {
      await prisma.incentive_rules.create({ data: { ...r, is_active: true } });
    }
  }

  // 6. Seed lịch sử trips & charging_sessions 28 ngày gần nhất nếu còn ít (phục vụ Module 8 Heatmap & Forecast)
  const completedTripCount = await prisma.trips.count({ where: { status: 'COMPLETED' } });
  const studentUsers = seededUsers.filter((u) => u.role === 'STUDENT');
  const sharedVehicles = await prisma.vehicles.findMany({
    where: { ownership_type: 'SHARED' },
    take: 30,
  });

  if (completedTripCount < 60 && allHubs.length >= 2 && studentUsers.length > 0 && sharedVehicles.length > 0) {
    const now = Date.now();
    const tripRows = [];
    const chargeRows = [];
    const peakHours = [7, 8, 9, 11, 12, 16, 17, 18, 20];

    for (let day = 1; day <= 28; day++) {
      for (const hour of peakHours) {
        const isPeak = hour === 7 || hour === 8 || hour === 17 || hour === 18;
        const tripsThisSlot = isPeak ? 3 : 1;
        for (let k = 0; k < tripsThisSlot; k++) {
          const startDate = new Date(now - day * 86400000);
          // Set giờ theo UTC+7 -> trừ 7h để ra UTC
          startDate.setUTCHours((hour - 7 + 24) % 24, (k * 17 + day * 3) % 55, 0, 0);
          const durationMin = 10 + ((day + k * 5 + hour) % 25);
          const endDate = new Date(startDate.getTime() + durationMin * 60000);

          const startHub = allHubs[(day + k + hour) % allHubs.length];
          const endHub = allHubs[(day + k + hour + 1) % allHubs.length];
          const user = studentUsers[(day + k) % studentUsers.length];
          const vehicle = sharedVehicles[(day * 3 + k + hour) % sharedVehicles.length];

          tripRows.push({
            user_id: user.id,
            vehicle_id: vehicle.id,
            start_hub_id: startHub.id,
            end_hub_id: endHub.id,
            start_time: startDate,
            end_time: endDate,
            start_battery_pct: 85,
            end_battery_pct: 70,
            status: 'COMPLETED' as const,
          });
        }

        if (hour === 12 || hour === 18 || hour === 20) {
          const reqDate = new Date(now - day * 86400000);
          reqDate.setUTCHours((hour - 7 + 24) % 24, 15, 0, 0);
          const vehicle = sharedVehicles[(day + hour) % sharedVehicles.length];
          chargeRows.push({
            vehicle_id: vehicle.id,
            user_id: null,
            priority_score: 65,
            status: 'COMPLETED' as const,
            requested_at: reqDate,
            started_at: new Date(reqDate.getTime() + 5 * 60000),
            ended_at: new Date(reqDate.getTime() + 45 * 60000),
            start_battery_pct: 25,
            target_battery_pct: 90,
            energy_kwh: 3.25,
          });
        }
      }
    }

    await prisma.trips.createMany({ data: tripRows });
    await prisma.charging_sessions.createMany({ data: chargeRows });
    console.log(`✔ Đã seed lịch sử: ${tripRows.length} trips và ${chargeRows.length} charging_sessions (28 ngày)`);
  }

  console.log('✅ Hoàn tất seed dữ liệu!');
}

main()
  .catch((err) => {
    console.error('❌ Lỗi seed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
