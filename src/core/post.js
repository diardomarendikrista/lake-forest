import * as THREE from 'three/webgpu';
import { pass, mrt, output, normalView, velocity, vec3, vec4, mix, float, screenUV, smoothstep, luminance, renderOutput, packNormalToRGB, unpackRGBToNormal, sample, uniform, getViewPosition } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

/** Urutan: scene → AO → anti-aliasing temporal → bloom → tone mapping → grading. */
export function createPost(renderer, scene, camera, opt = {}) {
  const pipe = new THREE.RenderPipeline(renderer);
  const owned = [];
  const sp = pass(scene, camera); owned.push(sp);
  sp.setMRT(mrt({ output, normal: packNormalToRGB(normalView), velocity }));
  const col = sp.getTextureNode('output'), dep = sp.getTextureNode('depth'), vel = sp.getTextureNode('velocity'), nt = sp.getTextureNode('normal');
  sp.getTexture('normal').type = THREE.UnsignedByteType;
  let c = col;
  if (opt.ao !== false) {
    const a = ao(dep, sample((u) => unpackRGBToNormal(nt.sample(u))), camera); owned.push(a);
    a.resolutionScale = 0.5; a.radius.value = 0.6; a.thickness.value = 1; a.useTemporalFiltering = true;
    // Di danau, kedalaman yang terekam adalah dasar air. AO-nya tidak boleh ikut menggelapkan pantulan di permukaan.
    const inv = uniform(camera.projectionMatrixInverse), world = uniform(camera.matrixWorld);
    const y = world.mul(vec4(getViewPosition(screenUV, dep.r, inv), 1)).y, dry = smoothstep(-0.06, 0.0, y);
    c = vec4(col.rgb.mul(mix(float(1), a.getTextureNode().r, dry.mul(0.75))), col.a);
  }
  if (opt.taa !== false) { const tr = traa(c, dep, vel, camera); owned.push(tr); c = tr; }
  let b = vec4(0);
  if (opt.bloom !== false) { b = bloom(c, 0.10, 0.6, 1.6); owned.push(b); }
  const lit = renderOutput(vec4(c.rgb.add(b.rgb), 1));
  const l = luminance(lit.rgb);
  const graded = mix(vec3(l), lit.rgb, 1.26);
  // Kurva S: kontras di tengah naik, tetapi bagian gelap tidak terpotong menjadi hitam murni.
  const g = graded.clamp(0, 1), contrast = mix(g, g.mul(g).mul(g.mul(-2).add(3)), 0.42);
  const vig = smoothstep(0.95, 0.35, screenUV.sub(0.5).length()).mul(0.14).add(0.86);
  pipe.outputColorTransform = false;
  pipe.outputNode = vec4(contrast.mul(vig), 1);
  // RenderPipeline.dispose() di three r188 hanya membuang material quad, jadi target MRT/AO/TAA/bloom ikut dibuang di sini.
  const origDispose = pipe.dispose.bind(pipe);
  pipe.dispose = () => { origDispose(); for (const n of owned) n.dispose?.(); };
  return pipe;
}
