"""Pembaca data geo mentah: elevasi dan foto udara sebagai array numpy. Baris = selatan, kolom = timur."""
from pathlib import Path
import numpy as np, tifffile
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets-src" / "geo"
FAR, NEAR = 7680.0, 384.0


def mosaic(name, n, read):
    return np.concatenate([np.concatenate([read(SRC / f"{name}_{i}_{j}") for i in range(n)], 1) for j in range(n)], 0)


def dem(name, n):
    return mosaic(name, n, lambda p: tifffile.imread(f"{p}.tif").astype(np.float32))


def image(name, n):
    return mosaic(name, n, lambda p: np.asarray(Image.open(f"{p}.png").convert("RGB")))


def sample(a, half, x, z):
    s = a.shape[0] / (2 * half)
    return ndi.map_coordinates(a, [(np.atleast_1d(z) + half) * s - .5, (np.atleast_1d(x) + half) * s - .5], order=1, mode="nearest")


def lake(near):
    """Topeng danau dan tinggi muka air dari elevasi dekat (permukaan air di data USGS rata)."""
    g = ndi.maximum_filter(near, 9) - ndi.minimum_filter(near, 9) < .06
    lab, n = ndi.label(g)
    big = 1 + np.argmax(ndi.sum(g, lab, range(1, n + 1)))
    lvl = float(np.median(near[lab == big]))
    lab, _ = ndi.label(near < lvl + .08)
    m = ndi.binary_fill_holes(lab == np.bincount(lab[(ndi.label(g)[0] == big)]).argmax())
    return ndi.binary_opening(m, iterations=3), lvl
