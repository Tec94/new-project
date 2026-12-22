"""Finds the weights of the roughness score and checks them on other days: python flyer/data/study.py
Pilot reports: Iowa State's archive of US PIREPs. They say little about the sky outside the US."""
import csv, re, sys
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


def reports(ago, days):
    end = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=ago, hours=12)
    url = 'https://mesonet.agron.iastate.edu/cgi-bin/request/gis/pireps.py?fmt=csv'
    text = gfs.get(f'{url}&sts={end - timedelta(days=days):%Y-%m-%dT%H:%MZ}&ets={end:%Y-%m-%dT%H:%MZ}').decode('utf8', 'replace')
    head, *lines = text.splitlines()
    # One line at a time: a stray quote in one report must not swallow the next ones.
    rows = [dict(zip(head.split(','), row)) for row in (next(csv.reader([line]), []) for line in lines) if len(row) == head.count(',') + 1]
    slots = defaultdict(list)
    for r in rows:
        level, fl = grade(r['REPORT']), height(r['REPORT'])
        try: t, lat, lon = datetime.strptime(re.sub(r'\D', '', r['VALID'])[:12], '%Y%m%d%H%M'), float(r['LAT']), float(r['LON'])
        except ValueError: continue
        if level is not None and fl:
            slots[t.replace(hour=0, minute=0) + timedelta(hours=3 * round((t.hour + t.minute / 60) / 3))].append((level, fl, lat, lon))
    return slots


def scores(slot, lead, rows):
    """The signs at each report, and over the whole US sky as a comparison."""
    run = slot - timedelta(hours=lead)
    run -= timedelta(hours=run.hour % 6)
    try: s = gfs.signs(gfs.fields(run, int((slot - run).total_seconds() // 3600), gfs.AIR))
    except Exception as e: print(slot, lead, repr(e)); return np.zeros((0, 5)), np.zeros((0, 4))
    at = [[level, *s[:, round((90 - lat) * 2), round(lon % 360 * 2) % 720]] for level, _, lat, lon in rows]
    return np.array(at), s[:, 82:130:3, 470:586:5].reshape(4, -1).T


def fit(x, y):
    w = np.zeros(x.shape[1])
    for _ in range(30):
        p = 1 / (1 + np.exp(-x @ w))
        w += np.linalg.solve((x * (p * (1 - p))[:, None]).T @ x + np.eye(len(w)), x.T @ (y - p) - w)
    return w


def gather(slots, lead):
    with ThreadPoolExecutor(4) as pool: got = list(pool.map(lambda t: scores(t, lead, slots[t]), sorted(slots)))
    return np.concatenate([a for a, _ in got]), np.concatenate([b for _, b in got])


if __name__ == '__main__':
    train = [gather(reports(0, 10), lead) for lead in LEADS]
    x = np.concatenate([a for a, _ in train])
    x = x[x[:, 0] != 1]
    w = fit(np.c_[np.ones(len(x)), x[:, 1:]], (x[:, 0] >= 2).astype(float))
    print('WEIGHTS =', w.round(3).tolist())
    score = lambda s: w[0] + s @ w[1:]
    sky = score(np.concatenate([b for _, b in train]))
    limits = {q: np.quantile(sky, q) for q in (.5, .6, .7, .75, .8, .85, .9, .95, .98, .99)}
    other = reports(13, 10)  # days the weights have never seen
    for lead in LEADS:
        a, b = gather(other, lead)
        level, v = a[:, 0], score(a[:, 1:])
        print(f'\n{lead} h ahead, unseen days: {len(a)} reports {np.bincount(level.astype(int), minlength=4)}')
        print(f'  rough or smooth told apart: {auc(v[level >= 2], v[level == 0]):.3f}   Ellrod index alone: {auc(a[level >= 2, 1], a[level == 0, 1]):.3f}')
        for q, t in limits.items():
            print(f'  limit {t:6.2f}: flags {np.mean(score(b) >= t):4.0%} of the sky,', ' '.join(f'{n} {np.mean(v[level == k] >= t):4.0%}' for k, n in enumerate(('smooth', 'light', 'moderate', 'severe'))))
