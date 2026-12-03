# Duskline Racing

**Sunset Circuit Grand Prix** — a complete, original top-down racing game that
runs offline in a desktop browser from static files. No network requests, no
libraries: one canvas, hand-drawn art, synthesized sound.

## The race

Four cars, three laps around the Sunset Circuit — a hand-built loop with a long
start straight, a sweeping carousel, a tight top-right hairpin and a set of
S-curves that reward braking early. You start last on the grid (P4) and fight
through the field:

- **VEX** (teal) — the metronome, never misses an apex
- **MIRA** (magenta) — a late braker who loves the S-curves
- **KODA** (lime) — steady, quick out of slow corners
- **YOU** (amber) — the amber comet, last on the grid, first by sunset

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). Keyboard and mouse:

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| Space | Handbrake drift (leaves skid marks and smoke) |
| P | Pause |
| M | Mute |
| R | Restart race |
| Enter | Start race from the title screen |

Mouse: click **START RACE** and **RACE AGAIN**.

The HUD shows the lap counter (LAP 2/3), your position (P2/4), race and best
lap times, a speed readout in km/h, live standings, and a minimap of the
circuit. Checkpoints guard every lap — cutting the track cannot steal a lap —
and running off the asphalt costs grip and top speed. The countdown lights,
drift smoke, speed streaks and the engine hum (synthesized live with WebAudio)
are all part of the game.

## Files

- `game/index.html` — the page
- `game/src/track.js` — the Sunset Circuit (Catmull-Rom centreline, curvature, racing line)
- `game/src/physics.js` — arcade car physics: accel, braking, steering, drift
- `game/src/ai.js` — the three AI drivers and the starting grid
- `game/src/game.js` — race state: countdown, laps, positions, timing
- `game/src/render.js` — all drawing: track, cars, HUD, minimap, menus
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesized engine, skid and countdown sounds
- `game/src/main.js` — bootstrap, frame loop, camera
- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `MAKEFUN_OUTPUT_DIR` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's library, unchanged

## License

MIT — see `LICENSE`.
