"""Pratinjau pandangan dari tepi danau untuk memilih titik kamera. Keluaran: docs/reviews/00-pilih-sudut.jpg"""
import numpy as np
from PIL import Image, ImageDraw
import geo

far, near, img = geo.dem("dem_far", 4), geo.dem("dem_near", 1), geo.image("img_far", 4)
mask, lvl = geo.lake(near)
zz, xx = np.nonzero(mask)
px = 2 * geo.NEAR / near.shape[0]
c = np.array([xx.mean() * px - geo.NEAR, zz.mean() * px - geo.NEAR])
print("muka air", round(lvl, 2), "luas m2", round(mask.sum() * px * px), "pusat", c.round(1), "rentang elevasi", far.min(), far.max())
W, H, F = 900, 420, 62
out = []
for az in (160, 185, 210, 235, 260, 285):
    d = np.array([np.sin(np.radians(az)), -np.cos(np.radians(az))])
    t = 0
    while geo.sample(mask.astype(np.float32), geo.NEAR, *(c - d * t))[0] > .5: t += 1
    p = c - d * (t + 2)
    foc = W / 2 / np.tan(np.radians(F / 2))
    a = np.arctan((np.arange(W) - W / 2) / foc) + np.radians(az)
    im = np.tile(np.linspace([70, 130, 200], [190, 215, 235], H)[:, None], (1, W, 1)).astype(np.uint8)
    top = np.full(W, H)
    r = 20.
    cosf = np.cos(a - np.radians(az))
    while r < 9000:
        x, z = p[0] + np.sin(a) * r / cosf, p[1] - np.cos(a) * r / cosf
        ok = (abs(x) < geo.FAR) & (abs(z) < geo.FAR)
        h = geo.sample(far, geo.FAR, x, z) - lvl - 2
        y = np.clip(H * .62 - h / r * foc, 0, H).astype(int)
        iz, ix = [np.clip(((v + geo.FAR) * 8192 / 15360).astype(int), 0, 8191) for v in (z, x)]
        col = img[iz, ix]
        for i in np.nonzero(ok & (y < top))[0]:
            im[y[i]:top[i], i] = col[i]; top[i] = y[i]
        r *= 1.006
    im = Image.fromarray(im); ImageDraw.Draw(im).text((8, 8), f"azimut {az}  kamera {p.round()}", fill=(255, 255, 0)); out.append(im)
s = Image.new("RGB", (W * 2, H * 3))
for i, m in enumerate(out): s.paste(m, (i % 2 * W, i // 2 * H))
s.save(geo.ROOT / "docs/reviews/00-pilih-sudut.jpg", quality=88)
