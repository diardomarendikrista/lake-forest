"""Terrain: tinggi, albedo foto udara, bayangan matahari, sky visibility, dan posisi pohon yang mungkin terlihat."""
import json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
import geo, scene
rng = np.random.default_rng(5)
OUT = geo.ROOT / "public/assets/terrain"
far, near = geo.dem("dem_far", 4), geo.dem("dem_near", 1)
mask, lvl = geo.lake(near)
far -= lvl; near -= lvl
px = 2 * geo.NEAR / near.shape[0]

# Dasar danau: data USGS hanya punya permukaan air, jadi kedalaman dibuat dari jarak ke tepi.
d = ndi.distance_transform_edt(mask) * px
n = sum(ndi.gaussian_filter(rng.standard_normal(near.shape), s) * s * a for s, a in ((3, .10), (9, .28), (30, .7)))
bed = -(3.6 * (1 - np.exp(-d / 26))) - .04 + n * np.clip(d / 6, 0, 1) * .55
near = np.where(mask, np.minimum(bed, -.03), np.maximum(near, .02))
near = np.where(ndi.binary_dilation(mask, iterations=5), ndi.gaussian_filter(near, 1.2), near)



def fracture(h, cell, layers, allow, seed):
    """Pecah lereng curam menjadi bongkah bersendi. Data elevasi dari udara terlalu halus untuk tebing."""
    r = np.random.default_rng(seed); gz, gx = np.gradient(ndi.gaussian_filter(h, 2), cell); s = np.hypot(gx, gz)
    m = ndi.gaussian_filter(np.clip((s - .6) / .45, 0, 1) * allow, 2); k = np.nonzero(m > .01); p = np.column_stack(k).astype(np.float32) * cell
    size = h.shape[0] * cell; out = np.zeros(len(p), np.float32)
    for width, amp in layers:
        # Titik sendi dijitter; tiap bongkah punya tinggi dan kemiringan sendiri.
        c = np.stack(np.meshgrid(np.arange(0, size, width), np.arange(0, size, width), indexing="ij"), -1).reshape(-1, 2) + r.uniform(0, width, (int(np.ceil(size / width)) ** 2, 2))
        _, i = cKDTree(c).query(p + r.normal(0, width * .05, p.shape), workers=-1); off = r.uniform(-1, 1, len(c)); tilt = r.normal(0, .22, (len(c), 2))
        out += amp * (off[i] + ((p - c[i]) / width * tilt[i]).sum(1) * 2)
    d = np.zeros_like(h); d[k] = out * np.minimum(s[k], 1.8) * m[k]
    return h + ndi.gaussian_filter(d, .7)


shore = ndi.gaussian_filter(ndi.binary_dilation(mask, iterations=10).astype(np.float32), 4)
near = fracture(near, px, ((13, 2.3), (5, 1.0), (2.1, .3)), 1 - np.clip(shore * 1.5, 0, 1), 11)
inner = np.zeros_like(far); m0 = int((geo.FAR - geo.NEAR + 40) / 7.5); inner[m0:-m0, m0:-m0] = 1  # bagian ini digambar dari peta dekat
far = fracture(far, 7.5, ((62, 7.0), (27, 3.2)), 1 - ndi.gaussian_filter(inner, 3), 12)


def save_h(a, name, step):
    # `step` = ketelitian dalam meter. Lebih halus dari ini hanya menambah ukuran unduhan.
    lo, hi = float(a.min()), float(a.max())
    geo.pack16(((a - lo) / step).round().astype(np.uint16), OUT / name)
    return dict(min=lo, step=step, size=a.shape[0])


meta = dict(far=dict(half=geo.FAR, **save_h(far, "height_far.terrain", .05)), near=dict(half=geo.NEAR, **save_h(near, "height_near.terrain", .005)))

