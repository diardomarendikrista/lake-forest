/**
 * Pekerjaan GPU di layar muat, dibagi kecil-kecil.
 * Semua tab dan antarmuka Chrome memakai satu proses GPU. Satu panggilan yang lama di sana membekukan seluruh browser, bukan hanya halaman ini.
 */
const waiting = [];

/** Catat tekstur yang gambarnya masih berupa berkas. `url` harus tetap berlaku sampai `uploadTextures` selesai. */
export function queueUpload(texture, url) { waiting.push([texture, url]); }

/** Kirim tekstur ke GPU satu per satu. Gambar diurai di luar thread utama; tanpa ini semuanya diurai sekaligus di frame pertama. */
export async function uploadTextures(renderer, onProgress) {
  const total = waiting.length;
  for (let i = 0; waiting.length; i++) {
    await onProgress(i / total);
    const [t, url] = waiting.shift(), img = t.image;
    const bmp = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    t.image = bmp; renderer.initTexture(t);
    await renderer.backend.device.queue.onSubmittedWorkDone();
    t.image = img; bmp.close(); // gambar asli belum diurai, jadi hanya menyimpan ukuran
  }
}

/**
 * Selama pemanasan, shader untuk `scene` disusun di thread lain. Benda yang belum siap dilewati three, lalu digambar setelah `ready()`.
 * `compileAsync` bawaan tidak mencakup peta bayangan, jadi pembuat pipeline milik renderer (API internal, three r188) yang dibungkus.
 * Gambar sekali jadi seperti peta cahaya langit (PMREM) memakai scene lain dan tetap langsung: kalau dilewati, hasilnya hitam selamanya.
 */
export function compileInBackground(renderer, scene) {
  const p = renderer._pipelines, original = p.getForRender, jobs = [];
  p.getForRender = function (o, promises = null) { return original.call(this, o, promises ?? (o.scene === scene ? jobs : null)); };
  return {
    get pending() { return jobs.length > 0; },
    async ready() { while (jobs.length) await Promise.all(jobs.splice(0)); },
    stop() { delete p.getForRender; },
  };
}
