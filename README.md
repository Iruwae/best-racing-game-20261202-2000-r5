# Sunny Day GP

A bright, colourful, daytime 3D Formula street-circuit race. Hand-written
software 3D engine (perspective projection + painter's algorithm, plain
canvas 2D) — no libraries, no network, no external assets. Everything
is code-drawn.

## How to play

Open `game/index.html` in desktop Chrome (serve `game/` from any static
server, or just open the file). The race starts itself with a 3-2-1-GO
countdown. To serve locally: `cd game && python3 -m http.server 8931`
then open http://127.0.0.1:8931/index.html.

The four screenshots in `screenshots/` are deterministic frozen frames
of the game itself: open `game/index.html?shot=play`, `?shot=start`,
`?shot=hairpin` or `?shot=finish` to see each one live.

- **Drive:** Arrow keys or WASD — Up/W accelerate, Down/S brake,
  Left/Right steer. **Shift** boosts with ERS when DRS is ready.
- **Goal:** 3 laps against 3 rivals (blue #23, yellow #4, green #7).
  Corners reward braking early; the hairpin is the slowest corner.
  Off the track onto the grass costs speed.
- **Restart:** press R, or the button on the finish banner.
- **Touch:** on-screen GAS / BRAKE / steer buttons appear on touch devices.

## What is in the game

- A closed-loop circuit from a Catmull-Rom spline: start/finish straight,
  fast sweeper, tight hairpin, S-curve and gentle hills.
- Four detailed open-wheel cars (front/rear wings, halo, helmet, visible
  slick tyres with rims), each with its own livery and race number.
- A living trackside: grandstands with crowd dots, trees, pastel
  buildings with lit windows, flag poles, and a "SUNNY DAY GP" gantry
  over the start/finish line.
- HUD: lap, time, position, sector pill, big speed readout, gear, fuel,
  DRS, ERS, tyre compound and a live minimap.
- Rival AI with per-car pace, corner limits and rubber-banding, so the
  field stays close for the whole race.

## Files

- `main.ts` — entry program: copies `game/` + `screenshots/` to the
  output dir and writes `dossier.json` with the kit's `buildDossier`.
- `game/index.html` — page + HUD, loads the scripts in order.
- `game/styles.css` — HUD styling.
- `game/src/math3d.js` — vectors, camera, projection, shading.
- `game/src/track.js` — circuit spline, elevation, trackside objects.
- `game/src/car.js` — the detailed Formula car model + liveries.
- `game/src/rivals.js` — rival AI: pace, corners, rubber-banding.
- `game/src/render.js` — software 3D renderer: sky, track, scenery, cars.
- `game/src/game.js` — loop, physics, chase camera, HUD, minimap.
- `game/src/shots.js` — deterministic frozen frames (`?shot=play|start|
  hairpin|finish`) used for the screenshots.
- `screenshots/` — the four screenshots of the game.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Iruwae/best-racing-game-20261202-2000-r5/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Iruwae/best-racing-game-20261202-2000-r5/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
