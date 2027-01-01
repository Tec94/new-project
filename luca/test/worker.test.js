import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';

const sql = new DatabaseSync(':memory:');
sql.exec(readFileSync(new URL('../migrations/0001_counts.sql', import.meta.url), 'utf8'));
const wrap = (s, args = []) => ({ bind: (...a) => wrap(s, a), run: async () => s.run(...args), all: async () => ({ results: s.all(...args) }) });
const env = { STATS_KEY: 'k', DB: { prepare: (q) => wrap(sql.prepare(q)) } };
const call = (path, body) => worker.fetch(new Request(`https://x.test${path}`, body === undefined ? {} : { method: 'POST', body }), env);

test('counts the steps of the sale, and shows them only with the key', async () => {
  for (const t of ['visit', 'visit', 'pay']) assert.equal((await call('/api/count', t)).status, 204);
  assert.equal((await call('/api/count', 'nonsense')).status, 400);
  assert.equal((await call('/api/count')).status, 404);
  let pieces = 0;
  const endless = new ReadableStream({ pull: (c) => { pieces++; c.enqueue(new Uint8Array(1000)); } });
  const big = new Request('https://x.test/api/count', { method: 'POST', body: endless, duplex: 'half' });
  assert.equal((await worker.fetch(big, env)).status, 400);
  assert.ok(pieces < 5, 'it does not read a large body to the end');
  assert.equal((await call('/api/stats')).status, 404);
  assert.equal((await call('/api/stats?key=wrong')).status, 404);
  const { total, days } = await (await call('/api/stats?key=k')).json();
  assert.deepEqual(total, { visit: 2, ask: 0, back: 0, start: 0, table: 0, pay: 1, paid: 0, end: 0, ig: 0, tt: 0 });
  assert.equal(Object.values(days)[0].visit, 2);
});

test('sends a recording in parts, because an iPhone plays no other', async () => {
  const ASSETS = { fetch: async (r) => (r.headers.has('range') ? assert.fail('the static files ignore parts') : r.url.endsWith('/note.mp3') ? new Response('0123456789', { headers: { 'content-type': 'audio/mpeg', 'content-length': '10' } }) : new Response(null, { status: 404 })) };
  const get = async (range, file = 'note') => { const r = await worker.fetch(new Request(`https://x.test/audio/${file}.mp3`, range ? { headers: { range } } : {}), { ASSETS }); return [r.status, await r.text(), r.headers.get('content-range')]; };
  assert.deepEqual(await get('bytes=0-1'), [206, '01', 'bytes 0-1/10']);
  assert.deepEqual(await get('bytes=0-'), [206, '0123456789', 'bytes 0-9/10']);
  assert.deepEqual(await get('bytes=8-99'), [206, '89', 'bytes 8-9/10']);
  assert.deepEqual(await get('bytes=-3'), [206, '789', 'bytes 7-9/10']);
  assert.deepEqual(await get('bytes=10-'), [416, '', 'bytes */10']);
  for (const all of [undefined, 'bytes=-', 'bytes=0-1,4-5']) assert.deepEqual(await get(all), [200, '0123456789', null]);
  assert.equal((await get('bytes=0-1', 'nothing'))[0], 404);
  assert.equal((await worker.fetch(new Request('https://x.test/audio/note.mp3', { method: 'HEAD' }), { ASSETS })).status, 200);
});
