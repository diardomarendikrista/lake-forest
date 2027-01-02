// Bandingkan enam pandangan tetap dengan foto acuan di docs/reference/, dan batasi jumlah segitiga.
//   node tools/qa/look.mjs          periksa; foto sekarang disimpan di docs/reviews/look/
//   node tools/qa/look.mjs --save   jadikan tampilan sekarang sebagai acuan baru (hanya bila pemilik proyek setuju)
import fs from 'node:fs'; import { createServer } from 'vite'; import puppeteer from 'puppeteer-core'; import sharp from 'sharp';
const save = process.argv.includes('--save'), REF = 'docs/reference', NOW = 'docs/reviews/look', BUDGET = `${REF}/budget.json`; fs.mkdirSync(REF, { recursive: true }); fs.mkdirSync(NOW, { recursive: true });
const DIFF = 6, LIGHT = 4, MORE = 1.15; // beda rata-rata piksel dan kecerahan (0-255), kenaikan segitiga
// nama: [arah di danau, geser, tinggi kamera, arah yang dilihat, geser, tinggi]
const VIEWS = { awal: null, hutan: [63.5, 0, 1.6, 70.5, 0, 1.45], padang: [30, 4, 1.7, 38, -20, 2], tebing: [140, -2, 1.7, 150, 10, 12], duduk: [187, 3, 1.5, 190, -60, 2], atas: [36, -30, 17, 205, 0, 22] };
const s = await createServer({ logLevel: 'silent', server: { port: 0 }, cacheDir: 'node_modules/.vite-look' }); await s.listen();
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width: 1280, height: 720 }, args: ['--force_high_performance_gpu', '--mute-audio'] });
let code = 0; const tri = {}, old = fs.existsSync(BUDGET) ? JSON.parse(fs.readFileSync(BUDGET, 'utf8')) : {};
try {
  const p = await b.newPage(); p.on('pageerror', (e) => { console.log('galat', String(e).slice(0, 300)); code = 1; });
  // Jam buatan: angin, riak, dan awan selalu berada di saat yang sama.
  await p.evaluateOnNewDocument(() => { const real = performance.now.bind(performance); window.__clock = null; performance.now = () => window.__clock ?? real(); });
  await p.goto(s.resolvedUrls.local[0]); await p.waitForFunction('window.__qa', { timeout: 90000 });
  for (const [name, v] of Object.entries(VIEWS)) {
    tri[name] = await p.evaluate(async (v) => {
      const q = window.__qa, at = (d, side, up) => { const [x, z] = q.trail(d, side); return [x, Math.max(0, q.height(x, z)) + up, z]; }; let pos, look;
      if (v) { pos = at(v[0], v[1], v[2]); look = at(v[3], v[4], v[5]); } else { const e = q.camera.matrixWorld.elements; pos = q.camera.position.toArray(); look = pos.map((c, i) => c - e[8 + i] * 50); }
      q.fullSize(); q.settle(pos); window.__clock = 1e6; let n = 0;
      for (let i = 0; i < 80; i++) await new Promise((ok) => requestAnimationFrame(() => { window.__clock += 1000 / 60; q.info.reset(); q.film(1 / 60, pos, look, 50); n = q.info.render.triangles; ok(); }));
      return n;
    }, v);
    const png = await p.screenshot({ type: 'png' }), file = `${name}.jpg`; await sharp(png).jpeg({ quality: 84 }).toFile(`${save ? REF : NOW}/${file}`); if (save) continue;
    if (!fs.existsSync(`${REF}/${file}`)) { console.log('GAGAL', name, 'belum punya acuan'); code = 1; continue; }
    const small = (x) => sharp(x).resize(64, 36, { fit: 'fill' }).removeAlpha().raw().toBuffer(), [x, y] = await Promise.all([small(png), small(`${REF}/${file}`)]);
    let d = 0, l = 0; x.forEach((c, i) => { d += Math.abs(c - y[i]); l += c - y[i]; }); d /= x.length; l /= x.length;
    const ok = d < DIFF && Math.abs(l) < LIGHT && tri[name] < old[name] * MORE; if (!ok) code = 1;
    console.log(ok ? 'ok   ' : 'GAGAL', name.padEnd(7), 'beda', d.toFixed(1), '| kecerahan', (l > 0 ? '+' : '') + l.toFixed(1), '| segitiga', (tri[name] / 1e6).toFixed(1), 'juta, acuan', (old[name] / 1e6).toFixed(1));
  }
  if (save) { fs.writeFileSync(BUDGET, JSON.stringify(tri, null, 2)); console.log('acuan disimpan', tri); }
} catch (e) { console.log('GAGAL', e.message); code = 1; } finally { await b.close(); await s.close(); process.exit(code); }
