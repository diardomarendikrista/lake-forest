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
        // Percobaan ulang memakai alamat unik supaya jawaban rusak di cache tidak dipakai lagi.
        const r = await fetch(attempt > 1 ? `${url}${url.includes('?') ? '&' : '?'}retry=${Date.now()}` : url);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const parts = [], reader = r.body?.getReader();
        for (let c; reader && !(c = await reader.read()).done;) { parts.push(c.value); got += c.value.length; done += c.value.length; onProgress(done, total); }
        if (got !== size) throw new Error(`received ${got} of ${size} bytes`);
        urls.set(name, URL.createObjectURL(new Blob(parts, { type: r.headers.get('content-type') ?? '' })));
        return;
      } catch (e) {
        done -= got;
        if (attempt === 3) throw new Error(`Could not download ${name} (${e.message}).`);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await one(queue.shift()); }));
}

/** Alamat aset yang sudah ada di memori. */
export function assetURL(name) {
  const u = urls.get(name);
  if (!u) throw new Error('Asset not loaded: ' + name);
  return u;
}

/** Lepaskan berkas mentah setelah semuanya masuk ke GPU dan audio. */
export function releaseAssets() { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); }
