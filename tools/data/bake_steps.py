"""Potong rekaman langkah di air menjadi satu berkas berisi slot sama panjang: dangkal dulu, lalu dalam.
Sumber (CC0): freesound.org/s/265582 (aglinder) dan freesound.org/s/861369 (ChristopherJngs)."""
import subprocess, urllib.request
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]; SRC = ROOT / "assets-src/step"; OUT = ROOT / "public/assets/audio/langkah-air.sound"
R, SLOT = 48000, 0.9
# nama berkas, jumlah langkah yang diambil, panjang terpanjang satu langkah
SETS = [("265582_1042839", 12, 0.62), ("861369_8154783", 6, 0.6)]


def load(name):
    f = SRC / f"{name.split('_')[0]}.mp3"
    if not f.exists():
        SRC.mkdir(parents=True, exist_ok=True)
        q = urllib.request.Request(f"https://cdn.freesound.org/previews/{name[:3]}/{name}-hq.mp3", headers={"User-Agent": "Mozilla/5.0"})
        f.write_bytes(urllib.request.urlopen(q).read())
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-af", "highpass=f=170,highpass=f=170,treble=g=-4:f=5000", "-ac", "1", "-ar", str(R), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def steps(x, longest):
    """Awal langkah = lonjakan energi dibanding 60 ms sebelumnya. Berhenti tepat sebelum langkah berikutnya."""
    h = R // 200; e = np.sqrt(np.add.reduceat(x[: len(x) // h * h] ** 2, np.arange(0, len(x) // h * h, h))) + 1e-5
    fast = np.convolve(e, np.ones(4) / 4, "same"); base = np.array([fast[max(0, i - 24): max(1, i - 4)].mean() for i in range(len(fast))])
    score = np.log(fast / base); on = []
    for i in np.argsort(-score):
        if score[i] < 0.9: break
        if all(abs(i - j) > 70 for j in on): on.append(i)
    on = sorted(on); found = []
    for n, i in enumerate(on):
        while i > 0 and e[i - 1] < e[i]: i -= 1
        a = max(0, i * h - R // 125); b = min(a + int(longest * R), len(x), (on[n + 1] * h - R // 50) if n + 1 < len(on) else len(x))
        if b - a > 0.35 * R: found.append((a, x[a:b].copy()))
    return found


out = []
for name, count, longest in SETS:
    s = steps(load(name), longest); rms = np.array([np.sqrt((c ** 2).mean()) for _, c in s])
    # Ambil yang kenyaringannya paling dekat ke nilai tengah: langkah yang tersandung atau terlalu keras dibuang.
    keep = sorted(np.argsort(np.abs(np.log(rms / np.median(rms))))[:count]); print(name, "ditemukan", len(s), "dipakai", len(keep), [round(s[i][0] / R, 2) for i in keep])
    assert len(keep) == count
    for i in keep:
        c = s[i][1] * (0.06 / rms[i]); c *= min(1, 0.8 / np.abs(c).max()); n = len(c); f = int(0.14 * R); c[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2; c[:96] *= np.linspace(0, 1, 96)
        out.append(np.pad(c, (0, int(SLOT * R) - n)))
pcm = np.concatenate(out).astype(np.float32)
tmp = OUT.with_suffix(".ogg"); subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(R), "-ac", "1", "-i", "-", "-c:a", "libopus", "-b:a", "80k", tmp], input=pcm.tobytes(), check=True); tmp.replace(OUT)
print(OUT.name, OUT.stat().st_size >> 10, "KB")
