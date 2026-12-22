"""Reads single fields of NOAA's GFS model (public domain) and works out how rough the air is."""
import urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
import eccodes
import numpy as np

BUCKET = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'
LEVELS = [400, 350, 300, 250, 200, 150]  # hPa: about 24,000 to 45,000 ft
DEG = 0.5
WIND = {(n, f'{p} mb') for n in ('UGRD', 'VGRD', 'HGT') for p in LEVELS}


def get(url, span=None):
    req = urllib.request.Request(url, headers={'Range': f'bytes={span}'} if span else {})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except OSError as e:  # HTTPError is an OSError too
            if attempt == 3 or getattr(e, 'code', None) in (403, 404): raise


def spans(idx, wanted):
    """Byte range of each wanted field, from the model's index file."""
    rows = [line.split(':') for line in idx.splitlines()]
    out = {}
    for i, r in enumerate(rows):
        key = (r[3], r[4])
        if key in wanted and key not in out and ' ave ' not in r[5] and ' acc ' not in r[5]:
            out[key] = f'{r[1]}-{int(rows[i + 1][1]) - 1 if i + 1 < len(rows) else ""}'
    missing = set(wanted) - set(out)
    if missing: raise KeyError(f'not in the model file: {sorted(missing)}')
    return out


def fields(cycle, hour, wanted):
    """{(name, level): 361x720 array}, north to south, longitude 0 to 359.5. Fetches only the wanted parts of the file."""
    url = f'{BUCKET}/gfs.{cycle:%Y%m%d}/{cycle:%H}/atmos/gfs.t{cycle:%H}z.pgrb2.0p50.f{hour:03}'

    def read(item):
        h = eccodes.codes_new_from_message(get(url, item[1]))
        try:
            return item[0], eccodes.codes_get_values(h).reshape(361, 720)
        finally:
            eccodes.codes_release(h)
    with ThreadPoolExecutor(8) as pool:
        return dict(pool.map(read, spans(get(url + '.idx').decode(), wanted).items()))


DY = np.radians(DEG) * 6.371e6
DX = DY * np.maximum(np.cos(np.radians(90 - DEG * np.arange(361))), 0.05)[:, None]
ddx = lambda f: (np.roll(f, -1, 1) - np.roll(f, 1, 1)) / (2 * DX)
ddy = lambda f: -np.gradient(f, DY, axis=0)


def roughness(f):
    """Ellrod index TI2 (1e-7 / s2) for each pair of levels: wind that changes with height, times air that is being stretched.
    The standard sign of clear-air turbulence. Returns [(middle pressure, array)]."""
    out = []
    for low, high in zip(LEVELS, LEVELS[1:]):
        (u0, v0, z0), (u1, v1, z1) = ([f[n, f'{p} mb'] for n in ('UGRD', 'VGRD', 'HGT')] for p in (low, high))
        shear = np.hypot(u1 - u0, v1 - v0) / (z1 - z0)
        u, v = (u0 + u1) / 2, (v0 + v1) / 2
        ux, uy, vx, vy = ddx(u), ddy(u), ddx(v), ddy(v)
        out.append(((low + high) / 2, np.maximum(0, shear * (np.hypot(ux - vy, vx + uy) - ux - vy) * 1e7)))
    return out
