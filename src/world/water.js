import * as THREE from 'three/webgpu';
import { positionWorld, cameraPosition, texture, screenUV, vec2, vec3, vec4, time, normalize, max, dot, smoothstep, mx_noise_float, pow } from 'three/tsl';
import { rng } from '../core/random.js';

/** Normal map riak yang bisa diulang, dari jumlah gelombang acak. */
function rippleTexture() {
  const n = 256, r = rng(9), w = [];
  for (let i = 0; i < 46; i++) { const k = 2 + r() * 22, a = r() * 6.283; w.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.283, 1 / (k * 0.9 + 2)]); }
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let gx = 0, gy = 0;
    for (const [a, b, p, s] of w) { const c = Math.cos(((a * x + b * y) / n) * 6.2832 + p) * s; gx += c * a; gy += c * b; }
    const i = (y * n + x) * 4; d[i] = 128 + gx * 7; d[i + 1] = 128 + gy * 7; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Permukaan: pantulan + Fresnel. Warna air dan dasar danau dihitung di fogNode (environment.js). */
export function createWater(env, reflection) {
  const map = rippleTexture();
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const P = positionWorld.xz, s = (sc, vx, vy) => texture(map, P.div(sc).add(vec2(vx, vy).mul(time))).xy.mul(2).sub(1);
  const gust = smoothstep(-0.25, 0.5, mx_noise_float(vec3(P.mul(0.022), time.mul(0.03))));
  const slope = s(6.3, 0.006, 0.004).mul(0.5).add(s(2.1, -0.011, 0.013).mul(0.35)).add(s(17, 0.002, -0.003).mul(0.6)).mul(gust.mul(0.03).add(0.006));
  const V = cameraPosition.sub(positionWorld), dist = V.length(), vd = V.div(dist);
  const N = normalize(vec3(slope.x, 1, slope.y));
  const facing = max(dot(N, vd), 0);
  const F = pow(facing.oneMinus(), 5).mul(0.98).add(0.02);
  const uvR = vec2(screenUV.x, screenUV.y.oneMinus()).add(vec2(slope.x, slope.y.abs().negate()).mul(vec2(0.55, 1.5)));
  const refl = texture(reflection.target.texture, uvR).level(gust.mul(1.1)).rgb;
  const H = normalize(vd.add(env.sunD));
  const spec = pow(max(dot(N, H), 0), 900).mul(30).mul(env.farLight().r);
  m.colorNode = vec4(refl.add(env.sunCol.mul(spec)), F.add(spec).clamp(0, 1));
  m.fog = false;
  const g = new THREE.CircleGeometry(185, 96); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); mesh.position.set(-21, 0, -19); mesh.renderOrder = 5;
  return mesh;
}
