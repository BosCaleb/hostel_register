# Hostel Register (StatEdge)

Source export of the Floot project `7dacc57f-811e-43b0-afa2-eaa2e8c18031`, taken 21–22 September 2026.

Floot has no one-click source export. These files were read through Floot's tools and written out one by one. Each file was then checked against the character count Floot reports for it.

## Layout

This follows Floot's project structure:

- `pages/`: `_index.tsx` is the kiosk; `admin*.tsx` are the admin split-screens.
- `components/`: includes SplitView, StatEdgeMark and the UI kit.
- `helpers/`
- `endpoints/`: GET/POST handlers plus a `.schema.ts` for each; `board_GET` now returns `roster`.
- `static/`
- `base.css`: holds the design tokens.

## What's in it

All 251 of the project's files are here. Each one was checked exactly against the character count Floot reports for it. The count includes the 37 UI-kit showcase files (`components/*.example.tsx`), which are demo pages that the app itself doesn't use.

## Known issues

- **The StatEdge lockup PNG is corrupt.** `statedge-logo.png` (e4331b06-…) has a failing IDAT CRC. `StatEdgeMark` now draws the icon PNG with a live "StatEdge" wordmark instead. Re-upload a clean lockup if you want the original artwork back.
- **The GitHub repo BosCaleb/hostel_register is public.**

## Signing in

Every screen and every API route needs a login, except the scanner address, which has its own per-door token.

- **StatEdge admin** signs in and lands on `/statedge`: schools, their hostels and their users. "Open this school" lets the admin work in that school's screens, including Doors.
- **School user** (the hostel mother) signs in with an email address and password and lands on `/admin`. StatEdge sets a temporary password; the user must choose their own at the first sign-in.
- **First admin:** set `STATEDGE_ADMIN_EMAIL` and `STATEDGE_ADMIN_PASSWORD`, then sign in with those two values. The account is created at that moment, and only while no StatEdge admin exists.

One installation serves many schools. A school has one or more hostels; learners and doors belong to a hostel, reasons to a school. A user sees one hostel or all the hostels of their school.

## How a door works without a tablet

- A fingerprint scan records the movement at once, in both directions.
- A sign-out with no reason waits in **Needs a reason** on the live board. The hostel mother ticks one learner or many and chooses the reason; the parent SMS goes out then.
- A reason can have a time window (Reasons screen, "Set automatically"), e.g. School on weekdays 06:30 to 07:45. Scans inside it get that reason without waiting.
- The hostel mother can sign a learner out or in by hand, or add a scan that was missed. These are stored as manual, with her name.
- A learner away longer than the school's limit (12 hours by default), or than their reason's expected time if that is longer, appears under **To review** until she notes what she found.

The scanner (Hikvision DS-K1T804AMF) cannot post to the cloud itself. Run `npx tsx tools/hik-listen.ts --stream <scanner ip> --forward "<scanner address from the Doors screen>"` on a machine at the hostel.

## Database changes

`db/*.sql` runs by itself only on an empty database. On an existing one, apply new files by hand, in order:

```
docker compose exec -T db psql -U hostel -d hostel < db/03_tenancy_auth.sql
```

## Secrets

No credentials are in this export. Set them as environment variables; `.env.example` lists the names.
