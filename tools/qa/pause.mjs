// Esc = kursor lepas: dunia, suara, dan gambar harus berhenti, lalu lanjut setelah diklik.
import { createServer } from 'vite'; import puppeteer from 'puppeteer-core';
const s = await createServer({ logLevel: 'silent', server: { port: 0 }, cacheDir: 'node_modules/.vite-qa' }); await s.listen();
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width: 1280, height: 720 }, args: ['--force_high_performance_gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
let code = 0; const wait = (ms) => new Promise((r) => setTimeout(r, ms)), check = (name, ok, v = '') => { console.log(ok ? 'ok   ' : 'GAGAL', name, v); if (!ok) code = 1; };
try {
  const p = await b.newPage(); p.on('pageerror', (e) => check('tanpa galat', false, String(e).slice(0, 200)));
  await p.evaluateOnNewDocument(() => { window.__steps = []; const o = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer.duration < 0.2) window.__steps.push('T'); else if (a[2] === 0.9) window.__steps.push(Math.round(a[1] / 0.9)); return o.apply(this, a); }; });
  await p.goto(s.resolvedUrls.local[0]); await p.waitForFunction('window.__qa', { timeout: 90000 }); await p.click('#enter'); await wait(1500);
  const state = () => p.evaluate(() => { const c = window.__qa.camera.position; return { x: c.x, z: c.z, audio: window.__qa.audio().state, panel: !document.getElementById('pause').hidden, lock: !!document.pointerLockElement }; }), moved = (a, c) => Math.hypot(a.x - c.x, a.z - c.z);
  const a = await state(); check('kursor terkunci', a.lock); await p.keyboard.down('KeyW'); await wait(3000); const c = await state(); check('berjalan', moved(a, c) > 1, moved(a, c).toFixed(2) + ' m');
  await p.evaluate(() => document.exitPointerLock()); await wait(900); const d = await state(); await wait(1200); const e = await state();
  check('panel jeda tampil', e.panel); check('pemain berhenti', moved(d, e) < 0.001); check('suara berhenti', e.audio === 'suspended', e.audio); await p.keyboard.up('KeyW');
  await p.mouse.click(640, 200); await wait(900); const f = await state(); check('lanjut setelah klik', f.lock && !f.panel && f.audio === 'running', JSON.stringify(f));
  await p.keyboard.down('KeyS'); await wait(5000); await p.keyboard.up('KeyS'); check('berjalan lagi', moved(f, await state()) > 1);
  console.log('langkah (0-11 air dangkal, 12-17 dalam, T tanah):', await p.evaluate(() => window.__steps.join(' ')));
  console.log('median frame ms', await p.evaluate(() => new Promise((r) => { const t = []; let l = performance.now(); const g = () => { const n = performance.now(); t.push(n - l); l = n; if (t.length > 90) r(+t.sort((a, b) => a - b)[45].toFixed(1)); else requestAnimationFrame(g); }; requestAnimationFrame(g); })));
} catch (e) { console.log('GAGAL', e.message); code = 1; } finally { await b.close(); await s.close(); process.exit(code); }
