# Rencana: Danau Pinus (Three.js WebGPU)

Target: satu sudut pandang di tepi danau yang sebanding dengan foto acuan (danau, batu granit, hutan pinus, gunung).
Acuan perangkat: RTX 3050 Ti Laptop 4 GB, 1080p.

## Aturan yang tidak boleh dilanggar

1. Tidak ada gunung low-poly.
2. Tidak ada kabut untuk menutupi kekurangan. Haze udara tipis hanya untuk jarak kilometer.
3. Pohon jauh boleh disederhanakan, tetapi tidak boleh terlihat palsu dari area jalan pemain.
4. Review ditulis apa adanya di `REVIEW.md`, termasuk yang masih jelek.
5. Kalau satu sudut ini tidak lolos, area tidak diperluas.

## Fase

| Fase | Isi | Selesai bila |
|---|---|---|
| 0. Bahan | Elevasi dan foto udara asli, scan batu, kartu cabang pohon | Semua aset punya sumber dan lisensi di `ASSETS.md` |
| 1. Dasar | Renderer, terrain, langit, cahaya, kamera | Siluet gunung nyata, warna batu benar |
| 2. Hutan | Pohon dekat, LOD, hutan jauh | Tidak ada pohon melayang, terbalik, atau berulang mencolok |
| 3. Air | Pantulan, dasar danau terlihat, riak | Pohon dan gunung terpantul benar |
| 4. Tepi danau | Batu, kerikil, rumput, semak, kayu mati | Latar depan tidak kosong |
| 5. Gambar akhir | AO, tone mapping, anti-aliasing | Tidak berkedip saat kamera bergerak |
| 6. Suara | Angin, air, burung, langkah kaki | Mengikuti posisi pemain |
| 7. Perluasan | Seluruh keliling danau | Hanya setelah sudut pertama disetujui |

## Status

Fase 0, 1, 2, 3, 5 selesai untuk satu sudut. Fase 4 (latar depan) dan 6 (suara) ada, tetapi belum final. Fase 7 menunggu persetujuan.

## Urutan kerja berikutnya

Berhenti setelah nomor 9 untuk dinilai pemilik proyek.

| # | Pekerjaan | Selesai bila | Status |
|---|---|---|---|
| 1 | Panel statistik (`F2`): FPS, ms CPU/GPU, draw call, segitiga, geometri, tekstur, skala, posisi | Angka tampil dan cocok dengan alat uji | Selesai |
| 2 | Suara: buang suara mirip bebek, volume burung wajar, pengatur volume | Pemilik proyek mendengar dan setuju | Dikeraskan sekitar 18 dB, menunggu didengar |
| 3 | Objek melayang: pindai kayu dan batu, miringkan mengikuti tanah, benamkan sebagian | Pemindaian menemukan 0 objek melayang | Selesai (0 dari 3.304) |
| 4 | Impostor dan variasi pohon: kedalaman dan bayangan tajuk, peralihan arah halus, 8-10 bentuk, minimal 1 jenis tambahan | Pengulangan tidak mencolok dari tepi danau | Menunggu dinilai |
| 5 | Lereng pucat di seberang | Terbaca sebagai granit | Menunggu dinilai |
| 6 | Kayu dan batu dalam air kebiruan | Menyatu dengan dasar danau | Menunggu dinilai |
| 7 | Pohon dekat: bagian dalam tajuk hitam | Cabang dalam terlihat | Menunggu dinilai |
| 8 | Tanah dan semak tepi danau: jarum gugur, akar, kerikil, semak seberang | Tidak datar, tepi seberang tidak gundul | Menunggu dinilai |
| 9 | Optimasi: GPU di hutan, unduhan 78 MB semula | Hutan 60 fps di 1080p, unduhan di bawah 40 MB | Selesai: unduhan 37 MB, hutan 55-57 fps di resolusi penuh, 60 dengan resolusi adaptif |
| 10 | Perluasan keliling danau, lalu video sinematik | Seluruh tepi danau sedetail titik awal | Selesai: jalan setapak keliling danau, lima tempat duduk, film 60 detik (`tools/film/`) |

## Siklus review

Setiap putaran: ambil screenshot, ukur GPU, bandingkan dengan acuan, catat masalah terburuk, perbaiki, ulangi.

## Daftar cek tiap putaran

- [ ] Tidak ada error di konsol browser
- [ ] Skala benar: pohon 10-20 m, mata pemain 1,7 m
- [ ] Objek menempel di tanah (`node tools/qa/floating.mjs` harus 0)
- [ ] Pantulan berisi pohon dan gunung
- [ ] Warna tidak terlalu jenuh, bayangan tidak hitam pekat
- [ ] Pola tekstur tidak terlihat berulang
- [ ] Waktu GPU median dan p95 tercatat
- [ ] Gambar tetap bagus dari beberapa posisi, bukan hanya satu
