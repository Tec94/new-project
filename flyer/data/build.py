"""Writes the forecast the page reads: python flyer/data/build.py   (needs numpy, eccodes, airportsdata)

public/data/<n>.gz    three 361x720 byte maps: roughness x40, wind gust x4 (m/s), thunderstorm rain x20 (mm/h)
public/data/meta.json when the model ran, and the hour of each file
public/airports.json  [code, city, name, lat, lon, time zone]
"""
import gzip, json, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
import numpy as np
import gfs

HOURS = range(3, 123, 3)  # five days ahead
OUT = Path(__file__).parent.parent / 'public'
GUST, STORM = ('GUST', 'surface'), ('CPRAT', 'surface')


def pack(f):
    # shortcut: the same cruise height for every plane. Knowing the real height tells rough from smooth a little better.
    maps = [gfs.roughness(f) * 40, f[GUST] * 4, f[STORM] * 3600 * 20]
    return gzip.compress(np.stack([np.clip(np.rint(m), 0, 255) for m in maps]).astype(np.uint8).tobytes(), 9, mtime=0)


def newest_run():
    now = datetime.now(timezone.utc)
    run = now.replace(hour=now.hour // 6 * 6, minute=0, second=0, microsecond=0)
    for _ in range(5):
        try:
            gfs.fields(run, HOURS[-1], {GUST})  # the last hour is there, so the run is complete
            return run
        except OSError as e:
            if getattr(e, 'code', None) not in (403, 404): raise
            run -= timedelta(hours=6)
    sys.exit('No complete model run in the last 30 hours.')


def airports():
    import airportsdata
    rows = [[a['iata'], a['city'], a['name'], round(a['lat'], 3), round(a['lon'], 3), a['tz']]
            for a in airportsdata.load('IATA').values() if a['tz'] and a['city']]
    (OUT / 'airports.json').write_text(json.dumps(sorted(rows), ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    run = newest_run()
    (OUT / 'data').mkdir(exist_ok=True)
    for n, hour in enumerate(HOURS):
        (OUT / 'data' / f'{n}.gz').write_bytes(pack(gfs.fields(run, hour, gfs.AIR | {GUST, STORM})))
    (OUT / 'data' / 'meta.json').write_text(json.dumps({'run': run.isoformat(), 'hours': list(HOURS)}))
    airports()
    print('built from the', run, 'run')
