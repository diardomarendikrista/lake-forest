import * as THREE from 'three/webgpu';
import { positionWorld, cameraPosition, texture, screenUV, vec2, vec3, vec4, time, uniform, exp, sin, normalize, max, dot, mix, smoothstep, mx_noise_float, pow } from 'three/tsl';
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

/**
 * Permukaan: pantulan + Fresnel. Warna air dan dasar danau dihitung di fogNode (environment.js).
 * Riak = tiga lapis gelombang kecil yang bergerak, dikuatkan di petak yang tertiup angin,
 * ditambah lingkaran riak (`ring`) dari ikan, serangga, dan kaki pemain.
 */
export function createWater(env, reflection, wind) {
  const map = rippleTexture(), RINGS = 6;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const rings = Array.from({ length: RINGS }, () => uniform(new THREE.Vector4(0, 0, -100, 0))), clock = uniform(0), reflMix = uniform(1);
  const P = positionWorld.xz, s = (sc, vx, vy) => texture(map, P.div(sc).add(vec2(vx, vy).mul(time))).xy.mul(2).sub(1);
  const V = cameraPosition.sub(positionWorld), dist = V.length(), vd = V.div(dist);
  // Petak angin merambat di permukaan; di luarnya air tetap berayun pelan.
  const gust = smoothstep(-0.3, 0.45, mx_noise_float(vec3(P.x.mul(0.02).sub(time.mul(0.022)), P.y.mul(0.034).sub(time.mul(0.012)), time.mul(0.02)))).mul(wind.mul(0.45).add(0.4)).clamp(0, 1);
  const calm = s(17, 0.006, -0.008).mul(0.7).add(s(6.3, 0.016, 0.011).mul(0.5)), chop = s(2.1, -0.045, 0.05).mul(0.55).add(s(0.9, 0.09, 0.07).mul(0.35));
  let slope = calm.mul(gust.mul(0.03).add(0.014)).add(chop.mul(gust.mul(0.05).add(0.006)));
  for (const r of rings) {
    const d = P.sub(r.xy), l = d.length().max(0.001), age = clock.sub(r.z).max(0), front = age.mul(0.55), w = l.sub(front);
    // Gelombang hanya ada di belakang dan di sekitar muka riak, melemah menurut umur dan jarak.
    slope = slope.add(d.div(l).mul(sin(w.mul(21))).mul(exp(w.mul(w).mul(-7))).mul(exp(age.mul(-0.55))).mul(r.w));
  }
  const N = normalize(vec3(slope.x, 1, slope.y));
  const facing = max(dot(N, vd), 0);
  const F = pow(facing.oneMinus(), 5).mul(0.98).add(0.02);
  // Pantulan meregang tegak, seperti air sungguhan dilihat mendatar.
  const uvR = vec2(screenUV.x, screenUV.y.oneMinus()).add(vec2(slope.x.mul(0.5), slope.y.mul(1.1)).mul(smoothstep(0.3, 6, dist).mul(0.75).add(0.25)));
  const planar = texture(reflection.target.texture, uvR.clamp(0.002, 0.998)).level(gust.mul(1.3)).rgb;
  const skyFallback = mix(vec3(0.45, 0.56, 0.72), vec3(0.24, 0.36, 0.52), facing);
  const refl = mix(skyFallback, planar, reflMix);
  const H = normalize(vd.add(env.sunD));
  const spec = pow(max(dot(N, H), 0), 900).mul(30).mul(env.sunlight());
  m.colorNode = vec4(refl.add(env.sunCol.mul(spec)), F.add(spec).clamp(0, 1));
  m.fog = false;
  const g = new THREE.CircleGeometry(185, 96); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); mesh.position.set(-21, 0, -19); mesh.renderOrder = 5;

  let slot = 0, next = 3;
  const ring = (x, z, power) => { rings[slot++ % RINGS].value.set(x, z, clock.value, power); };
  /** Sesekali ikan atau serangga menyentuh permukaan di depan pemain. */
  const update = (dt, camera, height) => {
    clock.value += dt; if ((next -= dt) > 0) return;
    next = 2.5 + Math.random() * 6;
    const f = camera.getWorldDirection(new THREE.Vector3()), a = Math.atan2(f.z, f.x) + (Math.random() - 0.5) * 1.3, d = 5 + Math.random() * 22, x = camera.position.x + Math.cos(a) * d, z = camera.position.z + Math.sin(a) * d;
    if (height(x, z) < -0.25) ring(x, z, 0.1 + Math.random() * 0.14);
  };
  mesh.userData = { ring, update, setReflection: (on) => { reflMix.value = on ? 1 : 0; } };
  return mesh;
}
