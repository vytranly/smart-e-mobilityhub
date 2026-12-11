-- ============================================================================
-- 1. TỰ ĐỘNG CẬP NHẬT UPDATED_AT CHO BẢNG VEHICLES
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_set_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_timestamp_vehicles
BEFORE UPDATE ON vehicles
FOR EACH ROW
EXECUTE FUNCTION fn_set_timestamp();

-- ============================================================================
-- 2. KIỂM TRA ĐỒNG NHẤT GIỮA TRỤ SẠC (CHARGING_POINTS) VÀ CHỖ ĐỖ (PARKING_SLOTS)
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_check_charger_slot()
RETURNS TRIGGER AS $$
DECLARE
    v_slot_hub_id BIGINT;
    v_has_charger BOOLEAN;
BEGIN
    SELECT hub_id, has_charger INTO v_slot_hub_id, v_has_charger
    FROM parking_slots
    WHERE id = NEW.parking_slot_id;

    IF v_slot_hub_id <> NEW.hub_id THEN
        RAISE EXCEPTION 'Trụ sạc (hub_id=%) không cùng Hub với chỗ đỗ (hub_id=%)', NEW.hub_id, v_slot_hub_id;
    END IF;

    IF v_has_charger = FALSE THEN
        RAISE EXCEPTION 'Chỗ đỗ id=% không được cấu hình có trụ sạc (has_charger=FALSE)', NEW.parking_slot_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER chk_charger_slot_consistency
BEFORE INSERT OR UPDATE ON charging_points
FOR EACH ROW
EXECUTE FUNCTION fn_check_charger_slot();

-- ============================================================================
-- 3. KIỂM TRA ĐỒNG NHẤT GIỮA XE (VEHICLES) VÀ CHỖ ĐỖ (PARKING_SLOTS)
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_check_vehicle_slot()
RETURNS TRIGGER AS $$
DECLARE
    v_slot_hub_id BIGINT;
BEGIN
    IF NEW.current_slot_id IS NOT NULL THEN
        SELECT hub_id INTO v_slot_hub_id
        FROM parking_slots
        WHERE id = NEW.current_slot_id;

        IF NEW.current_hub_id IS NULL OR NEW.current_hub_id <> v_slot_hub_id THEN
            RAISE EXCEPTION 'Xe (hub_id=%) không thể đỗ tại chỗ đỗ thuộc Hub khác (hub_id=%)', NEW.current_hub_id, v_slot_hub_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER chk_vehicle_slot_consistency
BEFORE INSERT OR UPDATE ON vehicles
FOR EACH ROW
EXECUTE FUNCTION fn_check_vehicle_slot();

-- ============================================================================
-- 4. BẢO VỆ TÍNH BẤT BIẾN CỦA SỔ CÁI GIAO DỊCH (TRANSACTIONS)
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_prevent_transaction_tampering()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Không được phép xóa lịch sử giao dịch';
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF OLD.amount <> NEW.amount OR OLD.points_delta <> NEW.points_delta OR OLD.user_id <> NEW.user_id THEN
            RAISE EXCEPTION 'Không được phép sửa số tiền, điểm thưởng hoặc chủ tài khoản của giao dịch đã tạo';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER prevent_transaction_tampering
BEFORE UPDATE OR DELETE ON transactions
FOR EACH ROW
EXECUTE FUNCTION fn_prevent_transaction_tampering();