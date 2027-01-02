import fs from 'node:fs';
import { defineConfig } from 'vite';
import { CACHE, CDN, DIR, LIST, keyOf, scan } from './tools/asset_list.mjs';

/**
 * Daftar aset [nama, ukuran, alamat] untuk layar muat.
 * Server pengembangan memakai public/assets bila ada. Hasil build, atau clone baru tanpa folder itu, mengambil dari R2.
 * ASSETS=cdn memaksa R2 di server pengembangan.
 */
function assetManifest() {
  const id = 'virtual:asset-manifest'; let local;
  return {
    name: 'asset-manifest',
    configResolved(c) { local = c.command === 'serve' && process.env.ASSETS !== 'cdn' && fs.existsSync(DIR); },
    resolveId: (s) => (s === id ? '\0' + id : null),
    load(s) {
      if (s !== '\0' + id) return null;
      const list = local ? scan() : JSON.parse(fs.readFileSync(LIST, 'utf8'));
      return `export default ${JSON.stringify(Object.entries(list).map(([n, [size, md5]]) => [n, size, local ? '/assets/' + n : `${CDN}/${keyOf(n)}?v=${md5.slice(0, 8)}.${CACHE}`]))}`;
    },
  };
}

/** Proses build membuang komentar lisensi, padahal MIT mewajibkannya ikut di setiap salinan. */
const licenses = () => ({ name: 'licenses', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'third-party-licenses.txt', source: 'three.js\n\n' + fs.readFileSync('node_modules/three/LICENSE', 'utf8') }); } });

// Addon three.js mengimpor 'three'; arahkan ke build WebGPU supaya hanya ada satu salinan three.
export default defineConfig({
  plugins: [assetManifest(), licenses()],
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  build: { target: 'esnext', chunkSizeWarningLimit: 3000, copyPublicDir: false },
  server: { port: 3010, strictPort: true, watch: { ignored: ['**/assets-src/**', '**/.venv/**', '**/docs/**'] } },
});
