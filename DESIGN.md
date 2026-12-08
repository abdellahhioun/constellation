# Nocturne — visual direction

Chosen direction for Constellation. Calm, premium, night-sky. Warm serif editorial on
near-black indigo.

## Inspiration (measured, not vibes)

- **linear.app** — body `rgb(8,9,10)`, Inter, body text clustered at 13 px and 15 px with a
  64 px display face, text `rgb(247,248,248)`, muted `rgb(138,143,152)`, structure at
  radius 0, cards 8–12 px, pills 9999 px. Take: restraint. Hairlines, small labels, one accent.
- **are.na** — background pure black, editorial type at 13/19 px, grey ramp
  `rgb(229) → rgb(178) → rgb(105)`, 3 px radii, quiet density. Take: the calm. Lots of
  space, small voice, no shouting.

Avoided: pure black (too cold), neon purple gradients, gradient text, glass with big shadows.

## Type

| Role | Face | Size / tracking |
| --- | --- | --- |
| Display | Fraunces Variable (opsz, SOFT 40, WONK 1) | 64 / 40 / 26 px, line-height 1.02–1.1 |
| Body | Inter Variable | 14 px, -0.01em |
| Label | Inter | 11 px uppercase, 0.16em |
| Numbers | Fraunces, `tabular-nums` | 44–56 px for stats |

Fraunces gives the warmth: soft rounded terminals and a slightly wonky `g`, which reads as
hand-set rather than corporate. Inter keeps every control legible at 11 px.

## Palette

| Token | Hex | Role |
| --- | --- | --- |
| `ink` | `#07070F` | page, deepest sky |
| `night` | `#0B0A16` | panel base |
| `indigo` | `#141227` | raised surfaces, canvas haze |
| `parchment` | `#F2EBDD` | primary text (warm, never pure white) |
| `ash` | `#9A94A8` | secondary text |
| `hairline` | `rgba(238,233,255,0.10)` | borders |
| `gold` | `#E7C48D` | accent: done, streak glow |
| habit hues | `#A8C3A0` `#D79AA6` `#93B4DA` `#B49CD2` `#E0B276` | one per habit star |

Text is warm parchment on indigo-black: the contrast is high but the temperature stays soft.

## Depth & surface

Glass panel: `backdrop-filter: blur(18px)`, fill `rgba(236,232,255,0.055)`, 1 px hairline,
inset top highlight `rgba(255,255,255,0.06)`, radius 24 px. Rows: radius 14 px. No drop
shadows except a whisper under the panel (`0 24px 80px rgba(0,0,0,0.45)`). The sky does the
drama; the UI stays quiet.

## Motion

- Hover/focus: 120 ms ease-out.
- Panel: 240 ms `cubic-bezier(.2,.8,.2,1)`.
- Check-off: 420 ms spring `cubic-bezier(.2,.9,.25,1.2)` — star pops, ring draws, streak numeral ticks.
- Twinkle: 3–7 s per star, sine, never synchronised.
- Parallax: 1.5 % pointer drift, damped at 0.06/frame.
- `prefers-reduced-motion`: parallax and twinkle off, stars still.

## Layout

Sky is full-bleed and always behind. Today panel is 380 px, docked right on ≥1024 px,
a bottom sheet under that. Stats is a centred 1120 px column on the same night sky.
