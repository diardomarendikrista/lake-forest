// Pindai kayu dan batu yang melayang. Keluar dengan kode 1 bila ada yang lebih dari 8 cm. Pakai: node tools/qa/floating.mjs
import { createServer } from 'vite'; import puppeteer from 'puppeteer-core';
const s = await createServer({ logLevel: 'silent', server: { port: 0, strictPort: false } }); await s.listen();
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width: 640, height: 360 }, protocolTimeout: 90000, args: ['--force_high_performance_gpu', '--mute-audio'] });
let code = 0;
try {
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('galat', String(e).slice(0, 400)));
  await p.goto(s.resolvedUrls.local[0]); await p.waitForFunction('window.__qa', { timeout: 90000 });
  // Periksa di beberapa tempat: benda kecil hanya ada di sekitar pemain.
  for (const deg of [330, 30, 90, 150, 170, 210, 270]) { const r = await p.evaluate((d) => { const a = window.__qa.trail(d, 0); window.__qa.go(a[0], a[1], 0); return window.__qa.floating(); }, deg); console.log('arah', deg); for (const k in r) { console.log(k.padEnd(11), JSON.stringify(r[k])); if (r[k].terburuk > 0.08) code = 1; } }
} catch (e) { console.log('GAGAL', e.message); code = 1; } finally { await b.close(); await s.close(); process.exit(code); }
