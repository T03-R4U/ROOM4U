-- ROOM4U PA5 #69 - LƯỢC ĐỒ GIẢ ĐỊNH, CHỈ DÙNG ĐỂ CHẠY THỬ FIXTURE TRÊN MÁY
-- ---------------------------------------------------------------------------
-- Tại thời điểm soạn (13/12/2026), nhánh feat/backend-phuc (#66) mới có
-- migrations/001_create_users.sql. Sáu bảng còn lại được viết lại từ PA3 §6
-- (Data Design) và ADR-002/ADR-005 để kiểm tra script seed/reset.
--
-- KHÔNG commit file này thành migration và KHÔNG chạy trên staging/demo.
-- Khi Phúc merge migration thật (#70, #72), chạy `build` không có
-- --assumed-schema; nếu tên cột hoặc giá trị state khác, sửa sql/10_fixture_lib.sql.
--
-- Các điểm GIẢ ĐỊNH cần Phúc xác nhận (đánh dấu ASSUMED bên dưới):
--   * rooms.state dùng chữ thường 'active' / 'suspended'
--   * booking_requests.status dùng 'Pending' / 'Approved' / 'Rejected' / 'Cancelled'
--   * maintenance_blocks.state dùng 'active' / 'removed'
--   * booking_events.id và room_occupancy.id là identity

-- users: giống hệt migrations/001_create_users.sql của #66 (chỉ tạo khi chưa có).
CREATE TABLE IF NOT EXISTS public.users (
    id uuid PRIMARY KEY,
    firebase_uid varchar(128) NOT NULL UNIQUE,
    email text NOT NULL,
    full_name text NOT NULL CHECK (full_name ~ '[^[:space:]]'),
    student_code text,
    phone text,
    role text NOT NULL CHECK (role IN ('Student', 'Administrator')),
    created_at timestamptz NOT NULL
);

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE public.rooms (
    id uuid PRIMARY KEY,
    code text NOT NULL CHECK (btrim(code) <> ''),
    name varchar(80) NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
    floor text,
    capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 50),
    description varchar(250),
    photo_ref text,
    state text NOT NULL CHECK (state IN ('active', 'suspended')),          -- ASSUMED casing
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX rooms_code_normalized_uq ON public.rooms (lower(btrim(code)));

CREATE TABLE public.room_equipment (
    room_id uuid NOT NULL REFERENCES public.rooms(id),
    equipment_code text NOT NULL,
    CONSTRAINT room_equipment_pk PRIMARY KEY (room_id, equipment_code),
    CONSTRAINT room_equipment_code_check CHECK (equipment_code IN (
        'WHITEBOARD', 'DISPLAY_SCREEN', 'POWER_OUTLET', 'AIR_CONDITIONER', 'WIFI'))
);
CREATE INDEX room_equipment_code_room ON public.room_equipment (equipment_code, room_id);

CREATE TABLE public.booking_requests (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES public.users(id),
    room_id uuid NOT NULL REFERENCES public.rooms(id),
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL,
    group_size integer NOT NULL CHECK (group_size >= 1),
    status text NOT NULL CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')), -- ASSUMED casing
    purpose text NOT NULL CHECK (purpose IN (
        'GROUP_STUDY', 'PROJECT_DISCUSSION', 'ASSIGNMENT_WORK', 'ACADEMIC_RESEARCH', 'OTHER')),
    note varchar(250),
    submission_key uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CHECK (isfinite(start_at) AND isfinite(end_at) AND start_at < end_at),
    CONSTRAINT booking_requests_owner_key_uq UNIQUE (owner_id, submission_key),
    CONSTRAINT booking_requests_source_uq UNIQUE (id, room_id, start_at, end_at)
);
CREATE INDEX requests_owner_created ON public.booking_requests (owner_id, created_at DESC, id);
CREATE INDEX requests_status_created ON public.booking_requests (status, created_at, id);
CREATE INDEX requests_room_future_approved ON public.booking_requests (room_id, start_at) WHERE status = 'Approved';

CREATE TABLE public.booking_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id uuid NOT NULL REFERENCES public.booking_requests(id),
    actor_id uuid NOT NULL REFERENCES public.users(id),
    occurred_at timestamptz NOT NULL,
    previous_status text,
    new_status text NOT NULL,
    reason varchar(250),
    CHECK (
        (previous_status IS NULL AND new_status = 'Pending') OR
        (previous_status = 'Pending' AND new_status IN ('Approved', 'Rejected', 'Cancelled')) OR
        (previous_status = 'Approved' AND new_status = 'Cancelled')),
    CHECK (reason IS NULL OR char_length(btrim(reason)) BETWEEN 1 AND 250)
);
CREATE INDEX events_request_order ON public.booking_events (request_id, occurred_at, id);

CREATE TABLE public.maintenance_blocks (
    id uuid PRIMARY KEY,
    room_id uuid NOT NULL REFERENCES public.rooms(id),
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL,
    reason varchar(250) NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 250),
    state text NOT NULL CHECK (state IN ('active', 'removed')),            -- ASSUMED casing
    created_by uuid NOT NULL REFERENCES public.users(id),
    created_at timestamptz NOT NULL,
    removed_by uuid REFERENCES public.users(id),
    removed_at timestamptz,
    CHECK (isfinite(start_at) AND isfinite(end_at) AND start_at < end_at),
    CHECK ((state = 'active' AND removed_by IS NULL AND removed_at IS NULL) OR
           (state = 'removed' AND removed_by IS NOT NULL AND removed_at IS NOT NULL)),
    CONSTRAINT maintenance_blocks_source_uq UNIQUE (id, room_id, start_at, end_at)
);
CREATE INDEX maintenance_room_state_start ON public.maintenance_blocks (room_id, state, start_at);

CREATE TABLE public.room_occupancy (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    room_id uuid NOT NULL REFERENCES public.rooms(id),
    booking_id uuid UNIQUE,
    maintenance_id uuid UNIQUE,
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL,
    CHECK (isfinite(start_at) AND isfinite(end_at) AND start_at < end_at),
    CHECK ((booking_id IS NULL) <> (maintenance_id IS NULL)),
    FOREIGN KEY (booking_id, room_id, start_at, end_at)
        REFERENCES public.booking_requests (id, room_id, start_at, end_at),
    FOREIGN KEY (maintenance_id, room_id, start_at, end_at)
        REFERENCES public.maintenance_blocks (id, room_id, start_at, end_at),
    CONSTRAINT room_occupancy_no_overlap EXCLUDE USING gist (
        room_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&)
);
