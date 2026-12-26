-- 1. ĐỊNH NGHĨA CÁC KIỂU ENUM
CREATE TYPE user_role AS ENUM ('STUDENT', 'OPERATOR');
CREATE TYPE hub_type AS ENUM ('METRO', 'DORM', 'CAMPUS', 'SERVICE');
CREATE TYPE hub_status AS ENUM ('ACTIVE', 'MAINTENANCE', 'CLOSED');

CREATE TYPE slot_status AS ENUM ('AVAILABLE', 'RESERVED', 'OCCUPIED', 'MAINTENANCE');
CREATE TYPE charger_status AS ENUM ('AVAILABLE', 'CHARGING', 'FAULT', 'MAINTENANCE');

CREATE TYPE vehicle_type AS ENUM ('E_BIKE', 'E_MOTO');
CREATE TYPE ownership_type AS ENUM ('SHARED', 'PRIVATE');
CREATE TYPE vehicle_status AS ENUM ('AVAILABLE', 'RESERVED', 'IN_USE', 'CHARGING', 'MAINTENANCE');

CREATE TYPE reservation_type AS ENUM ('RENTAL', 'PRIVATE_PARKING');
CREATE TYPE reservation_status AS ENUM ('CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'EXPIRED');
CREATE TYPE trip_status AS ENUM ('ONGOING', 'COMPLETED');
CREATE TYPE charging_status AS ENUM ('QUEUED', 'CHARGING', 'COMPLETED', 'INTERRUPTED');

CREATE TYPE order_status AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
CREATE TYPE incident_target_type AS ENUM ('VEHICLE', 'CHARGING_POINT', 'PARKING_SLOT');
CREATE TYPE incident_severity AS ENUM ('LOW', 'MEDIUM', 'HIGH');
CREATE TYPE incident_status AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED');

CREATE TYPE incentive_rule_type AS ENUM ('RETURN_LOW_HUB', 'OFF_PEAK_CHARGE');
CREATE TYPE transaction_ref_type AS ENUM ('TRIP', 'CHARGING', 'TOPUP', 'INCENTIVE');
CREATE TYPE transaction_status AS ENUM ('SUCCESS', 'FAILED', 'PENDING');

-- ============================================================================
-- NHÓM 1: TÀI KHOẢN & HẠ TẦNG MẠNG LƯỚI (Module 1, 2)
-- ============================================================================

CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    email VARCHAR(255),
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    phone VARCHAR(20) NOT NULL UNIQUE,
    role user_role NOT NULL DEFAULT 'STUDENT',
    wallet_balance NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (wallet_balance >= 0),
    green_points INT NOT NULL DEFAULT 0 CHECK (green_points >= 0),
    ui_config JSONB NOT NULL DEFAULT '{"theme": "light", "layout": "default"}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE hubs (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    hub_type hub_type NOT NULL,
    latitude DECIMAL(9, 6) NOT NULL,
    longitude DECIMAL(9, 6) NOT NULL,
    max_parking_capacity INT NOT NULL CHECK (max_parking_capacity > 0),
    warning_threshold_pct INT NOT NULL DEFAULT 85 CHECK (warning_threshold_pct BETWEEN 1 AND 100),
    status hub_status NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE parking_slots (
    id BIGSERIAL PRIMARY KEY,
    hub_id BIGINT NOT NULL REFERENCES hubs(id) ON DELETE CASCADE,
    slot_code VARCHAR(50) NOT NULL,
    has_charger BOOLEAN NOT NULL DEFAULT FALSE,
    status slot_status NOT NULL DEFAULT 'AVAILABLE',
    version INT NOT NULL DEFAULT 1, -- Optimistic Locking
    UNIQUE (hub_id, slot_code)
);

CREATE TABLE charging_points (
    id BIGSERIAL PRIMARY KEY,
    hub_id BIGINT NOT NULL REFERENCES hubs(id) ON DELETE CASCADE,
    parking_slot_id BIGINT NOT NULL UNIQUE REFERENCES parking_slots(id) ON DELETE CASCADE,
    power_kw DECIMAL(5, 2) NOT NULL CHECK (power_kw > 0),
    status charger_status NOT NULL DEFAULT 'AVAILABLE',
    version INT NOT NULL DEFAULT 1 -- Optimistic Locking
);

CREATE TABLE vehicles (
    id BIGSERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    vehicle_type vehicle_type NOT NULL,
    ownership_type ownership_type NOT NULL DEFAULT 'SHARED',
    owner_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    current_hub_id BIGINT REFERENCES hubs(id) ON DELETE SET NULL,
    current_slot_id BIGINT REFERENCES parking_slots(id) ON DELETE SET NULL,
    battery_pct INT NOT NULL DEFAULT 100 CHECK (battery_pct BETWEEN 0 AND 100),
    status vehicle_status NOT NULL DEFAULT 'AVAILABLE',
    version INT NOT NULL DEFAULT 1, -- Optimistic Locking
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Ràng buộc: Xe cá nhân bắt buộc có owner_id, xe dùng chung thì không
    CONSTRAINT chk_vehicle_owner CHECK (
        (ownership_type = 'PRIVATE' AND owner_id IS NOT NULL) OR
        (ownership_type = 'SHARED' AND owner_id IS NULL)
    )
);

-- ============================================================================
-- NHÓM 2: ĐẶT CHỖ, CHUYẾN ĐI & SẠC THÔNG MINH (Module 4, 5)
-- ============================================================================

CREATE TABLE reservations (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    hub_id BIGINT NOT NULL REFERENCES hubs(id) ON DELETE CASCADE,
    vehicle_id BIGINT REFERENCES vehicles(id) ON DELETE SET NULL,
    parking_slot_id BIGINT REFERENCES parking_slots(id) ON DELETE SET NULL,
    reservation_type reservation_type NOT NULL,
    status reservation_status NOT NULL DEFAULT 'CONFIRMED',
    start_time TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_reservation_time CHECK (expires_at > start_time)
);

CREATE TABLE trips (
    id BIGSERIAL PRIMARY KEY,
    reservation_id BIGINT REFERENCES reservations(id) ON DELETE SET NULL,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vehicle_id BIGINT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    start_hub_id BIGINT NOT NULL REFERENCES hubs(id),
    end_hub_id BIGINT REFERENCES hubs(id),
    start_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    end_time TIMESTAMPTZ,
    start_battery_pct INT NOT NULL CHECK (start_battery_pct BETWEEN 0 AND 100),
    end_battery_pct INT CHECK (end_battery_pct BETWEEN 0 AND 100),
    status trip_status NOT NULL DEFAULT 'ONGOING'
);

CREATE TABLE charging_sessions (
    id BIGSERIAL PRIMARY KEY,
    vehicle_id BIGINT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    charging_point_id BIGINT REFERENCES charging_points(id) ON DELETE SET NULL,
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL, -- NULL nếu hệ thống tự động sạc xe chung
    priority_score DECIMAL(10, 4) NOT NULL DEFAULT 0.0,
    status charging_status NOT NULL DEFAULT 'QUEUED',
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    start_battery_pct INT NOT NULL CHECK (start_battery_pct BETWEEN 0 AND 100),
    target_battery_pct INT NOT NULL DEFAULT 90 CHECK (target_battery_pct BETWEEN 1 AND 100),
    energy_kwh DECIMAL(8, 3) NOT NULL DEFAULT 0.000 CHECK (energy_kwh >= 0),
    bonus_priority INT NOT NULL DEFAULT 0,
    is_vip BOOLEAN NOT NULL DEFAULT FALSE
);

-- ============================================================================
-- NHÓM 3: VẬN HÀNH, SỰ CỐ & THANH TOÁN XANH (Module 6, 7)
-- ============================================================================

CREATE TABLE redistribution_orders (
    id BIGSERIAL PRIMARY KEY,
    operator_id BIGINT NOT NULL REFERENCES users(id),
    from_hub_id BIGINT NOT NULL REFERENCES hubs(id),
    to_hub_id BIGINT NOT NULL REFERENCES hubs(id),
    status order_status NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    CONSTRAINT chk_different_hubs CHECK (from_hub_id <> to_hub_id)
);

CREATE TABLE redistribution_items (
    order_id BIGINT NOT NULL REFERENCES redistribution_orders(id) ON DELETE CASCADE,
    vehicle_id BIGINT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    PRIMARY KEY (order_id, vehicle_id)
);

CREATE TABLE incidents (
    id BIGSERIAL PRIMARY KEY,
    reported_by BIGINT NOT NULL REFERENCES users(id),
    hub_id BIGINT NOT NULL REFERENCES hubs(id),
    target_type incident_target_type NOT NULL,
    target_id BIGINT NOT NULL,
    severity incident_severity NOT NULL DEFAULT 'MEDIUM',
    description TEXT NOT NULL,
    status incident_status NOT NULL DEFAULT 'OPEN',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE TABLE incentive_rules (
    id BIGSERIAL PRIMARY KEY,
    rule_name VARCHAR(150) NOT NULL,
    rule_type incentive_rule_type NOT NULL,
    condition_json JSONB NOT NULL,
    reward_points INT NOT NULL DEFAULT 0 CHECK (reward_points >= 0),
    discount_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.00 CHECK (discount_pct BETWEEN 0 AND 100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE transactions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reference_type transaction_ref_type NOT NULL,
    reference_id BIGINT,
    amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00, -- Âm khi trừ tiền, dương khi nạp
    points_delta INT NOT NULL DEFAULT 0,         -- Dương khi thưởng điểm, âm khi đổi điểm
    status transaction_status NOT NULL DEFAULT 'SUCCESS',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- NHÓM 4: PHÂN TÍCH DỮ LIỆU & MÔ PHỎNG WHAT-IF (Module 3, 8, 9)
-- ============================================================================

CREATE TABLE hub_telemetry_logs (
    id BIGSERIAL PRIMARY KEY,
    hub_id BIGINT NOT NULL REFERENCES hubs(id) ON DELETE CASCADE,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    occupancy_pct DECIMAL(5, 2) NOT NULL CHECK (occupancy_pct BETWEEN 0 AND 100),
    available_vehicles INT NOT NULL DEFAULT 0,
    available_chargers INT NOT NULL DEFAULT 0,
    charging_queue_len INT NOT NULL DEFAULT 0,
    avg_battery_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.00
);

CREATE TABLE demand_forecasts (
    id BIGSERIAL PRIMARY KEY,
    hub_id BIGINT NOT NULL REFERENCES hubs(id) ON DELETE CASCADE,
    forecast_slot TIMESTAMPTZ NOT NULL,
    predicted_arrivals INT NOT NULL DEFAULT 0,
    predicted_departures INT NOT NULL DEFAULT 0,
    predicted_charge_demand INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hub_id, forecast_slot)
);

CREATE TABLE simulation_scenarios (
    id BIGSERIAL PRIMARY KEY,
    operator_id BIGINT NOT NULL REFERENCES users(id),
    scenario_name VARCHAR(200) NOT NULL,
    base_snapshot JSONB NOT NULL,
    input_parameters JSONB NOT NULL,
    result_metrics JSONB NOT NULL,
    recommendations JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ĐÁNH CHỈ MỤC (INDEXES) TỐI ƯU HIỆU NĂNG
-- ============================================================================

-- Tăng tốc tìm xe khả dụng & thuật toán phân bổ
CREATE INDEX idx_vehicles_hub_status_battery 
    ON vehicles (current_hub_id, status, battery_pct DESC);

-- Tăng tốc lấy xe ưu tiên cao nhất trong hàng đợi sạc
CREATE INDEX idx_charging_queue_priority 
    ON charging_sessions (status, priority_score DESC) 
    WHERE status = 'QUEUED';

-- Tăng tốc quét đơn đặt chỗ quá hạn để tự động hủy
CREATE INDEX idx_reservations_expiring 
    ON reservations (status, expires_at) 
    WHERE status = 'CONFIRMED';

-- Tăng tốc truy vấn vẽ biểu đồ nhiệt (Heatmap) & dự báo
CREATE INDEX idx_telemetry_hub_time 
    ON hub_telemetry_logs (hub_id, recorded_at DESC);

-- Tăng tốc lọc sự cố đang mở trên Dashboard Operator
CREATE INDEX idx_incidents_hub_open 
    ON incidents (hub_id, status) 
    WHERE status IN ('OPEN', 'IN_PROGRESS');