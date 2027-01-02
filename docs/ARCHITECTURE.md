# Architecture

How the scene is put together and why. For setup, see the [README](../README.md). For asset sources and licences, see [ASSETS.md](ASSETS.md).

## Goals and constraints

- A calm, realistic mountain lake that runs in the browser with no installation.
- Around 60 fps at 1080p on a mid-range laptop GPU (RTX 3050 Ti, 4 GB).
- Under 40 MB of downloads, all fetched behind one progress bar. Nothing loads during play.
- WebGPU only. There is no WebGL fallback.

## Overview

```mermaid
flowchart LR
  subgraph Build time
    Sources[USGS, Poly Haven, NPS] --> Bake[tools/data]
    Bake --> Local[public/assets]
    Local --> Publish[tools/publish_assets.mjs]
  end
  Publish --> R2[(Cloudflare R2)]
  Publish --> Manifest[assets.json]
  Manifest --> Vite[vite build] --> Netlify[Netlify: HTML and JS]
  subgraph Browser
    App[src/main.js]
  end
  Netlify --> App
  R2 --> App
```

The deployed site holds only HTML, CSS and JavaScript. Assets come from R2, and the manifest pins each one by hash.

## Source layout

| Path | Responsibility |
|---|---|
| `src/main.js` | Startup order, frame loop, test hooks (`window.__qa`) |
| `src/config.js` | Values that are tuned often: light, LOD distances, shadows, quality presets |
| `src/core/` | Preloading, post-processing, planar reflection, adaptive resolution, eye adaptation, quality & low-FPS guard |
| `src/materials/` | Far lighting, haze, water absorption, granite |
| `src/world/` | Height data, terrain, forest, water, shore details, trail |
| `src/player/`, `src/audio/` | Movement, touch controls and collision, ambience and footsteps |
| `tools/data/` | Downloads and bakes source data |
| `tools/qa/` | Screenshots, GPU timing, automated checks |
| `tools/film/` | Frame-by-frame video recorder |

## Startup

1. Download every asset into memory (`core/preload.js`).
2. Build the height field, then the trail. The trail edits the height data, so everything after it sees the final ground.
3. Build terrain, forest, shore details and water.
4. Settle the area around the player, compile shaders, then show the start button.

## One frame

1. Move the player. Update the detail cells, ambience and water around them.
2. Render the shadow map (every second frame, because the sun does not move).
3. Render the lake reflection, only when water is on screen. In dense forest it alternates with the shadow map.
4. Render the main pass: colour, normal and velocity.
5. Post-process: ambient occlusion, temporal anti-aliasing, bloom, tone mapping (AgX), grading.

## Lighting

| Part | Method | Runs |
|---|---|---|
| Sun | Directional light with a 4096 px shadow map near the player | Real time |
| Distant sun shadow, sky visibility | `light_far` map, computed from elevation | Baked |
| Sky light | HDR environment map | Precomputed |
| Clouds | A real sky photo, read twice at points shifted by the wind and blended (`clouds.js`) | Real time |
| Cloud shadows | A repeating pattern that moves over the ground and dims the sun | Real time |
| Small-scale ambient occlusion | GTAO at half resolution, 0.6 m radius | Real time |
| Occlusion inside tree crowns | Per-vertex `shade` attribute | Built at startup |
| Light bouncing between needles | Constant approximation in the leaf material | Real time |

There is no dynamic global illumination. Light does not bounce from sunlit ground onto trunks, and the canopy does not reduce sky light on the ground below it. Shaded forest floor is therefore brighter than in reality.

## World data

- **Height field** (`heightfield.js`): a 7.5 m grid for the mountains and a 0.5 m grid around the lake, blended at the edge. Water level is `y = 0`.
- **Trail** (`trail.js`): stored as one distance from the lake centre per degree. Dynamic programming picks a gentle route close to the water, then the ground is levelled along it.
- **Trees** (`forest.js`): four levels: full geometry up to 21 m, the same shape with fewer but larger twigs up to 55 m, flat branch cards up to 135 m, then impostor cards. Trees under 5 m switch at about half those distances.
- **Wind sound** (`ambience.js`): follows random gusts and drops when trees surround the player.
- **Small details** (`stream.js`, `shore.js`): grass, twigs, pebbles and shrubs live in 16 m cells. Only cells near the player are generated, at most one per frame. The same cell always produces the same content.

## Design decisions

| Decision | Reason | Cost |
|---|---|---|
| Custom planar reflection | The reflector in three.js r188 loses objects with a reversed depth buffer | More code to maintain |
| Reversed depth buffer | One camera covers 0.12 m to 16 km without flickering surfaces | Some add-ons need workarounds |
| Depth prepass for near leaves | Hidden leaves are not shaded; forest went from 52 to 57 fps | Near leaves are drawn twice |
| Shaders compile in the background while loading, textures upload one at a time (`warmup.js`) | On a first visit, another tab froze for 3.3 s in total before this and 0 s after (RTX 3050 Ti Laptop, 1080p) | Wraps an internal three.js function, so check it after every three.js update |
| Adaptive resolution | Keeps the frame rate steady on slower GPUs | Softer image under load |
| Photographed clouds instead of volumetric ones | Looks real and has no measurable GPU cost | You cannot fly through them, and ground shadows do not match single clouds |
| Eye adaptation from tree count | No GPU readback | Only reacts to trees, not to actual brightness |
| Assets on R2, not in git | Small repository, files shared between projects | The site's domain must be in the bucket's CORS rules |
| Pause follows pointer lock, not the Esc key | Browsers reserve Esc to release the cursor and do not pass it to the page | Losing the cursor for any reason pauses the game (on touch devices, a Settings button opens the same overlay instead) |
| Three quality presets (`High`, `Medium`, `Low`) | Lets weaker GPUs and phones trade shadows, reflection, post-processing and LOD for smooth frames while keeping `High` identical to the reference look | Starts at `High` (or last saved choice) and offers a step-down prompt when FPS stays below 28 for 7 s |
| `.terrain` and `.sound` extensions | Internet Download Manager intercepts `.bin` and `.mp3` | Unusual names |

## Checks

Run `pnpm check` after a change. It runs every check below and takes about three minutes. Close other 3D applications first, because they distort GPU timing.

| Command | Checks |
|---|---|
| `node tools/qa/look.mjs` | Six fixed views still match `docs/reference/`, and the triangle count has not grown |
| `node tools/qa/floating.mjs` | Objects touch the ground |
| `node tools/qa/trunk.mjs` | The camera does not enter tree trunks |
| `node tools/qa/walk.mjs 0 360 14` | No stutter around the whole lake |
| `node tools/qa/pause.mjs` | Esc stops movement, sound and rendering; a click resumes |
| `node tools/qa/play.mjs` | Loading, input and sound work; no console errors |
