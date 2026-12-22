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


def scores(slot, lead, rows):
    run = slot - timedelta(hours=lead)
    run -= timedelta(hours=run.hour % 6)
    try: f = gfs.fields(run, int((slot - run).total_seconds() // 3600), gfs.WIND | {('CPRAT', 'surface')})
    except Exception as e: print(slot, lead, repr(e)); return []
    layers = gfs.roughness(f)
    worst = np.max([r for p, r in layers if 200 < p < 350], axis=0)  # what the page shows
    out = []
    for level, fl, lat, lon in rows:
        y, x = round((90 - lat) * 2), round(lon % 360 * 2) % 720
        near = lambda a: a[max(0, y - 1):y + 2, [(x - 1) % 720, x, (x + 1) % 720]].max()  # the report's place is rough too
        p = 1013.25 * (1 - fl * 30.48 / 44330.8) ** 5.2559 if fl < 361 else 226.3 * np.exp((11000 - fl * 30.48) / 6341.6)
        own = min(layers, key=lambda l: abs(l[0] - p))[1]
        out.append([lead, slot.isoformat(), level, fl, lat, lon, near(worst), worst[y, x], near(own), near(f['CPRAT', 'surface']) * 3600])
    return out


if __name__ == '__main__':
    slots = reports(int(sys.argv[1]) if len(sys.argv) > 1 else 10)
    print(sum(map(len, slots.values())), 'usable at cruise height, in', len(slots), 'time slots')
    jobs = [(slot, lead, rows) for lead in LEADS for slot, rows in slots.items()]
    with ThreadPoolExecutor(4) as pool: rows = [r for part in pool.map(lambda j: scores(*j), jobs) for r in part]
    names = ['lead', 'time', 'level', 'fl', 'lat', 'lon', 'worst', 'worst_point', 'own_height', 'storm']
    with open('samples.csv', 'w') as out: csv.writer(out).writerows([names, *rows])
    for lead in LEADS:
        part = [r for r in rows if r[0] == lead]
        level = np.array([r[2] for r in part])
        print(f'\n{lead} h ahead: {len(part)} reports, smooth/light/moderate/severe {np.bincount(level, minlength=4)}')
        for i in range(6, 10):
            v = np.array([r[i] for r in part])
            print(f'{names[i]:12} moderate+ or smooth {auc(v[level >= 2], v[level == 0]):.3f}   medians', [round(float(np.median(v[level == k])), 2) for k in range(4) if (level == k).any()])
        v = np.array([r[6] for r in part])
        for lo, hi in zip(np.quantile(v, np.arange(0, 1, .1)), np.quantile(v, np.arange(.1, 1.01, .1))):
            m = (v >= lo) & (v <= hi)
            print(f'  score {lo:5.1f} to {hi:5.1f}: smooth {np.mean(level[m] == 0):4.0%} light {np.mean(level[m] == 1):4.0%} moderate+ {np.mean(level[m] >= 2):4.0%}')
