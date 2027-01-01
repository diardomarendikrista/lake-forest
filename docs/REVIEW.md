# Catatan review

Acuan: foto danau (SS 2). Skor 1-10 terhadap acuan, dinilai dari screenshot, bukan dari niat.

## Putaran 1

Lembar: `reviews/01-lembar.jpg`. GPU 17,8-23,1 ms (1080p, AO + TRAA + bloom).

| Bagian | Skor | Masalah |
|---|---|---|
| Gunung dan langit | 7 | Langit terlalu pekat |
| Air dan pantulan | 7 | Kayu di dalam air kebiruan dan terlalu besar, dasar cepat hilang |
| Batu | 7 | Bagus; kurang variasi kecil |
| Hutan jauh | 5 | Siluet seperti sikat botol, ujung tumpul, seragam |
| Pohon dekat | 2 | Dahan seperti lembaran, bagian dalam hitam pekat |
| Tanah seberang | 3 | Oranye, kosong, tanpa semak atau pohon muda |
| Performa | 5 | Di atas 16,6 ms |

Perbaikan: dahan 3D dari kartu kecil, tajuk meruncing, cahaya ambien, pohon muda di tepi, warna tanah dari foto udara dekat, batu dua tingkat detail, bayangan hanya untuk pohon dekat.

## Putaran 2

GPU 16,1 ms (utama), 20,5 ms (hutan).

| Bagian | Skor | Masalah |
|---|---|---|
| Pemandangan utama | 7 | Warna pucat, kontras kurang, dasar air kebiruan |
| Hutan jauh | 6 | Siluet lebih baik, rona terlalu kuning |
| Pohon dekat | 3 | Jarum tidak terbaca, dahan seperti daun lebar |
| Tepi seberang | 4 | Garis pasir polos |
| Pakis | 2 | Terlalu besar, terlihat tropis |

Perbaikan: pohon dekat dari ranting scan satuan, kontras dan saturasi, tepi danau lebih gelap dan berbatu, pakis dikecilkan.

## Putaran 3-4

GPU putaran 4: 14,9 ms (utama), 21,1 ms (hutan), 12,8 ms (zoom 4x ke seberang).

| Bagian | Skor | Masalah |
|---|---|---|
| Pohon dekat | 7 | Jarum dan dahan terbaca; dari ranting scan satuan |
| Hutan jauh | 7 | Tahan zoom 4x; bagian bawah terlalu terang, batang terlihat menembus tajuk |
| Air | 7 | Dasar danau benar setelah pembiasan dihitung; garis putih di batas air |
| Tepi seberang | 4 | Gundul dan licin |
| Batu | 6 | Batu pucat terlalu polos |

Sebab garis putih: riak menggeser pantulan ke area di bawah garis air yang memang kosong.

## Putaran 5-7

- Putaran 5: pohon memutih saat melawan matahari. Sebab: kilau specular di sudut landai. Diperbaiki.
- Putaran 6: batu dan tanah hutan terlalu oranye. Diperbaiki. Suara lapangan dari National Park Service ditambahkan.
- Putaran 7: hentakan 380 ms saat suara dimuat (rekaman 60 MB). Dipotong menjadi sekitar 3 MB; frame terburuk menjadi 27,5 ms.
- Uji jalan 22 detik di 2560x1440: median 14,8 ms, p95 20,6 ms, skala resolusi turun otomatis ke 0,68.

## Putaran 8-9 (terakhir)

GPU 1080p putaran 8, hasil build: utama 14,4 ms; kiri 15,3; belakang 16,4; kanan 18,4; hutan 20,3.

| Bagian | Skor | Yang masih kurang |
|---|---|---|
| Komposisi, gunung, langit | 8 | Lereng jauh agak lembut karena foto udara 3,75 m per piksel |
| Air dan pantulan | 8 | Kayu di dalam air masih tampak kebiruan |
| Hutan jauh | 7 | Hanya tiga bentuk pohon, semuanya satu jenis |
| Pohon dekat | 7 | Bagian dalam tajuk masih gelap; jarum terlihat tebal dari jarak di bawah 1 m |
| Batu | 7 | Batu pucat kurang retakan |
| Tanah dekat pemain | 5 | Datar; belum ada jarum gugur, akar, kerikil lepas |
| Semak di tepi seberang | 5 | Tipis |
| Suara | belum dinilai | Berputar tanpa galat, belum didengar manusia. Langkah kaki sintetis |
| Performa | 7 | Di dalam hutan 49-54 fps pada 1080p penuh |

Belum diuji: kedipan daun dan pergantian LOD saat bergerak (screenshot tidak bisa menilainya), perangkat selain RTX 3050 Ti, Firefox dan Safari. Total aset 81 MB, masih berat untuk dipasang di web.

