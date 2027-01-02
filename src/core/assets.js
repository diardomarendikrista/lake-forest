import * as THREE from 'three/webgpu';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetURL } from './preload.js';
import { queueUpload } from './warmup.js';

const tex = new THREE.TextureLoader();

export async function loadTexture(path, { srgb = true, repeat = true, anisotropy = 8, flipY = true } = {}) {
  const t = await tex.loadAsync(assetURL(path)); queueUpload(t, assetURL(path));
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  t.flipY = flipY;
  return t;
}
export const loadJSON = (p) => fetch(assetURL(p)).then((r) => r.json());
export const loadBuffer = (p) => fetch(assetURL(p)).then((r) => r.arrayBuffer());
/** Baca uint16 yang dipadatkan `pack16` di tools/data/geo.py. */
export async function loadPacked(p, width) {
  const r = await fetch(assetURL(p)), b = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = b.length / 2, a = new Uint16Array(n), w = width ?? Math.sqrt(n);
  for (let i = 0; i < n; i++) { const x = i % w, up = i >= w; a[i] = (b[i] | (b[i + n] << 8)) + (x ? a[i - 1] : 0) + (up ? a[i - w] : 0) - (x && up ? a[i - w - 1] : 0); }
  return a;
}
export const loadGLB = (p) => new GLTFLoader().loadAsync(assetURL(p));
export async function loadHDR(p) {
  const t = await new HDRLoader().loadAsync(assetURL(p));
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}
