# Lake & Forest

A quiet mountain lake to walk around and relax in, running in the browser. Built with three.js r188, WebGPU and TSL.

![Mountain lake with granite peaks and water reflection](docs/reference/awal.jpg)

| | |
|---|---|
| ![Sunlit forest trail among tall conifers](docs/reference/hutan.jpg) | ![Granite cliffs beside the lake trail](docs/reference/tebing.jpg) |

## Run it

```
pnpm install
pnpm dev
```

Open http://localhost:3010. You need a recent Chrome or Edge with WebGPU. A fresh clone works immediately: assets are fetched from the CDN.

| Key | Action |
|---|---|
| W A S D | Walk |
| Shift | Walk faster |
| Esc | Pause |
| - and + | Volume |
| M | Mute |
| F2 | Statistics panel (not shown in the game) |

## Documentation

- [Architecture](docs/ARCHITECTURE.md): how the scene works, design decisions and checks
- [Assets](docs/ASSETS.md): sources and licences
- [Rules for AI agents](AGENTS.md)

## Assets

Assets are stored in the Cloudflare R2 bucket `public`, served from `https://files.diardo.my.id`, and listed in `assets.json`.

| Folder | Content |
|---|---|
| `aaa/` | Models, textures, foliage, sky and audio that other projects can reuse |
| `lake-and-forest/` | Terrain for this lake only |

- `pnpm dev` uses `public/assets` when it exists, otherwise R2. Set `ASSETS=cdn` to force R2.
- `pnpm build` always uses R2, so assets are not copied to `dist`.
- The domain that hosts the site must be in the bucket's CORS rules. Otherwise the browser blocks every asset.

To rebuild the assets from their sources:

```
python -m venv .venv
.venv/Scripts/python -m pip install numpy scipy pillow tifffile opencv-python-headless
pnpm assets:fetch
pnpm assets:bake
node tools/data/fetch_audio.mjs
.venv/Scripts/python tools/data/bake_steps.py
pnpm assets:publish
```

Publishing needs `wrangler login`. It uploads changed files and rewrites `assets.json`, which you then commit. Changed files in `aaa/` are refused without `--force`, because other projects may use them.

## Record a video

`node tools/film/film.mjs` writes a 52-second 2560×1440 film to `film/`. Add `--potret` for a 1080×1920 version for Reels and Stories, framed on its own rather than cropped. It needs ffmpeg and local assets in `public/assets`. Add `--coba` to render still previews instead. The film draws trees in detail further than the game does (55 and 110 m instead of 21 and 55 m), which is too heavy to play but fine for rendering frame by frame. Shots that approach the forest from far away do the opposite and keep the flat distant trees until close, because the 3D models look thinner.

## Licence

Code: [MIT](LICENSE). Assets keep their own licences, CC0 or public domain: see [docs/ASSETS.md](docs/ASSETS.md).
