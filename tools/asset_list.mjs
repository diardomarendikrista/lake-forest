// Daftar aset dan alamatnya di R2. Dipakai vite.config.js dan tools/publish_assets.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const CDN = 'https://files.diardo.my.id', BUCKET = 'public';
export const DIR = path.resolve(import.meta.dirname, '../public/assets'), LIST = path.resolve(import.meta.dirname, '../assets.json');

// Naikkan setelah mengubah aturan CORS bucket: jawaban lama tanpa izin masih tersimpan di cache Cloudflare dan browser.
export const CACHE = 2;

/** Terrain hanya berlaku untuk danau ini. Model, tekstur, daun, langit, dan suara bisa dipakai proyek lain. */
export const keyOf = (name) => (name.startsWith('terrain/') ? 'lake-and-forest/' : 'aaa/') + name;

/** Berkas lokal: { nama: [ukuran, md5] }. */
export function scan() {
  const out = {};
  for (const f of fs.readdirSync(DIR, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const p = path.join(f.parentPath, f.name), data = fs.readFileSync(p);
    out[path.relative(DIR, p).replaceAll('\\', '/')] = [data.length, createHash('md5').update(data).digest('hex')];
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}
