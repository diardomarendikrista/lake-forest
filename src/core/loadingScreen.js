const $ = (id) => document.getElementById(id);
const raf = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r); }); });

/** Satu bilah untuk tiga tahap: unduh 0-60%, bangun dunia 60-85%, siapkan GPU 85-100%. */
export const loading = {
  value: 0, failed: false,
  async set(p, text, detail = '') {
    this.value = Math.max(this.value, p); this.draw(text, detail);
    await raf(); // beri kesempatan layar digambar sebelum pekerjaan berat berikutnya
  },
  draw(text, detail = '') {
    if (this.failed) return; // unduhan lain yang masih berjalan tidak boleh menimpa pesan galat
    const n = Math.floor(this.value * 100);
    $('bar').style.transform = `scaleX(${this.value})`; $('progress').setAttribute('aria-valuenow', n);
    $('percent').textContent = n + '%'; $('status').textContent = text; $('detail').textContent = detail;
  },
  download(done, total) { this.value = Math.max(this.value, (done / total) * 0.6); this.draw('Mengunduh alam', `${(done / 1e6).toFixed(0)} / ${(total / 1e6).toFixed(0)} MB`); },
  fail(message) { if (this.failed) return; this.failed = true; $('intro').classList.add('failed'); $('status').textContent = message; $('detail').textContent = 'Muat ulang halaman untuk mencoba lagi.'; },
  ready(text) { this.value = 1; this.draw(text); $('intro').classList.add('ready'); $('enter').hidden = false; $('enter').focus(); },
};
