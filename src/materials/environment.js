import * as THREE from 'three/webgpu';
import { vec2, vec3, vec4, float, texture, positionWorld, cameraPosition, output, uniform, exp, max, mix, Fn, dot, normalize, smoothstep, clamp } from 'three/tsl';
import { CONFIG } from '../config.js';
import { cloudShadow } from './clouds.js';

/** Data cahaya jarak jauh hasil bake: R bayangan matahari, G langit terlihat, B kepadatan hutan. */
export function createEnvironment({ lightFar, farHalf, sunDir }) {
  const sunD = uniform(new THREE.Vector3(...sunDir));
  const sunCol = uniform(new THREE.Vector3(...CONFIG.sunColor).multiplyScalar(CONFIG.sunIntensity));
  const uvAt = (xz) => xz.add(farHalf).div(2 * farHalf);
  const farLight = (xz = positionWorld.xz) => texture(lightFar, uvAt(xz));

  // Matahari yang sampai ke tanah: terhalang gunung (bake) dan awan yang lewat.
  const clouds = cloudShadow(), sunlight = () => farLight().r.mul(clouds(positionWorld.xz));

  // Haze udara jarak kilometer + serapan air untuk apa pun di bawah y = 0. Berlaku ke semua material.
  const atmosphere = Fn(() => {
    const toCam = cameraPosition.sub(positionWorld);
    const dist = toCam.length();
    const view = toCam.div(dist);
    let col = output.rgb;
    const depth = max(positionWorld.y.negate(), 0);
    // Pembiasan: di dalam air sinar pandang jauh lebih curam daripada di udara.
    const cosT = view.y.mul(view.y).oneMinus().div(1.777).oneMinus().sqrt();
    const path = depth.div(cosT).add(depth.mul(1.2));
    const trans = exp(path.mul(vec3(0.42, 0.36, 0.62)).negate());
    const scatter = vec3(0.010, 0.017, 0.012);
    const under = col.mul(trans).add(scatter.mul(trans.oneMinus()));
    col = mix(col, under, smoothstep(0, 0.02, depth));
    const sunward = max(dot(view.negate(), sunD), 0).pow(6);
    const air = mix(vec3(0.34, 0.5, 0.78), vec3(0.95, 0.86, 0.72), sunward.mul(0.6));
    const h = exp(dist.mul(vec3(1 / 95000, 1 / 70000, 1 / 45000)).negate());
    return vec4(col.mul(h).add(air.mul(h.oneMinus())), output.a);
  })();

  return { sunD, sunCol, uvAt, farLight, sunlight, atmosphere, lightFar };
}

/** Normal map triplanar di ruang dunia (campuran "whiteout"). */
export const triplanarNormal = Fn(([map, p, n, strength]) => {
  const w0 = n.abs().pow(4);
  const w = w0.div(w0.x.add(w0.y).add(w0.z));
  const un = (uv) => texture(map, uv).xy.mul(2).sub(1).mul(strength);
  const a = un(p.zy), b = un(p.xz), c = un(p.xy);
  return normalize(n.add(vec3(0, a.y, a.x).mul(w.x)).add(vec3(b.x, 0, b.y).mul(w.y)).add(vec3(c.x, c.y, 0).mul(w.z)));
});
export const triplanar = Fn(([map, p, n]) => {
  const w0 = n.abs().pow(4);
  const w = w0.div(w0.x.add(w0.y).add(w0.z));
  return texture(map, p.zy).rgb.mul(w.x).add(texture(map, p.xz).rgb.mul(w.y)).add(texture(map, p.xy).rgb.mul(w.z));
});
export const luma = (c) => dot(c, vec3(0.2126, 0.7152, 0.0722));
export { clamp, vec2, float };
