// Rekaman National Park Service (domain publik), direkam Jacob Job di Rocky Mountain National Park.
// Disimpan sebagai .sound: pengelola unduhan (IDM) mencegat .mp3 sehingga browser menerima data kosong.
import fs from 'node:fs';
const H = { headers: { 'User-Agent': 'Mozilla/5.0' } }, OUT = 'public/assets/audio/';
const AV = 'https://www.nps.gov/nps-audiovideo/legacy/mp3/imr/avElement/';
const AMB = { 
  // Potongan byte dipilih dari spektrogram: bagian tanpa panggilan satwa yang nyaring.
  danau: ['romo-FinchLakeAmbientROMO62016Final1.mp3', 41_400_000, 44_760_000], // 28:45-31:05; di bagian lain ada rentetan panggilan mirip bebek
  angin: ['romo-WindAmbientGemLakeROMO52516Final1.mp3', 2_500_000, 5_900_000],
  hutan: ['romo-ForestAmbientNearLawnLakeROMO52616Final1.mp3', 2_990_000, 4_276_000], // 1:47-2:33; sesudahnya ada gemuruh rendah seperti guntur jauh
};
// Hanya penyanyi bernada jernih; gagak, jay, nutcracker, dan nuthatch terdengar serak atau sengau.
const BIRDS = ['hermitthrush', 'swainsonsthrush', 'americanrobin', 'mountainbluebird', 'whitecrownedsparrow', 'rubycrownedkinglet', 'darkeyedjunco'];
// Rekaman suasana panjang: ambil potongan tengah saja (MP3 boleh dipotong di mana pun, decoder menyelaraskan ulang).
const save = async (url, name, range) => { const r = await fetch(url, range ? { headers: { ...H.headers, Range: `bytes=${range[0]}-${range[1]}` } } : H); if (!r.ok || (range && r.status !== 206)) throw new Error(r.status + ' ' + url); const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(OUT + name + '.sound', b); return b.length; };
const list = [];
await Promise.all([
  ...Object.entries(AMB).map(async ([k, [f, from, to]]) => console.log(k, (await save(AV + f, k, [from, to])) >> 10, 'KB')),
  ...BIRDS.map(async (b) => {
    const t = await (await fetch(`https://www.nps.gov/romo/learn/photosmultimedia/sounds-${b}.htm`, H)).text();
    const u = [...new Set([...t.matchAll(/https:\/\/[^"']*?\.mp3/g)].map((m) => m[0]))].slice(0, 1);
    for (const x of u) { const n = await save(x, 'burung-' + b); list.push('burung-' + b); console.log(b, n >> 10, 'KB', x.split('/').pop()); }
  }),
]);
fs.writeFileSync(OUT + 'burung.json', JSON.stringify(list.sort()));
