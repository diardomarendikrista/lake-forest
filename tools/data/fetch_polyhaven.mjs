// Unduh aset CC0 Poly Haven yang dipakai proyek ke assets-src/. Jalankan ulang aman: berkas yang ada dilewati.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../assets-src');
const H = { headers: { 'User-Agent': 'asset-fetch' } };
const MODELS = ['fir_sapling_medium', 'boulder_01', 'namaqualand_boulder_04', 'namaqualand_boulder_05', 'rock_moss_set_02',
  'dead_tree_trunk_02', 'shrub_04', 'grass_medium_01', 'fern_02', 'pine_roots', 'dry_branches_medium_01', 'tree_stump_01', 'single_root'];
const TEXTURES = ['marble_cliff_05', 'forrest_ground_01', 'forrest_ground_03',
  'river_small_rocks', 'ganges_river_pebbles', 'pine_bark'];
const HDRIS = { kloofendal_48d_partly_cloudy_puresky: 'kloofendal_48d_8k' };

const files = (id) => fetch('https://api.polyhaven.com/files/' + id, H).then((r) => r.json());
const jobs = [];
const add = (url, dest) => jobs.push(async () => {
  const p = path.join(ROOT, dest);
  if (fs.existsSync(p)) return;
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const r = await fetch(url, H);
  if (!r.ok) throw new Error(r.status + ' ' + url);
  fs.writeFileSync(p, Buffer.from(await r.arrayBuffer()));
});

await Promise.all([
  ...MODELS.map(async (id) => {
    const g = (await files(id)).gltf['2k'].gltf;
    add(g.url, `models/${id}/${id}.gltf`);
    for (const k in g.include) add(g.include[k].url, `models/${id}/${k}`);
  }),
  // Dari pohon pinus hanya tekstur rantingnya yang dipakai; model aslinya hampir 1 GB.
  (async () => { const k = 'textures/pine_tree_01_twig_diff_2k.jpg'; add((await files('pine_tree_01')).gltf['2k'].gltf.include[k].url, `models/pine_tree_01/${k}`); })(),
  ...TEXTURES.map(async (id) => {
    const f = await files(id);
    for (const [k, n] of [['Diffuse', 'diff'], ['nor_gl', 'nor'], ['Rough', 'rough'], ['Displacement', 'disp']])
      if (f[k]?.['2k']?.jpg) add(f[k]['2k'].jpg.url, `textures/${id}/${n}.jpg`);
  }),
  ...Object.entries(HDRIS).map(async ([id, name]) => add((await files(id)).hdri['8k'].hdr.url, `hdri/${name}.hdr`)),
]);
console.log(jobs.length, 'berkas');
let i = 0;
await Promise.all(Array.from({ length: 10 }, async () => { while (i < jobs.length) await jobs[i++](); }));
console.log('selesai');
