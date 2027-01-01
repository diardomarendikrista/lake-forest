"""Kartu cabang cemara (disusun dari scan ranting Poly Haven) dan kartu rumput. Alpha dihitung dari latar hitam."""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
import geo
rng = np.random.default_rng(3)
OUT = geo.ROOT / "public/assets/foliage"; SRC = geo.ROOT / "assets-src/models"


def cutouts(path, box, minpx, grow):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float32); x0, y0, x1, y1 = box; a = a[y0:y1, x0:x1]
    al = np.clip((a.max(2) - 22) / 26, 0, 1)
    lab, n = ndi.label(ndi.binary_dilation(al > .3, iterations=grow)); res = []
    for i, s in enumerate(ndi.find_objects(lab), 1):
        m = lab[s] == i
        if (al[s] * m > .3).sum() < minpx: continue
        A = al[s] * m; c = a[s]
        idx = ndi.distance_transform_edt(A < .9, return_indices=True)[1]; c = c[idx[0], idx[1]]  # tepi tanpa pinggiran hitam
        res.append(Image.fromarray(np.dstack([c, A * 255]).astype(np.uint8), "RGBA"))
    return sorted(res, key=lambda i: -i.size[0] * i.size[1])


def over(dst, im, cx, cy, ang, scale, gain):
    """Tempel ranting: pangkal (tengah bawah) di (cx, cy), tumbuh ke arah ang (derajat, 0 = atas)."""
    w, h = [max(2, int(v * scale)) for v in im.size]; im = im.resize((w, h), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32); a[..., :3] = np.clip(a[..., :3] * gain, 0, 255); im = Image.fromarray(a.astype(np.uint8), "RGBA")
    c = Image.new("RGBA", (2 * h + 4, 2 * h + 4)) if 2 * h > w else Image.new("RGBA", (2 * w, 2 * w))
    m = c.size[0] // 2; c.paste(im, (m - w // 2, m - h)); c = c.rotate(-ang, Image.BICUBIC)
    dst.alpha_composite(c, (max(0, int(cx - m)), max(0, int(cy - m))), (max(0, int(m - cx)), max(0, int(m - cy))))


def save(im, name):
    """WebP hampir tanpa rugi: jauh lebih kecil dari PNG. `exact` menjaga warna di piksel transparan."""
    im.save(OUT / f"{name}.webp", quality=90, alpha_quality=100, method=6, exact=True); print(name, (OUT / f"{name}.webp").stat().st_size >> 10, "KB")
    Image.alpha_composite(Image.new("RGBA", im.size, (150, 170, 190, 255)), im).convert("RGB").resize((1024, int(1024 * im.size[1] / im.size[0]))).save(geo.ROOT / f"assets-src/_{name}.jpg")


def bleed(im):
    """Isi warna di luar alpha supaya mipmap tidak menggelap."""
    a = np.asarray(im).copy(); i = ndi.distance_transform_edt(a[..., 3] < 128, return_indices=True)[1]
    a[..., :3] = a[..., :3][i[0], i[1]]; return Image.fromarray(a, "RGBA")


