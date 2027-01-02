import * as THREE from 'three/webgpu';
import { attribute, step, cameraPosition, positionLocal, positionPrevious, positionWorld, normalWorld, texture, uv, vec3, vec4, Fn, sin, time, mix, smoothstep, mx_noise_float, transformNormalToView, normalize, luminance, uniform, float } from 'three/tsl';
import { loadGLB } from '../core/assets.js';
import { loadAlphaTexture } from '../core/mipmaps.js';
import { rng, noise2 } from '../core/random.js';
import { seat, underside } from './seat.js';
import { LAYER } from './forest.js';
import { LAKE } from './trail.js';
import { Pool, Stream, instances } from './stream.js';

/** Arah tempat duduk di jalan setapak, dalam derajat dari pusat danau. */
export const SEATS = [338, 22, 100, 188, 262];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();

/** Ambil semua mesh, pusatkan di alas, normalkan sisi terpanjang menjadi 1. */
function parts(gltf) {
  const out = []; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld); g.computeBoundingBox();
    const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()), k = 1 / Math.max(z.x, z.y, z.z);
    g.translate(-c.x, -b.min.y, -c.z); g.scale(k, k, k); g.computeBoundingSphere();
    out.push({ g, m: o.material, h: z.y * k });
  });
  return out;
}

/**
 * Versi ringan semak untuk jarak jauh: hanya sebagian daun disimpan, masing-masing diperbesar
 * supaya kerimbunannya tetap sama.
 */
function thin(g, keep, grow) {
  const I = g.index.array, n = g.attributes.position.count, u = Array.from({ length: n }, (_, i) => i), f = (i) => { while (u[i] !== i) i = u[i] = u[u[i]]; return i; };
  for (let i = 0; i < I.length; i += 3) { u[f(I[i])] = f(I[i + 1]); u[f(I[i])] = f(I[i + 2]); }
  const mid = new Map(), out = g.clone(), p = out.attributes.position, idx = [];
  for (let i = 0; i < n; i++) { const k = f(i), c = mid.get(k) ?? mid.set(k, { x: 0, y: 0, z: 0, n: 0, on: (mid.size * 0.618) % 1 < keep }).get(k); c.x += p.getX(i); c.y += p.getY(i); c.z += p.getZ(i); c.n++; }
  for (let i = 0; i < n; i++) { const c = mid.get(f(i)), w = (v, m) => m / c.n + (v - m / c.n) * grow; p.setXYZ(i, w(p.getX(i), c.x), w(p.getY(i), c.y), w(p.getZ(i), c.z)); }
  for (let i = 0; i < I.length; i += 3) if (mid.get(f(I[i])).on) idx.push(I[i], I[i + 1], I[i + 2]);
  out.setIndex(idx); out.computeBoundingBox(); out.computeBoundingSphere(); return out;
}

/** Benda diam yang daftar instance-nya berganti-ganti: posisi frame lalu disamakan supaya anti-aliasing tidak berkedip. */
const still = (m) => { m.positionNode = Fn(() => { positionPrevious.assign(positionLocal); return positionLocal; })(); return m; };

