// Unggah public/assets ke R2, lalu tulis assets.json. Pakai: node tools/publish_assets.mjs [--dry] [--force]
// Folder aaa/ dipakai bersama proyek lain: berkas yang isinya berbeda tidak ditimpa tanpa --force.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { CDN, BUCKET, LIST, keyOf, scan } from './asset_list.mjs';

const dry = process.argv.includes('--dry'), force = process.argv.includes('--force'), files = scan();
const TYPE = { webp: 'image/webp', png: 'image/png', json: 'application/json', glb: 'model/gltf-binary', hdr: 'image/vnd.radiance' };
const pool = async (list, n, fn) => { const q = [...list], out = []; await Promise.all(Array.from({ length: n }, async () => { while (q.length) out.push(await fn(q.shift())); })); return out; };
/** md5 berkas di R2, atau null bila belum ada. Query acak melewati cache. */
const remote = async (key) => {
  const r = await fetch(`${CDN}/${key}?cek=${Date.now()}`, { method: 'HEAD' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${key}: HTTP ${r.status}`);
  return (r.headers.get('etag') ?? '').replace(/^W\/|"/g, '');
};
const put = (name) => new Promise((ok, fail) => {
  const q = (s) => `"${s}"`, type = TYPE[name.split('.').pop()] ?? 'application/octet-stream';
  const p = spawn(['wrangler r2 object put', q(`${BUCKET}/${keyOf(name)}`), '--remote --file', q(`public/assets/${name}`), '--content-type', q(type), '--cache-control', q('public, max-age=31536000, immutable')].join(' '), { shell: true });
  let log = ''; p.stdout.on('data', (d) => { log += d; }); p.stderr.on('data', (d) => { log += d; });
  p.on('close', (c) => (c ? fail(new Error(`${name}: ${log.slice(-400)}`)) : ok()));
});

const found = await pool(Object.keys(files), 8, async (name) => [name, await remote(keyOf(name))]);
const todo = found.filter(([n, md5]) => md5 !== files[n][1]).map(([n]) => n), clash = found.filter(([n, md5]) => md5 && md5 !== files[n][1] && keyOf(n).startsWith('aaa/')).map(([n]) => keyOf(n));
console.log(`${found.length} berkas, ${todo.length} perlu diunggah (${(todo.reduce((s, n) => s + files[n][0], 0) / 1e6).toFixed(1)} MB)`);
if (clash.length && !force) { console.error(`Sudah ada dengan isi berbeda:\n  ${clash.join('\n  ')}\nProyek lain mungkin memakainya. Ganti nama berkas, atau jalankan dengan --force.`); process.exit(1); }
if (dry) process.exit(0);
await pool(todo, 4, async (n) => { await put(n); console.log('unggah', keyOf(n)); });
const bad = (await pool(todo, 8, async (n) => [n, await remote(keyOf(n))])).filter(([n, md5]) => md5 !== files[n][1]);
if (bad.length) { console.error('Isi di R2 tidak sama:', bad); process.exit(1); }
fs.writeFileSync(LIST, '{\n' + Object.entries(files).map(([n, v]) => `  ${JSON.stringify(n)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
console.log('assets.json ditulis');