tw = cutouts(SRC / "fir_sapling_medium/textures/fir_sapling_medium_twigs_diff_2k.jpg", (380, 40, 2048, 1720), 9000, 3)
print("ranting", [t.size for t in tw])
T = Image.new("RGBA", (1024, 1024))
for i, t in enumerate(tw[:4]):  # ranting satuan untuk pohon dekat: pangkal di tengah bawah
    a = np.asarray(t).astype(np.float32); base = np.nonzero(a[-14:, :, 3].max(0) > 100)[0].mean(); k = 500 / a.shape[0]; t = t.resize((int(t.size[0] * k), 500), Image.LANCZOS)
    c = Image.new("RGBA", (512, 512)); c.paste(t, (int(256 - base * k), 10)); T.paste(c, (i % 2 * 512, i // 2 * 512))
save(bleed(T), "twig")
S = 1024; atlas = Image.new("RGBA", (S * 2, S * 2))
for k in range(4):
    im = Image.new("RGBA", (S, S)); wid = (.40, .34, .37, .30)[k]
    stem = lambda t: (S * .5 + np.sin(t * 2.2 + k) * S * .018, S * (.985 - .80 * t))
    for layer, gain in ((0, .62), (1, .86), (2, 1.08)):
        N = (10, 9, 7)[layer]
        for i in range(N):
            t = .05 + .93 * (i + rng.uniform(0, .6)) / N
            for side in (-1, 1):
                if layer == 2 and rng.random() < .25: continue
                tt = min(.99, max(.03, t + rng.uniform(-.025, .025))); x, y = stem(tt)
                L = S * wid * (np.sin(np.pi * min(1, (tt * .82 + .22))) ** .8) * rng.uniform(.75, 1.05) + S * .07
                src = tw[rng.integers(0, 4)]; sc = L / src.size[1]
                over(im, src, x, y, side * (58 - 26 * tt + rng.uniform(-9, 9)) * (1 if layer < 2 else .7), sc, gain * rng.uniform(.88, 1.1) * (.72 + .36 * tt))
    for t in (.72, .82): x, y = stem(t); over(im, tw[0], x, y, rng.uniform(-8, 8), S * .2 / tw[0].size[1], 1.1)
    atlas.paste(im, (k % 2 * S, k // 2 * S))
save(bleed(atlas), "bough")

# ---- Pinus: dua ranting scan berjarum panjang. Jarum tumbuh berkelompok di ujung, jadi cabangnya lebih jarang dari cemara.
P = SRC / "pine_tree_01/textures/pine_tree_01_twig_diff_2k.jpg"
pa = cutouts(P, (60, 85, 455, 915), 9000, 4)[0]
pb = cutouts(P, (1325, 690, 1930, 1070), 9000, 4)[0].rotate(62, Image.BICUBIC, expand=True); pb = pb.crop(pb.getbbox())
def greener(im):
    """Jarum tua berwarna oranye ditarik ke hijau zaitun: dari jauh terlalu banyak jarum oranye membuat pohon tampak mati."""
    a = np.asarray(im).astype(np.float32); r, g, b = a[..., 0].copy(), a[..., 1].copy(), a[..., 2]; k = np.clip((r - g - 6) / 30, 0, 1) * np.clip((r - 70) / 40, 0, 1) * .8
    l = (r + g) / 2; a[..., 0] = r * (1 - k) + l * .82 * k; a[..., 1] = g * (1 - k) + l * .98 * k; a[..., 2] = b * (1 - k) + l * .55 * k; return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


pa, pb = greener(pa), greener(pb)
pt = [pa, pb, pa.transpose(Image.FLIP_LEFT_RIGHT), pb.transpose(Image.FLIP_LEFT_RIGHT)]
T = Image.new("RGBA", (1024, 1024))
for i, t in enumerate(pt):
    c = Image.new("RGBA", (512, 512))
    # Satu tangkai pendek dengan tiga berkas jarum, supaya kartu dekat terisi.
    for ang, sc, x, y in ((-34, .66, 250, 380), (36, .62, 262, 350), (0, .92, 256, 505)):
        over(c, t if ang == 0 else pt[(i + 1) % 4], x, y, ang, 480 * sc / t.size[1] if ang == 0 else 480 * sc / pt[(i + 1) % 4].size[1], 1.0 if ang == 0 else .85)
    T.paste(c, (i % 2 * 512, i // 2 * 512))
save(bleed(T), "pine_twig")
atlas = Image.new("RGBA", (S * 2, S * 2))
for k in range(4):
    im = Image.new("RGBA", (S, S)); dr = ImageDraw.Draw(im); wid = (.36, .30, .34, .27)[k]
    stem = lambda t: (S * .5 + np.sin(t * 3.1 + k * 1.7) * S * .03, S * (.985 - .78 * t))
    pts = [stem(t) for t in np.linspace(0, 1, 24)]; dr.line(pts, fill=(62, 50, 40, 255), width=13)
    tufts = []
    for i in range(7):
        t = .16 + .8 * (i + rng.uniform(0, .5)) / 7; side = 1 if i % 2 else -1
        x, y = stem(t); L = S * wid * np.sin(np.pi * min(1, t * .7 + .28)) ** .7; a = np.radians(side * (56 - 22 * t + rng.uniform(-8, 8)))
        ex, ey = x + np.sin(a) * L * .55, y - np.cos(a) * L * .55; dr.line([(x, y), (ex, ey)], fill=(66, 54, 42, 255), width=7); tufts.append((ex, ey, np.degrees(a), L)); tufts.append(((x + ex) / 2, (y + ey) / 2, np.degrees(a) * 1.3, L * .7))
    tufts += [(*stem(t), rng.uniform(-22, 22), S * .24) for t in (.55, .75, .97)]
    for gain, spread in ((.6, 40), (.85, 26), (1.08, 12)):
        for x, y, a, L in tufts:
            src = pt[rng.integers(0, 4)]; over(im, src, x, y, a + rng.uniform(-spread, spread), L * rng.uniform(.62, .85) / src.size[1], gain * rng.uniform(.9, 1.1))
    atlas.paste(im, (k % 2 * S, k // 2 * S))
save(bleed(atlas), "pine_bough")

gr = cutouts(SRC / "grass_medium_01/textures/grass_medium_01_diff_2k.jpg", (0, 1500, 1750, 2048), 9000, 2)[:5]
print("rumput", [g.size for g in gr])
G = Image.new("RGBA", (2048, 512))
for i, g in enumerate(gr[:4]):
    a = np.asarray(g).copy(); a[:, int(a.shape[1] * (.80 if i == 0 else 1)):, 3] = 0; g = Image.fromarray(a, 'RGBA'); g.thumbnail((500, 500)); G.paste(g, (i * 512 + 256 - g.size[0] // 2, 512 - g.size[1]))
save(bleed(G), "grass")
