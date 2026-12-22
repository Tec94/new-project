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

# Still air is smooth. A jet stream is rough at its edge and smooth far away.
shape = (361, 720)
f = {(n, f'{p} mb'): np.zeros(shape) for n in ('UGRD', 'VGRD') for p in gfs.LEVELS}
f |= {('HGT', f'{p} mb'): np.full(shape, 44330.8 * (1 - (p / 1013.25) ** 0.1903)) for p in gfs.LEVELS}
assert max(r.max() for _, r in gfs.roughness(f)) == 0
lat = 90 - 0.5 * np.arange(361)
for p in gfs.LEVELS:
    f['UGRD', f'{p} mb'] = np.tile(70 * np.exp(-((lat - 40) / 4) ** 2 - ((p - 225) / 90) ** 2)[:, None], (1, 720))
rough = np.max([r for _, r in gfs.roughness(f)], axis=0)
assert rough[100 - 6:100 + 7].max() > 4 > 0.1 > rough[180:200].max(), rough[:, 0].max()

f |= {build.GUST: np.full(shape, 10.0), build.STORM: np.full(shape, 1 / 3600)}
maps = np.frombuffer(gzip.decompress(build.pack(f)), np.uint8).reshape(3, 361, 720)
assert maps[0].max() > 40 and (maps[1] == 40).all() and (maps[2] == 20).all()

r = 'UA /OV KLAX/TM 1200/FL350/TP B738/TB MOD CHOP/RM SMOOTH FL370'
assert (study.grade(r), study.height(r)) == (2, 350)
assert study.grade('/FL350/TB NEG/') == 0 and study.grade('/FL350/IC LGT/') is None and study.height('/FL080/TB LGT/') is None
assert study.auc(np.array([2, 3]), np.array([0, 1])) == 1 and study.auc(np.array([1, 1]), np.array([1, 1])) == .5
print('ok')
