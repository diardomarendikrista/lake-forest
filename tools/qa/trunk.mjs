// Jalan dan lari lurus ke batang pohon: kamera harus berhenti di luar kulit kayu. Irama langkah ikut dihitung.
import { createServer } from 'vite'; import puppeteer from 'puppeteer-core';
const s = await createServer({ logLevel: 'silent', server: { port: 0, strictPort: false } }); await s.listen();
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width: 1280, height: 720 }, args: ['--force_high_performance_gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
let code = 0; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const p = await b.newPage(); p.on('pageerror', (e) => { console.log('galat', String(e).slice(0, 400)); code = 1; });
  await p.goto(s.resolvedUrls.local[0]); await p.waitForFunction('window.__qa', { timeout: 90000 }); await p.click('#enter'); await wait(1500);
  const trees = await p.evaluate(() => { const c = window.__qa.camera.position; return window.__qa.trees().map((t) => [...t, Math.hypot(t[0] - c.x, t[1] - c.z)]).filter((t) => t[4] > 10 && t[4] < 40).sort((a, b) => a[4] - b[4]).filter((_, i) => i % 9 === 0).slice(0, 4); });
  for (const [i, [x, z, h, w]] of trees.entries()) {
    await p.evaluate((x, z) => window.__qa.go(x, z + 2.2, 0), x, z); await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW'); await wait(700);
    const min = await p.evaluate((x, z) => new Promise((r) => { let m = 9, n = 0; const f = () => { const c = window.__qa.camera.position; m = Math.min(m, Math.hypot(c.x - x, c.z - z)); if (n === 20) r(m); else { n++; requestAnimationFrame(f); } }; f(); }), x, z);
    await p.screenshot({ path: `docs/reviews/batang-${i}.jpg`, type: 'jpeg' }); await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
    const skin = 0.0135 * h * w * 1.05, gap = min - skin; console.log(`pohon ${h.toFixed(1)} m: jarak ke sumbu ${min.toFixed(2)}, ke kulit ${gap.toFixed(2)} m`); if (gap < 0.2) code = 1;
  }
} catch (e) { console.log('GAGAL', e.message); code = 1; } finally { await b.close(); await s.close(); process.exit(code); }
