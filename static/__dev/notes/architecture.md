# Architecture notes

## Scanner → tablet (the bit that is easy to get wrong)

A Hikvision access controller cannot ask a learner for a reason, and the tablet
cannot see the reader. They are joined by Floot Realtime:

1. The device POSTs its event to `/_api/scanner/event?token=<device token>`
   (Hikvision: Network → HTTP Listening). The token is per-device, stored in
   `devices.webhook_token`, rotatable from `/admin/doors`. Hikvision cannot set
   custom headers, hence the query string.
2. `endpoints/scanner/event_POST` digs the person id out of the payload
   (`employeeNoString`, `employeeNo`, `personId`, … — firmware varies, so it walks
   the object) and matches it to `learners.fingerprint_id`.
3. If the learner is currently OUT → it records the sign-in immediately and
   publishes `{type:"completed", receipt}` to `channels.door(externalId)`.
   If the learner is IN → it records **nothing** and publishes
   `{type:"identified", learner}`; the tablet at that door shows the reason grid
   and the sign-out is written when the learner taps one.
4. `helpers/recordMovement` publishes to `channels.board()` on every write, which
   is what keeps `/admin` live without polling.

Realtime grants are wide open (`door:*`, `board:live`) in
`endpoints/_realtime/token_POST` because there is no auth yet. When logins land,
scope the grants per user there.

## SMS

`helpers/sendSms` switches on the `sms_provider` row in `app_settings`
(`simulated` | `twilio` | `bulksms` | `clickatell`). Credentials come from env
vars and are never stored in the database; `simulated` logs the message and
records it in `sms_messages` without sending, which is how the pipeline stays
testable with no provider account.

`helpers/sendMovementSms` composes the body, normalises each guardian number to
E.164 via `helpers/normalizePhone` (SA local formats included), sends, and writes
one `sms_messages` row per recipient — including failures, so a wrong number is
visible on the board rather than silent. It refuses to send twice for the same
movement.

## Data model

`learners` → `guardians` (1:n, `receives_sms` per guardian)
`reasons` (`notify_parents`, `expected_minutes` → overdue flagging)
`movements` (the register; `closed_by_movement_id` pairs a sign-in to its sign-out)
`sms_messages` (delivery log, keyed to the movement)
`devices` (doors + webhook tokens)
`app_settings` (school name, SMS provider, sender id)

## Demo data

Six learners, codes 4821 / 3390 / 5107 / 2264 / 7745 / 6018, fingerprint ids
`HIK-PERSON-<code>`. Guardian numbers are fake. Clear these before real use.