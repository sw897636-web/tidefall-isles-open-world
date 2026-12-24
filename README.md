# Tidefall Isles — Light the Five Lighthouses

[![make.fun competition](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/c/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/sw897636-web/tidefall-isles-open-world/rank.svg)](https://make.fun/c/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/sw897636-web/tidefall-isles-open-world/reward.svg)](https://make.fun/c/best-open-world-game-20261224-0000)

An open-world island game built for the [make.fun best open world game bounty](https://make.fun/c/best-open-world-game-20261224-0000).
You are the lighthouse keeper of a low-poly archipelago. Five striped towers went dark in the storm;
hike the trails, row the western channel, and time the tide to cross the drowned ruins, lighting
every tower by hand while the day turns and the beams begin to sweep the water.

**Play it:** open `game/index.html` through any static server (or the GitHub Pages link in the
repository About). No build step, no network requests, no libraries — hand-written WebGL and Canvas.

## How to play

- **W A S D** move (camera-relative), **mouse drag** to look, **wheel** to zoom
- **Shift** sprint or row hard, **Space** jump
- **E** light a lighthouse, board the rowing boat, or step ashore
- **M** enlarge the chart; the gold route and compass always point at the next dark tower
- The tide falls and rises every 96 seconds: low water bares the sunken ruin ring in the
  south-east bay, high water floats the boat over the shelves
- Twelve star shards reward detours; a full day-night cycle runs in nine minutes

## Source layout

Each file under `game/js/` has one job, named for what it does:

- `world-terrain.js` — island heightfield, lighthouse sites, trails, seeded scatter
- `scenery-builders.js` — terrain mesh, pine forest, village, dock, sunken ruins
- `renderer-webgl.js` — flat-shaded WebGL meshes, sky, water, beams, particles
- `player-controller.js` — the keeper's movement, swimming and animated figure
- `boat-vehicle.js` — the rowing boat, its buoyancy and oars
- `tide-system.js` — tide level, phase names and shore/sailing depths
- `quest-lighthouses.js` — the five towers, lamp glow and sweeping beams
- `camera-rig.js` — third-person camera with weight and terrain clearance
- `minimap.js` — the chart, painted from the same height function you walk on
- `hud-ui.js` — compass, quest log, tide meter, prompts and toasts
- `day-cycle.js` — sky palettes and sun path across 24 hours
- `ambient-audio.js` — generated surf and chimes, no audio files
- `main.js` — input, interactions, route markers, gulls and the frame loop

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` with the vendored make.fun library in `vendor/`.

Screenshots in `screenshots/` are real renders of the game in a browser, posed through the
game's own `?shot=cover|ruins|boat|dusk` viewpoints. MIT licensed; see `LICENSE`.
