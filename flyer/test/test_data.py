"""python flyer/test/test_data.py"""
import gzip, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parent.parent / 'data'))
import build, gfs, study

# The index file gives byte ranges. An averaged field is not the one we want.
idx = '1:0:d=1:GUST:surface:3 hour fcst:\n2:500:d=1:CPRAT:surface:0-3 hour ave fcst:\n3:900:d=1:CPRAT:surface:3 hour fcst:'
assert gfs.spans(idx, {('GUST', 'surface'), ('CPRAT', 'surface')}) == {('GUST', 'surface'): '0-499', ('CPRAT', 'surface'): '900-'}
try: gfs.spans(idx, {('TMP', '250 mb')}); raise SystemExit('a missing field must fail')
except KeyError: pass

# A jet stream is rough at its edge and calm far away.
shape = (361, 720)
lat = np.tile((90 - 0.5 * np.arange(361))[:, None], (1, 720))
f = {}
for p, t in ((300, 228), (250, 221), (200, 216)):
    f['HGT', f'{p} mb'] = np.full(shape, 44330.8 * (1 - (p / 1013.25) ** 0.1903))
    f['TMP', f'{p} mb'] = np.full(shape, float(t))
    f['UGRD', f'{p} mb'] = 70 * np.exp(-((lat - 40) / 4) ** 2 - ((p - 225) / 45) ** 2)
    f['VGRD', f'{p} mb'] = 0.3 * f['UGRD', f'{p} mb']  # so the air also spreads
rough = gfs.roughness(f)
assert rough[94:107].max() > 1.01 > 0 > rough[180:200].max(), (rough[94:107].max(), rough[180:200].max())
a = np.zeros(shape); a[0, 0] = a[200, 719] = 1
assert gfs.worst9(a).sum() == 6 + 9 and gfs.worst9(a)[1, 719] == 1

f |= {build.GUST: np.full(shape, 10.0), build.STORM: np.full(shape, 1 / 3600)}
maps = np.frombuffer(gzip.decompress(build.pack(f)), np.uint8).reshape(3, 361, 720)
assert maps[0].max() > 40 and (maps[1] == 40).all() and (maps[2] == 20).all()

r = 'UA /OV KLAX/TM 1200/FL350/TP B738/TB MOD CHOP/RM SMOOTH FL370'
assert (study.grade(r), study.height(r)) == (2, 350)
assert study.grade('/FL350/TB NEG/') == 0 and study.grade('/FL350/IC LGT/') is None and study.height('/FL080/TB LGT/') is None
assert study.auc(np.array([2, 3]), np.array([0, 1])) == 1 and study.auc(np.array([1, 1]), np.array([1, 1])) == .5
print('ok')
