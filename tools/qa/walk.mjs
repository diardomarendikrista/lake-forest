// Jalan mengelilingi sebagian danau di jalan setapak; catat frame yang tersendat. Pakai: node tools/qa/walk.mjs [dari] [sampai] [m/detik]
import { createServer } from 'vite'; import puppeteer from 'puppeteer-core';
const [from = 330, to = 360, speed = 3.4] = process.argv.slice(2).map(Number);
const s = await createServer({ logLevel: 'silent', server: { port: 0 } }); await s.listen();
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 120000, defaultViewport: { width: 1920, height: 1080 }, args: ['--force_high_performance_gpu', '--mute-audio'] });
let code = 0;
try {
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('galat', String(e).slice(0, 400))); await p.goto(s.resolvedUrls.local[0]); await p.waitForFunction('window.__qa', { timeout: 60000 });
  const r = await p.evaluate(async (from, to, speed) => {
    const q = window.__qa, at = (d) => { const a = q.trail(d, 0); return [a[0], q.height(...a) + 1.7, a[1]]; }; q.settle(at(from));
    const ms = [], cpu = []; let d = from, last = performance.now(), n = 0;
    await new Promise((done) => { const tick = () => { const t = performance.now(), dt = (t - last) / 1000; last = t; if (n++ > 20) ms.push(dt * 1000); const r = Math.hypot(at(d)[0] + 21, at(d)[2] + 19); d += (speed * Math.min(dt, 0.05)) / r * 57.3; const c = performance.now(); q.film(dt, at(d), at(d + 4), 58); cpu.push(performance.now() - c); if (d < to) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); });
    const pc = (a, k) => +a.sort((x, y) => x - y)[Math.floor(a.length * k)].toFixed(1);
    return { frame: ms.length, median: pc(ms, 0.5), p95: pc(ms, 0.95), p99: pc(ms, 0.99), terburuk: pc(ms, 0.9999), di_atas_40ms: ms.filter((v) => v > 40).length, cpu_p99: pc(cpu, 0.99), cpu_terburuk: pc(cpu, 0.9999) };
  }, from, to, speed); console.log(r); if (r.di_atas_40ms > r.frame * 0.02) code = 1;
} catch (e) { console.log('GAGAL', e.message); code = 1; } finally { await b.close(); await s.close(); process.exit(code); }