# Foto udara: hijaukan aspen musim gugur, angkat bayangan yang sudah terekam di foto.
img = np.asarray(Image.fromarray(geo.image("img_far", 4)).resize((4096, 4096), Image.BOX)).astype(np.float32) / 255
lin = img ** 2.2
lum = lin @ np.array([.2126, .7152, .0722], np.float32)
f2 = ndi.zoom(far, 2, order=1)
sat = (lin.max(2) - lin.min(2)) / (lin.max(2) + 1e-4)
green = (lin[..., 1] - lin[..., 0]) / (lum + .01)
blue_shadow = (lum < .022) & (lin[..., 2] > lin[..., 0] * 1.05)
forest = ((lum < .075) & (f2 < 560)).astype(np.float32)
forest = np.maximum(forest, ((sat > .5) & (f2 < 350)).astype(np.float32))
dens = ndi.gaussian_filter(forest, 2.0)
low = ndi.gaussian_filter(lum, 25)
rock = np.clip((f2 - 420) / 200, 0, 1) * (1 - dens)
gain = np.clip((.17 / (low + .012)), .8, 5) ** .75
lin *= (1 + (gain - 1) * rock)[..., None]
aspen = np.clip((sat - .45) * 4, 0, 1) * (f2 < 420) * np.clip((lin[..., 0] - lin[..., 1] * .8) * 30, 0, 1)
lin = lin * (1 - aspen[..., None]) + aspen[..., None] * np.array([.045, .07, .022], np.float32)
Image.fromarray((np.clip(lin, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(OUT / "albedo_far.webp", quality=78, method=6)

nl = (geo.image('img_near', 1).astype(np.float32) / 255) ** 2.2
ns = (nl.max(2) - nl.min(2)) / (nl.max(2) + 1e-4); na = np.clip((ns - .5) * 4, 0, 1) * np.clip((nl[..., 0] - nl[..., 1] * .8) * 30, 0, 1)
nl = nl * (1 - na[..., None]) + na[..., None] * np.array([.045, .07, .022], np.float32)
Image.fromarray((np.clip(nl, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(OUT / 'albedo_near.webp', quality=88)

# Bayangan gunung (jarak jauh) dan sky visibility, resolusi 7.5 m.
S = scene.sun_dir(); cell = 2 * geo.FAR / 2048
yy, xx = np.mgrid[0:2048, 0:2048].astype(np.float32)
hd = S[[0, 2]] / np.hypot(S[0], S[2]); tan = S[1] / np.hypot(S[0], S[2])
vis = np.ones_like(far); t = 12.
while t < 3500:
    h = ndi.map_coordinates(far, [yy + hd[1] * t / cell, xx + hd[0] * t / cell], order=1, mode="nearest")
    vis = np.minimum(vis, np.clip((far + t * tan - h) / (t * .035 + 2) + .5, 0, 1)); t *= 1.18
q = far[::2, ::2]; yq, xq = np.mgrid[0:1024, 0:1024].astype(np.float32); ao = np.zeros_like(q)
for a in np.linspace(0, 2 * np.pi, 12, endpoint=False):
    hz = np.zeros_like(q)
    for r in (20, 45, 90, 180, 360, 720, 1500):
        h = ndi.map_coordinates(q, [yq + np.sin(a) * r / 15, xq + np.cos(a) * r / 15], order=1, mode="nearest")
        hz = np.maximum(hz, (h - q) / r)
    ao += 1 - hz / np.sqrt(1 + hz * hz)
ao = ndi.zoom(ao / 12, 2, order=1)
dd = np.asarray(Image.fromarray((dens * 255).astype(np.uint8)).resize((2048, 2048), Image.BOX))
Image.fromarray(np.dstack([vis * 255, ao * 255, dd]).astype(np.uint8)).save(OUT / "light_far.webp", quality=90, method=6)

# Pohon: rapat di dekat danau, makin jarang makin jauh; buang yang tidak mungkin terlihat dari tepi danau.
V = [np.array(scene.VIEW), np.array([50., -95.]), np.array([-34., -117.]), np.array([101., -19.]), np.array([-95., -60.])]
rs = 15 * 1.02 ** np.arange(300); az = np.radians(np.arange(0, 360, .25))
hor = []
for p in V:
    X, Z = p[0] + np.sin(az)[:, None] * rs, p[1] - np.cos(az)[:, None] * rs
    h = geo.sample(far, geo.FAR, X.ravel(), Z.ravel()).reshape(X.shape)
    hor.append(np.maximum.accumulate((h - 3) / rs, 1))
slope = lambda a, c, s: np.hypot(*np.gradient(ndi.gaussian_filter(a, s), c))
slope_f, slope_n = slope(far, 7.5, .7), slope(near, px, 3)
trees = []
for r0, r1, step in ((0, 420, 3.7), (420, 1100, 4.6), (1100, 2300, 7.0), (2300, 5200, 11.0)):
    g = np.arange(-r1, r1, step); x, z = [v.ravel() for v in np.meshgrid(g, g)]
    x = x + rng.uniform(-.5, .5, x.size) * step; z = z + rng.uniform(-.5, .5, x.size) * step
    r = np.hypot(x, z); k = (r >= r0) & (r < r1); x, z = x[k], z[k]
    h = geo.sample(far, geo.FAR, x, z); D = geo.sample(dens, geo.FAR, x, z)
    if r1 == 420:
        inn = (abs(x) < 380) & (abs(z) < 380); hn = geo.sample(near, geo.NEAR, x, z); h = np.where(inn, hn, h)
        m = geo.sample(ndi.gaussian_filter(mask.astype(np.float32), 4), geo.NEAR, x, z)
        D = np.where(inn, np.maximum(D, .55) * (m < .04) * (h > .25), D)
    k = (rng.random(x.size) < np.clip(D * 1.25 - .12, 0, 1)) & (h < 600 - rng.random(x.size) * 150)
    k &= geo.sample(slope_f, geo.FAR, x, z) < .95 + rng.random(x.size) * .25  # akar tidak bertahan di tebing lebih dari sekitar 45 derajat
    if r1 == 420: k &= ~inn | (geo.sample(slope_n, geo.NEAR, x, z) < .85 + rng.random(x.size) * .3)
    x, z, h = x[k], z[k], h[k]
    seen = np.zeros(x.size, bool)
    for p, H in zip(V, hor):
        dx, dz = x - p[0], z - p[1]; r = np.maximum(np.hypot(dx, dz), 1)
        ia = ((np.degrees(np.arctan2(dx, -dz)) % 360) / .25).astype(int) % 1440
        ir = np.clip((np.log(r / 15) / np.log(1.02)).astype(int) - 3, 0, 299)
        seen |= ((h + 17) / r > H[ia, ir]) | (r < 120)
    x, z, h = x[seen], z[seen], h[seen]
    e = np.clip((h - 250) / 300, 0, 1)
    size = np.clip(rng.lognormal(0, .28, x.size), .45, 1.6) * (1 - .55 * e) * 12.5 * (1.0 if step < 5 else 1.1 if step < 8 else 1.25)
    trees.append(np.column_stack([x, h, z, size])); print("pohon", r0, r1, x.size, flush=True)
T = np.concatenate(trees)
# x dan z dalam 1/6 m dari -5400, tinggi pohon dalam 1/1000 m. Tinggi tanah dihitung ulang di game.
geo.pack16(np.stack([(T[:, 0] + 5400) * 6, (T[:, 2] + 5400) * 6, T[:, 3] * 1000]).round().clip(0, 65535).astype(np.uint16), OUT / "trees.terrain")
meta.update(level=lvl, trees=len(T), sun=S.tolist(), view=scene.VIEW, viewAz=scene.VIEW_AZ)
(OUT / "terrain.json").write_text(json.dumps(meta, indent=1)); print(len(T), "pohon", {k: v["size"] for k, v in meta.items() if isinstance(v, dict)})
