-- ROOM4U PA5 #69 - Thư viện fixture (schema "fixture")
-- ---------------------------------------------------------------------------
-- Dựng F0, seed từng ca theo PA4 §3.5.3-3.5.5, reset tại chỗ, đặt đồng hồ test,
-- chụp snapshot PRE/POST và so sánh. Chỉ cài trong DS-FUNC (database kiểm thử
-- chức năng), không bao giờ cài vào database release hay demo.
--
-- Quy ước thời gian (PA4 §3.5.2): Asia/Ho_Chi_Minh, UTC+07:00.
--   T0 = 2030-07-01 08:00:00 (thứ Hai) = 2030-07-01T01:00:00Z
--   D  = 2030-07-02 (thứ Ba); D+1 = 2030-07-03
-- Chuỗi thời gian nhận: 'T0', 'T0-1s', 'T0+1m', 'D 14:00', 'D 13:59:59',
--   'D+1 07:00', '2030-07-08 08:00' (giờ VN), hoặc ISO có múi giờ '...Z'/'+07:00'.
--
-- Tên cột/giá trị bám PA3 §6, khớp migration 001 + 002 của backend #77. Nếu migration đổi, sửa tại đây.

DROP SCHEMA IF EXISTS fixture CASCADE;
CREATE SCHEMA fixture;

-- ---------------------------------------------------------------------------
-- Tài khoản PA4 §3.5.1 (dữ liệu tổng hợp). firebase_uid nạp từ accounts.local.csv.
CREATE TABLE fixture.account (
    alias text PRIMARY KEY,
    email text NOT NULL UNIQUE,
    full_name text NOT NULL,
    student_code text,
    role text NOT NULL,
    note text NOT NULL
);
INSERT INTO fixture.account VALUES
  ('S-A', 'student-a@example.test', 'Student A', 'SA001', 'Student',       'Student chính, chủ yêu cầu'),
  ('S-B', 'student-b@example.test', 'Student B', 'SB001', 'Student',       'Student thứ hai: cạnh tranh hoặc không sở hữu'),
  ('A-A', 'admin-a@example.test',   'Admin A',   NULL,    'Administrator', 'Admin chính'),
  ('A-B', 'admin-b@example.test',   'Admin B',   NULL,    'Administrator', 'Admin thứ hai, chỉ có ở bản test (race, stale)');

CREATE TABLE fixture.account_uid_in (alias text, firebase_uid text);

