import * as THREE from 'three/webgpu';
import { CONFIG } from '../config.js';

/** Berjalan santai orang pertama: mengikuti tanah, tidak masuk air dalam, menabrak batu besar dan batang. */
export class Player {
  constructor(camera, dom, hf, colliders, forest) {
    Object.assign(this, { camera, dom, hf, colliders, forest });
    this.keys = new Set(); this.move = { x: 0, y: 0, fast: false }; this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.stride = 0; this.onStep = null;
    addEventListener('keydown', (e) => this.keys.add(e.code));
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.resetInput());
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== dom) return;
      this.lookBy(e.movementX, e.movementY);
    });
  }

  lookBy(dx, dy) {
    this.yaw -= dx * 0.0018;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0018, -1.4, 1.4);
  }

  resetInput() {
    this.keys.clear();
    this.move.x = 0; this.move.y = 0; this.move.fast = false;
  }

  place(x, z, azDeg, pitch = 0) {
    this.camera.position.set(x, Math.max(this.hf.height(x, z), -0.4) + CONFIG.eye, z);
    this.yaw = -THREE.MathUtils.degToRad(azDeg); this.pitch = pitch; this.vel.set(0, 0, 0); this._look();
  }

  _look() { this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ'); }

  update(dt) {
    const k = (c) => (this.keys.has(c) ? 1 : 0);
    const f = k('KeyW') - k('KeyS') + k('ArrowUp') - k('ArrowDown') + this.move.y;
    const s = k('KeyD') - k('KeyA') + k('ArrowRight') - k('ArrowLeft') + this.move.x;
    const mag = Math.hypot(f, s), sp = ((k('ShiftLeft') || this.move.fast) ? 3.4 : 1.5) / Math.max(1, mag), sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    const e = 1 - Math.exp(-dt * 8);
    this.vel.x += ((-sn * f + cs * s) * sp - this.vel.x) * e; this.vel.z += ((-cs * f - sn * s) * sp - this.vel.z) * e;
    const p = this.camera.position; let x = p.x + this.vel.x * dt, z = p.z + this.vel.z * dt;
    const push = (cx, cz, r) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { x = cx + (dx / d) * r; z = cz + (dz / d) * r; } };
    for (const c of this.colliders) push(c.x, c.z, c.r + 0.3);
    // Jarak ke batang mengikuti tebal pohonnya, supaya kamera tidak masuk ke dalam kulit kayu.
    for (const t of this.forest.near) if (Math.abs(t.x - x) < 1.2 && Math.abs(t.z - z) < 1.2) push(t.x, t.z, 0.38 + t.B[0] * t.B[1] * 0.0165);
    if (this.hf.height(x, z) < -0.45 || Math.hypot(x + 21, z + 19) > 260) { x = p.x; z = p.z; this.vel.set(0, 0, 0); }
    p.x = x; p.z = z;
    const v = Math.hypot(this.vel.x, this.vel.z), prev = this.stride; this.stride += (v * dt) / (0.72 + Math.max(0, v - 1.5) * 0.3); // lari = langkah lebih panjang, bukan sekadar lebih cepat
    if (this.onStep && v > 0.3 && Math.floor(prev) !== Math.floor(this.stride)) this.onStep(this.hf.height(x, z));
    const y = Math.max(this.hf.height(x, z), -0.45) + CONFIG.eye + Math.sin(this.stride * Math.PI) * 0.012 * Math.min(1, v);
    p.y += (y - p.y) * (1 - Math.exp(-dt * 12));
    this._look();
  }
}
