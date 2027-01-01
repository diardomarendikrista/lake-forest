import * as THREE from 'three/webgpu';
import { rng } from '../core/random.js';

/**
 * Cemara subalpin: batang + kartu cabang yang melengkung dan berlipat V.
 * Satuan: tinggi pohon = 1. Atribut `shade` = oklusi di dalam tajuk (0 gelap, 1 luar).
 */
export function buildTree({ seed, boughs, segs, width, spread, start, gaps = 0.06, trunkSides = 7, twigs = 0, twigSize = 1, lean: tip = 0.02, round = false, cut = 1, side: lop = 0, bare = false }) {
  const r = rng(seed);
  const pos = [], nor = [], uv = [], shade = [], idx = [];
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), side = new THREE.Vector3(), nrm = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Vector3();
  const la = r() * 6.283, lean = [Math.cos(la) * tip, Math.sin(la) * tip];
  // Siluet tajuk: kerucut (cemara) atau membulat (pinus). k = 1 di dasar tajuk, 0 di pucuk.
  const env = (k) => spread * (round ? Math.sqrt(k) * (1.2 - 0.45 * k) : 0.1 * Math.sqrt(k) + 0.9 * k);
  /** Satu kartu melengkung dengan lipatan V, tumbuh dari `o` ke arah `dir`. */
  const card = (o, dir, len, w, roll, fold, droop, n, k, t) => {
    side.crossVectors(dir, up).normalize(); nrm.crossVectors(side, dir).normalize();
    const s2 = side.clone().multiplyScalar(Math.cos(roll)).addScaledVector(nrm, Math.sin(roll));
    const n2 = nrm.clone().multiplyScalar(Math.cos(roll)).addScaledVector(side, -Math.sin(roll));
    const cell = (r() * 4) | 0, cu = (cell % 2) * 0.5, cv = (cell >> 1) * 0.5, base = pos.length / 3;
    for (let s = 0; s <= n; s++) {
      const f = s / n;
      c.copy(o).addScaledVector(dir, len * f); c.y -= len * droop * f * f * (1.6 - 0.9 * f);
      for (let e = -1; e <= 1; e++) {
        p.copy(c).addScaledVector(s2, e * w * 0.5).addScaledVector(n2, -Math.abs(e) * w * 0.5 * fold);
        pos.push(p.x, p.y, p.z);
        // Normal dibulatkan ke arah luar tajuk supaya cahaya terbaca sebagai volume, bukan lembaran.
        const q = new THREE.Vector3(p.x, 0, p.z).normalize().multiplyScalar(0.8).addScaledVector(n2, 0.55); q.y += 0.3; q.normalize();
        nor.push(q.x, q.y, q.z);
        uv.push(cu + (e * 0.5 + 0.5) * 0.5, cv + 0.008 + f * 0.48);
        shade.push(THREE.MathUtils.clamp(0.16 + 0.95 * (Math.hypot(p.x, p.z) / (env(k) + 0.02)) * (0.75 + 0.25 * t), 0.14, 1));
      }
    }
    for (let s = 0; s < n; s++) for (let e = 0; e < 2; e++) { const a = base + s * 3 + e; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  };
  // Kayu dahan: pita tipis bersilang, memakai bagian batang pada atlas kulit kayu (mesh batang).
  const wp = [], wn = [], wu = [], ws = [], wi = [];
  const stem = (along, len, k) => {
    for (const v of [[0, 1, 0], [1, 0, 0]]) { const b0 = wp.length / 3; for (let s = 0; s <= 2; s++) { const q = along(s / 2 * 0.92), w = (bare ? 0.0034 : 0.0012) * (0.4 + k) * (1 - s * 0.38); for (const e of [-1, 1]) { const g = v[1] ? [0, e * w, 0] : [e * w * 0.7, 0, e * w * 0.7]; wp.push(q.x + g[0], q.y + g[1], q.z + g[2]); wn.push(0, 1, 0); wu.push(e * 0.1, s * len * 8); ws.push(0.5); } } for (let s = 0; s < 2; s++) { const a = b0 + s * 2; wi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  };
  for (let b = 0; b < boughs; b++) {
    const u = (b + r() * 0.9) / boughs, t = start + (1 - start) * (1 - Math.pow(1 - u, 1.25)) * 0.985;
    if (r() < gaps || t > cut) continue;
    const k = (1 - t) / (1 - start), whorl = 0.88 + 0.13 * Math.sin(t * 74 + seed + Math.sin(t * 9) * 2);
    const yaw = b * 2.39996 + (r() - 0.5) * 0.9;
    // `lop` = tajuk lebih tipis di satu sisi, seperti pohon yang kalah berebut cahaya.
    const len = (env(k) * whorl * (0.42 + r() * 0.82) + 0.014 * Math.min(1, k * 7 + 0.25)) * (t < start + 0.05 ? 0.65 : 1) * (1 - lop * (0.5 + 0.5 * Math.cos(yaw - la)));
    const pitch = THREE.MathUtils.lerp(-0.38, 0.95, Math.pow(t, 2.4)) + (r() - 0.5) * 0.3;
    const main = new THREE.Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)), droop = 0.12 + r() * 0.18;
    const o = new THREE.Vector3(lean[0] * t, t, lean[1] * t);
    const along = (f) => { const q = o.clone().addScaledVector(main, len * f); q.y -= len * droop * f * f * (1.6 - 0.9 * f); return q; };
    if (bare) { stem(along, len, k); if (r() < 0.05) card(along(0.5), main, len * 0.5, len * 0.4, 0, 0.3, droop, 1, k, t); continue; }
    if (!twigs) { if (round) stem(along, len, k); card(o, main, len, len * width * (0.85 + r() * 0.3), (r() - 0.5) * 0.9, 0.35 + r() * 0.35, droop, segs, k, t); continue; }
    // Pohon dekat: kayu dahan + ranting scan satuan berselang-seling, makin pendek ke ujung.
    const ang = Math.atan2(main.z, main.x), n = Math.max(4, Math.round(twigs * Math.min(1, 0.3 + len / (spread * 0.8))));
    stem(along, len, k);
    for (let i = 0; i < n; i++) {
      const f = 0.12 + (0.86 * (i + r() * 0.5)) / n, tip = i === n - 1, sgn = i % 2 ? 1 : -1;
      const a2 = ang + (tip ? 0 : sgn * (1.05 - 0.45 * f + (r() - 0.5) * 0.4)), pp = pitch * 0.6 - droop * f + (r() - 0.4) * 0.5;
      const l2 = Math.min(0.06, Math.max(0.018 * Math.min(1, 0.35 + k * 5), len * (tip ? 0.32 : 0.62 * Math.sin(Math.PI * (0.25 + 0.68 * f))))) * (0.85 + r() * 0.4) * twigSize;
      card(along(f), new THREE.Vector3(Math.cos(a2) * Math.cos(pp), Math.sin(pp), Math.sin(a2) * Math.cos(pp)), l2, l2 * 0.98, (r() - 0.5) * 1.3, 0.25 + r() * 0.3, 0.16, 1, k, t);
    }
  }
  const leaves = geo(pos, nor, uv, shade, idx);

  const tp = [], tn = [], tu = [], ts = [], ti = [], R = 0.0135, rows = [0, 0.008, 0.024, 0.07, 0.3, 0.65, 0.99];
  rows.forEach((y) => {
    y *= cut;
    const flare = y === 0 ? 1 : y < 0.01 ? 0.5 : y < 0.03 ? 0.16 : 0;
    for (let i = 0; i <= trunkSides; i++) {
      // Pangkal melebar menjadi beberapa kaki akar yang masuk ke tanah.
      const a = (i / trunkSides) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), toe = Math.max(0, Math.cos(a * 4 + seed + Math.sin(a + seed))) ** 1.5;
      const rad = R * (1 - y) ** 0.85 * (1 + flare * (0.45 + 1.5 * toe)) + 0.0006; tp.push(x * rad + lean[0] * y, y - (y === 0 ? 0.03 : 0), z * rad + lean[1] * y); tn.push(x, 0, z); tu.push((i / trunkSides) * 1, y * 14); ts.push(y < start ? 0.85 : 0.3);
    }
  });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < trunkSides; i++) { const a = j * (trunkSides + 1) + i, b = a + trunkSides + 1; ti.push(a, b, a + 1, a + 1, b, b + 1); }
  const off = tp.length / 3; tp.push(...wp); tn.push(...wn); tu.push(...wu); ts.push(...ws); wi.forEach((i) => ti.push(i + off));
  return { leaves, trunk: geo(tp, tn, tu, ts, ti) };
}

