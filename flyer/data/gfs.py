"""Reads single fields of NOAA's GFS model (public domain) and works out how rough the air is."""
import urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
import eccodes
import numpy as np

BUCKET = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'
CRUISE = [(300, 250), (250, 200)]  # pairs of model levels, hPa
DEG = 0.5
AIR = {(n, f'{p} mb') for n in ('UGRD', 'VGRD', 'HGT', 'TMP') for p in (300, 250, 200)}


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


def worst9(a):
    """Every cell takes the highest value of itself and its 8 neighbours: a forecast is often right but slightly off the place."""
    a = np.maximum(a, np.maximum(np.roll(a, 1, 1), np.roll(a, -1, 1)))
    up, down = np.vstack([a[:1], a[:-1]]), np.vstack([a[1:], a[-1:]])
    return np.maximum(a, np.maximum(up, down))


def signs(f):
    """Four signs of rough air at cruise height (about 31,000 to 37,000 ft), as logs: Ellrod index, wind shear against
    stability (1 / Richardson number), stretching of the air, and spreading of the air. Shape 4x361x720."""
    both = []
    for low, high in CRUISE:
        (u0, v0, z0, t0), (u1, v1, z1, t1) = ([f[n, f'{p} mb'] for n in ('UGRD', 'VGRD', 'HGT', 'TMP')] for p in (low, high))
        dz = z1 - z0
        shear = np.hypot(u1 - u0, v1 - v0) / dz
        u, v = (u0 + u1) / 2, (v0 + v1) / 2
        ux, uy, vx, vy = ddx(u), ddy(u), ddx(v), ddy(v)
        stretch, spread = np.hypot(ux - vy, vx + uy), ux + vy
        cold, warm = t0 * (1000 / low) ** 0.286, t1 * (1000 / high) ** 0.286
        stable = np.maximum(9.81 * (warm - cold) / ((cold + warm) / 2) / dz, 1e-6)
        both.append([worst9(x) for x in (np.maximum(0, shear * (stretch - spread) * 1e7), shear ** 2 / stable, stretch * 1e5, np.abs(spread) * 1e5)])
    return np.log(np.mean(both, axis=0) + np.array([0.5, 0.02, 0.5, 0.1])[:, None, None])


# From study.py, 22 Dec 2026: 13,064 US pilot reports of 12 to 22 December.
WEIGHTS = [-0.695, 0.098, 0.686, 0.352, 0.793]


def roughness(f):
    """Higher is rougher. About 1 is unsettled, 2 is bumpy. flight.js has the limits."""
    return WEIGHTS[0] + np.tensordot(WEIGHTS[1:], signs(f), 1)
