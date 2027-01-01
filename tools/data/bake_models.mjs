// Ringankan model scan: gabung vertex, kurangi segitiga, tekstur 1K WebP.
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, textureCompress, dedup, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptSimplifier.ready;
const MODELS = { namaqualand_boulder_04: 9000, namaqualand_boulder_05: 9000, rock_moss_set_02: 18000, dead_tree_trunk_02: 9000, shrub_04: 6000, fern_02: 1e9,
  pine_roots: 3000, dry_branches_medium_01: 1500, tree_stump_01: 3500, single_root: 1200 };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const count = (d) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0);
await Promise.all(Object.entries(MODELS).map(async ([id, target]) => {
  const d = await io.read(`assets-src/models/${id}/${id}.gltf`);
  await d.transform(weld());
  const before = count(d);
  if (before > target) await d.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / before, error: 0.02 }));
  await d.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: /root|branches|stump/.test(id) ? [512, 512] : [1024, 1024], quality: 88 }));
  const lo = id.match(/boulder|rock/) && (await io.readBinary(await io.writeBinary(d)));
  // Versi ringan memakai bahan versi rinci, jadi teksturnya dibuang.
  if (lo) { lo.getRoot().listMaterials().forEach((m) => m.dispose()); await lo.transform(simplify({ simplifier: MeshoptSimplifier, ratio: 0.12, error: 0.1 }), prune({ keepAttributes: true })); await io.write(`public/assets/models/${id}_lo.glb`, lo); }
  await io.write(`public/assets/models/${id}.glb`, d);
  console.log(id, before, '->', count(d), 'mesh', d.getRoot().listMeshes().length, (fs.statSync(`public/assets/models/${id}.glb`).size / 1e6).toFixed(1) + 'MB');
}));
// Tekstur permukaan. Hanya yang dipakai: semua isi public/assets ikut diunduh di awal.
for (const [id, size, kinds] of [['marble_cliff_05', 2048, 'diff nor'], ['forrest_ground_01', 1024, 'diff'], ['forrest_ground_03', 2048, 'diff nor'], ['river_small_rocks', 1024, 'diff nor'], ['ganges_river_pebbles', 1024, 'diff'], ['pine_bark', 1024, 'diff nor']])
  await Promise.all(kinds.split(' ').map((k) => sharp(`assets-src/textures/${id}/${k}.jpg`).resize(size, size).webp({ quality: 88 }).toFile(`public/assets/textures/${id}_${k}.webp`)));
