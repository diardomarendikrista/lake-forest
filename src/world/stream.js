import * as THREE from 'three/webgpu';

const CELL = 16, key = (i, j) => i * 4096 + j, cellOf = (v) => Math.floor(v / CELL);

/** Kumpulan benda yang dikelompokkan per petak 16 m. */
export class Pool {
  constructor() { this.cells = new Map(); this.size = 0; }
  add(o) { const k = key(cellOf(o.x), cellOf(o.z)); (this.cells.get(k) ?? this.cells.set(k, []).get(k)).push(o); this.size++; }
}

/**
 * Menampilkan hanya benda di sekitar pemain. Setiap `view` mengambil benda dari satu Pool pada rentang jarak tertentu,
 * jadi seluruh keliling danau bisa rinci tanpa menambah beban GPU.
 */
export class Stream {
  constructor(radius, generate) { Object.assign(this, { radius, generate, done: new Set(), queue: [], views: [], turn: 0 }); this.at = new THREE.Vector3(1e9, 0, 0); }

  view(pool, from, to, write) { this.views.push({ pool, from, to, write, dirty: true }); }

  _plan(p) {
    const ci = cellOf(p.x), cj = cellOf(p.z), n = Math.ceil(this.radius / CELL); this.queue = [];
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const k = key(ci + i, cj + j), x = (ci + i + 0.5) * CELL, z = (cj + j + 0.5) * CELL, d = Math.hypot(x - p.x, z - p.z);
      if (d < this.radius + CELL * 0.7 && !this.done.has(k)) this.queue.push([d, k, ci + i, cj + j]);
    }
    this.queue.sort((a, b) => b[0] - a[0]);
  }

  _make() { const [, k, i, j] = this.queue.pop(); this.done.add(k); this.generate(i * CELL, j * CELL, CELL, (i * 73856093) ^ (j * 19349663)); }

  _fill(v, p) {
    const list = [], n = Math.ceil(v.to / CELL), ci = cellOf(p.x), cj = cellOf(p.z), a = v.from * v.from, b = v.to * v.to;
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) for (const o of v.pool.cells.get(key(ci + i, cj + j)) ?? []) { const d = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; if (d >= a && d < b) list.push(o); }
    v.write(list, p); v.dirty = false;
  }

  /** Dipanggil tiap frame: paling banyak satu petak dibuat dan satu kelompok ditulis ulang, supaya tidak tersendat. */
  update(p) {
    if (Math.hypot(p.x - this.at.x, p.z - this.at.z) > 3) { this.at.copy(p); this._plan(p); this.views.forEach((v) => { v.dirty = true; }); }
    if (this.queue.length) { this._make(); if (!this.queue.length) this.views.forEach((v) => { v.dirty = true; }); return; }
    for (let i = 0; i < this.views.length; i++) { const v = this.views[(this.turn + i) % this.views.length]; if (v.dirty) { this._fill(v, this.at); this.turn = (this.turn + i + 1) % this.views.length; return; } }
  }

  /** Selesaikan semuanya sekarang juga: dipakai layar muat dan alat uji. */
  settle(p) { this.at.copy(p); this._plan(p); while (this.queue.length) this._make(); this.views.forEach((v) => this._fill(v, p)); }
}

/** Penulis untuk InstancedMesh: satu mesh per bagian model; `o.k` memilih bagian, `o.M` matriksnya. */
export function instances(meshes, reach) {
  return (list, p) => {
    const n = meshes.map(() => 0);
    for (const o of list) { const im = meshes[o.k]; if (n[o.k] < im.instanceMatrix.count) im.instanceMatrix.array.set(o.M, n[o.k]++ * 16); }
    meshes.forEach((im, k) => {
      if (!n[k]) { im.instanceMatrix.array.fill(0, 0, 16); n[k] = 1; } // satu benda berukuran nol supaya shadernya tetap disiapkan di layar muat
      im.count = n[k]; im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n[k] * 16); im.instanceMatrix.needsUpdate = true;
      (im.boundingSphere ??= new THREE.Sphere()).set(p, reach + 4);
    });
  };
}
