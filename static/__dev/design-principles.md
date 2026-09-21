DISTINCTIVE THREAD — "the operating system for school sport, at the hostel door."
This is a StatEdge product, and it is built from the StatEdge Design System (tokens, type, components and adherence rules shipped by the brand — see static/__dev/notes/statedge-design-system.md). Deep navy ground, orange as the single emphasis colour, royal blue for data and secondary emphasis, SA green reserved for live/accounted-for moments only. Broadcast framing: numbered eyebrows, mono all-caps labels, tabular numerals, dot indicators instead of emoji. It should read like the dashboard chrome of a sports-data company, never like a school portal.

MODE — dark only. The design system is navy dark-only and this app follows it exactly. There is no light theme and no theme switch. The kiosk lives at a hostel door and runs through the night; the admin screens are read in a dim duty office.

TWO REGISTERS, ONE SYSTEM.
- The door kiosk is the broadcast surface: generous pacing, hero-scale Space Grotesk, a radial glow anchored behind the scan target, the blueprint grid faded at the edges, a pulsing accent ring, a confirmation that lands like a scoreboard result. Learners and parents see this screen, so it carries the brand at full strength.
- The admin screens are the product dialect: the same tokens, type and palette exactly, but tight pacing and a lot of truth per screen. Glass panels wrap real panels only, never every row. Glows are reserved for live and overdue states. No marquees, no scroll-reveal, no count-up. A supervisor checks this board twenty times a night and must read it in one glance.

COLOUR DISCIPLINE — one accent. Orange (--primary) is the CTA and the emphasis colour; blue (--info) carries data lines and secondary emphasis; green (--success) means accounted-for and is used sparingly; red (--error) means overdue. Categories — reasons, houses, grades — differentiate by weight, rule and icon, never by inventing a hue. Max two background colours in any composition: navy base plus one soft radial glow.

SURFACE — the glass panel is the signature surface: translucent navy, 14px backdrop blur, hairline border, soft inset top highlight, large soft shadow. Opaque cards are for dense tabular content that would read noisy translucent — which is most of the admin board. Hairline borders at low opacity; radius 14px base, pills for badges, 24px for kiosk hero panels. Never sharp corners on a panel.

TYPE — Space Grotesk for display and headings with tightened tracking (-0.02em); Inter for body and UI; JetBrains Mono for eyebrows, timestamps, learner codes, counts and anything in a column. Mono labels are FULL CAPS with wide tracking (0.15–0.22em). Tabular numerals wherever a number sits above or beside another number. Sentence case for body, Title Case for headings and nav.

MOTION — purposeful, never decorative bounce. Fades on entry, a slow pulse on the scanner ring, a stamp on confirmation. Hover lifts 2–4px and brightens the border toward accent; never a colour invert or scale pop. Disabled drops to 50% opacity.

NO emoji, no photography, no illustration. Status is a coloured dot and a mono tag.