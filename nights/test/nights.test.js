import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';
import { parts, needsCare, nightOf, tonight } from '../public/note.js';

const here = (p) => new URL(`../${p}`, import.meta.url);

function makeEnv() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(here('migrations/0001_init.sql'), 'utf8'));
  const bound = (sql, args) => ({
    bind: (...a) => bound(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => db.prepare(sql).run(...args),
  });
  return { DB: { prepare: (sql) => bound(sql, []) }, STATS_KEY: 'k' };
}
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const send = (env, body) => worker.fetch(new Request('https://x.test/api/event', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), env);
const stats = async (env, key) => { const r = await worker.fetch(new Request(`https://x.test/api/stats?key=${key}`), env); return { status: r.status, ...(await r.json()) }; };

test('every answer leads to parts that exist, in a format that can be joined', () => {
  for (const goal of ['over', 'back']) for (const hard of ['phone', 'night', 'replay']) for (const p of parts({ goal, hard })) {
    const f = here(`public/audio/${p}.mp3`);
    assert.ok(existsSync(f), p);
    const b = readFileSync(f);
    assert.equal(b[0], 0xff, `${p} starts with sound, not with a header`);
    assert.ok(!b.subarray(0, 400).includes('Xing') && !b.subarray(0, 400).includes('Info'), `${p} does not claim its own length`);
  }
});

test('people are counted once per step, and the pass number comes from people', async () => {
  const env = makeEnv();
  for (const n of [1, 2, 3, 4, 5]) await send(env, { v: id(n), type: 'visit' });
  for (const type of ['visit', 'visit', 'made-over', 'made-back', 'made-over']) await send(env, { v: id(1), type });
  await send(env, { v: id(2), type: 'made-back' });
  const s = await stats(env, 'k');
  assert.equal(s.people.visit, 5);
  assert.equal(s.people['made-over'], 1);
  assert.equal(s.made_percent, 40, 'one person with two notes counts once');
});

test('bad events and a wrong key are refused', async () => {
  const env = makeEnv();
  for (const b of ['{broken', 'null', { v: id(1), type: 'other' }, { v: 'x', type: 'visit' }, { type: 'visit' }]) assert.equal((await send(env, b)).status, 400);
  assert.equal((await stats(env, 'wrong')).status, 404);
  assert.equal((await stats({ ...env, STATS_KEY: undefined }, 'undefined')).status, 404);
  assert.equal((await stats(env, 'k')).made_percent, null);
});

test('words about self-harm stop the note, heartbreak does not', () => {
  for (const t of ['I want to die', 'I don’t want to wake up', "I can't go on"]) assert.ok(needsCare(t), t);
  for (const t of ['I want him back', 'this is killing me', "can't live without him", 'I want to stop looking for his car']) assert.ok(!needsCare(t), t);
});

test('after midnight is still the same night', () => {
  assert.equal(nightOf(new Date(2026, 11, 23, 1, 0)), '2026-12-22');
  assert.equal(nightOf(new Date(2026, 11, 23, 22, 0)), '2026-12-23');
});

test('the night moves on with the first play, and counts as heard at the end', () => {
  assert.deepEqual(tonight({ nights: [] }, 'a'), { night: 1, heard: 0, sky: 0 });
  assert.deepEqual(tonight({ nights: ['a'] }, 'a'), { night: 1, heard: 0, sky: 1 });
  assert.deepEqual(tonight({ nights: ['a'], done: 'a' }, 'a'), { night: 1, heard: 1, sky: 1 });
  assert.deepEqual(tonight({ nights: ['a'], done: 'a' }, 'b'), { night: 2, heard: 1, sky: 1 });
  assert.deepEqual(tonight({ nights: [...'abcdefgh'] }, 'i'), { night: 7, heard: 7, sky: 7 });
});
