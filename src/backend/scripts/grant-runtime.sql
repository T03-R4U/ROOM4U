-- Run with psql as database owner: psql <connection> -v runtime_role=room4u_app -f scripts/grant-runtime.sql
\set ON_ERROR_STOP on
SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'runtime_role') \gexec
GRANT USAGE ON SCHEMA public TO :"runtime_role";
GRANT SELECT ON public.users, public.rooms, public.room_equipment, public.booking_requests,
  public.booking_events, public.maintenance_blocks, public.room_occupancy TO :"runtime_role";
GRANT INSERT, UPDATE ON public.rooms TO :"runtime_role";
GRANT INSERT ON public.booking_requests, public.booking_events, public.maintenance_blocks TO :"runtime_role";
GRANT UPDATE (status, updated_at) ON public.booking_requests TO :"runtime_role";
GRANT UPDATE (state, removed_by, removed_at) ON public.maintenance_blocks TO :"runtime_role";
GRANT INSERT, DELETE ON public.room_equipment, public.room_occupancy TO :"runtime_role";
GRANT USAGE ON SEQUENCE public.booking_events_id_seq, public.room_occupancy_id_seq TO :"runtime_role";
-- The optional assumed-schema fixture predates migration 003.
SELECT to_regclass('public.room_suspensions') IS NOT NULL AS has_suspensions \gset
\if :has_suspensions
GRANT SELECT, INSERT ON public.room_suspensions TO :"runtime_role";
GRANT UPDATE (end_at) ON public.room_suspensions TO :"runtime_role";
\endif
