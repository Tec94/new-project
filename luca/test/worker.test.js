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
