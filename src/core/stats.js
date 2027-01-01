import * as THREE from 'three/webgpu';

const MB = (b) => (b / 1048576).toFixed(0) + ' MB', num = (n) => Math.round(n).toLocaleString('en-US');

/**
 * Panel statistik, dibuka dengan F2. Saat tertutup tidak ada pengukuran sama sekali.
 * GPU ms adalah waktu seluruh tahap satu frame: bayangan, pantulan, gambar utama, dan efek akhir.
 */
export class StatsPanel {
  constructor(renderer, { resolution, camera, forest, view }) {
    Object.assign(this, { renderer, resolution, camera, forest, view, on: false, frames: [], cpu: 0, gpu: null, busy: false, since: 0 });
    this.timer = new THREE.GPUTimer(renderer);
    this.el = document.createElement('pre'); this.el.id = 'stats'; this.el.hidden = true; document.body.append(this.el);
    addEventListener('keydown', (e) => { if (e.code === 'F2') { e.preventDefault(); this.toggle(); } });
  }

  toggle() {
    this.on = !this.on; this.el.hidden = !this.on; this.frames.length = 0; this.since = 0; this.gpu = null;
    this.renderer.info.autoReset = !this.on; // satu frame terdiri dari beberapa render; jumlahkan semuanya
    if (this.on) this.el.textContent = 'Measuring…';
  }

  /** Bungkus satu frame. `dt` dalam detik, tidak dipotong. */
  run(frame, dt) {
    if (!this.on) return frame();
    const info = this.renderer.info, timed = !this.busy; info.reset();
    if (timed) { this.busy = true; this.timer.begin(); }
    const a = performance.now(); frame(); const c = performance.now() - a; this.cpu += (c - this.cpu) * 0.1;
    if (timed) this.timer.end().then((r) => { if (r) this.gpu = this.gpu === null ? r.delta : this.gpu + (r.delta - this.gpu) * 0.15; }).finally(() => { this.busy = false; });
    this.frames.push(dt * 1000); if (this.frames.length > 240) this.frames.shift();
    if ((this.since += dt) > 0.5) { this.since = 0; this.draw(); }
  }

  draw() {
    const { info, domElement: d } = this.renderer, f = [...this.frames].sort((a, b) => a - b), mean = f.reduce((a, b) => a + b, 0) / f.length, m = info.memory, r = info.render, s = this.forest.stats, p = this.camera.position;
    const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ'), deg = THREE.MathUtils.radToDeg;
    const rows = [
      ['FPS', `${(1000 / mean).toFixed(0)}  (${mean.toFixed(1)} ms, worst ${f.at(-1).toFixed(1)} ms)`],
      ['CPU / GPU', `${this.cpu.toFixed(1)} ms / ${this.gpu === null ? 'not available' : this.gpu.toFixed(1) + ' ms'}`],
      ['Draw calls', `${num(r.drawCalls)}  (${r.frameCalls} render passes)`],
      ['Triangles', num(r.triangles)],
      ['Geometries', num(m.geometries)],
      ['Textures', `${num(m.textures)}  (${MB(m.texturesSize)})`],
      ['Programs', num(m.programs)],
      ['GPU memory', MB(m.total)],
      ['Resolution', `${d.width} x ${d.height}  (scale ${this.resolution.scale.toFixed(2)})`],
      ['Trees', `near ${num(s.full)} + ${num(s.clear)}, mid ${num(s.mid)}, impostor ${num(s.impostorNear)} of ${num(s.total)}`],
      ['Position', `${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}  heading ${((-deg(e.y) % 360 + 360) % 360).toFixed(0)}°, pitch ${deg(e.x).toFixed(0)}°`],
    ];
    this.el.textContent = rows.map(([k, v]) => k.padEnd(12) + v).join('\n');
  }
}