-- Bản F0 của phòng, giữ để reset tại chỗ trả đúng id và giá trị.
CREATE TABLE fixture.f0_rooms (LIKE public.rooms INCLUDING DEFAULTS);
CREATE TABLE fixture.f0_room_equipment (LIKE public.room_equipment INCLUDING DEFAULTS);
CREATE TABLE fixture.f0_users (LIKE public.users INCLUDING DEFAULTS);
CREATE TABLE fixture.f0_expected (singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton), hash text NOT NULL, built_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE fixture.alias_map (
    alias text PRIMARY KEY,
    kind text NOT NULL,
    id text NOT NULL,
    detail jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE fixture.run_info (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    case_id text, variant text, clock_spec text, seeded_at timestamptz
);
-- Danh mục ca/biến thể (nạp ở 20_cases.sql).
CREATE TABLE fixture.catalog (
    case_id text NOT NULL,
    variant text NOT NULL,
    title text NOT NULL,
    priority text NOT NULL,
    automation text NOT NULL,
    default_clock text NOT NULL,          -- 'T0', 'D 14:00:00', 'real', ...
    other_clocks text[] NOT NULL DEFAULT '{}',
    actors text NOT NULL,
    seed_summary text NOT NULL,
    db_seed boolean NOT NULL DEFAULT true, -- false: ca không dùng DS-FUNC
    notes text,
    PRIMARY KEY (case_id, variant)
);
CREATE TABLE fixture.snapshots (
    name text PRIMARY KEY,
    taken_at timestamptz NOT NULL DEFAULT now(),
    data jsonb NOT NULL,
    hash text NOT NULL
);

-- ---------------------------------------------------------------------------
-- Thời gian
CREATE FUNCTION fixture.t0() RETURNS timestamptz IMMUTABLE LANGUAGE sql
AS $$ SELECT timestamptz '2030-07-01 08:00:00+07' $$;

CREATE FUNCTION fixture.ts(spec text) RETURNS timestamptz LANGUAGE plpgsql STABLE AS $$
DECLARE
  s text := btrim(spec);
  m text[];
  unit text;
BEGIN
  IF s IS NULL OR s = '' THEN
    RAISE EXCEPTION 'Thiếu chuỗi thời gian';
  END IF;
  m := regexp_match(s, '^T0(?:\s*([+-])\s*(\d+)\s*([a-zA-Z]+))?$');
  IF m IS NOT NULL THEN
    IF m[1] IS NULL THEN RETURN fixture.t0(); END IF;
    unit := CASE lower(m[3])
      WHEN 's' THEN 'second' WHEN 'sec' THEN 'second' WHEN 'second' THEN 'second' WHEN 'seconds' THEN 'second'
      WHEN 'm' THEN 'minute' WHEN 'min' THEN 'minute' WHEN 'minute' THEN 'minute' WHEN 'minutes' THEN 'minute'
      WHEN 'h' THEN 'hour' WHEN 'hour' THEN 'hour' WHEN 'hours' THEN 'hour'
      WHEN 'd' THEN 'day' WHEN 'day' THEN 'day' WHEN 'days' THEN 'day' END;
    IF unit IS NULL THEN RAISE EXCEPTION 'Đơn vị không hợp lệ trong "%": dùng s, m, h hoặc d', spec; END IF;
    RETURN fixture.t0() + (m[1] || m[2] || ' ' || unit)::interval;
  END IF;
  m := regexp_match(s, '^D(?:\+(\d+))?\s+(\d{1,2}:\d{2}(?::\d{2})?)$');
  IF m IS NOT NULL THEN
    RETURN ((date '2030-07-02' + coalesce(m[1]::int, 0))::text || ' ' || m[2] || '+07')::timestamptz;
  END IF;
  IF s ~ '^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$' THEN
    RETURN (s || '+07')::timestamptz;                       -- giờ Việt Nam
  END IF;
  IF s ~ '^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$' THEN
    RETURN s::timestamptz;                                   -- ISO có múi giờ
  END IF;
  RAISE EXCEPTION 'Không hiểu chuỗi thời gian "%". Ví dụ: T0, T0-1s, D 14:00, D+1 07:00, 2030-07-08 08:00', spec;
END $$;

CREATE FUNCTION fixture.local(t timestamptz) RETURNS text IMMUTABLE LANGUAGE sql
AS $$ SELECT to_char(t AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI:SS') $$;
CREATE FUNCTION fixture.utc(t timestamptz) RETURNS text IMMUTABLE LANGUAGE sql
AS $$ SELECT to_char(t AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') $$;

-- ---------------------------------------------------------------------------
-- Tra cứu
CREATE FUNCTION fixture.user_id(p_alias text) RETURNS uuid LANGUAGE plpgsql STABLE AS $$
DECLARE v uuid;
BEGIN
  SELECT u.id INTO v FROM public.users u JOIN fixture.account a ON lower(u.email) = lower(a.email)
  WHERE a.alias = p_alias;
  IF v IS NULL THEN RAISE EXCEPTION 'Không có users row cho tài khoản %', p_alias; END IF;
  RETURN v;
END $$;

CREATE FUNCTION fixture.room_id(p_code text) RETURNS uuid LANGUAGE plpgsql STABLE AS $$
DECLARE v uuid;
BEGIN
  SELECT id INTO v FROM public.rooms WHERE lower(btrim(code)) = lower(btrim(p_code));
  IF v IS NULL THEN RAISE EXCEPTION 'Không có phòng %', p_code; END IF;
  RETURN v;
END $$;

CREATE FUNCTION fixture.register(p_alias text, p_kind text, p_id text, p_detail jsonb DEFAULT '{}')
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO fixture.alias_map (alias, kind, id, detail) VALUES (p_alias, p_kind, p_id, p_detail);
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'Alias % đã được dùng trong lần seed này', p_alias;
END $$;

-- ---------------------------------------------------------------------------
-- Đồng hồ test
CREATE FUNCTION fixture.set_clock(p_spec text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v timestamptz;
BEGIN
  IF lower(btrim(p_spec)) IN ('real', 'wall', 'none', 'null') THEN
    v := NULL;
  ELSE
    v := fixture.ts(p_spec);
  END IF;
  UPDATE test_support.clock SET fixed_at = v, updated_at = now() WHERE singleton;
  RETURN fixture.clock_now();
END $$;

CREATE FUNCTION fixture.step_clock(p_step text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  UPDATE test_support.clock SET fixed_at = fixed_at + p_step::interval, updated_at = now()
  WHERE singleton AND fixed_at IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Đồng hồ đang dùng giờ thật, không bước được'; END IF;
  RETURN fixture.clock_now();
END $$;

CREATE FUNCTION fixture.clock_now() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN fixed_at IS NULL THEN 'real time (' || fixture.local(now()) || ' ICT)'
              ELSE fixture.local(fixed_at) || ' ICT = ' || fixture.utc(fixed_at) END
  FROM test_support.clock WHERE singleton
$$;

-- ---------------------------------------------------------------------------
-- Dữ liệu seed (luôn qua lớp setup, không qua API đang được test)
-- Quy tắc PA4 §3.5.3: Pending = 1 event tạo (actor là chủ). Approved = tạo + duyệt
-- + 1 dòng occupancy. Rejected = tạo + từ chối có lý do, không occupancy.
-- Cancelled do Admin hủy = tạo + duyệt + hủy có lý do (Admin chỉ hủy được booking Approved);
-- chủ tự hủy = tạo + hủy thẳng từ Pending. Cả hai không còn occupancy.
-- Event tạo đóng dấu T0 - 2h, duyệt trước khi Admin hủy T0 - 90m, quyết định cuối T0 - 1h.
-- p_seq cộng thêm p_seq phút để nhiều yêu cầu trong một ca có thời điểm khác nhau (TC-11 yêu cầu thứ tự rõ ràng).
CREATE FUNCTION fixture.add_request(
    p_alias text, p_owner text, p_room text, p_start text, p_minutes int, p_status text,
    p_group int DEFAULT 4, p_purpose text DEFAULT 'GROUP_STUDY', p_note text DEFAULT NULL,
    p_seq int DEFAULT 0, p_actor text DEFAULT 'A-A', p_reason text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_owner uuid := fixture.user_id(p_owner);
  v_room uuid := fixture.room_id(p_room);
  v_start timestamptz := fixture.ts(p_start);
  v_end timestamptz := fixture.ts(p_start) + make_interval(mins => p_minutes);
  v_created timestamptz := fixture.t0() - interval '2 hours' + make_interval(mins => p_seq);
  v_decided timestamptz := fixture.t0() - interval '1 hour' + make_interval(mins => p_seq);
  v_approved timestamptz := fixture.t0() - interval '90 minutes' + make_interval(mins => p_seq);
  v_actor uuid := fixture.user_id(p_actor);
  v_reason text;
BEGIN
  IF p_status NOT IN ('Pending', 'Approved', 'Rejected', 'Cancelled') THEN
    RAISE EXCEPTION 'Trạng thái không hợp lệ: %', p_status;
  END IF;
  INSERT INTO public.booking_requests
    (id, owner_id, room_id, start_at, end_at, group_size, status, purpose, note, submission_key, created_at, updated_at)
  VALUES
    (v_id, v_owner, v_room, v_start, v_end, p_group, p_status, p_purpose, p_note, gen_random_uuid(),
     v_created, CASE WHEN p_status = 'Pending' THEN v_created ELSE v_decided END);

  INSERT INTO public.booking_events (request_id, actor_id, occurred_at, previous_status, new_status, reason)
  VALUES (v_id, v_owner, v_created, NULL, 'Pending', NULL);

  IF p_status = 'Approved' THEN
    INSERT INTO public.booking_events (request_id, actor_id, occurred_at, previous_status, new_status, reason)
    VALUES (v_id, v_actor, v_decided, 'Pending', 'Approved', NULL);
    INSERT INTO public.room_occupancy (room_id, booking_id, start_at, end_at)
    VALUES (v_room, v_id, v_start, v_end);
  ELSIF p_status = 'Rejected' THEN
    v_reason := coalesce(p_reason, 'Not suitable');
    INSERT INTO public.booking_events (request_id, actor_id, occurred_at, previous_status, new_status, reason)
    VALUES (v_id, v_actor, v_decided, 'Pending', 'Rejected', v_reason);
  ELSIF p_status = 'Cancelled' THEN
    -- Admin hủy: lý do "Room unavailable". Chủ tự hủy (p_actor = chủ): không bắt buộc lý do.
    v_reason := CASE WHEN p_actor = p_owner THEN p_reason ELSE coalesce(p_reason, 'Room unavailable') END;
    IF p_actor <> p_owner THEN
      INSERT INTO public.booking_events (request_id, actor_id, occurred_at, previous_status, new_status, reason)
      VALUES (v_id, v_actor, v_approved, 'Pending', 'Approved', NULL);
    END IF;
    INSERT INTO public.booking_events (request_id, actor_id, occurred_at, previous_status, new_status, reason)
    VALUES (v_id, v_actor, v_decided, CASE WHEN p_actor = p_owner THEN 'Pending' ELSE 'Approved' END,
            'Cancelled', v_reason);
  END IF;

  PERFORM fixture.register(p_alias, 'booking_request', v_id::text, jsonb_build_object(
    'owner', p_owner, 'room', p_room, 'status', p_status, 'groupSize', p_group, 'purpose', p_purpose,
    'startLocal', fixture.local(v_start), 'endLocal', fixture.local(v_end),
    'startUtc', fixture.utc(v_start), 'endUtc', fixture.utc(v_end), 'durationMinutes', p_minutes,
    'closingActor', CASE WHEN p_status = 'Pending' THEN NULL ELSE p_actor END, 'reason', v_reason));
  RETURN v_id;
END $$;

-- Khối bảo trì: tạo bởi A-A lúc T0 - 2h, lý do "AC maintenance". Active có 1 dòng
-- occupancy. Removed giữ bản ghi, removed_by A-A lúc T0 - 1h, không occupancy.
CREATE FUNCTION fixture.add_block(
    p_alias text, p_room text, p_start text, p_end text, p_state text DEFAULT 'active',
    p_reason text DEFAULT 'AC maintenance', p_seq int DEFAULT 0)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_room uuid := fixture.room_id(p_room);
  v_start timestamptz := fixture.ts(p_start);
  v_end timestamptz := fixture.ts(p_end);
  v_admin uuid := fixture.user_id('A-A');
BEGIN
  INSERT INTO public.maintenance_blocks
    (id, room_id, start_at, end_at, reason, state, created_by, created_at, removed_by, removed_at)
  VALUES
    (v_id, v_room, v_start, v_end, p_reason, p_state, v_admin,
     fixture.t0() - interval '2 hours' + make_interval(mins => p_seq),
     CASE WHEN p_state = 'removed' THEN v_admin END,
     CASE WHEN p_state = 'removed' THEN fixture.t0() - interval '1 hour' + make_interval(mins => p_seq) END);
  IF p_state = 'active' THEN
    INSERT INTO public.room_occupancy (room_id, maintenance_id, start_at, end_at)
    VALUES (v_room, v_id, v_start, v_end);
  END IF;
  PERFORM fixture.register(p_alias, 'maintenance_block', v_id::text, jsonb_build_object(
    'room', p_room, 'state', p_state, 'reason', p_reason,
    'startLocal', fixture.local(v_start), 'endLocal', fixture.local(v_end),
    'startUtc', fixture.utc(v_start), 'endUtc', fixture.utc(v_end)));
  RETURN v_id;
END $$;

CREATE FUNCTION fixture.set_room(p_code text, p_state text DEFAULT NULL, p_capacity int DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.rooms
     SET state = coalesce(p_state, state),
         capacity = coalesce(p_capacity, capacity),
         updated_at = fixture.t0() - interval '1 hour'
   WHERE id = fixture.room_id(p_code);
END $$;

CREATE FUNCTION fixture.set_equipment(p_code text, p_codes text[]) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_room uuid := fixture.room_id(p_code);
BEGIN
  DELETE FROM public.room_equipment WHERE room_id = v_room;
  INSERT INTO public.room_equipment (room_id, equipment_code)
  SELECT DISTINCT v_room, c FROM unnest(p_codes) AS c;
  UPDATE public.rooms SET updated_at = fixture.t0() - interval '1 hour' WHERE id = v_room;
END $$;

CREATE FUNCTION fixture.add_room(p_code text, p_name text, p_floor text, p_capacity int,
    p_equipment text[], p_photo text DEFAULT NULL, p_state text DEFAULT 'active',
    p_created timestamptz DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v_id uuid := gen_random_uuid();
  v_at timestamptz := coalesce(p_created, fixture.t0() - interval '1 hour');
BEGIN
  INSERT INTO public.rooms (id, code, name, floor, capacity, description, photo_ref, state, created_at, updated_at)
  VALUES (v_id, p_code, p_name, p_floor, p_capacity, NULL, p_photo, p_state, v_at, v_at);
  INSERT INTO public.room_equipment (room_id, equipment_code)
  SELECT DISTINCT v_id, c FROM unnest(p_equipment) AS c;
  RETURN v_id;
END $$;

-- ---------------------------------------------------------------------------
-- Snapshot và hash (PA4 §3.5.4). Hàm chạy với TimeZone = UTC để JSON ổn định.
CREATE FUNCTION fixture.suspensions_snapshot() RETURNS jsonb LANGUAGE plpgsql STABLE SET TimeZone = 'UTC' AS $$
BEGIN
  -- Schema giả định PA3 không có bảng được thêm bởi migration 003.
  IF to_regclass('public.room_suspensions') IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.room_id, s.start_at, s.end_at)
                   FROM public.room_suspensions s), '[]'::jsonb);
END $$;

CREATE FUNCTION fixture.snapshot() RETURNS jsonb LANGUAGE sql STABLE SET TimeZone = 'UTC' AS $$
  SELECT jsonb_build_object(
    'booking_requests',  coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM public.booking_requests t), '[]'),
    'booking_events',    coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM public.booking_events t), '[]'),
    'room_occupancy',    coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM public.room_occupancy t), '[]'),
    'room_suspensions',  fixture.suspensions_snapshot(),
    'maintenance_blocks',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM public.maintenance_blocks t), '[]'),
    'rooms',             coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM public.rooms t), '[]'),
    'room_equipment',    coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.room_id, t.equipment_code) FROM public.room_equipment t), '[]'),
    'users',             coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM public.users t), '[]'))
