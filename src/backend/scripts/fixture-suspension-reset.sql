-- Optional compatibility hook for #79's in-place reset on an isolated PA4 test DB.
\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
  IF current_database() !~ '^room4u_(func|test)(_[a-z0-9]+)*$'
     OR to_regprocedure('fixture.reset_in_place()') IS NULL
     OR to_regclass('test_support.clock') IS NULL THEN
    RAISE EXCEPTION 'Expected a dedicated PA4 fixture database';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION fixture.reset_suspensions() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  TRUNCATE public.room_suspensions;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS fixture_reset_suspensions ON public.room_occupancy;
CREATE TRIGGER fixture_reset_suspensions AFTER TRUNCATE ON public.room_occupancy
FOR EACH STATEMENT EXECUTE FUNCTION fixture.reset_suspensions();
COMMIT;