export async function createShore(hf, env, view, forest, trail) {
  const group = new THREE.Group(), wind = uniform(1);
  const [b4, b5, set, log, shrub, fern, twigs, stump, root, grass] = await Promise.all([
    ...['namaqualand_boulder_04', 'namaqualand_boulder_05', 'rock_moss_set_02', 'dead_tree_trunk_02', 'shrub_04', 'fern_02', 'dry_branches_medium_01', 'tree_stump_01', 'single_root'].map((n) => loadGLB(`models/${n}.glb`)),
    loadAlphaTexture('foliage/grass.webp', 0.4),
  ]);
  const mesh = (part, material, capacity, shadow = true, kind = null, name = kind) => {
    const im = new THREE.InstancedMesh(part.g, material, capacity); im.castShadow = shadow; im.receiveShadow = true; im.userData.seat = kind; im.name = name; im.count = 1; group.add(im); return im;
  };
  /** Simpan matriks benda sekali; `k` = bagian model. */
  const item = (o, k) => { M.compose(V.set(o.x, o.y, o.z), o.q ?? Q.setFromEuler(E.set(0, o.ry, 0)), S.set(o.s * (o.sx ?? 1), o.s * (o.sy ?? 1), o.s)); return { x: o.x, z: o.z, k, M: Float32Array.from(M.elements) }; };
  const off = (x, z, m = 0.9) => Math.abs(trail.distance(x, z)) > m; // jauh dari jalan setapak
  const pools = Object.fromEntries(['big', 'small', 'log', 'twig', 'stump', 'root', 'pebble', 'shrub', 'bush', 'fern', 'grass', 'tuft'].map((k) => [k, new Pool()]));
  const stream = new Stream(64, (x0, z0, size, seed) => generate(x0, z0, size, seed));

  // ---- Batu: warna scan ditarik ke granit abu-merah muda, lumut di atas, basah di garis air.
  const rockMat = (src, warm) => {
    const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.9, normalMap: src.normalMap, normalScale: new THREE.Vector2(1.7, 1.7) });
    const c = texture(src.map, uv()).rgb, l = luminance(c).div(0.25).pow(1.45).mul(0.2), P = positionWorld;
    const granite = mix(vec3(l).mul(vec3(1.06, 1.0, 0.94)), c, warm).mul(1.0);
    const n = mx_noise_float(P.mul(1.7)).add(mx_noise_float(P.mul(6.1)).mul(0.5));
    const lichen = smoothstep(0.25, 0.6, n.add(normalWorld.y.mul(0.25))).mul(0.5);
    const moss = smoothstep(0.55, 0.95, normalWorld.y.add(n.mul(0.5))).mul(smoothstep(0.35, 1.4, P.y)).mul(0.55);
    const wet = smoothstep(0.14, 0.02, P.y.add(n.mul(0.05)));
    const speck = mx_noise_float(P.mul(38)).mul(0.22).add(mx_noise_float(P.mul(3.3)).mul(0.28)).add(1), stain = smoothstep(0.1, 0.5, mx_noise_float(vec3(P.x.mul(2.3), P.y.mul(0.5), P.z.mul(2.3)))).mul(0.45).oneMinus();
    const col = mix(mix(granite.mul(speck).mul(stain), vec3(0.34, 0.34, 0.26).mul(l.mul(1.6).add(0.45)), lichen), vec3(0.06, 0.075, 0.022).mul(l.mul(3).add(0.5)), moss);
    // Di bawah air batu tertutup lumpur dan ganggang cokelat; granit pucat terlihat seperti es.
    const silt = smoothstep(0.02, -0.3, P.y.add(n.mul(0.08)));
    m.colorNode = mix(col.mul(wet.mul(-0.5).add(1)), vec3(0.15, 0.118, 0.07).mul(l.mul(3).add(0.5)), silt.mul(0.9));
    m.specularIntensityNode = smoothstep(-0.03, 0.01, P.y);
    m.roughnessNode = mix(float(0.92), float(0.3), wet);
    return still(m);
  };
  const lows = await Promise.all(['namaqualand_boulder_04', 'namaqualand_boulder_05', 'rock_moss_set_02'].map((n) => loadGLB(`models/${n}_lo.glb`)));
  const bigLo = [...parts(lows[0]), ...parts(lows[1])], smallLo = parts(lows[2]);
  const big = [...parts(b4), ...parts(b5)], small = parts(set);
  const bm = big.map((p, i) => rockMat(p.m, i ? 0.35 : 0.2)), sm = small.map((p) => rockMat(p.m, 0.4));
  const lists = { big: big.map(() => []), small: small.map(() => []) };
  const r = rng(77), az = THREE.MathUtils.degToRad(view.az), fx = Math.sin(az), fz = -Math.cos(az), rx = -fz, rz = fx;
  const at = (right, fwd) => [view.x + rx * right + fx * fwd, view.z + rz * right + fz * fwd];
  const colliders = [], H = (x, z) => hf.height(x, z);
  // Alas gabungan versi rinci dan versi ringan: keduanya harus menyentuh tanah di tempat yang sama.
  const both2 = (hi, lo) => hi.map((p, i) => { const a = underside(p.g), b = underside(lo[i].g); return { points: [...a.points, ...b.points], height: a.height }; });
  const unders = { big: both2(big, bigLo), small: both2(small, smallLo) };
  // Batu yang menelan pangkal pohon dibuang: pohon tidak tumbuh menembus batu utuh.
  const trunks = new Map(); for (const t of forest.near) { const k = `${Math.floor(t.x / 4)},${Math.floor(t.z / 4)}`; trunks.has(k) ? trunks.get(k).push(t) : trunks.set(k, [t]); }
  const swallows = (x, z, s) => { const i = Math.floor(x / 4), j = Math.floor(z / 4); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (trunks.get(`${i + a},${j + b}`)?.some((t) => Math.hypot(t.x - x, t.z - z) < s * 0.55 + 0.15 + t.B[0] * 0.014)) return true; return false; };
  const put = (kind, k, x, z, s, sink) => { const o = { x, z, s, ry: r() * 6.28 }; if (s > 0.35 && swallows(x, z, s)) return; lists[kind][k].push(Object.assign(o, seat(H, unders[kind][k], o, { sink, tilt: 0.8 }))); if (s > 0.9) colliders.push({ x, z, r: s * 0.4 }); };
  // Komposisi latar depan mengikuti foto acuan: batu besar kanan-tengah, gugus kiri, sisanya kecil.
  for (const [k, right, fwd, s, ry, top] of [[0, 3.6, 13.5, 5.2, 0.6, 1.35], [1, 7.2, 16.5, 3.4, 2.1, 0.75], [1, -5.6, 21, 3.3, 0.3, 0.85], [0, -4.2, 22.6, 2.4, 2.6, 0.6], [1, -9.4, 15.5, 2.2, 1.2, 0.6], [0, -11.5, 20, 1.9, 4, 0.42], [1, 13.5, 22, 3.2, 2.9, 0.8], [1, -1.2, 30, 2.6, 0.2, 0.4], [0, 2.4, 34, 2.8, 1, 0.42]]) {
    // Puncak batu ditentukan komposisi. Bila badannya tidak sampai ke dasar danau, batunya diperbesar, bukan dibiarkan mengambang.
    const [x, z] = at(right, fwd), o = { x, z, s, ry, sy: 1 };
    for (let i = 0; i < 12; i++) {
      const low = seat(H, unders.big[k], o, { tilt: 0, sink: 0.05 }), y = top - big[k].h * o.s * o.sy, miss = y - low.y; o.y = y; o.q = low.q;
      if (miss <= 0) break;
      const grow = 1 + miss / (big[k].h * o.s * o.sy); o.s *= grow ** 0.6; o.sy *= grow ** 0.45;
    }
    lists.big[k].push(o); colliders.push({ x, z, r: o.s * 0.4 });
  }
  // Batu acak di pita tepi air sekeliling danau.
  for (let i = 0; i < 16000; i++) {
    const a = r() * 6.283, d = 55 + r() * 95, x = -21 + Math.cos(a) * d, z = -19 + Math.sin(a) * d, y = hf.height(x, z);
    if (y < -1.1 || y > 0.7 || noise2(x / 9, z / 9) < 0.02 - (y > -0.2 && y < 0.3 ? 0.22 : 0) || !off(x, z, 1.5)) continue;
    const q = r(), s = q > 0.975 ? 1.2 + r() * 1.6 : 0.16 + q * q * 0.75;
    if (s > 1) put('big', (r() * big.length) | 0, x, z, s, 0.2);
    else { const k = (r() * small.length) | 0; put('small', k, x, z, s, 0.18); }
  }
  // Batu besar di lantai hutan.
  for (let i = 0; i < 1300; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 250, x = LAKE.x + Math.cos(a) * d, z = LAKE.z + Math.sin(a) * d; if (hf.height(x, z) > 0.8 && off(x, z, 2.4) && Math.hypot(x - view.x, z - view.z) > 5) put('big', (r() * 2) | 0, x, z, 0.7 + r() * 2.1, 0.25); }
  // Dataran di atas tebing: batu lepas dan semak, supaya tidak polos. Dicari di tempat landai yang bersebelahan dengan lereng curam.
  const shelf = [];
  for (let i = 0; i < 40000 && shelf.length < 1500; i++) {
    const a = r() * 6.283, d = 60 + Math.sqrt(r()) * 290, x = -21 + Math.cos(a) * d, z = -19 + Math.sin(a) * d;
    if (H(x, z) < 2.5 || Math.hypot(x - view.x, z - view.z) < 60 || hf.slope(x, z) > 0.6 || Math.max(hf.slope(x + 9, z), hf.slope(x - 9, z), hf.slope(x, z + 9), hf.slope(x, z - 9)) < 0.75) continue;
    shelf.push([x, z]);
  }
  for (const [x, z] of shelf.slice(0, 420)) { const big1 = r() > 0.75; put(big1 ? 'big' : 'small', (r() * (big1 ? big : small).length) | 0, x, z, big1 ? 1 + r() * 2 : 0.5 + r() * 0.9, 0.25); }
  // Rinci di sekitar pemain, ringan di tempat lain.
  const stones = (pool, ls, hi, lo, mats, kind, cap) => {
    ls.forEach((l, k) => l.forEach((o) => pool.add(item(o, k))));
    stream.view(pool, 0, 48, instances(hi.map((p, i) => mesh(p, mats[i], cap, true, kind)), 48));
    stream.view(pool, 48, 460, instances(lo.map((p, i) => mesh(p, mats[i], ls[i].length + 1, false, kind)), 460));
  };
  stones(pools.big, lists.big, big, bigLo, bm, 'batu besar', 160); stones(pools.small, lists.small, small, smallLo, sm, 'batu kecil', 260);

  // ---- Kayu mati: tenggelam di air dangkal dan tergeletak di tepi.
  const lp = parts(log)[0], lm = new THREE.MeshPhysicalNodeMaterial({ map: lp.m.map, normalMap: lp.m.normalMap, roughness: 0.9 });
  lm.colorNode = mix(vec3(luminance(texture(lp.m.map, uv()).rgb)), texture(lp.m.map, uv()).rgb, 0.35).mul(mix(vec3(1.5, 1.34, 1.14), vec3(1.2, 0.93, 0.6), smoothstep(0.05, -0.1, positionWorld.y)));
  lm.specularIntensityNode = smoothstep(-0.03, 0.01, positionWorld.y).mul(0.6);
  still(lm); const logs = [], lu = underside(lp.g), lb = lp.g.boundingBox, alongX = lb.max.x - lb.min.x >= lb.max.z - lb.min.z;
  // Kayu mengikuti lereng dan sebagian badannya terbenam. Kayu yang menembus batang pohon hidup atau batu dibuang.
  const lay = (x, z, s, ry, keep = false) => {
    const o = { x, z, s, ry }; Object.assign(o, seat(H, lu, o, { long: true, sink: 0.12 }));
    const ax = new THREE.Vector3(alongX ? 1 : 0, 0, alongX ? 0 : 1).applyQuaternion(o.q);
    const hit = (px, pz, rad) => { const dx = px - x, dz = pz - z, t = Math.max(-s / 2, Math.min(s / 2, dx * ax.x + dz * ax.z)); return Math.hypot(dx - ax.x * t, dz - ax.z * t) < rad; };
    if (!keep && (Math.abs(ax.y) > 0.45 || forest.near.some((t) => hit(t.x, t.z, 0.35 + t.B[0] * 0.014)) || colliders.some((c) => hit(c.x, c.z, c.r)))) return;
    logs.push(o);
  };
  for (const [right, fwd, s, ry] of [[-3.4, 6.2, 3.4, 0.5], [2.2, 9.5, 3, 2.7], [6.5, 9, 3.4, 0.1], [-7.5, -1.5, 4.2, 2.0]]) { const [x, z] = at(right, fwd); lay(x, z, s, ry, true); }
  // Tempat duduk: batang kayu di tepi jalan, menghadap danau.
  for (const deg of SEATS) { const [x, z] = trail.point(deg, -1.9), a = THREE.MathUtils.degToRad(deg); lay(x, z, 2.7, -a + (alongX ? Math.PI / 2 : 0), true); colliders.push({ x, z, r: 0.5 }); }
  for (let i = 0; i < 560; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 245, x = LAKE.x + Math.cos(a) * d, z = LAKE.z + Math.sin(a) * d, y = hf.height(x, z); if (y > -1.6 && off(x, z, 4)) lay(x, z, 2 + r() * 3.5, r() * 6.28); }
  logs.forEach((o) => pools.log.add(item(o, 0))); stream.view(pools.log, 0, 110, instances([mesh(lp, lm, 130, true, 'kayu')], 110));

  // ---- Lantai hutan: akar di pangkal pohon, ranting patah, tunggul, dan kerikil lepas.
  // Semuanya pendek dan jauh dari air: hanya tunggul yang berbayang, dan tidak satu pun ikut digambar di pantulan.
  const wood = (p, tint) => { const m = still(new THREE.MeshPhysicalNodeMaterial({ normalMap: p.m.normalMap, roughness: 0.95 })), t = texture(p.m.map, uv()).rgb; m.colorNode = mix(vec3(luminance(t)), t, 0.3).mul(tint).mul(smoothstep(0.1, -0.02, positionWorld.y).mul(-0.45).add(1)); m.specularIntensityNode = smoothstep(-0.03, 0.01, positionWorld.y).mul(0.25); return m; };
  const litter = (pool, gltf, tint, kind, reach, cap, opt, shadow = false) => {
    const ps = parts(gltf), us = ps.map((p) => underside(p.g)), ms = ps.map((p) => mesh(p, wood(p, tint), cap, shadow, kind)); ms.forEach((m) => m.layers.set(LAYER.main));
    stream.view(pool, 0, reach, instances(ms, reach));
    return (o, k) => pool.add(item(Object.assign(o, seat(H, us[k % ps.length], o, opt)), k % ps.length));
  };
  const putRoot = litter(pools.root, root, vec3(2.1, 1.85, 1.55), 'akar', 50, 400, { sink: 0.35, long: true });
  const putTwig = litter(pools.twig, twigs, vec3(1.3, 1.16, 1.0), 'ranting', 42, 400, { sink: 0.09, long: true });
  const putStump = litter(pools.stump, stump, vec3(0.7, 0.64, 0.56), 'tunggul', 70, 40, { sink: 0.18, tilt: 0.7 }, true);
  for (const t of forest.near) if (t.B[0] > 8 && Math.hypot(t.x - LAKE.x, t.z - LAKE.z) < 250 && r() < 0.42) { const a = r() * 6.283, s = (0.75 + r() * 0.5) * Math.min(1.7, 0.7 + t.B[0] * 0.05), d = t.B[0] * t.B[1] * 0.014 + s * 0.3, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d; if (off(x, z, 1.2)) putRoot({ x, z, s, ry: -a }, 0); }
  for (let i = 0; i < 190; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 245, x = LAKE.x + Math.cos(a) * d, z = LAKE.z + Math.sin(a) * d; if (H(x, z) < 0.9 || !off(x, z, 2) || Math.hypot(x - view.x, z - view.z) < 7 || forest.near.some((t) => Math.abs(t.x - x) < 1.6 && Math.hypot(t.x - x, t.z - z) < 1.6)) continue; const s = 0.9 + r() * 0.7; putStump({ x, z, s, ry: r() * 6.28 }, 0); colliders.push({ x, z, r: s * 0.36 }); }
  // Kerikil: padat di garis air, jarang di lantai hutan.
  const pebbleUnder = smallLo.map((p) => underside(p.g)), pebbles = smallLo.map((p, i) => mesh(p, sm[i], 400, false, 'kerikil')); pebbles.forEach((m) => m.layers.set(LAYER.main));
  stream.view(pools.pebble, 0, 32, instances(pebbles, 32));

  // ---- Semak dan pakis (model scan).
  const plant = (p, tint, sway) => {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.75, alphaTest: 0.5 });
    const t = texture(p.m.map, uv()); m.colorNode = vec4(t.rgb.mul(tint), p.m.alphaTest > 0 || p.m.transparent ? t.a : 1);
    m.positionNode = Fn(() => { const q = positionLocal.toVar(); const w = sin(time.mul(1.7).add(q.x.mul(0.7)).add(q.z.mul(0.9))).mul(sway); q.x.addAssign(w); positionPrevious.assign(q); return q; })();
    return m;
  };
  const sp = parts(shrub), fp = parts(fern), foliage = (ps, tint, sway, cap, shadow, name) => ps.map((p) => mesh(p, plant(p, tint, sway), cap, shadow, null, name));
  // Semak besar di keliling danau dan di dataran atas tebing: versi ringan dari jauh, versi utuh saat didekati.
  for (let i = 0, n = 0; i < 12000 && n < 900; i++) { const a = r() * 6.283, d = 60 + r() * 110, x = LAKE.x + Math.cos(a) * d, z = LAKE.z + Math.sin(a) * d, y = H(x, z); if (y < 0.1 || y > 2.4 || Math.hypot(x - view.x, z - view.z) < 30 || noise2(x / 9, z / 9) < -0.1 || hf.slope(x, z) > 0.7 || !off(x, z, 1.9) || SEATS.some((g) => { const q = trail.point(g, -4); return Math.hypot(q[0] - x, q[1] - z) < 7; })) continue; n++; pools.bush.add(item({ x, y: y - 0.08, z, s: 1.1 + r() * 1.5, ry: r() * 6.28 }, 0)); }
  for (const [x, z] of shelf.slice(420)) pools.bush.add(item({ x, y: H(x, z) - 0.1, z, s: 0.9 + r() * 1.6, ry: r() * 6.28 }, 0));
  const leafy = vec3(0.66, 0.82, 0.46);
  stream.view(pools.bush, 0, 55, instances(foliage(sp, leafy, 0.006, 260, true, 'semak'), 55));
  stream.view(pools.bush, 55, 460, instances(foliage(sp.map((p) => ({ ...p, g: thin(p.g, 0.14, 2.3) })), leafy, 0.006, pools.bush.size + 1, false, 'semak seberang'), 460));
  stream.view(pools.shrub, 0, 62, instances(foliage(sp, vec3(0.72, 0.85, 0.5), 0.006, 700, true, 'semak'), 62));
  stream.view(pools.fern, 0, 50, instances(foliage(fp, vec3(0.7, 0.8, 0.5), 0.004, 300, true, 'pakis'), 50));

  // ---- Rumput: rumpun foto pada tiga kartu silang yang dilengkungkan.
  const gp = [], gn = [], gu = [], gi = [];
  for (let c = 0; c < 3; c++) { const a = (c / 3) * Math.PI + 0.2, cx = Math.cos(a), cz = Math.sin(a), b = gp.length / 3; for (let j = 0; j <= 2; j++) for (const e of [-0.5, 0.5]) { const v = j / 2, off = v * v * 0.12 * (c - 1); gp.push(cx * e - cz * off, v * 0.72, cz * e + cx * off); gn.push(-cz * 0.25, 0.95, cx * 0.25); gu.push((e + 0.5) * 0.25, v * 0.98); } for (let j = 0; j < 2; j++) { const q = b + j * 2; gi.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  const gg = new THREE.InstancedBufferGeometry();
  gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(gn, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2)); gg.setIndex(gi);
  // Data rumpun: posisi + arah, lalu ukuran, gambar, kekeringan, kunci. Kunci 0..1 menentukan sampai jarak berapa rumpun itu digambar;
  // kunci 2..3 = rumpun besar tepi seberang, hanya tampak dari jauh.
  const blade = (pool, x, y, z, s, dry, k, rnd) => pool.add({ x, z, d: [x, y, z, rnd() * 6.28, s, (rnd() * 4) | 0, Math.min(1, Math.max(0, dry)), k] });
  for (let i = 0, n = 0; i < 220000 && n < 17000; i++) {
    const a = r() * 6.283, d = 60 + Math.pow(r(), 1.3) * 120, x = LAKE.x + Math.cos(a) * d, z = LAKE.z + Math.sin(a) * d, y = hf.height(x, z);
    if (y < 0.03 || y > 9 || noise2(x / 6, z / 6) + (y < 1.2 ? 0.4 : 0) < 0 || hf.slope(x, z) > 0.75 || !off(x, z, 1.3)) continue;
    n++; blade(pools.tuft, x, y - 0.05, z, 0.7 + r() * 1.1, 0.25 + noise2(x / 13, z / 13) * 0.8, 2 + r(), r);
  }

  /** Isi satu petak lantai: rumput, ranting, kerikil, semak, pakis. Hasilnya selalu sama untuk petak yang sama. */
  const generate = (x0, z0, size, seed) => {
    const c = rng((seed >>> 0) || 1), spot = (n, fn) => { for (let i = 0; i < n; i++) { const x = x0 + c() * size, z = z0 + c() * size; fn(x, H(x, z), z); } };
    if (Math.hypot(x0 + size / 2 - LAKE.x, z0 + size / 2 - LAKE.z) > 275) return;
    const self = (x, z) => Math.hypot(x - view.x, z - view.z);
    spot(3900, (x, y, z) => { if (y > 0.05 && y < 6 && noise2(x / 5, z / 5) + noise2(x / 1.7, z / 1.7) * 0.5 + (y < 0.9 ? 0.16 : -0.05) > 0.02 && off(x, z, 0.75 + c() * 0.4)) blade(pools.grass, x, y - 0.03, z, 0.32 + c() * 0.5, 0.45 + noise2(x / 7, z / 7) + (c() - 0.5) * 0.5, c(), c); });
    spot(2000, (x, y, z) => { if (y > 0.05 && y < 1.6 && noise2(x / 3 + 5, z / 3) > -0.35 && off(x, z, 0.65)) blade(pools.grass, x, y - 0.02, z, 0.12 + c() * 0.2, 0.6 + noise2(x / 7, z / 7), c() * 0.5, c); });
    spot(38, (x, y, z) => { if (y > 0.05 && noise2(x / 7 + 3, z / 7) > -0.15 && off(x, z)) putTwig({ x, z, s: 0.35 + c() * 0.95, ry: c() * 6.28 }, (c() * 8) | 0); });
    spot(260, (x, y, z) => { if (y < -0.35 || c() > (y < 0.3 ? 0.75 : off(x, z, 1.2) ? 0.1 : 0.3) || !off(x, z, 0.5)) return; const k = (c() * smallLo.length) | 0, q = c(), o = { x, z, s: 0.035 + q * q * q * 0.17, ry: c() * 6.28 }; pools.pebble.add(item(Object.assign(o, seat(H, pebbleUnder[k], o, { sink: 0.25, tilt: 1 })), k)); });
    spot(27, (x, y, z) => { if (y > 0.12 && y < 2.6 && self(x, z) > 3.2 && noise2(x / 6, z / 6) > 0.02 && off(x, z, 1.2)) sp.forEach((_, k) => pools.shrub.add(item({ x, y: y - 0.05, z, s: 0.7 + c() * 0.9, ry: c() * 6.28 }, k))); });
    spot(10, (x, y, z) => { if (y > 1 && self(x, z) > 3 && noise2(x / 8 + 9, z / 8) > 0.02 && off(x, z, 1.1)) fp.forEach((_, k) => pools.fern.add(item({ x, y: y - 0.03, z, s: 0.22 + c() * 0.2, ry: c() * 6.28 }, k))); });
  };
  const MAX = 44000, iAt = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), iBt = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  gg.setAttribute('iA', iAt); gg.setAttribute('iB', iBt); gg.instanceCount = 0;
  const far = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv']) far.setAttribute(k, gg.attributes[k]); far.setIndex(gi);
  { const all = [...pools.tuft.cells.values()].flat(), A = new Float32Array(all.length * 4), B = new Float32Array(all.length * 4); all.forEach((t, i) => { A.set(t.d.slice(0, 4), i * 4); B.set(t.d.slice(4), i * 4); }); far.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); far.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); far.instanceCount = all.length; }
  const REACH = 62;
  stream.view(pools.grass, 0, REACH, (list, p) => {
    let n = 0; for (const o of list) { const e = o.d; if (n < MAX && Math.hypot(o.x - p.x, o.z - p.z) < e[7] * REACH + 4) { for (let i = 0; i < 4; i++) { iAt.array[n * 4 + i] = e[i]; iBt.array[n * 4 + i] = e[i + 4]; } n++; } }
    gg.instanceCount = n; for (const t of [iAt, iBt]) { t.clearUpdateRanges(); t.addUpdateRange(0, n * 4); t.needsUpdate = n > 0; }
  });
  const gm = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, roughness: 0.8, alphaTest: 0.4 }), iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4');
  gm.specularIntensityNode = float(0.1);
  gm.positionNode = Fn(() => {
    // Rumpun mengecil halus di batas jaraknya, jadi tidak ada yang muncul mendadak saat berjalan.
    const d = iA.xz.sub(cameraPosition.xz).length(), grow = mix(smoothstep(0, 5, iB.w.mul(REACH).sub(d)), smoothstep(40, 52, d), step(1.5, iB.w));
    const p = positionLocal.mul(iB.x).mul(grow), s = sin(iA.w), c = iA.w.cos(), h = positionLocal.y;
    const gust = sin(time.mul(1.5).add(iA.x.mul(0.35)).add(iA.z.mul(0.28))).mul(0.5).add(sin(time.mul(3.7).add(iB.w.mul(6.28))).mul(0.2));
    const o = vec3(p.x.mul(c).add(p.z.mul(s)).add(gust.mul(h).mul(h).mul(0.12).mul(wind)), p.y, p.z.mul(c).sub(p.x.mul(s))).add(iA.xyz).toVar();
    positionPrevious.assign(o); return o;
  })();
  const gt = texture(grass, uv().add(vec3(iB.y.mul(0.25), 0, 0).xy)), hh = uv().y;
  gm.colorNode = vec4(gt.rgb.mul(mix(vec3(0.75, 0.9, 0.55), vec3(1.5, 1.2, 0.62), iB.z)).mul(smoothstep(0, 0.45, hh).mul(0.5).add(0.5)), gt.a);
  gm.normalNode = transformNormalToView(normalize(vec3(0.05, 1, 0.05)));
  gm.aoNode = smoothstep(0, 0.4, hh).mul(0.35).add(0.65);
  const gmesh = new THREE.Mesh(gg, gm); gmesh.name = 'rumput'; gmesh.frustumCulled = false; gmesh.receiveShadow = true; group.add(gmesh);
  const fmesh = new THREE.Mesh(far, gm); fmesh.name = 'rumput'; fmesh.frustumCulled = false; fmesh.receiveShadow = true; group.add(fmesh);

  group.userData = { colliders, stats: { rocks: pools.big.size + pools.small.size, logs: pools.log.size, bushes: pools.bush.size }, update: (p) => stream.update(p), settle: (p) => stream.settle(p) };
  return group;
}