$$;

CREATE FUNCTION fixture.hash(j jsonb) RETURNS text IMMUTABLE LANGUAGE sql
AS $$ SELECT encode(sha256(convert_to(j::text, 'UTF8')), 'hex') $$;

-- Hash F0 không phụ thuộc UUID sinh ngẫu nhiên: dùng email và mã phòng làm khóa.
CREATE FUNCTION fixture.f0_hash() RETURNS text LANGUAGE sql STABLE SET TimeZone = 'UTC' AS $$
  SELECT fixture.hash(jsonb_build_object(
    'users', coalesce((SELECT jsonb_agg(jsonb_build_array(lower(email), firebase_uid, full_name, student_code, phone, role, created_at)
                        ORDER BY lower(email)) FROM public.users), '[]'),
    'rooms', coalesce((SELECT jsonb_agg(jsonb_build_array(lower(btrim(code)), name, floor, capacity, description, photo_ref, state, created_at, updated_at)
                        ORDER BY lower(btrim(code))) FROM public.rooms), '[]'),
    'room_equipment', coalesce((SELECT jsonb_agg(jsonb_build_array(lower(btrim(r.code)), e.equipment_code)
                        ORDER BY lower(btrim(r.code)), e.equipment_code)
                        FROM public.room_equipment e JOIN public.rooms r ON r.id = e.room_id), '[]'),
    'counts', jsonb_build_object(
        'booking_requests', (SELECT count(*) FROM public.booking_requests),
        'booking_events', (SELECT count(*) FROM public.booking_events),
        'room_occupancy', (SELECT count(*) FROM public.room_occupancy),
        'room_suspensions', jsonb_array_length(fixture.suspensions_snapshot()),
        'maintenance_blocks', (SELECT count(*) FROM public.maintenance_blocks)),
    'clock', (SELECT fixed_at FROM test_support.clock WHERE singleton),
    'fault_hooks', (SELECT count(*) FROM test_support.fault_hook)))
