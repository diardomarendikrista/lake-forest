import * as THREE from 'three/webgpu';

const UP = new THREE.Vector3(0, 1, 0), Y = new THREE.Quaternion(), T = new THREE.Quaternion(), N = new THREE.Vector3(), V = new THREE.Vector3();

/** Titik terendah alas benda pada petak 8 x 4 di sepanjang sumbu panjangnya. Dihitung sekali per model. */
export function underside(g) {
  const p = g.attributes.position, b = g.boundingBox ?? (g.computeBoundingBox(), g.boundingBox), long = b.max.x - b.min.x >= b.max.z - b.min.z;
  const nx = long ? 8 : 4, nz = long ? 4 : 8, low = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), cx = Math.min(nx - 1, ((x - b.min.x) / (b.max.x - b.min.x)) * nx | 0), cz = Math.min(nz - 1, ((z - b.min.z) / (b.max.z - b.min.z)) * nz | 0), k = cx + cz * nx;
    if (!low.has(k) || low.get(k).y > y) low.set(k, { x, y, z, part: long ? (cx < 3 ? 0 : cx > 4 ? 2 : 1) : (cz < 3 ? 0 : cz > 4 ? 2 : 1), side: (cx < nx / 2 ? 0 : 1) + (cz < nz / 2 ? 0 : 2) });
  }
  return { points: [...low.values()], height: b.max.y - b.min.y };
}

/**
 * Dudukkan benda di tanah: miringkan mengikuti lereng, turunkan sampai kedua ujung dan semua sisinya
 * menyentuh tanah, lalu benamkan sebagian. `sink` adalah bagian tinggi benda yang terbenam.
 */
export function seat(H, under, { x, z, s, ry, sx = 1, sy = 1 }, { tilt = 1, sink = 0.15, long = false } = {}) {
  Y.setFromAxisAngle(UP, ry);
  const at = (q, p) => V.set(p.x * s * sx, p.y * s * sy, p.z * s).applyQuaternion(q);
  // Bidang tanah terbaik di bawah alas (kuadrat terkecil): y = a*dx + b*dz + c.
  let xx = 0, xz = 0, zz = 0, xy = 0, zy = 0, mx = 0, my = 0, mz = 0; const pts = under.points.map((p) => { at(Y, p); const q = { x: V.x, z: V.z, y: H(x + V.x, z + V.z) }; mx += q.x; my += q.y; mz += q.z; return q; }), n = pts.length;
  mx /= n; my /= n; mz /= n;
  for (const q of pts) { const a = q.x - mx, b = q.z - mz, c = q.y - my; xx += a * a; xz += a * b; zz += b * b; xy += a * c; zy += b * c; }
  const det = xx * zz - xz * xz || 1, a = (xy * zz - zy * xz) / det, b = (zy * xx - xy * xz) / det;
  N.set(-a * tilt, 1, -b * tilt).normalize();
  const q = T.setFromUnitVectors(UP, N).multiply(Y).clone();
  // Jarak alas ke tanah bila benda ditaruh di y = 0, per bagian: ujung-ujung kayu atau empat sisi batu.
  const gap = [Infinity, Infinity, Infinity, Infinity];
  for (const p of under.points) { at(q, p); const g = V.y - H(x + V.x, z + V.z), k = long ? p.part : p.side; gap[k] = Math.min(gap[k], g); }
  const worst = Math.max(...gap.filter((g) => g < Infinity));
  return { y: -worst - under.height * s * sy * sink, q };
}

/**
 * Periksa hasil akhir dari matriks dan titik mesh yang benar-benar digambar, bukan dari perhitungan `seat`.
 * Melayang = salah satu ujung (kayu) atau salah satu sisi (batu) lebih dari `tol` meter di atas tanah.
 */
export function scanFloating(group, H, tol = 0.02) {
  const M = new THREE.Matrix4(), out = {};
  group.traverse((im) => {
    const kind = im.userData.seat; if (!kind) return;
    const p = im.geometry.attributes.position, b = im.geometry.boundingBox ?? (im.geometry.computeBoundingBox(), im.geometry.boundingBox), cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, lx = b.max.x - b.min.x, lz = b.max.z - b.min.z;
    const r = (out[kind] ??= { jumlah: 0, melayang: 0, terburuk: 0, contoh: [] });
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, M); const g = new Map();
      for (let v = 0; v < p.count; v++) {
        V.fromBufferAttribute(p, v); const u = lx >= lz ? (V.x - b.min.x) / lx : (V.z - b.min.z) / lz, k = kind === 'kayu' || kind === 'ranting' ? (u < 0.34 ? 0 : u > 0.66 ? 2 : 1) : (V.x < cx ? 0 : 1) + (V.z < cz ? 0 : 2);
        V.applyMatrix4(M); const d = V.y - H(V.x, V.z); if (!(g.get(k) <= d)) g.set(k, d);
      }
      const w = Math.max(...g.values()); r.jumlah++; if (w > tol) { r.melayang++; r.contoh.push([+M.elements[12].toFixed(1), +M.elements[14].toFixed(1), +w.toFixed(2)]); } r.terburuk = Math.max(r.terburuk, w);
    }
  });
  for (const k in out) { out[k].contoh = out[k].contoh.sort((a, b) => b[2] - a[2]).slice(0, 4); out[k].terburuk = +out[k].terburuk.toFixed(2); }
  return out;
}
