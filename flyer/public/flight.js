/** Route and forecast math. No page code here, so node can test it. */
const RAD = Math.PI / 180;
export const EVERY = 5; // minutes between samples
export const WORDS = ['calm', 'some bumps possible', 'bumps likely', 'strong bumps likely'];
// They flag 31%, 9% and 2% of the US sky. Checked on 10,300 pilot reports from days the score had not seen (data/study.py):
// six hours ahead the first limit flags 71% of the moderate, 82% of the severe and 33% of the smooth reports.
const LIMITS = [1.01, 1.91, 2.62];
const CLIMB = 20, DESCENT = 25; // minutes near the ground, where this index says nothing
const STORM = 1; // mm/h of thunderstorm rain

/** A clock time at an airport, as a Date. */
export function atAirport(day, clock, zone) {
  const wall = Date.parse(`${day}T${clock}Z`);
  const offset = (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    }).formatToParts(t).map((x) => [x.type, x.value]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t;
  };
  return new Date(wall - offset(wall - offset(wall))); // the second pass is for days when the clocks change
}

export function km(a, b) {
  const h = Math.sin((b.lat - a.lat) * RAD / 2) ** 2
    + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin((b.lon - a.lon) * RAD / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** The point at share f (0 to 1) of the shortest path. */
export function along(a, b, f) {
  const d = km(a, b) / 6371;
  if (d < 1e-6) return a;
  const [p, q] = [Math.sin((1 - f) * d) / Math.sin(d), Math.sin(f * d) / Math.sin(d)];
  const xyz = (s) => [Math.cos(s.lat * RAD) * Math.cos(s.lon * RAD), Math.cos(s.lat * RAD) * Math.sin(s.lon * RAD), Math.sin(s.lat * RAD)];
  const [x, y, z] = xyz(a).map((v, i) => p * v + q * xyz(b)[i]);
  return { lat: Math.atan2(z, Math.hypot(x, y)) / RAD, lon: Math.atan2(y, x) / RAD };
}

export const minutesFor = (a, b) => Math.round((30 + km(a, b) / 14.5) / EVERY) * EVERY; // 870 km/h plus time to climb and land

/** Reads one of the three 361x720 byte maps between its grid points. */
export function read(bytes, map, { lat, lon }) {
  const y = (90 - lat) * 2, x = (((lon % 360) + 360) % 360) * 2;
  const y0 = Math.min(359, Math.floor(y)), x0 = Math.floor(x) % 720;
  const at = (j, i) => bytes[map * 361 * 720 + j * 720 + (i % 720)];
  const fy = y - y0, fx = x - Math.floor(x);
  return (at(y0, x0) * (1 - fx) + at(y0, x0 + 1) * fx) * (1 - fy) + (at(y0 + 1, x0) * (1 - fx) + at(y0 + 1, x0 + 1) * fx) * fy;
}

/** Null when the flight is outside the forecast. getMap(n) resolves to the bytes of file n. */
export async function forecast(from, to, depart, meta, getMap) {
  const start = (depart - new Date(meta.run)) / 36e5;
  const total = minutesFor(from, to);
  if (start < meta.hours[0] - 3 || start + total / 60 > meta.hours.at(-1)) return null;
  const value = async (map, spot, minute) => {
    const hour = Math.max(meta.hours[0], start + minute / 60);
    const after = meta.hours.findIndex((h) => h >= hour), before = Math.max(0, after - 1);
    const share = after === before ? 0 : (hour - meta.hours[before]) / (meta.hours[after] - meta.hours[before]);
    const [a, b] = await Promise.all([getMap(before), getMap(after)]);
    return read(a, map, spot) * (1 - share) + read(b, map, spot) * share;
  };
  const samples = [];
  for (let minute = 0; minute <= total; minute += EVERY) {
    const spot = along(from, to, minute / total);
    const rough = await value(0, spot, minute) / 40, storm = await value(2, spot, minute) / 20 >= STORM;
    const cruising = minute >= CLIMB && minute <= total - DESCENT;
    const air = cruising ? LIMITS.filter((l) => rough >= l).length : 0;
    samples.push({ minute, level: cruising && storm ? Math.max(1, air) : air, storm: storm && cruising });
  }
  return {
    total, samples, patches: patches(samples),
    takeoff: await value(1, from, 0) / 4, landing: await value(1, to, total) / 4, // gusts in m/s
  };
}

/** Joins samples that are not calm into stretches. A gap of one sample does not split a stretch.
 *  level is the usual one in the stretch and peak the strongest, so five strong minutes do not paint three hours red. */
export function patches(samples) {
  const out = [];
  for (const s of samples.filter((x) => x.level)) {
    const last = out.at(-1);
    if (last && s.minute - last.at(-1).minute <= 2 * EVERY) last.push(s); else out.push([s]);
  }
  return out.map((p) => {
    const peak = Math.max(...p.map((s) => s.level));
    const strongest = p.filter((s) => s.level === peak);
    return {
      start: p[0].minute, end: p.at(-1).minute + EVERY, level: p.map((s) => s.level).sort()[p.length >> 1],
      peak, peakAt: strongest[strongest.length >> 1].minute, peakFor: strongest.length * EVERY, storm: p.some((s) => s.storm),
    };
  });
}

export const duration = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`).replaceAll(' ', '\u00a0');
export const wind = (gust) => (gust < 10 ? 'Calm to normal wind' : gust < 16 ? 'Gusty, so expect some wobble' : 'Strong gusts, so expect a bumpy few minutes');

export function headline({ patches: p }) {
  // Never a promise: the forecast misses some bumps.
  return ['Looks calm.', 'Mostly calm. Some bumps possible.', 'Some bumps likely.', 'Bumps likely, maybe strong ones.'][Math.max(0, ...p.map((x) => x.peak))];
}
