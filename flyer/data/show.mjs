// Prints the forecast for a few busy routes: node flyer/data/show.mjs
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { forecast, headline, WORDS } from '../public/flight.js';
const file = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url));
const airports = Object.fromEntries(JSON.parse(file('airports.json')).map(([code, , , lat, lon]) => [code, { lat, lon }]));
const meta = JSON.parse(file('data/meta.json')), depart = new Date(Date.parse(meta.run) + 12 * 36e5);
const total = [0, 0, 0, 0];
console.log('model run', meta.run, 'takeoff', depart.toISOString());
for (const route of ['JFK-LHR', 'LAX-JFK', 'DEN-ORD', 'ATL-MCO', 'SEA-SFO', 'FRA-LIS', 'LHR-DXB', 'HND-LAX', 'SIN-SYD', 'GRU-MIA']) {
  const [a, b] = route.split('-').map((c) => airports[c]);
  const f = await forecast(a, b, depart, meta, async (n) => gunzipSync(file(`data/${n}.gz`)));
  f.samples.forEach((s) => total[s.level]++);
  console.log(route, `${f.total} min`, headline(f), f.patches.map((p) => `${p.start}-${p.end} ${WORDS[p.level]}${p.peak > p.level ? `, ${WORDS[p.peak]} at ${p.peakAt} for ${p.peakFor}` : ''}${p.storm ? ' +storm' : ''}`).join('; '), `gusts ${f.takeoff.toFixed(0)}/${f.landing.toFixed(0)} m/s`);
}
console.log('minutes calm / possible / likely / strong:', total.map((n) => n * 5).join(' / '));
