// Semua angka yang sering disetel saat review ada di sini.
export const CONFIG = {
  exposure: 1.25,
  sunIntensity: 6.2,
  sunColor: [1.0, 0.9, 0.76],
  envIntensity: 1.45,
  fov: 58,
  eye: 1.7,
  shadow: { size: 4096, half: 62 },
  lod: { full: 21, clear: 55, shadow: 78, mid: 135, moveStep: 4 },
  reflectionScale: 0.5,
};

export const QUALITY = {
  high: {
    label: 'High',
    shadowSize: 4096,
    reflectionScale: 0.5,
    ao: true,
    taa: true,
    bloom: true,
    lodScale: 1,
    maxPixels: 1920 * 1080,
    minScale: 0.62,
  },
  medium: {
    label: 'Medium',
    shadowSize: 2048,
    reflectionScale: 0.35,
    ao: false,
    taa: true,
    bloom: true,
    lodScale: 0.75,
    maxPixels: 1600 * 900,
    minScale: 0.58,
  },
  low: {
    label: 'Low',
    shadowSize: 1024,
    reflectionScale: 0,
    ao: false,
    taa: false,
    bloom: false,
    lodScale: 0.55,
    maxPixels: 1280 * 720,
    minScale: 0.5,
  },
};
