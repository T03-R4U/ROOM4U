-- ROOM4U PA5 #69 - Móc kiểm thử (test hooks) dùng chung giữa fixture và backend.
-- Chỉ tạo trong DS-FUNC (bản test), KHÔNG có trong database release/demo
-- (điều kiện E3 của PA4 §3.6). Backend #77 đọc hai bảng này khi ROOM4U_PROFILE=test.
--
-- Đồng hồ test (PA4 §3.5.2): backend ở test profile đọc "now" của Clock bằng
--   SELECT coalesce(fixed_at, statement_timestamp()) FROM test_support.clock WHERE singleton;
-- fixed_at = NULL nghĩa là dùng giờ thật. Firebase, TLS và phiên DB vẫn dùng giờ thật.
--
-- Persistence-failure hook (TC-30): backend ở test profile, ngay trước COMMIT của
-- thao tác <operation>, kiểm tra bảng fault_hook; nếu có dòng thì ném lỗi để rollback.
-- Tên operation theo src/db/decision.ts của #77: submit, approve, reject, cancel, room_create,
-- room_update, suspend, resume, maintenance, maintenance_remove.

CREATE SCHEMA IF NOT EXISTS test_support;

CREATE TABLE IF NOT EXISTS test_support.clock (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    fixed_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO test_support.clock (singleton, fixed_at)
VALUES (true, timestamptz '2030-07-01 08:00:00+07')
ON CONFLICT (singleton) DO NOTHING;

CREATE TABLE IF NOT EXISTS test_support.fault_hook (
    operation text PRIMARY KEY,
    armed_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE test_support.clock IS 'PA4 3.5.2 fixed decision clock. NULL fixed_at = real time. Test deployment only.';
COMMENT ON TABLE test_support.fault_hook IS 'PA4 TC-30 persistence-failure hook. Test deployment only.';

-- Cấp quyền đọc cho login runtime của backend (biến psql app_role, mặc định room4u_app).
SELECT set_config('room4u.app_role', :'app_role', false);
DO $$
DECLARE r text := current_setting('room4u.app_role');
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
    EXECUTE format('GRANT USAGE ON SCHEMA test_support TO %I', r);
    EXECUTE format('GRANT SELECT ON test_support.clock, test_support.fault_hook TO %I', r);
  ELSE
    RAISE NOTICE 'Role % chưa tồn tại, bỏ qua GRANT cho test_support.', r;
  END IF;
END $$;
