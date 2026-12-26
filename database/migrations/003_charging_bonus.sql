-- 003: Lưu điểm thưởng ưu tiên & trạng thái VIP cho phiên sạc (giữ nguyên khi recalculateHubQueue)
ALTER TABLE charging_sessions
    ADD COLUMN IF NOT EXISTS bonus_priority INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS is_vip BOOLEAN NOT NULL DEFAULT FALSE;
