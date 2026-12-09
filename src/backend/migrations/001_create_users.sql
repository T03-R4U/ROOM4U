CREATE TABLE public.users (
    id uuid PRIMARY KEY,
    firebase_uid varchar(128) NOT NULL UNIQUE,
    email text NOT NULL,
    full_name text NOT NULL CHECK (full_name ~ '[^[:space:]]'),
    student_code text,
    phone text,
    role text NOT NULL CHECK (role IN ('Student', 'Administrator')),
    created_at timestamptz NOT NULL
);
