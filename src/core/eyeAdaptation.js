/**
 * Adaptasi mata: saat pandangan dipenuhi pohon dekat yang teduh, eksposur naik pelan seperti mata manusia.
 * Dihitung dari jumlah pohon di depan pemain, bukan dari membaca gambar, jadi tidak ada biaya GPU.
 */
export class EyeAdaptation {
  constructor(renderer, base, forest) { Object.assign(this, { renderer, base, forest, wait: 0, goal: 1, value: 1 }); }

  /** 0 = pandangan terbuka, 1 = tertutup hutan. */
  cover(camera) {
    const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / l, fz = -e[10] / l, p = camera.position; let n = 0;
    for (const t of this.forest.near) {
      const dx = t.x - p.x, dz = t.z - p.z; if (Math.abs(dx) > 26 || Math.abs(dz) > 26 || t.B[0] < 5) continue;
      const d = Math.hypot(dx, dz); if (d < 26 && (dx * fx + dz * fz) / (d + 0.01) > 0.7) n += 1 - d / 34;
    }
    return 1 - Math.exp(-n * 0.16);
  }

  update(dt, camera) {
    if ((this.wait -= dt) <= 0) { this.wait = 0.2; this.goal = 1 + 0.75 * this.cover(camera); }
    this.value += (this.goal - this.value) * (1 - Math.exp(-dt * 1.4));
    this.renderer.toneMappingExposure = this.base * this.value;
  }

  snap(camera) { this.wait = 0; this.value = 1 + 0.75 * this.cover(camera); this.update(0, camera); }
}
