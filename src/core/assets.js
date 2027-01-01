import * as THREE from 'three/webgpu';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetURL } from './preload.js';

const tex = new THREE.TextureLoader();

export async function loadTexture(path, { srgb = true, repeat = true, anisotropy = 8, flipY = true } = {}) {
  const t = await tex.loadAsync(assetURL(path));
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  t.flipY = flipY;
  return t;
}
export const loadJSON = (p) => fetch(assetURL(p)).then((r) => r.json());
export const loadBuffer = (p) => fetch(assetURL(p)).then((r) => r.arrayBuffer());
export const loadGLB = (p) => new GLTFLoader().loadAsync(assetURL(p));
export async function loadHDR(p) {
  const t = await new HDRLoader().loadAsync(assetURL(p));
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}
