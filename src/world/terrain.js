import * as THREE from 'three/webgpu';
import { positionWorld, cameraPosition, normalWorldGeometry, texture, vec3, vec2, float, mix, smoothstep, mx_noise_float, transformNormalToView, normalize, max } from 'three/tsl';
import { loadTexture } from '../core/assets.js';
import { triplanarNormal, luma } from '../materials/environment.js';
import { granite } from '../materials/granite.js';

const indexCache = new Map();

/** Petak grid dengan "rok" di tepi supaya sambungan antar-LOD tidak bolong. Generator: berhenti sebentar tiap beberapa baris agar bisa dicicil. */
function* gridSteps(height, x0, z0, size, step, eps, skip) {
  const n = Math.round(size / step), m = n + 3;
  const pos = new Float32Array(m * m * 3), nor = new Float32Array(m * m * 3);
  let k = 0;
  for (let j = -1; j <= n + 1; j++) {
    for (let i = -1; i <= n + 1; i++) {
      const ci = Math.min(n, Math.max(0, i)), cj = Math.min(n, Math.max(0, j)), x = x0 + ci * step, z = z0 + cj * step;
      const edge = ci !== i || cj !== j;
      pos[k] = x; pos[k + 1] = height(x, z) - (edge ? step * 1.5 : 0); pos[k + 2] = z;
      const dx = height(x - eps, z) - height(x + eps, z), dz = height(x, z - eps) - height(x, z + eps), l = Math.hypot(dx, 2 * eps, dz);
      nor[k] = dx / l; nor[k + 1] = (2 * eps) / l; nor[k + 2] = dz / l;
      k += 3;
    }
    if (j % 20 === 19) yield null;
  }
  let index = skip ? null : indexCache.get(m);
  if (!index) {
    const idx = [];
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) {
      if (skip && skip(x0 + (i - 0.5) * step, z0 + (j - 0.5) * step)) continue;
      const a = j * m + i; idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1);
    }
    if (!idx.length) return null;
    index = new THREE.BufferAttribute(new Uint32Array(idx), 1); if (!skip) indexCache.set(m, index);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}
const gridChunk = (...a) => { const it = gridSteps(...a); let r; do r = it.next(); while (!r.done); return r.value; };

