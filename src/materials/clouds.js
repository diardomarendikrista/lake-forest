import * as THREE from 'three/webgpu';
import { equirectUV, fract, max, mix, positionWorldDirection, smoothstep, texture, time, vec2, vec3, vec4 } from 'three/tsl';
import { noise2 } from '../core/random.js';

const WIND = [0.8, 0.6], PERIOD = 160, DRIFT = 0.16; // arah angin (xz), detik per putaran, sejauh apa awan bergeser dalam satu putaran
const TILE = 2600, SPEED = 7, N = 256;               // bayangan awan: lebar pola (m), kecepatan (m/detik), resolusi

/**
 * Langit dari foto HDR, awannya bergerak pelan. Foto dibaca dua kali pada titik yang digeser angin; saat satu salinan
 * kembali ke awal, salinan lain yang terlihat. Awan jadi tampak berubah bentuk, tanpa sambungan.
 */
export function cloudSky(sky, scale, rotation, sunDir) {
  const d = positionWorldDirection, c = Math.cos(-rotation), s = Math.sin(-rotation);
  const sample = (v) => {
    const r = vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.x.mul(s).add(v.z.mul(c))).normalize();
    return texture(sky, equirectUV(r).sub(vec2(0, 0.5)).mul(vec2(1, 2))).level(0).rgb.pow(2.2).mul(scale);
  };
  const y = max(d.y, 0.004), plane = d.xz.div(y.add(0.12)), t = time.div(PERIOD);
  // Di dekat matahari langit tidak digeser: cahayanya harus tetap di tempat.
  const still = smoothstep(0.97, 0.8, d.dot(vec3(...sunDir))).mul(DRIFT);
  const at = (f) => { const p = plane.add(vec2(...WIND).mul(f.sub(0.5)).mul(still).negate()); return sample(vec3(p.x.mul(y.add(0.12)), y, p.y.mul(y.add(0.12)))); };
  const a = fract(t), b = fract(t.add(0.5));
  return vec4(mix(at(b), at(a), smoothstep(0.1, 0.9, a.mul(2).sub(1).abs().oneMinus())), 1);
}

/** Bayangan awan yang berjalan di atas tanah: 1 = terang, 0 = tertutup awan. Satu pola berulang, dibaca sekali. */
export function cloudShadow() {
  const px = new Uint8Array(N * N), tile = (x, y, k) => { // noise yang menyambung di tepi
    const at = (i, j) => noise2((x - i) * k + 31, (y - j) * k + 17);
    return at(0, 0) * (1 - x) * (1 - y) + at(1, 0) * x * (1 - y) + at(0, 1) * (1 - x) * y + at(1, 1) * x * y;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / N, y = j / N, v = tile(x, y, 4) + tile(x, y, 9) * 0.45 + tile(x, y, 21) * 0.2; px[j * N + i] = Math.min(255, Math.max(0, (0.5 + v * 1.1) * 255)); }
  const t = new THREE.DataTexture(px, N, N, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (xz) => smoothstep(0.68, 0.56, texture(t, xz.sub(vec2(...WIND).mul(time.mul(SPEED))).div(TILE)).r).mul(0.72).add(0.28);
}
