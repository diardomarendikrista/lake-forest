import * as THREE from 'three/webgpu';
import { atan, texture, vec2, PI } from 'three/tsl';
import { noise2 } from '../core/random.js';

export const LAKE = { x: -21, z: -19 };
const N = 360, TAU = Math.PI * 2, MID = 120, SPAN = 64;
const wrap = (i) => ((i % N) + N) % N;
const smooth = (a, s) => { const w = Math.ceil(s * 3), k = Array.from({ length: 2 * w + 1 }, (_, i) => Math.exp(-((i - w) ** 2) / (2 * s * s))), t = k.reduce((x, y) => x + y); return a.map((_, i) => k.reduce((v, g, j) => v + g * a[wrap(i + j - w)], 0) / t); };

/**
 * Jalan setapak mengelilingi danau, disimpan sebagai jarak dari pusat danau untuk tiap arah.
 * Rutenya dipilih supaya landai dan tidak jauh dari air, lalu tanahnya diratakan di sepanjang rute.
 */
export class Trail {
  constructor(hf) {
    const H = (i, r) => { const a = (i / N) * TAU; return hf.height(LAKE.x + Math.cos(a) * r, LAKE.z + Math.sin(a) * r); };
    // Data elevasi punya dataran tepat 0,02 m di luar danau; yang dihitung air hanya yang di bawah nol.
    const shore = Array.from({ length: N }, (_, i) => { let r = 200; while (r > 40 && H(i, r) > -0.03) r -= 0.5; return r; });
    this.shore = shore; this._drain(hf);
    // Pemrograman dinamis: tiap arah memilih satu jarak; lereng, tanah rendah, dan belokan tajam diberi harga.
    const K = 34, off = (k) => 4 + k * 0.7, cost = (i, k) => { const r = shore[i] + off(k), h = H(i, r), s = (H(i, r + 1.5) - H(i, r - 1.5)) / 3; return s * s * 9 + Math.max(0, 0.5 - h) * 14 + Math.max(0, h - 3) * 0.5 + Math.abs(off(k) - 9) * 0.07; };
    let best = Array.from({ length: K }, (_, k) => cost(0, k)); const from = [];
    for (let i = 1; i < N * 2; i++) {
      const j = i % N, next = [], f = [];
      for (let k = 0; k < K; k++) { let m = Infinity, b = 0; for (let q = 0; q < K; q++) { const d = (shore[j] + off(k) - shore[wrap(j - 1)] - off(q)), v = best[q] + d * d * 0.5; if (v < m) { m = v; b = q; } } next[k] = m + cost(j, k); f[k] = b; }
      best = next; from[i] = f;
    }
    let k = best.indexOf(Math.min(...best)); const r = new Array(N);
    for (let i = N * 2 - 1; i >= N; i--) { r[i % N] = shore[i % N] + off(k); k = from[i][k]; }
    this.r = smooth(r, 2.2);
    this.y = smooth(this.r.map((v, i) => Math.max(0.4, H(i, v))), 2.5);
    this._level(hf);
    const d = new Uint16Array(N); this.r.forEach((v, i) => { d[i] = THREE.DataUtils.toHalfFloat((v - MID) / SPAN); });
    const t = this.map = new THREE.DataTexture(d, N, 1, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  }

  _at(list, a) { const f = ((a / TAU + 1) % 1) * N, i = Math.floor(f), t = f - i; return list[wrap(i)] * (1 - t) + list[wrap(i + 1)] * t; }

  /** Jarak bertanda ke tengah jalan dalam meter: negatif = sisi danau. */
  distance(x, z) {
    const dx = x - LAKE.x, dz = z - LAKE.z, a = Math.atan2(dz, dx), r = Math.hypot(dx, dz), p = this._at(this.r, a), s = (this._at(this.r, a + 0.02) - this._at(this.r, a - 0.02)) / 0.04 / p;
    return (r - p) / Math.sqrt(1 + s * s);
  }

  /** Titik di jalan pada arah `deg`, digeser `side` meter menjauhi danau. */
  point(deg, side = 0) { const a = THREE.MathUtils.degToRad(deg), r = this._at(this.r, a) + side; return [LAKE.x + Math.cos(a) * r, LAKE.z + Math.sin(a) * r]; }

  /** Tanah di belakang tepi danau yang datanya setinggi atau lebih rendah dari air dinaikkan, supaya tidak terbaca sebagai tepi berlumpur. */
  _drain(hf) {
    const g = hf.near, s = (2 * g.half) / g.size;
    for (let j = 0; j < g.size; j++) for (let i = 0; i < g.size; i++) {
      const k = j * g.size + i; if (g.data[k] > 1.2) continue;
      const x = (i + 0.5) * s - g.half, z = (j + 0.5) * s - g.half, d = Math.hypot(x - LAKE.x, z - LAKE.z) - this._at(this.shore, Math.atan2(z - LAKE.z, x - LAKE.x)); if (d < 4) continue;
      const t = Math.min(1, (d - 4) / 14), low = t * t * (3 - 2 * t) * (0.8 + noise2(x / 17, z / 17) * 0.5 + noise2(x / 5, z / 5) * 0.12); g.data[k] = Math.max(g.data[k], low + g.data[k] * 0.3);
    }
  }

  _level(hf) {
    const g = hf.near, s = (2 * g.half) / g.size;
    for (let j = 0; j < g.size; j++) for (let i = 0; i < g.size; i++) {
      const x = (i + 0.5) * s - g.half, z = (j + 0.5) * s - g.half, rr = Math.hypot(x - LAKE.x, z - LAKE.z); if (rr < 60 || rr > 200) continue;
      const d = Math.abs(this.distance(x, z)), k = j * g.size + i; if (d > 4.5 || g.data[k] < 0.03) continue;
      const t = Math.min(1, Math.max(0, (d - 0.7) / 3.8)), w = 1 - t * t * (3 - 2 * t);
      g.data[k] += (this._at(this.y, Math.atan2(z - LAKE.z, x - LAKE.x)) - g.data[k]) * w;
    }
  }

  /** Versi shader dari `distance`, tanpa koreksi belokan. */
  node(xz) {
    const p = xz.sub(vec2(LAKE.x, LAKE.z));
    return p.length().sub(texture(this.map, vec2(atan(p.y, p.x).div(PI.mul(2)).add(0.5 / N), 0.5)).level(0).r.mul(SPAN).add(MID));
  }
}
