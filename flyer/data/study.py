"""Checks the roughness score against what pilots reported: python flyer/data/study.py [days] > table, samples.csv
Pilot reports: Iowa State's archive of US PIREPs. Most come from the US, so this says little about other regions."""
import csv, io, re, sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import numpy as np
import gfs

LEADS = (6, 48)  # hours between the model run and the flight


def grade(report):
    """0 smooth, 1 light, 2 moderate, 3 severe. None when the pilot says nothing about it."""
    tb = re.search(r'/TB\s*([^/]*)', report)
    for level, words in ((3, 'SEV|EXTRM'), (2, 'MOD'), (1, 'LGT|LIGHT'), (0, 'NEG|SMOOTH|SMTH|NONE')):
        if tb and re.search(words, tb[1]): return level


def height(report):
    """Flight level, only at cruise height."""
    fl = re.search(r'/FL\s*(\d{3})', report)
    return int(fl[1]) if fl and 290 <= int(fl[1]) <= 410 else None


def auc(high, low):
    """The chance that a rough report has a higher score than a smooth one. 0.5 is a coin toss."""
    both = np.concatenate([high, low])
    _, inverse, counts = np.unique(both, return_inverse=True, return_counts=True)
    ranks = (np.cumsum(counts) - (counts - 1) / 2)[inverse]
    return (ranks[:len(high)].sum() - len(high) * (len(high) + 1) / 2) / (len(high) * len(low))


def reports(days):
    end = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=12)
    url = 'https://mesonet.agron.iastate.edu/cgi-bin/request/gis/pireps.py?fmt=csv'
    text = gfs.get(f'{url}&sts={end - timedelta(days=days):%Y-%m-%dT%H:%MZ}&ets={end:%Y-%m-%dT%H:%MZ}').decode('utf8', 'replace')
    rows = list(csv.DictReader(io.StringIO(text)))
    print(len(rows), 'reports. Columns:', list(rows[0]))
    slots = defaultdict(list)
    for r in rows:
        level, fl = grade(r['REPORT']), height(r['REPORT'])
        try: t, lat, lon = datetime.strptime(re.sub(r'\D', '', r['VALID'])[:12], '%Y%m%d%H%M'), float(r['LAT']), float(r['LON'])
        except ValueError: continue
        if level is not None and fl:
            slots[t.replace(hour=0, minute=0) + timedelta(hours=3 * round((t.hour + t.minute / 60) / 3))].append((level, fl, lat, lon))
    return slots


TMP = {('TMP', f'{p} mb') for p in gfs.LEVELS}
NAMES = ['ti2', 'ti1', 'shear', 'deform', 'inv_ri', 'speed', 'vort', 'div', 'warp', 'cprat']


def signs(f):
    """More known signs of rough air per layer, to see if they add anything to the Ellrod index."""
    out = []
    for low, high in zip(gfs.LEVELS, gfs.LEVELS[1:]):
        (u0, v0, z0, t0), (u1, v1, z1, t1) = ([f[n, f'{p} mb'] for n in ('UGRD', 'VGRD', 'HGT', 'TMP')] for p in (low, high))
        dz = z1 - z0
        shear = np.hypot(u1 - u0, v1 - v0) / dz
        u, v = (u0 + u1) / 2, (v0 + v1) / 2
        ux, uy, vx, vy = gfs.ddx(u), gfs.ddy(u), gfs.ddx(v), gfs.ddy(v)
        deform, div = np.hypot(ux - vy, vx + uy), ux + vy
        a, b = t0 * (1000 / low) ** .286, t1 * (1000 / high) ** .286
        n2 = np.maximum(9.81 * (b - a) / ((a + b) / 2) / dz, 1e-6)
        temp = (t0 + t1) / 2
        out.append(((low + high) / 2, np.stack([
            np.maximum(0, shear * (deform - div) * 1e7), shear * deform * 1e7, shear * 1e3, deform * 1e5, shear ** 2 / n2,
            np.hypot(u, v), np.abs(vx - uy) * 1e5, np.abs(div) * 1e5, np.hypot(gfs.ddx(temp), gfs.ddy(temp)) * 1e5, f['CPRAT', 'surface'] * 3600])))
    return out


