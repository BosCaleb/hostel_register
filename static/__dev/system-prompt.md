# Hostel Sign In & Out

A sign-in/sign-out register for a South African school hostel, built for StatEdge.
Learners identify themselves with a **Hikvision fingerprint scanner** at a hostel
door. Signing OUT requires choosing a **reason**; reasons flagged `notify_parents`
send the learner's guardians an **SMS** at that moment. Signing back IN needs no
reason and completes on the scan alone.

Audience: boarders (the door tablet) and hostel supervisors (the admin screens).
Times are always displayed in **Africa/Johannesburg**, whatever the device clock
says — see `helpers/hostelTime`.

## Look and feel

This is a **StatEdge** product and is built on the StatEdge Design System —
navy ground, orange emphasis, royal blue for data, SA green for live moments;
Space Grotesk / Inter / JetBrains Mono; glass panels, numbered eyebrows, mono
all-caps labels, tabular numerals. It is **dark only** — there is no light theme
and no theme switch. Do not introduce a colour, font or radius that is not a
token in `base.css`.

Read `static/__dev/notes/statedge-design-system.md` before any visual change: it
records how the brand's tokens map onto Floot's semantic names (they use the
word "accent" differently), which motifs became components, and where this
project deliberately departs from the system. `static/__dev/design-principles.md`
holds the rules for the two registers — the kiosk is the broadcast surface, the
admin screens are the restrained product dialect.

Branding is per-school: the kiosk leads with the school's own name (from the
`school_name` setting) and carries StatEdge only as a "powered by" mark in the
footer. The admin screens are StatEdge-branded.

## Screens

- `/` — the door kiosk. Full-screen, no chrome, big touch targets, works in the
  dark. Opens per door with `?door=<device externalId>`.
- `/admin` — live board: who is out right now, how long, overdue, parents told.
- `/admin/learners` — boarders, their kiosk code, fingerprint id, and guardians.
- `/admin/reasons` — the reason list and which ones trigger an SMS.
- `/admin/doors` — one card per scanner with its listening address and token.

## Rules that matter

- Every movement is written through `helpers/recordMovement` — the kiosk, the
  scanner webhook and manual admin actions all go through it. Debounce, direction
  checks, reason snapshotting and the parent SMS live there and nowhere else.
- A second scan within 20s returns the previous receipt instead of a new row.
- `reason_label` is snapshotted onto the movement so renaming a reason never
  rewrites history.
- "Currently out" means a `direction='out'` movement with `closed_by_movement_id
  IS NULL`.
- A sign-out recorded with no reason sends **no** SMS until a supervisor sets one
  on the live board (`admin/resolve_reason`).

## Not built yet

There is **no authentication** — the admin screens are open to anyone with the
URL. This is the main gap before real learner data goes in.

Architecture and setup detail: `static/__dev/notes/architecture.md`.