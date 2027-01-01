import manifest from 'virtual:asset-manifest';

const urls = new Map();

/** Unduh semua aset di awal. `onProgress(byteSelesai, byteTotal)` dipanggil tiap potongan data tiba. */
export async function preloadAll(onProgress) {
  const total = manifest.reduce((s, [, n]) => s + n, 0), queue = [...manifest].sort((a, b) => b[1] - a[1]);
  let done = 0;
  const one = async ([name, size, url]) => {
    for (let attempt = 1; ; attempt++) {
      let got = 0;
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const parts = [], reader = r.body?.getReader();
        for (let c; reader && !(c = await reader.read()).done;) { parts.push(c.value); got += c.value.length; done += c.value.length; onProgress(done, total); }
        if (got !== size) throw new Error(`terima ${got} dari ${size} byte`);
        urls.set(name, URL.createObjectURL(new Blob(parts, { type: r.headers.get('content-type') ?? '' })));
        return;
      } catch (e) {
        done -= got;
        if (attempt === 3) throw new Error(`Gagal mengunduh ${name} (${e.message}).`);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await one(queue.shift()); }));
}

/** Alamat aset yang sudah ada di memori. */
export function assetURL(name) {
  const u = urls.get(name);
  if (!u) throw new Error('Aset belum dimuat: ' + name);
  return u;
}

/** Lepaskan berkas mentah setelah semuanya masuk ke GPU dan audio. */
export function releaseAssets() { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); }
