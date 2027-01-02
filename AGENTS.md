# Rules for AI agents

Read this file and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing anything. The quality of this scene comes from many small, tested decisions. Do not undo them by accident.

## Before you start

1. Run `pnpm check`. It must pass before you change anything. If it does not, tell the owner first.
2. Say what you will change and which files you will touch. Keep each task small.

## Before you say "done"

1. Run `pnpm check` again. Every line must say `ok`.
2. Open the images in `docs/reviews/look/` and compare them with `docs/reference/`. Look at the area you changed from close up too. A passing test does not prove that it looks good.
3. Report honestly. If you skipped a check, could not see or hear a result, or something looks worse, say so.

Never claim a frame rate, a fix or a test result that you did not measure.

## Ask the owner first

- Committing. Ask each time: commit only, or commit and push?
- Uploading to R2, changing CORS rules, or using `--force` with `assets:publish`. Other projects use the same bucket.
- Running `node tools/qa/look.mjs --save`. It replaces the reference images. Do it only after the owner has approved the new look.
- Removing a feature, lowering quality for speed, adding a dependency, or changing the engine.
- Changing the look: light, colours, fog, tree shapes, water.

## Never

- Weaken, skip or delete a test, or raise a limit, to make a check pass.
- Hide a weak model or an empty area behind fog, darkness or blur. The owner has rejected this explicitly.
- Replace scanned assets or real elevation data with simple shapes.
- Rewrite a working file when a small edit is enough.
- Start or stop the owner's server on port 3010. If you start a server or browser, stop it yourself.
- Commit assets, recordings, secrets, personal data or AI attribution lines.

## Quality bar

- About 60 fps at 1080p on an RTX 3050 Ti Laptop with 4 GB. Every new effect needs a measured cost: `node tools/qa/cost.mjs`. GPU timings are wrong while another 3D program is running.
- No stutter while walking. Build new content in small pieces across frames, as `src/world/stream.js` does.
- Objects touch the ground. Place them with `seat()` from `src/world/seat.js`.
- Loading must not freeze the browser. All tabs share one GPU process, so one long GPU call blocks every tab. Upload textures and compile shaders in small steps through `src/core/warmup.js`.
- Nothing downloads after the Start button. New assets go through the preload list.
- The interface is in short, plain English. No poetic lines.

## Traps in this code

| If you touch | Remember |
|---|---|
| Any material | The depth buffer is reversed. Depth comparisons and some three.js add-ons behave differently |
| `reflection.js` | Do not replace it with the three.js reflector. That one loses objects |
| Near trees in `forest.js` | Leaves are drawn twice: depth first, then colour with an equal-depth test. Both passes must move identically |
| `trail.js` | It edits the height data, so it must run before terrain, trees and shore |
| `warmup.js` | It wraps an internal three.js function (r188) because `compileAsync` skips shadow maps. Check it after every three.js update. Anything drawn only once must not go through it: three skips objects whose shader is not ready |
| Water level | It is `y = 0`. Some dry land in the data lies at exactly 0.02 m |
| Sun direction | It is tied to the sky image (`bake_sky.py`) and the baked `light_far` map. Change all three together |
| Sunlight in a material | Use `env.sunlight()`, not `env.farLight().r`. Otherwise cloud shadows are missing there |
| Pause | It follows the loss of pointer lock. Browsers do not send the Esc key to the page |
| `window.__qa` in `main.js` | The tests and the film recorder depend on it |
| Files in `aaa/` on R2 | They are shared with other projects. Use a new name instead of changing a file |
| CORS rules of the bucket | After a change, raise `CACHE` in `tools/asset_list.mjs`. Old replies without permission stay cached for a year |
| Asset extensions | `.terrain` and `.sound` are deliberate. Download managers intercept `.bin` and `.mp3` |

## Style

- Small ES modules, no framework. Put values that are tuned often in `src/config.js`.
- Comments explain why, not what. Existing comments are in Indonesian. Do not delete or translate them without being asked.
- New assets must be CC0 or public domain. Verify the licence on the source page and add the asset, author and link to [docs/ASSETS.md](docs/ASSETS.md).
- When behaviour or a design decision changes, update `docs/ARCHITECTURE.md` in the same change.
