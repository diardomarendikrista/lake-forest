import { loadBuffer, loadJSON } from '../core/assets.js';

/** Elevasi asli: peta jauh (7,5 m) dan peta dekat danau (0,5 m), disambung halus di tepinya. */
export class Heightfield {
  static async load() {
    const [meta, far, near] = await Promise.all([loadJSON('terrain/terrain.json'), loadBuffer('terrain/height_far.terrain'), loadBuffer('terrain/height_near.terrain')]);
    return new Heightfield(meta, far, near);
  }

  constructor(meta, far, near) {
    this.meta = meta;
    const un = (b, m) => { const u = new Uint16Array(b), f = new Float32Array(u.length), k = (m.max - m.min) / 65535; for (let i = 0; i < u.length; i++) f[i] = u[i] * k + m.min; return f; };
    this.far = { data: un(far, meta.far), ...meta.far };
    if (far.byteLength !== 2 * meta.far.size ** 2) throw new Error('Data elevasi kosong: pengelola unduhan mungkin mencegat berkasnya.');
    this.near = { data: un(near, meta.near), ...meta.near };
  }

  _sample(g, x, z) {
    const s = g.size / (2 * g.half), n = g.size;
    const fx = Math.min(n - 1.001, Math.max(0, (x + g.half) * s - 0.5)), fz = Math.min(n - 1.001, Math.max(0, (z + g.half) * s - 0.5));
    const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * n + i, d = g.data;
    return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + n] * (1 - a) + d[k + n + 1] * a) * b;
  }

  height(x, z) {
    const e = this.near.half - Math.max(Math.abs(x), Math.abs(z));
    if (e <= 0) return this._sample(this.far, x, z);
    const n = this._sample(this.near, x, z);
    if (e >= 50) return n;
    const t = e / 50, w = t * t * (3 - 2 * t);
    return n * w + this._sample(this.far, x, z) * (1 - w);
  }

  /** Kemiringan lereng (1 = 45 derajat), dirata-ratakan pada jarak `e` meter. */
  slope(x, z, e = 1.5) { return Math.hypot(this.height(x + e, z) - this.height(x - e, z), this.height(x, z + e) - this.height(x, z - e)) / (2 * e); }

  farHeight(x, z) { return this._sample(this.far, x, z); }
}
