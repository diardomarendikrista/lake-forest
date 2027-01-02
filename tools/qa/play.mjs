// Uji main sungguhan: klik Masuk, berjalan, menoleh, cek suara dan kestabilan frame.
import { createServer, preview } from 'vite'; import puppeteer from 'puppeteer-core';
// DIST=1 menguji hasil build. FAIL=<potongan nama berkas> memutus unduhan itu untuk menguji pesan galat.
const s = process.env.DIST ? await preview({ logLevel: 'silent', preview: { port: 3002, strictPort: true } }) : await createServer({ logLevel: 'silent', server: { port: 0 } }); await s.listen?.();
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width: 2560, height: 1440 }, args: ['--force_high_performance_gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
let code = 0;
try {
  const p = await b.newPage(); if (process.env.SLOW) { const c = await p.createCDPSession(); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: 12e6, uploadThroughput: 1e6 }); }
  const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errs.push(m.text().slice(0, 300)); });
  if (process.env.FAIL) { await p.setRequestInterception(true); p.on('request', (r) => (r.url().includes(process.env.FAIL) ? r.abort() : r.continue())); await p.goto(s.resolvedUrls.local[0]); await p.waitForSelector('#intro.failed', { timeout: 30000 }); await new Promise((r) => setTimeout(r, 2500)); console.log('layar gagal:', await p.evaluate(() => document.getElementById('intro').innerText)); throw new Error('sengaja digagalkan'); }
  await p.goto(s.resolvedUrls.local[0]); const t0 = Date.now(); let last = '', req = 0; p.on('request', (r) => { if (/\/assets\/|files\.diardo/.test(r.url())) req++; });
  while (!(await p.evaluate(() => !!window.__qa))) { const t = await p.evaluate(() => ['percent', 'status', 'detail'].map((i) => document.getElementById(i)?.textContent).join(' ')); if (t !== last) { console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', last = t); if (/^(3|4)\d%/.test(t)) await p.screenshot({ path: 'docs/reviews/muat.jpg', type: 'jpeg' }); } if (Date.now() - t0 > +(process.env.WAIT ?? 40000)) throw new Error('muat terlalu lama'); await new Promise((r) => setTimeout(r, 150)); }
  req = 0; await p.click('#enter'); await new Promise((r) => setTimeout(r, 2500));
  await p.keyboard.press('Minus'); console.log('volume:', await p.evaluate(() => document.getElementById('toast').textContent));
  await p.keyboard.press('F2'); await new Promise((r) => setTimeout(r, 2500)); console.log(await p.evaluate(() => document.getElementById('stats').textContent)); await p.screenshot({ path: 'docs/reviews/panel.jpg', type: 'jpeg', quality: 85 }); await p.keyboard.press('F2');
  const pos = () => p.evaluate(() => window.__qa.camera.position.toArray().map((v) => +v.toFixed(2)));
  await p.evaluate(() => { window.__f = []; let l = performance.now(); const t = () => { const n = performance.now(); window.__f.push(n - l); l = n; requestAnimationFrame(t); }; requestAnimationFrame(t); });
  const a = await pos();
  for (const [k, ms] of [['KeyS', 3000], ['KeyD', 3000], ['KeyW', 6000]]) { await p.keyboard.down(k); await new Promise((r) => setTimeout(r, ms)); await p.keyboard.up(k); console.log(k, await pos()); }
  const f = (await p.evaluate(() => window.__f)).sort((x, y) => x - y), q = (k) => +f[(f.length * k) | 0].toFixed(1);
  console.log('mulai', a, '| frame ms median', q(0.5), 'p95', q(0.95), 'p99', q(0.99), 'maks', q(0.9999), '| skala', (await p.evaluate(() => window.__qa.scale())).toFixed(2), '| suara', JSON.stringify(await p.evaluate(() => window.__qa.audio())));
  await p.screenshot({ path: `docs/reviews/${process.argv[2] ?? 'main'}-jalan.jpg`, type: 'jpeg', quality: 88 }); console.log('unduhan aset setelah Masuk:', req); console.log('galat', [...new Set(errs)].slice(0, 5)); if (errs.length || req) code = 1;
} catch (e) { console.log('GAGAL', e.message); code = 1; } finally { await b.close(); await s.close(); process.exit(code); }
