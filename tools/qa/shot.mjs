// Ambil screenshot + waktu GPU dari beberapa posisi. Pakai: node tools/qa/shot.mjs <nama> [posisi,...] [query]
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createServer, preview } from 'vite';
import puppeteer from 'puppeteer-core';

const POSES = { utama: [0, 0, 0, 0.03], kiri: [0, 0, -48, 0.05], kanan: [0, 0, 50, 0.05], bawah: [0, 0, 0, -0.42], hutan: [-6, -16, 0, 0.02], zoom: [0, 0, 12, 0.07, 0, 14], belakang: [-4, -9, 170, 0.06], kayu: [2, 1, 62, -0.16], kayu2: [-2, 3, 20, -0.3], tebing: [0, 0, 62, 0.13, 0, 15], tebing2: [0, 0, 84, 0.14, 0, 15], dekat: [7.5, -3, 60, -0.35], tanah: [3, -6, 120, -0.55], naik: [-3, -38, 20, 0.02], tajuk: [-8, -14, 200, 0.12], batu: [0, 0, -22, -0.06, 0, 30], seberang: [0, 0, 62, 0.05, 0, 24] };
const [name = 'coba', which = 'utama', query = ''] = process.argv.slice(2);
const busy = +execSync('nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader,nounits').toString(); if (busy > 30) console.log(`PERINGATAN: GPU sudah ${busy}% terpakai program lain, waktu GPU tidak sah`);
// DIST=1 menguji hasil build, bukan server pengembangan.
const server = process.env.DIST ? await preview({ logLevel: 'silent', preview: { port: 3002, strictPort: true } }) : await createServer({ logLevel: 'silent', server: { port: 0 } }); await server.listen?.();
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 90000, defaultViewport: { width: 1920, height: 1080 }, args: ['--disable-gpu-vsync', '--disable-frame-rate-limit', '--force_high_performance_gpu', '--enable-dawn-features=allow_unsafe_apis'] });
let code = 0;
try {
  const page = await browser.newPage(); let fail; const died = new Promise((_, r) => { fail = r; }); died.catch(() => {});
  let errs = 0;
  page.on('console', (m) => { if (['error', 'warn'].includes(m.type()) && errs++ < 8) console.log(m.type(), m.text().slice(0, 700)); });
  page.on('pageerror', (e) => fail(new Error(String(e.stack || e).slice(0, 700))));
  const t = Date.now(); await page.goto(`${server.resolvedUrls.local[0]}?${query}`);
  await Promise.race([page.waitForFunction('window.__qa', { timeout: +(process.env.WAIT ?? 60000) }), died]).catch(async (e) => { throw new Error(e.message + ' | layar: ' + (await page.evaluate(() => document.getElementById('intro').innerText)).replace(/\n+/g, ' ')); }); console.log('muat', ((Date.now() - t) / 1000).toFixed(1) + 's');
  fs.mkdirSync('docs/reviews', { recursive: true });
  for (const k of which.split(',')) {
    await page.evaluate((a) => window.__qa.pose(...a), POSES[k]); await page.evaluate((f) => window.__qa.zoom(f), POSES[k][5] ?? 58);
    const m = await Promise.race([page.evaluate(() => window.__qa.measure()), died]);
    await page.screenshot({ path: `docs/reviews/${name}-${k}.jpg`, type: 'jpeg', quality: 90 }); console.log(k, JSON.stringify(m));
  }
  console.log(JSON.stringify(await page.evaluate(() => window.__qa.stats())));
} catch (e) { console.log('GAGAL', e.message); code = 1; } finally { await browser.close(); await server.close(); process.exit(code); }