$$;

CREATE FUNCTION fixture.take_snapshot(p_name text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE s jsonb := fixture.snapshot(); h text := fixture.hash(s);
BEGIN
  INSERT INTO fixture.snapshots (name, data, hash) VALUES (p_name, s, h)
  ON CONFLICT (name) DO UPDATE SET data = excluded.data, hash = excluded.hash, taken_at = now();
  RETURN h;
END $$;

-- So sánh hai snapshot đã lưu: liệt kê dòng chỉ có ở a (removed) hoặc chỉ có ở b (added).
-- Không có dòng nào trả về nghĩa là PRE = POST.
CREATE FUNCTION fixture.compare(p_a text, p_b text)
RETURNS TABLE (table_name text, change text, row_data jsonb) LANGUAGE plpgsql AS $$
DECLARE a jsonb; b jsonb;
BEGIN
  SELECT data INTO a FROM fixture.snapshots WHERE name = p_a;
  SELECT data INTO b FROM fixture.snapshots WHERE name = p_b;
  IF a IS NULL OR b IS NULL THEN RAISE EXCEPTION 'Không có snapshot % hoặc %', p_a, p_b; END IF;
  RETURN QUERY
    WITH ra AS (SELECT k, e FROM jsonb_each(a) AS x(k, v), jsonb_array_elements(x.v) AS e),
         rb AS (SELECT k, e FROM jsonb_each(b) AS x(k, v), jsonb_array_elements(x.v) AS e)
    SELECT k, 'removed', e FROM (SELECT k, e FROM ra EXCEPT ALL SELECT k, e FROM rb) d
    UNION ALL
    SELECT k, 'added', e FROM (SELECT k, e FROM rb EXCEPT ALL SELECT k, e FROM ra) d
    ORDER BY 1, 2;
END $$;

-- ---------------------------------------------------------------------------
-- F0 (PA4 §3.5.3): 4 tài khoản, phòng R02-R04, không có request/event/occupancy/bảo trì/tạm ngưng.
-- Gọi một lần trên database template sau khi migrate và nạp accounts.local.csv.
CREATE FUNCTION fixture.build_f0() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  v_missing text;
  v_at timestamptz := timestamptz '2030-06-01 08:00:00+07';  -- mốc cố định để hash F0 ổn định
BEGIN
  IF EXISTS (SELECT 1 FROM public.booking_requests) OR EXISTS (SELECT 1 FROM public.maintenance_blocks)
     OR EXISTS (SELECT 1 FROM public.rooms) THEN
    RAISE EXCEPTION 'build_f0 chỉ chạy trên database vừa migrate (đã có rooms hoặc requests)';
  END IF;

  SELECT string_agg(a.alias, ', ' ORDER BY a.alias) INTO v_missing
  FROM fixture.account a
  LEFT JOIN fixture.account_uid_in i ON i.alias = a.alias AND btrim(coalesce(i.firebase_uid, '')) <> ''
  WHERE i.alias IS NULL;
  IF v_missing IS NOT NULL THEN
    RAISE WARNING 'Chưa có Firebase UID cho %: dùng UID giữ chỗ "unprovisioned-<alias>". Đăng nhập thật sẽ trả 401 cho các tài khoản này.', v_missing;
  END IF;

  INSERT INTO public.users (id, firebase_uid, email, full_name, student_code, phone, role, created_at)
  SELECT gen_random_uuid(),
         coalesce(nullif(btrim(i.firebase_uid), ''), 'unprovisioned-' || a.alias),
         a.email, a.full_name, a.student_code, NULL, a.role, v_at
  FROM fixture.account a
  LEFT JOIN fixture.account_uid_in i ON i.alias = a.alias
  WHERE NOT EXISTS (SELECT 1 FROM public.users u WHERE lower(u.email) = lower(a.email));

  PERFORM fixture.add_room('R02', 'Phòng học nhóm R02', 'Tầng 2', 6, ARRAY['WHITEBOARD'], 'fixture-r02.jpg', 'active', v_at);
  PERFORM fixture.add_room('R03', 'Phòng học nhóm R03', 'Tầng 3', 3, ARRAY['WHITEBOARD'], NULL, 'active', v_at);
  PERFORM fixture.add_room('R04', 'Phòng học nhóm R04', 'Tầng 4', 4, ARRAY[]::text[], NULL, 'active', v_at);

  UPDATE test_support.clock SET fixed_at = fixture.t0(), updated_at = now() WHERE singleton;
  DELETE FROM test_support.fault_hook;

  DELETE FROM fixture.f0_users; DELETE FROM fixture.f0_rooms; DELETE FROM fixture.f0_room_equipment;
  INSERT INTO fixture.f0_users SELECT * FROM public.users;
  INSERT INTO fixture.f0_rooms SELECT * FROM public.rooms;
  INSERT INTO fixture.f0_room_equipment SELECT * FROM public.room_equipment;

  INSERT INTO fixture.f0_expected (singleton, hash) VALUES (true, fixture.f0_hash())
  ON CONFLICT (singleton) DO UPDATE SET hash = excluded.hash, built_at = now();
  RETURN fixture.f0_hash();
END $$;

-- Reset tại chỗ (phương án dự phòng của PA4: truncate rồi nạp lại theo thứ tự khóa ngoại).
-- Dùng khi không được DROP/CREATE database (chỉ được cấp sẵn một DB test) hoặc khi
-- cần reset nhanh 100 lần cho TC-16. Giữ nguyên id phòng và id người dùng của F0.
CREATE FUNCTION fixture.reset_in_place() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  TRUNCATE public.booking_events, public.room_occupancy, public.booking_requests, public.maintenance_blocks
    RESTART IDENTITY;
  IF to_regclass('public.room_suspensions') IS NOT NULL THEN
    TRUNCATE public.room_suspensions;
  END IF;
  DELETE FROM public.room_equipment;
  DELETE FROM public.rooms r WHERE NOT EXISTS (SELECT 1 FROM fixture.f0_rooms f WHERE f.id = r.id);
  UPDATE public.rooms r SET code = f.code, name = f.name, floor = f.floor, capacity = f.capacity,
         description = f.description, photo_ref = f.photo_ref, state = f.state,
         created_at = f.created_at, updated_at = f.updated_at
    FROM fixture.f0_rooms f WHERE f.id = r.id;
  INSERT INTO public.room_equipment SELECT * FROM fixture.f0_room_equipment;
  DELETE FROM public.users u WHERE NOT EXISTS (SELECT 1 FROM fixture.f0_users f WHERE f.id = u.id);
  UPDATE public.users u SET firebase_uid = f.firebase_uid, email = f.email, full_name = f.full_name,
         student_code = f.student_code, phone = f.phone, role = f.role, created_at = f.created_at
    FROM fixture.f0_users f WHERE f.id = u.id;
  UPDATE test_support.clock SET fixed_at = fixture.t0(), updated_at = now() WHERE singleton;
  DELETE FROM test_support.fault_hook;
  DELETE FROM fixture.alias_map;
  DELETE FROM fixture.snapshots;
  UPDATE fixture.run_info SET case_id = NULL, variant = NULL, clock_spec = NULL, seeded_at = NULL;
  RETURN fixture.check_f0();
END $$;

CREATE FUNCTION fixture.check_f0() RETURNS text LANGUAGE plpgsql STABLE AS $$
DECLARE v_expected text; v_now text := fixture.f0_hash();
BEGIN
  SELECT hash INTO v_expected FROM fixture.f0_expected WHERE singleton;
  IF v_expected IS NULL THEN RAISE EXCEPTION 'Chưa build F0 trên database này'; END IF;
  IF v_now <> v_expected THEN
    RAISE EXCEPTION 'Database không ở trạng thái F0 (hash % khác F0 %). Chạy reset trước khi seed.', v_now, v_expected;
  END IF;
  RETURN 'F0 OK ' || v_now;
END $$;

-- ---------------------------------------------------------------------------
-- Manifest của lần chạy: alias -> id, thời gian đã quy đổi, đồng hồ (PA4 §3.5.4).
CREATE FUNCTION fixture.manifest() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'case', r.case_id, 'variant', r.variant,
    'title', c.title, 'actors', c.actors, 'seed', c.seed_summary,
    'clock', jsonb_build_object('spec', r.clock_spec,
        'local', (SELECT fixture.local(fixed_at) FROM test_support.clock),
        'utc', (SELECT fixture.utc(fixed_at) FROM test_support.clock),
        'otherClocksForThisCase', c.other_clocks),
    'f0Hash', (SELECT hash FROM fixture.f0_expected),
    'seededAt', r.seeded_at,
    'conventions', jsonb_build_object('timeZone', 'Asia/Ho_Chi_Minh (UTC+07:00)',
        'T0', '2030-07-01 08:00:00 = 2030-07-01T01:00:00Z', 'D', '2030-07-02', 'Dplus1', '2030-07-03'),
    'accounts', (SELECT jsonb_object_agg(a.alias, jsonb_build_object('userId', u.id, 'email', a.email, 'role', a.role,
                   'firebaseUidProvisioned', u.firebase_uid NOT LIKE 'unprovisioned-%'))
                 FROM fixture.account a JOIN public.users u ON lower(u.email) = lower(a.email)),
    'rooms', (SELECT jsonb_object_agg(rm.code, jsonb_build_object('id', rm.id, 'state', rm.state, 'capacity', rm.capacity,
                 'photoRef', rm.photo_ref,
                 'equipment', coalesce((SELECT jsonb_agg(e.equipment_code ORDER BY e.equipment_code)
                                        FROM public.room_equipment e WHERE e.room_id = rm.id), '[]')))
              FROM public.rooms rm),
    'aliases', coalesce((SELECT jsonb_object_agg(m.alias, jsonb_build_object('kind', m.kind, 'id', m.id) || m.detail)
                         FROM fixture.alias_map m), '{}'),
    'notes', c.notes)
  FROM fixture.run_info r
  LEFT JOIN fixture.catalog c ON c.case_id = r.case_id AND c.variant = r.variant
  WHERE r.singleton
$$;

INSERT INTO fixture.run_info (singleton) VALUES (true);
