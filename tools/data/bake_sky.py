"""Langit berawan: cari posisi matahari, buang piringannya (cahaya matahari datang dari DirectionalLight), lalu
bengkokkan ketinggiannya supaya matahari di foto setinggi matahari scene. Awan dekat cakrawala ikut lebih pipih, seperti awan jauh.
Setengah atas disimpan sebagai WebP (nilai dibagi `cap`), versi 1K utuh sebagai HDR untuk cahaya sekitar."""
import json, os
os.environ["OPENCV_IO_ENABLE_OPENEXR"] = "1"
import cv2, numpy as np
import geo

NAME, W, H = "kloofendal_48d_8k", 6144, 1536
TURN = 33.0                     # lihat `remap`
BRIGHT = 1.75                   # langit yang terlihat dibanding langit untuk cahaya
HAZE = np.array([.95, .66, .47])   # BGR: udara di cakrawala
SUN = 30.0                      # tinggi matahari scene (terrain.json)
LIGHT = np.array([.424, .218, .139])  # BGR: terang langit rata-rata yang dipakai saat menyetel scene; awan baru tidak boleh mengubahnya

h = cv2.imread(str(geo.ROOT / f"assets-src/hdri/{NAME}.hdr"), cv2.IMREAD_UNCHANGED)
n, m = h.shape[:2]; lum = h.mean(2)
v, u = np.unravel_index(np.argmax(cv2.GaussianBlur(lum, (0, 0), 5)), lum.shape); el = 90 - (v + .5) / n * 180
cap = float(np.percentile(lum[: n // 2], 97) * 1.6)
h = h * np.minimum(1, cap / np.maximum(lum, 1e-6))[..., None]


def remap(w, rows):
    """`rows` = tinggi (derajat) tiap baris keluaran. Kurva halus melalui (0,0), (SUN, el), (90,90).
    Mendatar: foto dicerminkan terhadap matahari, lalu sisi seberangnya digeser TURN derajat supaya ada awan di atas puncak dari titik awal."""
    b = (1 - el / SUN) / (90 - SUN); a = 1 - 90 * b; r = np.clip(rows, 0, 90); src = a * r + b * r * r; assert a + 180 * b > 0
    t = ((np.arange(w) + .5) / w - (u + .5) / m) * 360; col = ((-t + TURN * np.sin(np.radians(t / 2)) ** 2) / 360 * m + u) % m
    y = np.repeat(((90 - src) / 180 * n - .5)[:, None], w, 1).astype(np.float32); x = np.repeat(col[None], len(rows), 0).astype(np.float32)
    img = cv2.GaussianBlur(h, (0, 0), m / w / 2.5) if m / w > 1.3 else h
    return np.maximum(cv2.remap(img, x, y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP), 0)


top = remap(W, 90 - (np.arange(H) + .5) / H * 90); env = np.zeros((512, 1024, 3), np.float32); env[:256] = remap(1024, 90 - (np.arange(256) + .5) / 256 * 90)
# Samakan terang dan rona rata-rata yang jatuh ke tanah mendatar dengan langit lama.
e = np.radians(90 - (np.arange(256) + .5) / 256 * 90); w = (np.sin(e) * np.cos(e))[:, None, None]; mean = (env[:256] * w).sum((0, 1)) / (w.sum() * 1024)
gain = LIGHT.mean() / mean.mean(); tint = (LIGHT / LIGHT.mean()) / (mean / mean.mean()); print("rata-rata", mean[::-1], "gain", gain, "rona", tint[::-1])
env[:256] *= gain * tint; top *= gain * BRIGHT
k = .7 * np.exp(-(90 - (np.arange(H) + .5) / H * 90) / 8)[:, None, None]; top = top * (1 - k) + np.maximum(HAZE, top * .8) * k
env[256:] = np.array([.07, .115, .105], np.float32)  # BGR: pantulan tanah hutan, bukan langit terbalik
out = geo.ROOT / "public/assets/sky"; full = float(np.percentile(top, 99.95))
cv2.imwrite(str(out / "cloud_1k.hdr"), env)
cv2.imwrite(str(out / "cloud_top.webp"), (np.clip(top / full, 0, 1) ** (1 / 2.2) * 255 + np.random.default_rng(1).uniform(-.5, .5, top.shape)).clip(0, 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 95])
info = dict(source=NAME, sunU=(u + .5) / m, sunEl=SUN, scale=full); (out / "cloud.json").write_text(json.dumps(info, indent=1)); print(info, "matahari foto", el)