export async function createTerrain(hf, env, view, trail, onProgress) {
  const t = (id, k, o) => loadTexture(`textures/${id}_${k}.webp`, { srgb: k === 'diff', ...o });
  const [albedoNear, albedo, rockD, rockN, litterD, litterN, grassD, gravelD, gravelN, pebbleD] = await Promise.all([
    loadTexture('terrain/albedo_near.webp', { repeat: false, flipY: false }), loadTexture('terrain/albedo_far.webp', { repeat: false, flipY: false }), t('marble_cliff_05', 'diff'), t('marble_cliff_05', 'nor'),
    t('forrest_ground_03', 'diff'), t('forrest_ground_03', 'nor'), t('forrest_ground_01', 'diff'), t('river_small_rocks', 'diff'), t('river_small_rocks', 'nor'),
    t('ganges_river_pebbles', 'diff'),
  ]);
  const group = new THREE.Group();
  const P = positionWorld, N = normalWorldGeometry;

  // ---- Jauh: warna dari foto udara, detail permukaan dari scan batu.
  const farMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.95 });
  farMat.specularIntensityNode = float(0.15);
  {
    const base = texture(albedo, env.uvAt(P.xz)).rgb;
    const light = env.farLight();
    const bare = light.b.oneMinus().mul(smoothstep(60, 250, P.y));
    // Batu = lereng tegak, atau bagian foto udara yang pucat dan tanpa hutan.
    const rock = max(smoothstep(0.86, 0.68, N.y), smoothstep(0.1, 0.2, luma(base)).mul(0.9)).mul(bare.mul(0.6).add(0.4)).clamp(0, 1).toVar();
    const g = granite(rockD, rockN, P, N, rock, true);
    // Terang-gelap besar tetap mengikuti foto udara asli; rincian dan rona dari scan.
    const tone = luma(base).div(0.17).clamp(0.45, 1.25);
    // Foto udara merekam naungan langit sebagai toska; tanah terbuka ditarik ke zaitun.
    const meadow = mix(base, vec3(luma(base)).mul(vec3(1.12, 1.03, 0.66)), 0.75).min(0.12);
    farMat.colorNode = mix(mix(base, meadow, smoothstep(2500, 600, positionWorld.sub(cameraPosition).length()).mul(0.45).add(0.5)), g.color.mul(tone), rock.mul(g.ledge.mul(-0.3).add(1)));
    farMat.normalNode = transformNormalToView(normalize(mix(N, g.normal, rock.mul(0.9).add(0.1))));
    farMat.aoNode = light.g;
  }

  // ---- Dekat: serasah pinus, rumput, kerikil tepi air, dasar danau.
  const nearMat = new THREE.MeshPhysicalNodeMaterial();
  {
    const xz = P.xz;
    const n1 = mx_noise_float(xz.mul(0.045)), n2 = mx_noise_float(xz.mul(0.31)), n3 = mx_noise_float(xz.mul(1.9));
    const rot = vec2(xz.x.mul(0.8).sub(xz.y.mul(0.6)), xz.x.mul(0.6).add(xz.y.mul(0.8)));
    // Dua skala dan dua arah yang dicampur noise: pola ubin tidak terbaca.
    const pair = (m, s) => mix(texture(m, xz.div(s)).rgb, texture(m, rot.div(s * 1.63).add(0.37)).rgb, smoothstep(-0.25, 0.25, n2.add(n3.mul(0.3))));
    const lit0 = pair(litterD, 2.6), litter = mix(lit0, vec3(luma(lit0)), 0.55).mul(vec3(0.46, 0.41, 0.33)), grass = pair(grassD, 2.4).mul(vec3(0.36, 0.38, 0.24));
    const gravel = pair(gravelD, 1.7).mul(vec3(0.5, 0.46, 0.4)), pebble = pair(pebbleD, 1.5).mul(vec3(0.8, 0.62, 0.42));
    const silt = pair(litterD, 3.4).mul(vec3(0.5, 0.37, 0.24));
    const y = P.y.add(n2.mul(0.16)).add(n3.mul(0.07));
    const land = mix(litter, grass, smoothstep(-0.05, 0.35, n1.add(n2.mul(0.35))).mul(0.8));
    const shore = mix(gravel, land, smoothstep(0.04, 0.26, y));
    const bed = mix(silt, pebble, smoothstep(-1.5, -0.35, y.add(n1.mul(1.3))));
    const wet = smoothstep(0.16, 0.0, P.y.add(n3.mul(0.03)));
    const col = mix(bed, shore, smoothstep(-0.12, 0.06, y));
    // Jalan setapak: tanah padat abu cokelat, tepinya tidak rata.
    const walk = smoothstep(0.95, 0.45, trail.node(P.xz).abs().add(n3.mul(0.28)).add(n2.mul(0.2))).mul(smoothstep(0.25, 0.4, P.y));
    const dirt = mix(vec3(luma(gravel)), gravel, 0.4).mul(vec3(1.25, 1.08, 0.88)).add(vec3(0.018, 0.013, 0.008));
    const macro = n1.mul(0.35).add(n2.mul(0.3)).add(n3.mul(0.16)).add(1);
    // Makin jauh, warna mengikuti foto udara asli supaya menyatu dengan peta jauh.
    const aerial = texture(albedoNear, P.xz.add(384).div(768)).rgb, away = smoothstep(35, 110, positionWorld.sub(cameraPosition).length()).mul(smoothstep(0.02, 0.2, P.y)).mul(0.9);
    const ground = mix(col, mix(aerial, vec3(luma(aerial)).mul(vec3(1.15, 1.02, 0.66)), 0.65).mul(luma(col).div(0.055).clamp(0.45, 1.7)).mul(0.85).min(0.085), away);
    // Batu tersingkap: lereng tegak, atau bagian pucat di foto udara (lempeng granit yang landai). Tidak ditimpa foto udara.
    const cliff = max(smoothstep(0.84, 0.7, N.y), smoothstep(0.13, 0.26, luma(aerial)).mul(smoothstep(0.93, 0.86, N.y))).mul(smoothstep(0.3, 1.2, P.y)).toVar();
    const g = granite(rockD, rockN, P, N, cliff);
    const turf = mix(vec3(0.075, 0.07, 0.03), vec3(0.06, 0.075, 0.025), smoothstep(-0.2, 0.3, n2)).mul(luma(col).div(0.055).clamp(0.5, 1.6));
    nearMat.colorNode = mix(mix(ground, mix(g.color, turf, g.ledge.mul(0.85)), cliff), dirt, walk.mul(0.9)).mul(macro).mul(wet.mul(-0.45).add(1));
    nearMat.specularIntensityNode = wet.mul(0.85).add(0.12).mul(smoothstep(-0.03, 0.01, P.y));
    nearMat.roughnessNode = mix(float(0.95), float(0.42), wet);
    const ng = triplanarNormal(gravelN, P.div(1.7), N, 0.9), nl = triplanarNormal(litterN, P.div(2.6), N, 1.0);
    nearMat.normalNode = transformNormalToView(normalize(mix(mix(ng, nl, smoothstep(0.1, 0.5, y)), g.normal, cliff)));
    nearMat.aoNode = max(env.farLight().g, 0.55).mul(smoothstep(0.2, 2.2, P.y).mul(-0.12).add(1));
  }

  // Petak dekat punya dua ketelitian: 0,5 m di sekitar pemain, 1-2 m di tempat lain. Versi halus dibuat saat pemain mendekat.
  const nh = hf.near.half, H = (x, z) => hf.height(x, z), S = 64, NEAR = 85, chunks = [];
  const put = (g) => { const mesh = new THREE.Mesh(g, nearMat); mesh.receiveShadow = true; group.add(mesh); return mesh; };
  for (let z = -nh; z < nh; z += S) { await onProgress((z + nh) / (2 * nh) * 0.5); for (let x = -nh; x < nh; x += S) {
    const step = Math.hypot(x + S / 2 + 21, z + S / 2 + 19) < 190 ? 1 : 2;
    chunks.push({ x, z, lo: put(gridChunk(H, x, z, S, step, Math.max(0.5, step * 0.75))), hi: null });
  } }
  let job = null;
  const near = (c, p) => Math.hypot(c.x + S / 2 - p.x, c.z + S / 2 - p.z);
  const show = (p) => chunks.forEach((c) => { const fine = !!c.hi && near(c, p) < NEAR + 12; if (c.hi) c.hi.visible = fine; c.lo.visible = !fine; c.lo.castShadow = near(c, p) < NEAR; });
  const finish = (c, g) => { c.hi = put(g); c.hi.castShadow = true; c.hi.renderOrder = c.lo.renderOrder; };
  /** Tiap frame: cicil pembuatan satu petak halus bila ada yang dibutuhkan. */
  group.userData.update = (p) => {
    if (!job) { const c = chunks.filter((q) => !q.hi && near(q, p) < NEAR).sort((a, b) => near(a, p) - near(b, p))[0]; if (c) job = { c, it: gridSteps(H, c.x, c.z, S, 0.5, 0.5) }; }
    else { const q = job.it.next(); if (q.done) { finish(job.c, q.value); job = null; } }
    show(p);
  };
  group.userData.settle = (p) => { job = null; for (const c of chunks) if (!c.hi && near(c, p) < NEAR) finish(c, gridChunk(H, c.x, c.z, S, 0.5, 0.5)); show(p); };
  group.userData.settle(view);
  const cell = (2 * hf.far.half) / hf.far.size, C = cell * 128, F = (x, z) => hf.height(x, z);
  for (let j = 0; j < 16; j++) { await onProgress(0.5 + j / 32); for (let i = 0; i < 16; i++) {
    const x = -hf.far.half + i * C, z = -hf.far.half + j * C, d = Math.hypot(x + C / 2 - view.x, z + C / 2 - view.z);
    const step = cell * (d < 4600 ? 1 : d < 7000 ? 2 : 4);
    const inNear = (px, pz) => Math.abs(px) < nh - step * 1.5 && Math.abs(pz) < nh - step * 1.5;
    const g = gridChunk(F, x, z, C, step, cell, inNear);
    if (g) group.add(new THREE.Mesh(g, farMat));
  } }
  return group;
}
