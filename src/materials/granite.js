import { texture, vec2, vec3, vec4, mix, smoothstep, normalize, dFdx, dFdy, Fn, If } from 'three/tsl';
import { luma } from './environment.js';

/**
 * Permukaan granit untuk tebing dekat dan jauh, dari satu scan tebing selebar 20 m.
 * Diproyeksikan dari samping (triplanar): foto udara hanya melihat tebing dari atas sehingga warnanya melar.
 * Tekstur hanya dibaca bila `mask` > 0, jadi tanah datar tidak ikut membayar. Di dalam cabang, GPU tidak boleh
 * menghitung turunan sendiri, maka turunan posisi dihitung di luar dan diberikan lewat `.grad`.
 * `far` memakai ubin lebih besar untuk gunung berjarak kilometer.
 */
export function granite(diff, nor, P, N, mask, far = false) {
  const a = far ? 74 : 20, b = far ? 23 : 6.7;
  const px = dFdx(P).toVar(), py = dFdy(P).toVar();
  const weight = () => { const w = N.abs().pow(4); return w.div(w.x.add(w.y).add(w.z)); };
  const read = (map, sw, s, o) => texture(map, sw(P).div(s).add(o)).grad(sw(px).div(s), sw(py).div(s));
  const zy = (v) => v.zy, xz = (v) => v.xz, xy = (v) => v.xy;

  /** rgb = warna, a = bobot rumput di birai. */
  const color = Fn(() => {
    const out = vec4(0).toVar();
    If(mask.greaterThan(0.01), () => {
      const w = weight().toVar(), tri = (s, o) => read(diff, zy, s, o).rgb.mul(w.x).add(read(diff, xz, s, o).rgb.mul(w.y)).add(read(diff, xy, s, o).rgb.mul(w.z));
      const big = tri(a, 0).toVar(), l = luma(big).div(0.28).mul(luma(tri(b, 0.37)).div(0.28).mul(0.6).add(0.4)).toVar();
      // Warna scan (krem marmer) ditarik ke granit abu kemerahan khas Rocky Mountain.
      const hue = mix(vec3(0.165, 0.155, 0.148), big.mul(vec3(0.66, 0.6, 0.6)), 0.4);
      // Bidang warna selebar puluhan meter, supaya ubin tidak terbaca dari seberang danau.
      const flat = (v) => v.xz.add(v.y.mul(0.6)), fs = far ? 610 : 131, wide = texture(diff, flat(P).div(fs)).grad(flat(px).div(fs), flat(py).div(fs)).g.sub(0.27).mul(5).clamp(-1, 1).toVar();
      // Noda air gelap: pola yang dipanjangkan ke bawah, hanya di bidang tegak.
      const long = (v) => vec2(v.x.add(v.z).div(far ? 260 : 88), v.y.div(far ? 1300 : 390)), run = texture(diff, long(P)).grad(long(px), long(py)).g;
      const stain = smoothstep(0.27, 0.17, run).mul(smoothstep(0.86, 0.6, N.y));
      // Rumput dan semak kerdil di birai yang cukup landai dan di celah gelap.
      const ledge = smoothstep(0.74, 0.9, N.y.add(wide.mul(0.1)).add(l.oneMinus().mul(0.12)));
      out.assign(vec4(hue.mul(l.pow(1.5)).mul(wide.mul(0.34).add(1)).mul(stain.mul(-0.55).add(1)), ledge));
    });
    return out;
  })().toVar();

  const normal = Fn(() => {
    const out = vec3(N).toVar();
    If(mask.greaterThan(0.01), () => {
      const w = weight().toVar();
      for (const [s, o, k] of [[a, 0, far ? 1.3 : 1.7], [b, 0.37, 0.8]]) {
        const un = (sw) => read(nor, sw, s, o).xy.mul(2).sub(1).mul(k), t = un(zy), u = un(xz), v = un(xy);
        out.assign(normalize(out.add(vec3(0, t.y, t.x).mul(w.x)).add(vec3(u.x, 0, u.y).mul(w.y)).add(vec3(v.x, v.y, 0).mul(w.z))));
      }
    });
    return out;
  })();
  return { color: color.rgb, ledge: color.a, normal };
}
