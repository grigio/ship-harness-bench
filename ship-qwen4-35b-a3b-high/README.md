# 🚢 Serene Seas

A relaxing browser-based 3D ship simulator built with Three.js.

## Run it

Any static file server works (ES modules need http, not file://):

```bash
cd ship-qwen4-35b-a3b-high
python3 -m http.server 8471
# open http://localhost:8471
```

## Controls

| Input            | Action                                  |
|------------------|-----------------------------------------|
| `W` / `↑`        | Throttle ahead                          |
| `S` / `↓`        | Slow / reverse                          |
| `A` `D` / `←` `→`| Steer                                   |
| Drag mouse       | Look around (camera drifts back)        |
| Click the sea    | Splash — spawns a spreading wave ripple |
| 🔇 button        | Toggle procedural ocean surf audio      |

## Features

- **Day/night cycle** (~5 min per day): sun crosses the horizon, palette shifts
  through dawn → day → sunset → night, stars fade in, the ship's lantern glows.
- **Gerstner wave ocean**: shader-displaced mesh with fresnel reflection,
  sun/moon specular glints, foam on crests, and horizon fog blending.
- **Ship physics**: the hull samples wave height/slope at bow, stern and sides,
  so it pitches and rolls with the swell.
- **Interactive waves**: clicking the water injects a decaying ripple ring into
  the ocean shader (up to 12 concurrent ripples).
- **Procedural audio**: filtered pink-noise surf with a slow swell LFO, plus a
  splash sound on clicks — no audio files needed.

## Files

- `index.html` — page shell, HUD, import map
- `main.js` — scene, controls, camera, day/night integration, audio
- `sky.js` — sky dome shader, sun/moon/stars, day palette
- `ocean.js` — Gerstner ocean shader + ripple system, shared height function
- `ship.js` — stylized ship built from primitives