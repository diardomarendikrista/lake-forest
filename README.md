# Danau Pinus

Tempat santai di tepi danau pegunungan. Three.js r188, WebGPU, TSL.

## Menjalankan

```
pnpm install
pnpm dev
```

Buka http://localhost:3010. Butuh Chrome atau Edge terbaru dengan WebGPU. WASD berjalan, Shift lebih cepat, Esc melepas kursor. Tombol - dan + mengatur volume, M membisukan, F2 membuka panel statistik.

## Struktur

| Folder | Isi |
|---|---|
| `src/config.js` | Angka yang sering disetel: pencahayaan, LOD, bayangan |
| `src/core/` | Unduh di awal dan layar muat, pemuat aset, pantulan, efek akhir, resolusi adaptif |
| `src/materials/` | Cahaya jauh, serapan air, haze |
| `src/world/` | Terrain, hutan, air, tepi danau |
| `src/player/`, `src/audio/` | Gerak pemain, suara |
| `public/assets/` | Aset siap pakai, tidak masuk git. Salinan resminya ada di R2 |
| `assets.json` | Daftar aset di R2: nama, ukuran, md5 |
| `assets-src/` | Bahan mentah, tidak masuk git, bisa diunduh ulang |
| `tools/data/` | Unduh dan olah aset |
| `tools/film/` | Merekam film sinematik ke `film/` (butuh ffmpeg): `node tools/film/film.mjs`, `--coba` untuk foto komposisi |
| `tools/qa/` | Screenshot, waktu GPU, uji jalan |
| `docs/` | `PLAN.md`, `REVIEW.md`, `ASSETS.md`. Screenshot tiap putaran hanya lokal |

## Mengolah ulang aset

```
python -m venv .venv
.venv/Scripts/python -m pip install numpy scipy pillow tifffile opencv-python-headless
pnpm assets:fetch
pnpm assets:bake
node tools/data/fetch_audio.mjs
pnpm assets:publish
```

## Aset di R2

Bucket `public`, alamat `https://files.diardo.my.id`.

| Folder | Isi |
|---|---|
| `aaa/` | `models/`, `textures/`, `foliage/`, `sky/`, `audio/`. Bisa dipakai proyek lain |
| `lake-and-forest/` | `terrain/`. Hanya berlaku untuk danau ini |

- `pnpm dev` memakai `public/assets` bila ada, selain itu R2. Clone baru langsung jalan tanpa mengolah aset. `ASSETS=cdn` memaksa R2.
- `pnpm build` selalu memakai R2, jadi aset tidak ikut ke `dist`.
- `pnpm assets:publish` (butuh `wrangler login`) mengunggah yang berubah lalu menulis `assets.json`. Commit `assets.json` sesudahnya.
- Berkas di `aaa/` yang isinya berubah ditolak tanpa `--force`, karena proyek lain mungkin memakainya. Lebih aman memakai nama baru.
- Domain tempat game dipasang harus ada di aturan CORS bucket `public`. Tanpa itu browser menolak semua aset.

## Menguji

```
node tools/qa/shot.mjs 08 utama,kiri,kanan,hutan,belakang,bawah,zoom
node tools/qa/floating.mjs   # pindai kayu dan batu yang melayang
node tools/qa/trunk.mjs      # lari ke batang pohon, kamera tidak boleh menembus
node tools/qa/play.mjs 08
node tools/qa/walk.mjs 330 352  # jalan di jalan setapak, catat frame yang tersendat
node tools/qa/cost.mjs hutan
```

Tutup game atau tab 3D lain sebelum mengukur: waktu GPU menjadi tidak sah bila GPU sedang dipakai.

Berkas data memakai ekstensi `.terrain` dan `.sound` karena Internet Download Manager mencegat `.bin` dan `.mp3`.

## Lisensi

Kode: MIT (`LICENSE`). Aset memakai lisensi sumbernya masing-masing, CC0 atau domain publik: lihat `docs/ASSETS.md`.
