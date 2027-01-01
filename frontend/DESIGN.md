# Slotwise design notes: Amethyst Tide

## Palette (`src/styles/tokens.css`)
| Token | Hex | Use |
|---|---|---|
| night / plum | #24103D / #4B1E7A | dark surfaces, raised dark surfaces |
| violet / lilac | #7038A5 / #A56DE2 | brand and focus ring / accents on dark |
| haze / mist | #D6B6F5 / #F3E8FF | booked slots and lines / tints |
| tide / deep | #2ED4C7 / #062C30 | primary action and free slots / text on tide |
| tide-ink | #0B6B6E | teal text and links on light |
| sapphire / sapphire-ink | #3B82F6 / #0D2C8E | "mine" fill / its text |
| paper / card / ink / muted | #FBF8FF / #FFFFFF / #1A0E2E / #5E5470 | app surfaces and text |
| amber | #F5B83D | offers, strikes, warnings (night text) |
| coral / danger | #FF5C7A / #C2334F | errors on dark / on light |

No gradients, glass or drop shadows. Depth comes from solid layers, 1 px lines and motion.
The one repeating pattern is the flat two-colour hatch that marks a booked slot.

## Type
Bricolage Grotesque 600 to 800 (display), IBM Plex Sans (body), IBM Plex Mono (times, codes, counts).
Scale: 14 small, 16 body, 20 section, 28 page title, 44 to 80 landing headline (fluid).

## Spacing and shape
4 px base. Cards 16 px padding, 16 px radius. Controls 12 px radius, at least 44 px tall.

## Slot states (never colour alone)
| State | Look |
|---|---|
| free | solid tide, plus icon |
| booked | haze with diagonal hatching |
| mine | sapphire ring and tint, check icon |
| blocked | grey, lock icon, "Blocked" |
| past | 40 percent opacity |

## Motion (`src/styles/motion.ts`)
tap 120, ui 220, sheet 320, reveal 600, cinematic 900 ms. Entrances use out-expo; sheets use a
spring (420 / 34). Only transform and opacity move. No animation delays a request or hides a
result. Reduced motion turns movement into short fades and switches off Lenis, parallax and
SplitText. On touch: hover becomes press, tilt becomes a slow drift.

## Screens
Landing, sign in and register, browse, resource day grid with booking sheet, my bookings,
waitlist offer banner, alerts, profile, staff desk, admin, not found.

## Why no Three.js, Lottie or Rive
The depth we need is a tilted isometric grid. SVG and CSS transforms do that with no extra
download, stay sharp on any phone, follow the colour tokens and can be turned off for reduced
motion. A 3D engine or animation runtime would add hundreds of kilobytes and load time for
students on mobile data.

# Redesign: Neon Campus

## Why the first version looked ordinary
1. Every screen was white cards with one thin outline on near-white, so nothing led the eye.
2. Titles were 28 px everywhere. No scale contrast, no display moment inside the app.
3. Free slots were one flat wall of teal: a full day read as a colour swatch, not a timetable.
4. Sign in was a centred form card, the same as any starter template.
5. Courts, labs and rooms looked identical. Only the words differed.
6. The landing page told its story once in the hero and then became a stack of boxes.
