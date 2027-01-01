"""Langit HDR: cari posisi matahari, buang piringannya (cahaya matahari datang dari DirectionalLight). Setengah atas (3584 x 896) untuk latar, 1K utuh untuk cahaya."""
import json, sys, os
os.environ["OPENCV_IO_ENABLE_OPENEXR"] = "1"
import cv2, numpy as np
import geo
name = sys.argv[1] if len(sys.argv) > 1 else "rustig_koppie_puresky"
h = cv2.imread(str(geo.ROOT / f"assets-src/hdri/{name}.hdr"), cv2.IMREAD_UNCHANGED)
H, W = h.shape[:2]
lum = h.mean(2)
v, u = np.unravel_index(np.argmax(cv2.GaussianBlur(lum, (0, 0), 3)), lum.shape)
el = 90 - (v + .5) / H * 180
hor = h[int(H * .40):int(H * .49)].mean((0, 1))[::-1]; zen = h[:int(H * .2)].mean((0, 1))[::-1]
cap = np.percentile(lum[: H // 2], 99) * 1.5
h = h * np.minimum(1, cap / np.maximum(lum, 1e-6))[..., None]
out = geo.ROOT / "public/assets/sky"
cv2.imwrite(str(out / "sky_top.hdr"), cv2.resize(h, (3584, 1792), interpolation=cv2.INTER_AREA)[:896]); env = cv2.resize(h, (1024, 512), interpolation=cv2.INTER_AREA)
env[256:] = np.array([.07, .115, .105], np.float32)  # BGR: pantulan tanah hutan, bukan langit terbalik
cv2.imwrite(str(out / "sky_1k.hdr"), env)
info = dict(source=name, sunU=(u + .5) / W, sunEl=el, cap=float(cap), horizon=hor.tolist(), zenith=zen.tolist())
(out / "sky.json").write_text(json.dumps(info, indent=1)); print(info, "max", lum.max())
