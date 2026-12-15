CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE public.rooms (
    id uuid PRIMARY KEY,
    code text NOT NULL CHECK (code <> '' AND code = btrim(code)),
    name varchar(80) NOT NULL CHECK (name ~ '[^[:space:]]'),
    floor text,
    capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 50),
    description varchar(250),
    photo_ref text,
    state text NOT NULL CHECK (state IN ('active', 'suspended')),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX rooms_normalized_code ON public.rooms (lower(code));

CREATE TABLE public.room_equipment (
    room_id uuid REFERENCES public.rooms(id),
    equipment_code text CHECK (equipment_code IN ('WHITEBOARD', 'DISPLAY_SCREEN', 'POWER_OUTLET', 'AIR_CONDITIONER', 'WIFI')),
    PRIMARY KEY (room_id, equipment_code)
);
CREATE INDEX room_equipment_code_room ON public.room_equipment(equipment_code, room_id);

CREATE TABLE public.booking_requests (
    id uuid PRIMARY KEY,
    owner_id uuid NOT NULL REFERENCES public.users(id),
    room_id uuid NOT NULL REFERENCES public.rooms(id),
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL,
    group_size integer NOT NULL CHECK (group_size >= 1),
    status text NOT NULL CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
    purpose text NOT NULL CHECK (purpose IN ('GROUP_STUDY', 'PROJECT_DISCUSSION', 'ASSIGNMENT_WORK', 'ACADEMIC_RESEARCH', 'OTHER')),
    note varchar(250),
    submission_key uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT booking_owner_submission UNIQUE (owner_id, submission_key),
    UNIQUE (id, room_id, start_at, end_at),
    CHECK (isfinite(start_at) AND isfinite(end_at) AND start_at < end_at)
);
CREATE INDEX booking_owner_history ON public.booking_requests(owner_id, created_at DESC, id DESC);
CREATE INDEX booking_queue ON public.booking_requests(status, created_at, id);
CREATE INDEX booking_room_approved ON public.booking_requests(room_id, start_at) WHERE status = 'Approved';

CREATE TABLE public.booking_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id uuid NOT NULL REFERENCES public.booking_requests(id),
    actor_id uuid NOT NULL REFERENCES public.users(id),
    occurred_at timestamptz NOT NULL,
    previous_status text,
    new_status text NOT NULL,
    reason varchar(250) CHECK (reason IS NULL OR (reason = btrim(reason) AND reason ~ '[^[:space:]]')),
    CHECK (CASE WHEN previous_status IS NULL THEN new_status = 'Pending'
                WHEN previous_status = 'Pending' THEN new_status IN ('Approved', 'Rejected', 'Cancelled')
                WHEN previous_status = 'Approved' THEN new_status = 'Cancelled'
                ELSE false END),
    CHECK (new_status <> 'Rejected' OR reason IS NOT NULL)
);
CREATE INDEX booking_event_history ON public.booking_events(request_id, occurred_at, id);

CREATE TABLE public.maintenance_blocks (
    id uuid PRIMARY KEY,
    room_id uuid NOT NULL REFERENCES public.rooms(id),
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL,
    reason varchar(250) NOT NULL CHECK (reason = btrim(reason) AND reason ~ '[^[:space:]]'),
    state text NOT NULL CHECK (state IN ('active', 'removed')),
    created_by uuid NOT NULL REFERENCES public.users(id),
    created_at timestamptz NOT NULL,
    removed_by uuid REFERENCES public.users(id),
    removed_at timestamptz,
    UNIQUE (id, room_id, start_at, end_at),
    CHECK (isfinite(start_at) AND isfinite(end_at) AND start_at < end_at),
    CHECK ((state = 'active' AND removed_by IS NULL AND removed_at IS NULL)
        OR (state = 'removed' AND removed_by IS NOT NULL AND removed_at IS NOT NULL))
);
CREATE INDEX maintenance_room_history ON public.maintenance_blocks(room_id, start_at, id);

CREATE TABLE public.room_occupancy (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    room_id uuid NOT NULL REFERENCES public.rooms(id),
    booking_id uuid UNIQUE,
    maintenance_id uuid UNIQUE,
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL,
    FOREIGN KEY (booking_id, room_id, start_at, end_at) REFERENCES public.booking_requests(id, room_id, start_at, end_at),
    FOREIGN KEY (maintenance_id, room_id, start_at, end_at) REFERENCES public.maintenance_blocks(id, room_id, start_at, end_at),
    CHECK ((booking_id IS NULL) <> (maintenance_id IS NULL)),
    CHECK (isfinite(start_at) AND isfinite(end_at) AND start_at < end_at),
    CONSTRAINT occupancy_no_overlap EXCLUDE USING gist (room_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&)
);
