import * as THREE from 'three/webgpu';
import { assetURL } from './preload.js';

/** Mipmap yang menjaga cakupan alpha: daun tidak menipis saat jauh. */
export async function loadAlphaTexture(url, cutoff) {
  const bmp = await createImageBitmap(await (await fetch(assetURL(url))).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' });
  let w = bmp.width, h = bmp.height;
  const cv = new OffscreenCanvas(w, h), cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bmp, 0, 0);
  let d = new Uint8Array(cx.getImageData(0, 0, w, h).data.buffer);
  const cover = (a, s) => { let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] * s > cutoff * 255) n++; return n / (a.length / 4); };
  const target = cover(d, 1), mips = [{ data: d, width: w, height: h }];
  while (w > 1 || h > 1) {
    const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const q = (y * W + x) * 4, xs = [Math.min(w - 1, x * 2), Math.min(w - 1, x * 2 + 1)], ys = [Math.min(h - 1, y * 2), Math.min(h - 1, y * 2 + 1)];
      let R = 0, G = 0, B = 0, A = 0;
      for (const b of ys) for (const a of xs) { const i = (b * w + a) * 4, k = d[i + 3]; R += d[i] * k; G += d[i + 1] * k; B += d[i + 2] * k; A += k; }
      if (A) { o[q] = R / A; o[q + 1] = G / A; o[q + 2] = B / A; } o[q + 3] = A >> 2;
    }
    let lo = 0.5, hi = 6;
    for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (cover(o, m) < target) lo = m; else hi = m; }
    const store = o.slice(); for (let i = 3; i < store.length; i += 4) store[i] = Math.min(255, store[i] * hi);
    mips.push({ data: store, width: W, height: H });
    d = o; w = W; h = H;
  }
  // Piksel kosong diberi warna tetangganya (dari mip lebih kasar) supaya tepi daun tidak hitam.
  for (let l = mips.length - 2; l >= 0; l--) {
    const a = mips[l], b = mips[l + 1];
    for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
      const i = (y * a.width + x) * 4; if (a.data[i + 3] > 8) continue;
      const j = (Math.min(b.height - 1, y >> 1) * b.width + Math.min(b.width - 1, x >> 1)) * 4;
      a.data[i] = b.data[j]; a.data[i + 1] = b.data[j + 1]; a.data[i + 2] = b.data[j + 2];
    }
  }
  const t = new THREE.DataTexture(mips[0].data, mips[0].width, mips[0].height);
  t.mipmaps = mips; t.generateMipmaps = false;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
