-- Seed dữ liệu mẫu chuẩn cho Khu đô thị ĐHQG-HCM (Idempotent)
-- Chạy an toàn nhiều lần bằng ON CONFLICT / kiểm tra tồn tại.

-- 1. Tạo 6 Mobility Hubs trọng điểm tại ĐHQG-HCM
INSERT INTO hubs (name, hub_type, latitude, longitude, max_parking_capacity, warning_threshold_pct, status)
SELECT v.name, v.hub_type::hub_type, v.latitude, v.longitude, v.max_parking_capacity, v.warning_threshold_pct, 'ACTIVE'::hub_status
FROM (VALUES
  ('Ga Metro Suối Tiên',       'METRO',   10.866200, 106.802900, 30, 85),
  ('Ký túc xá Khu A',          'DORM',    10.878100, 106.806500, 25, 85),
  ('Ký túc xá Khu B',          'DORM',    10.882500, 106.782500, 25, 85),
  ('ĐH Bách Khoa (Cơ sở 2)',   'CAMPUS',  10.880500, 106.805400, 20, 85),
  ('ĐH Khoa học Tự nhiên',     'CAMPUS',  10.875800, 106.799100, 20, 85),
  ('Nhà Văn hóa Sinh viên',    'SERVICE', 10.875200, 106.800700, 20, 85)
) AS v(name, hub_type, latitude, longitude, max_parking_capacity, warning_threshold_pct)
WHERE NOT EXISTS (SELECT 1 FROM hubs h WHERE h.name = v.name);

-- 2. Tạo chỗ đỗ (20 slot/hub, trong đó 4 slot đầu có trụ sạc) & trụ sạc tương ứng
DO $$
DECLARE
  h RECORD;
  i INT;
  v_slot_id BIGINT;
  v_code VARCHAR(50);
  v_has_charger BOOLEAN;
BEGIN
  FOR h IN SELECT id FROM hubs ORDER BY id LOOP
    FOR i IN 1..20 LOOP
      v_code := 'S-' || LPAD(i::TEXT, 2, '0');
      v_has_charger := (i <= 4);

      INSERT INTO parking_slots (hub_id, slot_code, has_charger, status)
      VALUES (h.id, v_code, v_has_charger, 'AVAILABLE')
      ON CONFLICT (hub_id, slot_code) DO NOTHING;

      IF v_has_charger THEN
        SELECT id INTO v_slot_id FROM parking_slots WHERE hub_id = h.id AND slot_code = v_code;
        INSERT INTO charging_points (hub_id, parking_slot_id, power_kw, status)
        VALUES (h.id, v_slot_id, CASE WHEN i <= 2 THEN 7.40 ELSE 3.70 END, 'AVAILABLE')
        ON CONFLICT (parking_slot_id) DO NOTHING;
      END IF;
    END LOOP;
  END LOOP;
END $$;

-- 3. Tạo đội xe dùng chung (10 xe/hub = 60 xe: 6 E_BIKE + 4 E_MOTO)
DO $$
DECLARE
  h RECORD;
  i INT;
  v_code VARCHAR(50);
  v_type vehicle_type;
  v_battery INT;
BEGIN
  FOR h IN SELECT id FROM hubs ORDER BY id LOOP
    FOR i IN 1..10 LOOP
      v_code := 'VNU-H' || h.id || '-' || LPAD(i::TEXT, 2, '0');
      v_type := CASE WHEN i <= 6 THEN 'E_BIKE'::vehicle_type ELSE 'E_MOTO'::vehicle_type END;
      v_battery := 55 + ((h.id * 7 + i * 9) % 46); -- 55..100%

      INSERT INTO vehicles (code, vehicle_type, ownership_type, owner_id, current_hub_id, battery_pct, status)
      VALUES (v_code, v_type, 'SHARED', NULL, h.id, v_battery, 'AVAILABLE')
      ON CONFLICT (code) DO NOTHING;
    END LOOP;
  END LOOP;
END $$;

-- 4. Luật khuyến khích xanh mặc định
INSERT INTO incentive_rules (rule_name, rule_type, condition_json, reward_points, discount_pct, is_active)
SELECT v.rule_name, v.rule_type::incentive_rule_type, v.condition_json::jsonb, v.reward_points, v.discount_pct, TRUE
FROM (VALUES
  ('Trả xe tại Hub thiếu xe',   'RETURN_LOW_HUB',  '{"max_occupancy_pct": 30, "max_available_vehicles": 3}', 15, 20.00),
  ('Sạc điện khung giờ thấp điểm', 'OFF_PEAK_CHARGE', '{"start_hour": 22, "end_hour": 6}',                     10, 25.00)
) AS v(rule_name, rule_type, condition_json, reward_points, discount_pct)
WHERE NOT EXISTS (SELECT 1 FROM incentive_rules r WHERE r.rule_name = v.rule_name);
