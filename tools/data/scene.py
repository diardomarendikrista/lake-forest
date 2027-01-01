"""Angka bersama untuk semua skrip bake. Sudut dalam derajat, azimut dari utara searah jarum jam."""
import numpy as np
SUN_AZ, SUN_EL = 78.0, 30.0
VIEW = (-34.0, -117.0)   # titik awal pemain di tepi utara (x timur, z selatan)
VIEW_AZ = 172.0


def sun_dir():
    a, e = np.radians(SUN_AZ), np.radians(SUN_EL)
    return np.array([np.sin(a) * np.cos(e), np.sin(e), -np.cos(a) * np.cos(e)])
