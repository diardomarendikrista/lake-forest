// Ukur beban GPU tiap bagian dengan mematikannya satu per satu. Pakai: node tools/qa/cost.mjs [posisi]
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
const P = { utama: [0, 0, 0, 0.03], hutan: [-6, -16, 0, 0.02], dekat: [7.5, -3, 60, -0.35], tajuk: [-8, -14, 200, 0.12], naik: [-3, -38, 20, 0.02] }[process.argv[2] ?? 'hutan'];
const s = await createServer({ logLevel: 'silent', server: { port: 0 } }); await s.listen();
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width: 1920, height: 1080 }, args: ['--disable-gpu-vsync', '--disable-frame-rate-limit', '--force_high_performance_gpu', '--enable-dawn-features=allow_unsafe_apis'] });
try {
  const p = await b.newPage(); let base;
  for (const q of (process.argv[3] ?? '|ao=0|taa=0').split('|')) {
    await p.goto(s.resolvedUrls.local[0] + '?' + q); await p.waitForFunction('window.__qa', { timeout: 40000 }); await p.evaluate((a) => window.__qa.pose(...a), P);
    const run = async (off, n) => { await p.evaluate((o) => window.__qa.toggle(o), off); const m = await p.evaluate(() => window.__qa.measure(24, 10)); base ??= m.gpu; console.log(n.padEnd(12), m.gpu.toFixed(1).padStart(6), 'hemat', (base - m.gpu).toFixed(1)); };
    if (q) await run([], q); else for (const o of [[], ['pantulan'], ['bayangan'], ['terrain'], ['tepi'], ['pohon0'], ['pohon1'], ['pohon2'], ['impostor'], ['air'], ['akar'], ['ranting'], ['tunggul'], ['kerikil'], ['semak'], ['semak seberang'], ['pakis'], ['rumput'], ['batu besar'], ['batu kecil'], []]) await run(o, o[0] ?? 'semua');
  }
} catch (e) { console.log('GAGAL', e.message); } finally { await b.close(); await s.close(); process.exit(0); }
