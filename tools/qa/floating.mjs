// Pindai kayu dan batu yang melayang. Keluar dengan kode 1 bila ada. Pakai: node tools/qa/floating.mjs
import { createServer } from 'vite'; import puppeteer from 'puppeteer-core';
const s = await createServer({ logLevel: 'silent', server: { port: 0, strictPort: false } }); await s.listen();
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width: 640, height: 360 }, args: ['--force_high_performance_gpu', '--mute-audio'] });
let code = 0;
try {
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('galat', String(e).slice(0, 400)));
  await p.goto(s.resolvedUrls.local[0]); await p.waitForFunction('window.__qa', { timeout: 90000 });
  const r = await p.evaluate(() => window.__qa.floating()); for (const k in r) { console.log(k.padEnd(11), JSON.stringify(r[k])); if (r[k].melayang) code = 1; }
} catch (e) { console.log('GAGAL', e.message); code = 1; } finally { await b.close(); await s.close(); process.exit(code); }