## Putaran 10-11: memuat semuanya di awal

- Sebelumnya suara baru diunduh setelah klik Masuk, dan sebagian shader dikompilasi saat pertama terlihat.
- Sekarang semua aset (84 MB) diunduh, suara didekode, dan semua bahan digambar sebelum tombol Masuk muncul. Unduhan aset setelah Masuk: 0.
- Layar muat menampilkan bilah, persen, MB, dan tahap. Putaran 10 masih diam 6,3 detik di 85%; putaran 11 memunculkan 23 bahan satu per satu, jeda terlama sekitar 1,2 detik.
- Unduhan yang gagal dicoba 3 kali, lalu nama berkasnya ditampilkan di layar.
- Waktu muat hasil build pada 12 MB/s: sekitar 18 detik, sekitar 8 detik di antaranya unduhan. Belum diuji pada koneksi yang benar-benar lambat.
- Saat GPU dipakai penuh program lain, memuat butuh 50 sampai lebih dari 60 detik. Waktu GPU putaran 11 belum bisa diukur ulang karena itu.

## Putaran 12-15: panel, suara, objek melayang, pohon jauh

- Suara mirip bebek berasal dari rekaman danau: rentetan panggilan 1,4-1,7 kHz sampai 108 kali lebih keras dari latarnya, lalu dikuatkan 8,2 kali. Diganti bagian rekaman tanpa panggilan. Penguatan kini dibatasi puncak. Burung bersuara serak diganti penyanyi bernada jernih.
- Pemindaian penempatan lama: 40 dari 40 kayu melayang (terburuk 1,08 m) dan 8 batu besar tidak sampai ke dasar danau. Sesudah diperbaiki: 0 dari 1.380. Sebagian kayu dibuang karena menembus pohon atau batu, sisa 19.
- Pohon jauh belang terang-hitam karena normal di mipmap dibaca dengan urutan hitung yang salah. Diperbaiki. Atlas kini 16 arah dengan peralihan, bayangan tajuk, 9 perawakan, dan jenis pinus.
- AO menghitung dasar danau dan ikut menggelapkan pantulan langit, sehingga batu di dalam air tampak seperti es. AO kini dimatikan di bawah air.
- GPU 1080p: utama 14,8 ms; seberang 16,4; hutan 19,6. Uji jalan 1440p: median 15,0 ms, p99 17,8, terburuk 23,4.

Masih jelek: pucuk sebagian pohon tumpul, beberapa pinus masih kecokelatan, lereng granit seperti tanah liat, tanah dekat pemain datar. Belum dinilai manusia: suara, pergantian pohon saat berjalan.

## Putaran 16: laporan pemilik proyek

- Batang berlubang saat didekati: fitur penyembunyi dahan di dekat kamera ikut memotong batang. Kini hanya dahan. Jarak henti mengikuti tebal batang; kamera berhenti 0,42 m dari kulit kayu (`node tools/qa/trunk.mjs`).
- Langkah lari 4,7 per detik, kini 2,6. Jalan tetap 2,1.
- Suara aneh di tempat tinggi: gemuruh rendah di akhir rekaman hutan yang dikuatkan 6,7 kali. Bagian itu dibuang, nada rendah disaring, penguatan latar dibatasi 6 kali.
- Tebing pucat (nomor 5): material dekat ditimpa foto udara sampai 90% pada jarak di atas 110 m, sehingga tekstur batu hilang, dan bentuk dari data elevasi terlalu halus.

## Putaran 17-23: tebing, air, tajuk, lantai hutan (nomor 5-8)

- Tebing: memakai scan batu (`marble_cliff_05`) dari tiga arah, bentuk dipecah menjadi blok beretakan saat bake, pohon di lereng lebih dari sekitar 45 derajat dibuang. Terang-gelap besar tetap dari foto udara.
- Air: kayu dan batu tenggelam terlalu gelap, sehingga yang terlihat hanya pantulan langit biru. Warna dasarnya dinaikkan dan kini terbaca cokelat.
- Tajuk: kontras akhir memotong warna gelap menjadi hitam dan naungan batang dihitung dua kali. Diganti kurva S dan cahaya pantul antar jarum.
- Lantai hutan: 443 akar, 520 ranting, 13 tunggul, 949 kerikil, semak dan rumput di tepi seberang.
- Pemindai ranting kini memakai aturan kayu (dua ujung dan tengah harus menyentuh tanah), bukan aturan batu (empat sisi). Dengan aturan batu, 192 dari 520 ranting tercatat melayang karena cabang sampingnya terangkat. Hasil sekarang: 0 dari 3.304 objek.
- Putaran 19 turun sampai 35 fps. Penyebab terbesar: tanah dan gunung digambar lebih dulu, lalu tertutup pohon. Urutan gambar dibalik. Selain itu pantulan dilewati bila air tidak terlihat, semak jauh memakai versi ringan, benda lantai hutan tidak ikut pantulan, dan pohon paling rinci dibatasi sampai 21 m (dulu 27 m).