function geo(p, n, u, s, i) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(s, 1));
  g.setIndex(i);
  return g;
}

/**
 * Sembilan perawakan. `share` = porsinya di hutan, `pine` = jenis pinus (jarum panjang, tajuk tinggi membulat),
 * `young` = boleh dipakai untuk pohon muda.
 */
export const VARIANTS = [
  { seed: 11, share: 0.19, young: true, spread: 0.13, width: 0.62, start: 0.13, boughs: 300 },                               // ramping rapat
  { seed: 23, share: 0.13, young: true, spread: 0.19, width: 0.58, start: 0.16, boughs: 320 },                               // lebar
  { seed: 37, share: 0.10, spread: 0.16, width: 0.56, start: 0.3, boughs: 210, gaps: 0.2 },                                  // tua dan jarang
  { seed: 41, share: 0.15, young: true, spread: 0.085, width: 0.7, start: 0.06, boughs: 280 },                               // menara sempit
  { seed: 59, share: 0.10, spread: 0.17, width: 0.56, start: 0.22, boughs: 250, gaps: 0.3, side: 0.55, lean: 0.045 },        // condong, berat sebelah
  { seed: 67, share: 0.04, spread: 0.17, width: 0.58, start: 0.2, boughs: 250, gaps: 0.16, cut: 0.8 },                       // pucuk patah
  { seed: 73, share: 0.15, pine: true, spread: 0.13, width: 0.72, start: 0.44, boughs: 120, gaps: 0.12, round: true, lean: 0.03 }, // pinus tinggi
  { seed: 89, share: 0.11, pine: true, spread: 0.19, width: 0.7, start: 0.26, boughs: 150, gaps: 0.2, round: true, lean: 0.05, side: 0.3 }, // pinus lebar
  { seed: 97, share: 0.03, bare: true, spread: 0.12, width: 0.5, start: 0.2, boughs: 90, gaps: 0.3, lean: 0.03, cut: 0.9 },    // pohon mati berdiri
];
