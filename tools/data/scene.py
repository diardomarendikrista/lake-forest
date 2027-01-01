"""Angka bersama untuk semua skrip bake. Sudut dalam derajat, azimut dari utara searah jarum jam."""
import numpy as np
SUN_AZ, SUN_EL = 78.0, 30.0
VIEW = (70.0, -71.5)   # titik awal pemain di tepi timur laut (x timur, z selatan), menghadap puncak batu dan tebing granit
VIEW_AZ = 247.0


def sun_dir():
    a, e = np.radians(SUN_AZ), np.radians(SUN_EL)
    return np.array([np.sin(a) * np.cos(e), np.sin(e), -np.cos(a) * np.cos(e)])
