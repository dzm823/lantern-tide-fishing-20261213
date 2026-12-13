# Lantern Tide — a day of fishing

[![make.fun](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/dzm823/lantern-tide-fishing-20261213/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/dzm823/lantern-tide-fishing-20261213/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)

A complete, original fishing game that plays offline in a desktop browser
from its own static files. No network, no build step, no assets — every
fish, ripple and lantern glow is drawn with canvas paths, and every sound
is synthesised with WebAudio.

## Play

Serve the `game/` folder with any static file server (or open
`game/index.html` in Chrome) and fish a full day, 06:00 to 19:00:

- **Aim** with ← → or the mouse, **hold SPACE** to charge the cast and
  release to throw. Full power reaches deep water and rarer fish.
- **Read the bobber.** A nibble only wiggles it; a real bite dives with a
  **!** — strike with SPACE in that instant for a PERFECT hook.
- **Fight by reading, not mashing.** Hold to reel while the fish is calm,
  release through its telegraphed surges, and keep the line-tension meter
  out of the red or the line snaps. Stamina, mood, distance and tension
  are all on screen.
- **Three spots** — Lantern Pier, Reed Cove, Deep Channel — each with its
  own species, depths and feeding hours. Travel costs daylight.
- **15 species** from Silver Sprat to The Lanternfish, each with rarity,
  weight, length, value, a logbook entry and hints for where it feeds.
- **The ledger is always beside you:** clock, coins, today's counted
  catch, what the creel is worth, and the recent-catch log.
- **Shop** (B): sell the creel and upgrade rod, line, lure and lamp —
  every tier is felt on the very next cast.
- **Logbook** (L), **help** (H), **sound** (M). Weather turns through the
  day, dusk brings the legendary fish, and at 19:00 the lamps come on and
  the day is graded S–D before the next morning.

Seeded showcase states (`?scene=cover|bite|catch|shop|log|dayend&seed=N`)
render real moments of the game for screenshots.

## Layout

- `game/index.html` + `game/style.css` — the page shell
- `game/src/data.js` — species field guide, spots, gear, weather
- `game/src/render.js` — painted sky, water, pier, angler and fish
- `game/src/audio.js` — synthesised WebAudio sound effects
- `game/src/main.js` — the day loop, bite table, fight, shop and logbook
- `main.ts` — hands in `game/` + `screenshots/` and writes the dossier
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged
- `screenshots/` — real renders of the game running in Chrome

Entered in [make.fun's best fishing game bounty](https://make.fun/bounty/best-fishing-game-20261213-1200).
MIT licensed.
