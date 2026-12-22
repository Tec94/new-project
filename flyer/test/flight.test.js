import test from 'node:test';
import assert from 'node:assert/strict';
import { atAirport, along, duration, forecast, headline, km, minutesFor, patches, read } from '../public/flight.js';

const JFK = { lat: 40.64, lon: -73.78 }, LHR = { lat: 51.47, lon: -0.46 }, HND = { lat: 35.55, lon: 139.78 }, LAX = { lat: 33.94, lon: -118.41 };
const SIZE = 361 * 720;
const maps = (fill = {}) => { const b = new Uint8Array(3 * SIZE); for (const [m, v] of Object.entries(fill)) b.fill(v, m * SIZE, (+m + 1) * SIZE); return b; };
const meta = { run: '2026-12-22T06:00:00+00:00', hours: [3, 6, 9, 12, 15, 18, 21, 24] };

test('reads a clock time at the airport, also in summer time', () => {
  assert.equal(atAirport('2026-12-24', '18:30', 'America/New_York').toISOString(), '2026-12-24T23:30:00.000Z');
  assert.equal(atAirport('2026-07-01', '09:00', 'Europe/London').toISOString(), '2026-07-01T08:00:00.000Z');
  assert.equal(atAirport('2026-03-08', '03:30', 'America/New_York').toISOString(), '2026-03-08T07:30:00.000Z');
});

test('knows the distance, the time and the path, also across the date line', () => {
  assert.ok(Math.abs(km(JFK, LHR) - 5540) < 30);
  assert.ok(minutesFor(JFK, LHR) > 390 && minutesFor(JFK, LHR) < 440);
  assert.ok(along(JFK, LHR, 0.5).lat > 52);
  assert.ok(Math.abs(along(HND, LAX, 0.5).lon) > 150);
});

test('reads between grid points and across longitude 0', () => {
  const b = maps(); b[180 * 720 + 719] = 10; b[180 * 720] = 20;
  assert.equal(read(b, 0, { lat: 0, lon: -0.25 }), 15);
  assert.equal(read(b, 0, { lat: 0, lon: 359.5 }), 10);
  assert.equal(read(maps({ 1: 7 }), 1, { lat: -90, lon: 180 }), 7);
});

test('still air is smooth and rough air is only counted at cruise height', async () => {
  const go = (m) => forecast(JFK, LHR, new Date('2026-12-22T12:00Z'), meta, async () => m);
  const calm = await go(maps({ 1: 20 }));
  assert.deepEqual([calm.patches.length, headline(calm), calm.landing], [0, 'Looks calm.', 5]);
  const bad = await go(maps({ 0: 90 }));
  assert.deepEqual([bad.patches.length, bad.patches[0].level, bad.patches[0].start, bad.samples.at(-1).level], [1, 2, 20, 0]);
  const storm = await go(maps({ 2: 40 }));
  assert.equal(storm.patches[0].storm, true);
});

test('says nothing about a flight outside the forecast', async () => {
  for (const at of ['2026-12-22T04:00Z', '2026-12-23T03:00Z', '2026-12-30T12:00Z']) {
    assert.equal(await forecast(JFK, LHR, new Date(at), meta, async () => maps()), null);
  }
});

test('joins neighbours and names the strongest part apart', () => {
  const s = [0, 1, 3, 1, 0, 1, 0, 0, 1].map((level, i) => ({ minute: i * 5, level, storm: false }));
  assert.deepEqual(patches(s).map((p) => [p.start, p.end, p.level, p.peak, p.peakAt, p.peakFor]), [[5, 30, 1, 3, 10, 5], [40, 45, 1, 1, 40, 5]]);
  assert.equal(duration(60), '1\u00a0h'); assert.equal(duration(95), '1\u00a0h\u00a035\u00a0min');
});
