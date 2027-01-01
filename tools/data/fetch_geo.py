"""Unduh elevasi (USGS 3DEP) dan foto udara (USGS/NAIP) di sekitar danau. Keduanya domain publik."""
import json, math, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "assets-src" / "geo"
OUT.mkdir(parents=True, exist_ok=True)
LAT, LON = 40.3130, -105.6480
K = math.cos(math.radians(LAT))
R = 6378137.0
CX, CY = R * math.radians(LON), R * math.log(math.tan(math.pi / 4 + math.radians(LAT) / 2))
DEM = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"
IMG = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export"


def box(x0, z0, x1, z1):
    """Meter lokal (x timur, z selatan) menjadi bbox EPSG:3857."""
    return f"{CX + x0 / K},{CY - z1 / K},{CX + x1 / K},{CY - z0 / K}"


def get(url, params, dest):
    if dest.exists() and dest.stat().st_size > 1000:
        return
    req = urllib.request.Request(url + "?" + urllib.parse.urlencode(params), headers={"User-Agent": "terrain-fetch"})
    data = urllib.request.urlopen(req, timeout=80).read()
    if data[:1] == b"{":
        raise RuntimeError(data[:200])
    dest.write_bytes(data)
    print(dest.name, len(data) // 1024, "KB", flush=True)


def dem(name, half, n, size):
    """Elevasi n x n ubin; server USGS kehabisan waktu bila diminta sekaligus."""
    step = 2 * half / n
    return [(DEM, dict(bbox=box(-half + i * step, -half + j * step, -half + (i + 1) * step, -half + (j + 1) * step),
                       bboxSR=3857, imageSR=3857, size=f"{size},{size}", format="tiff", pixelType="F32",
                       interpolation="RSP_BilinearInterpolation", f="image"),
             OUT / f"{name}_{i}_{j}.tif") for j in range(n) for i in range(n)]


def imagery(name, half, n, size):
    step = 2 * half / n
    return [(IMG, dict(bbox=box(-half + i * step, -half + j * step, -half + (i + 1) * step, -half + (j + 1) * step),
                       bboxSR=3857, imageSR=3857, size=f"{size},{size}", format="png24", f="image"),
             OUT / f"{name}_{i}_{j}.png") for j in range(n) for i in range(n)]


with ThreadPoolExecutor(8) as ex:
    tasks = dem("dem_far", 7680, 4, 512) + dem("dem_near", 384, 1, 1536)
    jobs = [ex.submit(get, *a) for a in tasks + imagery("img_far", 7680, 4, 2048) + imagery("img_near", 384, 1, 2048)]
    bad = [j.exception() for j in jobs if j.exception()]
(OUT / "geo.json").write_text(json.dumps(dict(far_half=7680, near_half=384, lat=LAT, lon=LON)))
if bad:
    sys.exit(f"gagal: {bad[:3]}")
