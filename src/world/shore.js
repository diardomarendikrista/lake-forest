import * as THREE from 'three/webgpu';
import { attribute, positionLocal, positionPrevious, positionWorld, normalWorld, texture, uv, vec3, vec4, Fn, sin, time, mix, smoothstep, mx_noise_float, transformNormalToView, normalize, luminance, uniform, float } from 'three/tsl';
import { loadGLB } from '../core/assets.js';
import { loadAlphaTexture } from '../core/mipmaps.js';
import { rng, noise2 } from '../core/random.js';
import { seat, underside } from './seat.js';
import { LAYER } from './forest.js';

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

export async function createShore(hf, env, view, forest) {
  const group = new THREE.Group(), wind = uniform(1);
  const [b4, b5, set, log, shrub, fern, twigs, stump, root, grass] = await Promise.all([
    ...['namaqualand_boulder_04', 'namaqualand_boulder_05', 'rock_moss_set_02', 'dead_tree_trunk_02', 'shrub_04', 'fern_02', 'dry_branches_medium_01', 'tree_stump_01', 'single_root'].map((n) => loadGLB(`models/${n}.glb`)),
    loadAlphaTexture('foliage/grass.webp', 0.4),
  ]);
  const add = (part, material, list, shadow = true, kind = null, name = kind) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(part.g, material, list.length);
    list.forEach((o, i) => im.setMatrixAt(i, M.compose(V.set(o.x, o.y, o.z), o.q ?? Q.setFromEuler(E.set(0, o.ry, 0)), S.set(o.s * (o.sx ?? 1), o.s * (o.sy ?? 1), o.s))));
    im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.seat = kind; im.name = name; group.add(im);
  };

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
    return m;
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
  const put = (kind, k, x, z, s, sink) => { const o = { x, z, s, ry: r() * 6.28 }; lists[kind][k].push(Object.assign(o, seat(H, unders[kind][k], o, { sink, tilt: 0.8 }))); if (s > 0.9) colliders.push({ x, z, r: s * 0.4 }); };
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
    if (y < -1.1 || y > 0.7 || noise2(x / 9, z / 9) < 0.02 - (y > -0.2 && y < 0.3 ? 0.22 : 0)) continue;
    const q = r(), s = q > 0.975 ? 1.2 + r() * 1.6 : 0.16 + q * q * 0.75;
    if (s > 1) put('big', (r() * big.length) | 0, x, z, s, 0.2);
    else { const k = (r() * small.length) | 0; put('small', k, x, z, s, 0.18); }
  }
  // Batu besar di lantai hutan.
  for (let i = 0; i < 170; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 90, x = view.x + Math.cos(a) * d, z = view.z + Math.sin(a) * d; if (hf.height(x, z) > 0.8 && Math.hypot(x - view.x, z - view.z) > 5) put('big', (r() * 2) | 0, x, z, 0.7 + r() * 2.1, 0.25); }
  // Dataran di atas tebing: batu lepas dan semak, supaya tidak polos. Dicari di tempat landai yang bersebelahan dengan lereng curam.
  const shelf = [];
  for (let i = 0; i < 40000 && shelf.length < 1500; i++) {
    const a = r() * 6.283, d = 60 + Math.sqrt(r()) * 290, x = -21 + Math.cos(a) * d, z = -19 + Math.sin(a) * d;
    if (H(x, z) < 2.5 || Math.hypot(x - view.x, z - view.z) < 60 || hf.slope(x, z) > 0.6 || Math.max(hf.slope(x + 9, z), hf.slope(x - 9, z), hf.slope(x, z + 9), hf.slope(x, z - 9)) < 0.75) continue;
    shelf.push([x, z]);
  }
  for (const [x, z] of shelf.slice(0, 420)) { const big1 = r() > 0.75; put(big1 ? 'big' : 'small', (r() * (big1 ? big : small).length) | 0, x, z, big1 ? 1 + r() * 2 : 0.5 + r() * 0.9, 0.25); }
  const close = (o) => Math.hypot(o.x - view.x, o.z - view.z) < 48;
  const both = (hi, lo, mats, ls, kind) => hi.forEach((p, i) => { add(p, mats[i], ls[i].filter(close), true, kind); add(lo[i], mats[i], ls[i].filter((o) => !close(o)), false, kind); });
  both(big, bigLo, bm, lists.big, 'batu besar'); both(small, smallLo, sm, lists.small, 'batu kecil');

  // ---- Kayu mati: tenggelam di air dangkal dan tergeletak di tepi.
  const lp = parts(log)[0], lm = new THREE.MeshPhysicalNodeMaterial({ map: lp.m.map, normalMap: lp.m.normalMap, roughness: 0.9 });
  lm.colorNode = mix(vec3(luminance(texture(lp.m.map, uv()).rgb)), texture(lp.m.map, uv()).rgb, 0.35).mul(mix(vec3(0.62, 0.57, 0.5), vec3(1.2, 0.93, 0.6), smoothstep(0.05, -0.1, positionWorld.y)));
  lm.specularIntensityNode = smoothstep(-0.03, 0.01, positionWorld.y).mul(0.6);
  const logs = [], lu = underside(lp.g), lb = lp.g.boundingBox, alongX = lb.max.x - lb.min.x >= lb.max.z - lb.min.z;
  // Kayu mengikuti lereng dan sebagian badannya terbenam. Kayu yang menembus batang pohon hidup atau batu dibuang.
  const lay = (x, z, s, ry, keep = false) => {
    const o = { x, z, s, ry }; Object.assign(o, seat(H, lu, o, { long: true, sink: 0.12 }));
    const ax = new THREE.Vector3(alongX ? 1 : 0, 0, alongX ? 0 : 1).applyQuaternion(o.q);
    const hit = (px, pz, rad) => { const dx = px - x, dz = pz - z, t = Math.max(-s / 2, Math.min(s / 2, dx * ax.x + dz * ax.z)); return Math.hypot(dx - ax.x * t, dz - ax.z * t) < rad; };
    if (!keep && (Math.abs(ax.y) > 0.45 || forest.near.some((t) => hit(t.x, t.z, 0.35 + t.B[0] * 0.014)) || colliders.some((c) => hit(c.x, c.z, c.r)))) return;
    logs.push(o);
  };
  for (const [right, fwd, s, ry] of [[-3.4, 6.2, 3.4, 0.5], [2.2, 9.5, 3, 2.7], [6.5, 9, 3.4, 0.1], [-7.5, -1.5, 4.2, 2.0]]) { const [x, z] = at(right, fwd); lay(x, z, s, ry, true); }
  for (let i = 0; i < 60; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 80, x = view.x + Math.cos(a) * d, z = view.z + Math.sin(a) * d, y = hf.height(x, z); if (y > -1.6) lay(x, z, 2 + r() * 3.5, r() * 6.28); }
  add(lp, lm, logs, true, 'kayu');

  // ---- Lantai hutan: akar di pangkal pohon, ranting patah, tunggul, dan kerikil lepas.
  // Semuanya pendek dan jauh dari air: hanya tunggul yang berbayang, dan tidak satu pun ikut digambar di pantulan.
  const wood = (p, tint) => { const m = new THREE.MeshPhysicalNodeMaterial({ normalMap: p.m.normalMap, roughness: 0.95 }), t = texture(p.m.map, uv()).rgb; m.colorNode = mix(vec3(luminance(t)), t, 0.3).mul(tint).mul(smoothstep(0.1, -0.02, positionWorld.y).mul(-0.45).add(1)); m.specularIntensityNode = smoothstep(-0.03, 0.01, positionWorld.y).mul(0.25); return m; };
  const litter = (gltf, tint, kind, opt, make, shadow = false) => { const ps = parts(gltf), us = ps.map((p) => underside(p.g)), ls = ps.map(() => []); make((o, k = (r() * ps.length) | 0) => { ls[k].push(Object.assign(o, seat(H, us[k], o, opt))); }); ps.forEach((p, i) => { add(p, wood(p, tint), ls[i], shadow, kind); group.children.at(-1).layers.set(LAYER.main); }); };
  const nearTrees = forest.near.filter((t) => t.B[0] > 8 && Math.hypot(t.x - view.x, t.z - view.z) < 62);
  const spot = (R, test) => { for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R, x = view.x + Math.cos(a) * d, z = view.z + Math.sin(a) * d; if (test(H(x, z), x, z)) return [x, z]; } return null; };
  const aroundTrees = (n, share) => (put) => { for (const t of nearTrees) for (let i = 0; i < n; i++) if (r() < share) { const a = r() * 6.283, s = (0.75 + r() * 0.5) * Math.min(1.7, 0.7 + t.B[0] * 0.05), d = t.B[0] * t.B[1] * 0.014 + s * 0.3; put({ x: t.x + Math.cos(a) * d, z: t.z + Math.sin(a) * d, s, ry: -a }); } };
  litter(root, vec3(2.1, 1.85, 1.55), 'akar', { sink: 0.35, long: true }, aroundTrees(1, 0.45));
  litter(twigs, vec3(1.3, 1.16, 1.0), 'ranting', { sink: 0.06, long: true }, (put) => { for (let i = 0; i < 520; i++) { const p = spot(48, (y, x, z) => y > 0.05 && noise2(x / 7 + 3, z / 7) > -0.15); if (p) put({ x: p[0], z: p[1], s: 0.35 + r() * 0.95, ry: r() * 6.28 }); } });
  litter(stump, vec3(0.7, 0.64, 0.56), 'tunggul', { sink: 0.18, tilt: 0.7 }, (put) => { for (let i = 0; i < 13; i++) { const p = spot(55, (y, x, z) => y > 0.9 && Math.hypot(x - view.x, z - view.z) > 7 && !nearTrees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.6)); if (p) { const s = 0.9 + r() * 0.7; put({ x: p[0], z: p[1], s, ry: r() * 6.28 }); colliders.push({ x: p[0], z: p[1], r: s * 0.36 }); } } }, true);
  // Kerikil: padat di garis air, jarang di lantai hutan. Tanpa bayangan dan tanpa pantulan supaya murah.
  { const ls = smallLo.map(() => []), us = smallLo.map((p) => underside(p.g));
    for (let i = 0; i < 9000; i++) { const a = r() * 6.283, d = Math.pow(r(), 0.7) * 34, x = view.x + Math.cos(a) * d, z = view.z + Math.sin(a) * d, y = H(x, z); if (y < -0.35 || r() > (y < 0.3 ? 0.75 : 0.1)) continue; const k = (r() * us.length) | 0, q = r(), o = { x, z, s: 0.035 + q * q * q * 0.17, ry: r() * 6.28 }; ls[k].push(Object.assign(o, seat(H, us[k], o, { sink: 0.25, tilt: 1 }))); }
    smallLo.forEach((p, i) => { add(p, sm[i], ls[i], false, 'kerikil'); group.children.at(-1).layers.set(LAYER.main); }); }

  // ---- Semak dan pakis (model scan).
  const plant = (p, tint, sway) => {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.75, alphaTest: 0.5 });
    const t = texture(p.m.map, uv()); m.colorNode = vec4(t.rgb.mul(tint), p.m.alphaTest > 0 || p.m.transparent ? t.a : 1);
    m.positionNode = Fn(() => { const q = positionLocal.toVar(); const w = sin(time.mul(1.7).add(q.x.mul(0.7)).add(q.z.mul(0.9))).mul(sway); q.x.addAssign(w); positionPrevious.assign(q); return q; })();
    return m;
  };
  const scatter = (n, R, test, make) => { const l = []; for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R, x = view.x + Math.cos(a) * d, z = view.z + Math.sin(a) * d, y = hf.height(x, z); if (test(x, y, z, d)) l.push(make(x, y, z)); } return l; };
  const sp = parts(shrub), fp = parts(fern);
  sp.forEach((p) => add(p, plant(p, vec3(0.72, 0.85, 0.5), 0.006), scatter(1900, 75, (x, y, z, d) => y > 0.12 && y < 2.6 && d > 3.2 && noise2(x / 6, z / 6) > 0.02, (x, y, z) => ({ x, y: y - 0.05, z, s: 0.7 + r() * 0.9, ry: r() * 6.28 })), true, null, 'semak'));
  // Semak di sekeliling danau supaya tepi seberang tidak gundul.
  { const ring = []; for (let i = 0; i < 9000 && ring.length < 620; i++) { const a = r() * 6.283, d = 60 + r() * 110, x = -21 + Math.cos(a) * d, z = -19 + Math.sin(a) * d, y = H(x, z); if (y < 0.1 || y > 2.4 || Math.hypot(x - view.x, z - view.z) < 60 || noise2(x / 9, z / 9) < -0.1 || hf.slope(x, z) > 0.7) continue; ring.push({ x, y: y - 0.08, z, s: 1.1 + r() * 1.5, ry: r() * 6.28 }); } for (const [x, z] of shelf.slice(420)) ring.push({ x, y: H(x, z) - 0.1, z, s: 0.9 + r() * 1.6, ry: r() * 6.28 });
    sp.forEach((p) => add({ g: thin(p.g, 0.14, 2.3) }, plant(p, vec3(0.62, 0.8, 0.42), 0.006), ring, false, null, 'semak seberang')); }
  fp.forEach((p) => add(p, plant(p, vec3(0.7, 0.8, 0.5), 0.004), scatter(420, 60, (x, y, z, d) => y > 1 && d > 3 && noise2(x / 8 + 9, z / 8) > 0.02, (x, y, z) => ({ x, y: y - 0.03, z, s: 0.22 + r() * 0.2, ry: r() * 6.28 })), true, null, 'pakis'));

  // ---- Rumput: rumpun foto pada tiga kartu silang yang dilengkungkan.
  const gp = [], gn = [], gu = [], gi = [];
  for (let c = 0; c < 3; c++) { const a = (c / 3) * Math.PI + 0.2, cx = Math.cos(a), cz = Math.sin(a), b = gp.length / 3; for (let j = 0; j <= 2; j++) for (const e of [-0.5, 0.5]) { const v = j / 2, off = v * v * 0.12 * (c - 1); gp.push(cx * e - cz * off, v * 0.72, cz * e + cx * off); gn.push(-cz * 0.25, 0.95, cx * 0.25); gu.push((e + 0.5) * 0.25, v * 0.98); } for (let j = 0; j < 2; j++) { const q = b + j * 2; gi.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  const gg = new THREE.InstancedBufferGeometry();
  gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(gn, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2)); gg.setIndex(gi);
  const tufts = scatter(150000, 55, (x, y, z, d) => y > 0.05 && y < 6 && noise2(x / 5, z / 5) + noise2(x / 1.7, z / 1.7) * 0.5 + (y < 0.9 ? 0.16 : -0.05) > 0.02 && r() > d / 70, (x, y, z) => [x, y - 0.03, z, r() * 6.28, 0.32 + r() * 0.5, (r() * 4) | 0, Math.min(1, Math.max(0, 0.45 + noise2(x / 7, z / 7) + (r() - 0.5) * 0.5)), r()]);
  // Rumput pendek jarang di sela rumpun: tanah dekat pemain tidak kosong.
  tufts.push(...scatter(30000, 34, (x, y, z, d) => y > 0.05 && y < 1.4 && r() > d / 36 && noise2(x / 3 + 5, z / 3) > -0.35, (x, y, z) => [x, y - 0.02, z, r() * 6.28, 0.12 + r() * 0.2, (r() * 4) | 0, Math.min(1, Math.max(0, 0.6 + noise2(x / 7, z / 7))), r()]));
  // Semak rendah dan rumput tinggi di seluruh keliling danau, supaya tepi seberang tidak gundul.
  for (let i = 0; i < 160000 && tufts.length < 46000; i++) {
    const a = r() * 6.283, d = 60 + Math.pow(r(), 1.3) * 120, x = -21 + Math.cos(a) * d, z = -19 + Math.sin(a) * d, y = hf.height(x, z);
    if (y < 0.03 || y > 9 || Math.hypot(x - view.x, z - view.z) < 50 || noise2(x / 6, z / 6) + (y < 1.2 ? 0.4 : 0) < 0 || hf.slope(x, z) > 0.75) continue;
    tufts.push([x, y - 0.05, z, r() * 6.28, 0.7 + r() * 1.1, (r() * 4) | 0, Math.max(0, 0.25 + noise2(x / 13, z / 13) * 0.8), r()]);
  }
  const A = new Float32Array(tufts.length * 4), B = new Float32Array(tufts.length * 4); tufts.forEach((t, i) => { A.set(t.slice(0, 4), i * 4); B.set(t.slice(4), i * 4); });
  gg.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); gg.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); gg.instanceCount = tufts.length;
  const gm = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, roughness: 0.8, alphaTest: 0.4 }), iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4');
  gm.specularIntensityNode = float(0.1);
  gm.positionNode = Fn(() => {
    const p = positionLocal.mul(iB.x), s = sin(iA.w), c = iA.w.cos(), h = positionLocal.y;
    const gust = sin(time.mul(1.5).add(iA.x.mul(0.35)).add(iA.z.mul(0.28))).mul(0.5).add(sin(time.mul(3.7).add(iB.w.mul(6.28))).mul(0.2));
    const o = vec3(p.x.mul(c).add(p.z.mul(s)).add(gust.mul(h).mul(h).mul(0.12).mul(wind)), p.y, p.z.mul(c).sub(p.x.mul(s))).add(iA.xyz).toVar();
    positionPrevious.assign(o); return o;
  })();
  const gt = texture(grass, uv().add(vec3(iB.y.mul(0.25), 0, 0).xy)), hh = uv().y;
  gm.colorNode = vec4(gt.rgb.mul(mix(vec3(0.75, 0.9, 0.55), vec3(1.5, 1.2, 0.62), iB.z)).mul(smoothstep(0, 0.45, hh).mul(0.5).add(0.5)), gt.a);
  gm.normalNode = transformNormalToView(normalize(vec3(0.05, 1, 0.05)));
  gm.aoNode = smoothstep(0, 0.4, hh).mul(0.35).add(0.65);
  const gmesh = new THREE.Mesh(gg, gm); gmesh.name = 'rumput'; gmesh.frustumCulled = false; gmesh.receiveShadow = true; group.add(gmesh);

  group.userData = { colliders, stats: { tufts: tufts.length, rocks: [...lists.big, ...lists.small].reduce((s, l) => s + l.length, 0) }, reflectionSkip: [gmesh] };
  return group;
}
