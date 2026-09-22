-- Demo data for local runs only. Codes and fingerprint ids follow
-- static/__dev/notes/architecture.md; names and phone numbers are made up.
-- Delete this file (before the first `docker compose up`) to start empty.

INSERT INTO app_settings (key, value) VALUES
  ('school_name', 'Demo High School'),
  ('hostel_name', 'Demo Hostel'),
  ('sms_provider', 'simulated'),
  ('sms_sender_id', 'HOSTEL');

INSERT INTO reasons (label, description, expected_minutes, notify_parents, sort_order) VALUES
  ('Sport practice', 'After-school practice or match', 120, false, 1),
  ('Library / study', 'School library or study hall', 90, false, 2),
  ('Sick bay', 'Visiting the school nurse', 60, true, 3),
  ('Shop', 'Approved trip to the tuck shop', 30, false, 4),
  ('Weekend home', 'Signed out to go home', NULL, true, 5);

INSERT INTO learners (code, fingerprint_id, first_name, last_name, grade, house) VALUES
  ('4821', 'HIK-PERSON-4821', 'Amahle', 'Dlamini', 10, 'North'),
  ('3390', 'HIK-PERSON-3390', 'Liam', 'van der Merwe', 11, 'South'),
  ('5107', 'HIK-PERSON-5107', 'Zoe', 'Petersen', 9, 'North'),
  ('2264', 'HIK-PERSON-2264', 'Sipho', 'Nkosi', 12, 'East'),
  ('7745', 'HIK-PERSON-7745', 'Emma', 'Botha', 8, 'West'),
  ('6018', 'HIK-PERSON-6018', 'Thabo', 'Mokoena', 10, 'East');

INSERT INTO guardians (learner_id, name, phone, relationship)
SELECT id, 'Parent of ' || first_name, '+27000000' || code, 'Parent' FROM learners;

INSERT INTO devices (name, location, external_id, webhook_token) VALUES
  ('Main door', 'Hostel entrance', 'HIK-MAIN-001', 'localdevtoken0000000000000000001');
