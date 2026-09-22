-- Schema reconstructed from helpers/schema.tsx (kysely-codegen output).
-- Constraint names matter: endpoints match on learners_code_key,
-- learners_fingerprint_id_key and devices_external_id_key for friendly errors.

CREATE TYPE movement_direction AS ENUM ('in', 'out');
CREATE TYPE movement_method AS ENUM ('code', 'fingerprint', 'manual');
CREATE TYPE sms_status AS ENUM ('failed', 'queued', 'sent', 'skipped');

CREATE TABLE app_settings (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE devices (
  id            serial PRIMARY KEY,
  name          text NOT NULL,
  location      text,
  external_id   text CONSTRAINT devices_external_id_key UNIQUE,
  webhook_token text NOT NULL UNIQUE,
  is_active     boolean NOT NULL DEFAULT true,
  last_seen_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE learners (
  id             serial PRIMARY KEY,
  code           text NOT NULL CONSTRAINT learners_code_key UNIQUE,
  fingerprint_id text CONSTRAINT learners_fingerprint_id_key UNIQUE,
  first_name     text NOT NULL,
  last_name      text NOT NULL,
  grade          integer,
  house          text,
  is_active      boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE guardians (
  id           serial PRIMARY KEY,
  learner_id   integer NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  name         text NOT NULL,
  phone        text NOT NULL,
  relationship text,
  receives_sms boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX guardians_learner_id_idx ON guardians (learner_id);

CREATE TABLE reasons (
  id               serial PRIMARY KEY,
  label            text NOT NULL,
  description      text,
  expected_minutes integer,
  notify_parents   boolean NOT NULL DEFAULT false,
  is_active        boolean NOT NULL DEFAULT true,
  sort_order       integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE movements (
  id                    serial PRIMARY KEY,
  learner_id            integer NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  direction             movement_direction NOT NULL,
  method                movement_method NOT NULL DEFAULT 'manual',
  device_id             integer REFERENCES devices(id) ON DELETE SET NULL,
  reason_id             integer REFERENCES reasons(id) ON DELETE SET NULL,
  reason_label          text,
  note                  text,
  expected_return_at    timestamptz,
  closed_by_movement_id integer REFERENCES movements(id) ON DELETE SET NULL,
  recorded_at           timestamptz NOT NULL DEFAULT now(),
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX movements_learner_recorded_idx ON movements (learner_id, recorded_at DESC);
CREATE INDEX movements_recorded_idx ON movements (recorded_at DESC);

CREATE TABLE sms_messages (
  id                  serial PRIMARY KEY,
  movement_id         integer REFERENCES movements(id) ON DELETE SET NULL,
  guardian_id         integer REFERENCES guardians(id) ON DELETE SET NULL,
  to_phone            text NOT NULL,
  body                text NOT NULL,
  provider            text NOT NULL DEFAULT 'simulated',
  provider_message_id text,
  status              sms_status NOT NULL DEFAULT 'queued',
  error               text,
  sent_at             timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sms_messages_movement_id_idx ON sms_messages (movement_id);