| Posisi (1080p penuh) | Putaran 16 | Putaran 19 | Putaran 22-23 |
|---|---|---|---|
| utama | - | - | 65 fps |
| hutan | 51 | 40 | 52 |
| tajuk | 49 | 39 | 53 |
| dekat | 48 | 35 | 51 |
| tanah | 59 | 46 | 56 |
| naik | 46 | - | 46 |
| tebing | 77 | 60 | 69 |

Masih jelek: dataran di atas tebing polos, tanah terbuka tanpa rumput di tepi air datar, hutan di tempat teduh masih agak gelap, pucuk sebagian pohon tumpul, akar tampak diletakkan di sebelah batang dan belum menyatu dengannya. Belum dinilai manusia: suara dan pergantian pohon saat berjalan (jaraknya kini 21 m, lebih dekat dari sebelumnya).

## Putaran 24-31: titik awal, pohon jauh, riak, suara, unduhan

- Titik awal pindah ke tepi timur laut, menghadap puncak batu dan tebing granit (azimut 247). Posisi uji relatif terhadap titik awal, jadi angka putaran ini tidak bisa dibandingkan langsung dengan putaran 23.
- Pohon jauh seperti sosis karena dua hal: pucuk tajuk terlalu lebar, dan impostor mencampur dua arah potret di hampir semua sudut. Pucuk dirampingkan, campuran hanya terjadi di 16% sudut.
- Air: riak lama ada tetapi terlalu kecil untuk terlihat. Kini tiga lapis gelombang, petak angin yang merambat, dan lingkaran riak dari ikan, serangga, dan kaki pemain.
- Suara: terukur sekitar -46 dBFS, sangat pelan. Kini sekitar -28 dBFS dengan pembatas puncak.
- Hutan teduh: eksposur naik pelan saat pandangan dipenuhi pohon (`src/core/eyeAdaptation.js`).
- Pangkal batang melebar menjadi kaki akar. Model `pine_roots` dibuang karena tampak seperti lembaran di samping pohon.
- Dataran di atas tebing diberi batu dan semak; tanah di tepi air diberi rumput pendek dan variasi warna.
- Unduhan 78 MB menjadi 37 MB: elevasi disimpan sebagai selisih lalu gzip, langit hanya setengah atas, suara Opus.
- GPU 1080p penuh: utama 64 fps, hutan 52, tajuk 50, naik 50. Bahan daun yang lebih sederhana dan jarak pohon rinci yang lebih pendek sudah dicoba dan tidak menaikkan fps hutan. Resolusi adaptif menutup sisanya saat bermain.
- Objek melayang: 0 dari 3.540.

Masih jelek: tepi air di titik awal teduh sehingga latar depan agak gelap, rumput pendek tampak seperti bintang bila dilihat dari atas, puncak tebing terjauh masih halus. Belum dinilai manusia: suara, kehalusan adaptasi cahaya, dan pergantian pohon saat berjalan.

## Putaran 32-36: hutan, keliling danau, film

- Hutan: daun dekat digambar dua tahap (kedalaman dulu, warna kemudian), jadi daun yang tertutup tidak lagi dihitung warnanya. Hutan 52 menjadi 57 fps, tajuk 50 menjadi 59.
- Rumput, ranting, kerikil, semak, dan tanah rinci kini dibuat di sekitar pemain, bukan hanya di titik awal. Jalan kaki 3,4 m/detik: frame terburuk 25,5 ms, tidak ada yang di atas 40 ms.
- Jalan setapak memilih rute landai di dekat air, tanahnya diratakan, dan pohon di atasnya disingkirkan. Lima batang kayu menghadap danau menjadi tempat duduk.
- Dataran abu-abu luas di arah 35 derajat: data elevasi punya tanah tepat 0,02 m, sedangkan pencarian tepi air memakai ambang 0,021, jadi dataran itu dianggap danau. Kini hanya tanah di bawah nol yang dihitung air, dan dataran rendah dinaikkan menjadi padang rumput.
- Batu yang menelan pangkal pohon dibuang.
- Film: 2560x1440, 60 fps, direkam frame demi frame dengan jam buatan. 3.599 selisih antar frame diperiksa, tidak ada lompatan.
- GPU 1080p penuh keliling danau: 47 sampai 65 fps. Terberat di arah 168 (47) dan 30 (49).
- Objek melayang di tujuh tempat: satu ujung ranting setinggi 6 cm.

Masih jelek: gambar sedikit lunak saat kamera bergerak, langit putih polos saat menghadap matahari, puncak tebing jauh masih halus.
