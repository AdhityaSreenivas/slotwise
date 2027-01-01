# Slotwise design: Neon Campus

## Why the first version looked ordinary
1. Every screen was white cards with one thin outline on near-white, so nothing led the eye.
2. Titles were 28 px everywhere. No scale contrast, no display moment inside the app.
3. Free slots were one flat wall of teal: a full day read as a colour swatch, not a timetable.
4. Sign in was a centred form card, the same as any starter template.
5. Courts, labs and rooms looked identical. Only the words differed.
6. The landing page told its story once in the hero and then became a stack of boxes.

## Colour (`src/styles/tokens.css`)
void #0D0618, night #1A0F33, electric #6C2BFF (brand), pulse #FF3D8B (active, conflict), volt #C6FF3D
(primary action, free), aqua #00D9C0 (mine, success), sun #FFC83D (offers, strikes), coral #FF5A4E
(offline), danger #C2261B (error text on light), paper #FFF9F2, haze #E9E3F5 (booked, tints).
Text on volt, pulse, aqua, sun and coral is always void. Courts are volt, labs aqua, rooms sun, everywhere.

## Type and space
Bricolage Grotesque 700 to 800, IBM Plex Sans, IBM Plex Mono for times, codes and counts.
Scale 12 / 14 / 16 / 20 / 28 / 44 / 72 / 112. Cards 20 px radius, controls are pills, targets 44 px or more.

## Slot states
Free: volt and plus. Booked: hatched haze. Mine: aqua and check. Blocked: grey and lock.
Past: 40 percent opacity. Just lost: pulse outline.

## Motion (`src/styles/motion.ts`)
tap 120, ui 220, sheet 340, reveal 700, cinematic 1100 ms, out-expo or a 380 / 30 spring.
Reduced motion: short fades, no Lenis, no SplitText, the 3D grid holds a still frame.
Touch: press instead of hover, ripple instead of magnet, gyroscope or slow drift instead of mouse tilt.

## 3D and Lottie
One WebGL scene, on the landing page only: 24 tiles, loaded after the headline, pixel ratio capped at 1.5,
paused off screen. Without WebGL or on weak devices the same grid is drawn in SVG. One small hand-written
Lottie check on a confirmed booking, with a plain check shown until it loads.

## Photos
One photo per venue, always beside or under a solid block in the venue's colour, never under loose text.
They zoom on hover, drift on resource pages, and on the landing page one opens to fill the screen.
