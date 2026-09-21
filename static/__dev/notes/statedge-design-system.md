# StatEdge Design System — how it maps into this project

The brand ships its own system (tokens, brand components, and an oxlint
adherence config). This project is not a React+Tailwind app, so the system is
ported rather than imported. What follows is the mapping, so a later session
does not reinvent it or drift from the brand.

## Token naming

The design system publishes colours as bare HSL triplets (`--navy-950: 218 60%
5%`) so tints compose: `hsl(var(--accent) / 0.15)`. Floot's base.css instead
needs its semantic tokens to be complete CSS colours. Both are in base.css:

- `--se-*` — the brand's raw triplets, verbatim from `tokens/colors.css`. Use
  these whenever you need a tint or an alpha: `hsl(var(--se-accent) / 0.15)`.
- Floot's semantic names (`--background`, `--primary`, `--border`, …) — complete
  colours derived from the `--se-*` triplets. Use these for plain fills.

Mapping worth knowing, because the two systems use one word differently:
- StatEdge `--accent` (orange) is the primary CTA colour, so it maps to Floot's
  **`--primary`**. The kit's `<Button>` default variant is therefore the orange
  gradient CTA, matching the design system's `variant="accent"`.
- StatEdge `--primary` (royal blue) is secondary emphasis and data lines, so it
  maps to Floot's **`--info`** and `--chart-color-1`.
- Floot's `--accent` is a hover/surface token in its kit, so it holds navy-700.

## Fonts

Space Grotesk / Inter / JetBrains Mono, imported at the top of base.css exactly
as `tokens/typography.css` does. The adherence config rejects any other family.
Note this deliberately overrides Floot's own design guide, which discourages
Space Grotesk and Inter as display faces — the brand wins.

## Motifs that became components

The system's `.se-*` utility classes cannot live in base.css (Floot allows only
`:root` and `.dark` there), so they are components instead:

- `components/GlassPanel` — `.se-glass-panel`
- `components/Eyebrow` — `.se-eyebrow` (mono caps + accent tick rule)
- `components/SectionHead` — the numbered "01 · EYEBROW" + display headline
- `components/BrandBackdrop` — the radial hero glow + `.se-grid-overlay`
- `components/StatTile` — the MetricStat pattern, scaled down for a dashboard

## Deliberate departures

- `MetricStat` in the system is a 32px-padded marketing card. The admin board
  needs four of them in a row above a dense table, so `StatTile` keeps the
  type treatment and tone colours but is much tighter.
- `LiveFixtureRow` and the marquee are marketing-site patterns with no counterpart
  here; they are not ported.
- The system is drawn entirely from the marketing site — its own README notes the
  Tournament Manager product UI was never in the source. The admin screens are
  therefore a product dialect decided in this project, not something to copy from
  the site. `static/__dev/design-principles.md` records the rules used.

## Assets

Uploaded to project storage (reference by these paths, never re-upload):
- `/_cdn/static/5ba07c82-e3db-43da-9b2e-414e2ab32725-statedge-icon.png` — icon mark (healthy)
- `/_cdn/static/e4331b06-eaa8-48ae-8f9c-8f448a078b0c-statedge-logo.png` — horizontal
  lockup. **CORRUPT — do not use.** Verified 21 Sept 2026: it serves 200 and has a
  valid IHDR (420×134), but its IDAT chunk fails its CRC and will not inflate, so
  browsers cannot decode it. That is why the kiosk "powered by" mark (and the admin
  sidebar logo) showed nothing. `components/StatEdgeMark` now composes the lockup
  from the icon PNG + a live Space Grotesk wordmark instead. If a fresh lockup is
  uploaded, verify it decodes before switching back.

The source PNGs are up to 9.5 MB; these are quantised web copies. No SVG exists —
the brand README flags that as a known gap.