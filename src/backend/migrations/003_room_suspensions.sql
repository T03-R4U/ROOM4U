-- Intake suspensions can overlap retained bookings.
CREATE TABLE public.room_suspensions (
    room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    start_at timestamptz NOT NULL,
    end_at timestamptz CHECK (end_at >= start_at)
);
CREATE UNIQUE INDEX room_suspensions_open ON public.room_suspensions(room_id) WHERE end_at IS NULL;
CREATE INDEX room_suspensions_history ON public.room_suspensions(room_id, start_at);

INSERT INTO public.room_suspensions (room_id, start_at)
SELECT id, now() FROM public.rooms WHERE state = 'suspended';
