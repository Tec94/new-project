// A stand-in for Cloudflare's bindings: the real SQL on an in-memory database, and a model you script.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function makeEnv(run, extra = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
  const bound = (sql, args) => ({
    bind: (...a) => bound(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => db.prepare(sql).run(...args),
  });
  return { calls: [], db, DB: { prepare: (sql) => bound(sql, []) }, AI: { run }, STATS_KEY: 'k', ...extra };
}

export const post = (path, body, ip = '1.1.1.1') => new Request(`https://x.test${path}`, {
  method: 'POST', headers: { 'cf-connecting-ip': ip }, body: typeof body === 'string' ? body : JSON.stringify(body),
});
