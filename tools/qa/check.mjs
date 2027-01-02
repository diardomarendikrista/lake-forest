// Semua uji dalam satu perintah: pnpm check. Keluar dengan kode 1 bila ada yang gagal.
import { spawn } from 'node:child_process';
const run = (name, args, env = {}) => new Promise((ok) => {
  const t = Date.now(), c = spawn(process.execPath, args, { env: { ...process.env, ...env } }); let out = ''; c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d));
  c.on('close', (code) => { console.log(code ? 'GAGAL' : 'ok   ', name, `(${((Date.now() - t) / 1000).toFixed(0)} detik)`); if (code) console.log(out.trim().split('\n').slice(-14).join('\n')); ok(!code); });
});
const qa = (f, ...a) => [`tools/qa/${f}.mjs`, ...a], res = [];
res.push(await run('build', ['node_modules/vite/bin/vite.js', 'build']));
// Dua-dua: lebih banyak dari itu memori kartu grafis 4 GB tidak cukup.
res.push(...(await Promise.all([run('tampilan dan jumlah segitiga', qa('look')), run('benda melayang', qa('floating'))])));
res.push(...(await Promise.all([run('jeda', qa('pause')), run('menabrak batang', qa('trunk'))])));
// Pengukur waktu berjalan sendirian.
res.push(await run('kelancaran jalan', qa('walk', '50', '110', '14')));
res.push(await run('hasil build dengan aset R2', qa('play'), { DIST: '1', WAIT: '70000' }));
const bad = res.filter((r) => !r).length; console.log(bad ? `${bad} uji GAGAL` : 'Semua uji lulus'); process.exit(bad ? 1 : 0);