def pressure(fl):
    return 1013.25 * (1 - fl * 30.48 / 44330.8) ** 5.2559 if fl < 361 else 226.3 * np.exp((11000 - fl * 30.48) / 6341.6)


def scores(slot, lead, rows):
    run = slot - timedelta(hours=lead)
    run -= timedelta(hours=run.hour % 6)
    try: layers = signs(gfs.fields(run, int((slot - run).total_seconds() // 3600), gfs.WIND | TMP | {('CPRAT', 'surface')}))
    except Exception as e: print(slot, lead, repr(e)); return [], None
    mid = np.array([p for p, _ in layers])
    cube = np.stack([a for _, a in layers])  # layer, sign, lat, lon
    out = []
    for level, fl, lat, lon in rows:
        y, x = round((90 - lat) * 2), round(lon % 360 * 2) % 720
        box = cube[:, :, max(0, y - 1):y + 2][..., [(x - 1) % 720, x, (x + 1) % 720]]
        near = box.max((2, 3))
        w = np.maximum(0, 1 - np.abs(mid - pressure(fl)) / 50); w /= w.sum()  # between the two nearest layers
        out.append((level, slot.toordinal(), fl, w @ near, w @ box.mean((2, 3)), near[2:4].mean(0), near[1:4].max(0)))
    # US airspace on a grid: what the score looks like where nobody reported anything
    air = cube[2:4, :, 82:130:3, 470:586:5].mean(0).reshape(len(NAMES), -1).T
    return out, air


def fit(x, y):
    w = np.zeros(x.shape[1])
    for _ in range(30):
        p = 1 / (1 + np.exp(-x @ w))
        w += np.linalg.solve((x * (p * (1 - p))[:, None]).T @ x + np.eye(len(w)), x.T @ (y - p) - w)
    return w


if __name__ == '__main__':
    slots = reports(int(sys.argv[1]) if len(sys.argv) > 1 else 10)
    for lead in LEADS:
        with ThreadPoolExecutor(4) as pool: got = list(pool.map(lambda s: scores(s, lead, slots[s]), sorted(slots)))
        rows = [r for part, _ in got for r in part]
        air = np.concatenate([a for _, a in got if a is not None])
        level, day = np.array([r[0] for r in rows]), np.array([r[1] for r in rows])
        smooth, rough = level == 0, level >= 2
        print(f'\n== {lead} h ahead: {len(rows)} reports {np.bincount(level, minlength=4)}')
        views = {'own height, worst of 9 cells': 3, 'own height, mean': 4, 'height unknown, mean of 2 layers': 5, 'height unknown, worst of 3': 6}
        for title, i in views.items():
            v = np.array([r[i] for r in rows])
            print(f'{title:34}', ' '.join(f'{n} {auc(v[rough, k], v[smooth, k]):.3f}' for k, n in enumerate(NAMES)))
            x = np.log(v + np.quantile(v, .05, 0) + 1e-3)
            mean, sd = x.mean(0), x.std(0); x = np.c_[np.ones(len(x)), (x - mean) / sd]
            use = smooth | rough
            guess = np.zeros(len(x))
            for d in np.unique(day):  # learn from the other days, test on this one
                train = use & (np.abs(day - d) > 1)
                guess[day == d] = x[day == d] @ fit(x[train], rough[train].astype(float))
            print(f'{"":34} all signs together, unseen days: {auc(guess[rough], guess[smooth]):.3f}   weights', dict(zip(NAMES, fit(x[use], rough[use].astype(float))[1:].round(2).tolist())))
        v, base = np.array([r[4][0] for r in rows]), air[:, 0]
        print('ti2 (own height, mean): flag this share of the sky -> share of reports flagged')
        for q in (.5, .6, .7, .75, .8, .85, .9, .95, .98, .99):
            t = np.quantile(base, q)
            print(f'  top {1 - q:4.0%} (score {t:5.2f}+): smooth {np.mean(v[smooth] >= t):4.0%} light {np.mean(v[level == 1] >= t):4.0%} moderate {np.mean(v[level == 2] >= t):4.0%} severe {np.mean(v[level == 3] >= t):4.0%}')
