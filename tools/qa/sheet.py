"""Gabung screenshot satu putaran menjadi satu lembar. Pakai: sheet.py <nama>"""
import sys
from pathlib import Path
from PIL import Image
d = Path(__file__).resolve().parents[2] / "docs/reviews"; n = sys.argv[1]
fs = sorted(f for f in d.glob(f"{n}-*.jpg") if "lembar" not in f.name)
s = Image.new("RGB", (1920, 540 * ((len(fs) + 1) // 2)))
for i, f in enumerate(fs): s.paste(Image.open(f).resize((960, 540), Image.LANCZOS), (i % 2 * 960, i // 2 * 540))
s.save(d / f"{n}-lembar.jpg", quality=88); print([f.stem for f in fs])
