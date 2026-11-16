-- Schools, hostels, logins, and the columns the reason queue and flags use.
-- A new database runs this automatically. Apply it by hand to an existing one:
--   docker compose exec -T db psql -U hostel -d hostel < db/03_tenancy_auth.sql
-- Existing single-school rows are moved into one school and one hostel.

BEGIN;

CREATE TYPE user_role AS ENUM ('statedge_admin', 'school');

CREATE TABLE schools (
  id                       serial PRIMARY KEY,
  name                     text NOT NULL,
  -- A sign-out longer than this (or its reason's expected time, if longer) is flagged for review.
  default_max_away_minutes integer NOT NULL DEFAULT 720,
  is_active                boolean NOT NULL DEFAULT true,
  created_at               timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE hostels (
  id         serial PRIMARY KEY,
  school_id  integer NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id                   serial PRIMARY KEY,
  email                text NOT NULL UNIQUE, -- always stored lower-case
  password_hash        text NOT NULL,
  role                 user_role NOT NULL,
  school_id            integer REFERENCES schools(id) ON DELETE CASCADE,
  -- NULL = every hostel in the school. No ON DELETE SET NULL: that would widen access.
  hostel_id            integer REFERENCES hostels(id),
  display_name         text NOT NULL,
  must_change_password boolean NOT NULL DEFAULT true,
  failed_attempts      integer NOT NULL DEFAULT 0,
  locked_until         timestamptz,
  is_active            boolean NOT NULL DEFAULT true,
  created_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_school_role_check CHECK ((role = 'school') = (school_id IS NOT NULL))
);

CREATE TABLE sessions (
  token_hash       text PRIMARY KEY, -- SHA-256 of the cookie value; the value itself is never stored
  user_id          integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- The school a StatEdge admin has opened to work in.
  acting_school_id integer REFERENCES schools(id) ON DELETE CASCADE,
  expires_at       timestamptz NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE learners ADD COLUMN hostel_id integer REFERENCES hostels(id);
ALTER TABLE devices  ADD COLUMN hostel_id integer REFERENCES hostels(id);
ALTER TABLE reasons
  ADD COLUMN school_id  integer REFERENCES schools(id),
  -- A fingerprint sign-out inside this window gets this reason automatically.
  ADD COLUMN auto_days  text, -- weekday digits, 0 = Sunday: '12345' is Monday to Friday
  ADD COLUMN auto_start text, -- 'HH:MM' in hostel time
  ADD COLUMN auto_end   text;

DO $$
DECLARE
  s integer;
  h integer;
BEGIN
  IF EXISTS (SELECT 1 FROM learners) OR EXISTS (SELECT 1 FROM devices) OR EXISTS (SELECT 1 FROM reasons) THEN
    INSERT INTO schools (name)
    VALUES (COALESCE((SELECT value FROM app_settings WHERE key = 'school_name'), 'School'))
    RETURNING id INTO s;
    INSERT INTO hostels (school_id, name)
    VALUES (s, COALESCE((SELECT value FROM app_settings WHERE key = 'hostel_name'), 'Hostel'))
    RETURNING id INTO h;
    UPDATE learners SET hostel_id = h;
    UPDATE devices SET hostel_id = h;
    UPDATE reasons SET school_id = s;
  END IF;
END $$;

ALTER TABLE learners ALTER COLUMN hostel_id SET NOT NULL;
ALTER TABLE devices  ALTER COLUMN hostel_id SET NOT NULL;
ALTER TABLE reasons  ALTER COLUMN school_id SET NOT NULL;

-- Codes and scanner person numbers only need to be unique inside one hostel.
-- The constraint names stay the same: endpoints match on them for friendly errors.
ALTER TABLE learners
  DROP CONSTRAINT learners_code_key,
  DROP CONSTRAINT learners_fingerprint_id_key,
  ADD CONSTRAINT learners_code_key UNIQUE (hostel_id, code),
  ADD CONSTRAINT learners_fingerprint_id_key UNIQUE (hostel_id, fingerprint_id);

ALTER TABLE movements
  -- Staff member who entered a manual movement (recorded_at is when it happened, created_at when it was typed).
  ADD COLUMN recorded_by_user_id   integer REFERENCES users(id) ON DELETE SET NULL,
  -- Staff member who chose the reason; NULL with a reason set means an automatic rule did.
  ADD COLUMN reason_set_by_user_id integer REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN review_note           text,
  ADD COLUMN reviewed_by_user_id   integer REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN reviewed_at           timestamptz;

COMMIT;
