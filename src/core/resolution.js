/**
 * Resolusi menyesuaikan GPU: mulai setara 1080p, turun bila frame lambat, naik lagi bila longgar.
 * Memakai median supaya satu frame tersendat tidak mengubah apa pun.
 */
export class AdaptiveResolution {
  constructor(apply) {
    this.apply = apply; this.s = []; this.wait = 3;
    this.maxPixels = 1920 * 1080; this.minScale = 0.62;
    this.reset();
  }

  configure(maxPixels, minScale) { this.maxPixels = maxPixels; this.minScale = minScale; this.reset(); }

  reset() { this.max = Math.min(devicePixelRatio, Math.sqrt(this.maxPixels / (innerWidth * innerHeight))); this.scale = this.max; this.apply(this.scale); this.wait = 2; this.s.length = 0; }

  update(dt) {
    if ((this.wait -= dt) > 0) return;
    this.s.push(dt); if (this.s.length < 75) return;
    const m = this.s.sort((a, b) => a - b)[37] * 1000; this.s.length = 0;
    const next = m > 18.6 ? this.scale * 0.9 : m < 12.5 ? this.scale * 1.06 : this.scale, c = Math.max(this.max * this.minScale, Math.min(this.max, next));
    if (Math.abs(c - this.scale) > 0.01) { this.scale = c; this.apply(c); this.wait = 1.5; }
  }
}
