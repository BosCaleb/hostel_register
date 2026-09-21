# Hostel Register (StatEdge)

Source export of the Floot project `7dacc57f-811e-43b0-afa2-eaa2e8c18031`, taken 21 September 2026.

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

222 of 251 files are included, and every included file matches Floot exactly. That covers all the app code: pages, endpoints, helpers, base.css, static files and every runtime component.

29 UI-kit showcase files (`components/*.example.tsx`) are missing. They are demo pages only and nothing in the app imports them. Floot's daily build-action limit was hit partway through reading them. They are listed in `MISSING_EXAMPLES.txt`.

## Known issues

- **The StatEdge lockup PNG is corrupt.** `statedge-logo.png` (e4331b06-…) has a failing IDAT CRC. `StatEdgeMark` now draws the icon PNG with a live "StatEdge" wordmark instead. Re-upload a clean lockup if you want the original artwork back.
- **/admin has no authentication.** Also, the GitHub repo BosCaleb/hostel_register is public.
- **There is no manual sign-out action.** This is still undecided.

## Secrets

No credentials are in this export. Set them as environment variables; `.env.example` lists the names.
