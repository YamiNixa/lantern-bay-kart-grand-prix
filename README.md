# Lantern Bay Kart Grand Prix

An original top-down kart racer in plain HTML/CSS/JavaScript — no build
step, no network, no assets. Open `game/index.html` in a browser and race.

Eight racers, three laps around a lantern-lit bay circuit. Drift with
intent (hold SHIFT through a bend, release for a mini-turbo), grab `?`
item boxes for Turbo Peppers, Bubble Shields, Sticky Jam slicks and
Homing Fireflies, and take the dirt shortcut across the east hairpin if
you dare — its ramp pads boost you, but the lane is narrow.

Items are weighted by position, so last place draws real comeback tools
while the leader mostly gets defence. Every hit spins a kart exactly
once, then brief invulnerability stops hits from chaining.

## Controls

- **WASD / Arrow keys** — drive
- **SHIFT** — drift (release at full charge for a boost)
- **SPACE / Enter / Click** — start race, use held item, race again
- **R** — restart

## Layout

- `game/index.html` — page shell and canvas
- `game/src/track.js` — circuit spline, racing line, grid, shortcut, scenery
- `game/src/karts.js` — kart physics, drifting, rival AI
- `game/src/items.js` — item boxes and the four items
- `game/src/render.js` — all canvas drawing and the HUD
- `game/src/main.js` — state machine, input, audio bleeps, demo scenes
- `main.ts` — copies `game/` + `screenshots/` to the output dir and
  writes `dossier.json` via the vendored make.fun library

Demo states for screenshots: `game/index.html?scene=grid|race|drift|finish`.
