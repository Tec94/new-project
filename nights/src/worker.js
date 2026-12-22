// Counts the steps of the test. The page itself is static, and what visitors write never comes here.
const TYPES = ['visit', 'made-over', 'made-back', 'heard', 'price', 'tap', 'night2', 'night3', 'night4', 'night5', 'night6', 'night7'];
const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

async function event(req, env) {
  const { v, type } = (await req.json().catch(() => null)) ?? {};
  if (!TYPES.includes(type) || typeof v !== 'string' || !/^[0-9a-f-]{36}$/.test(v)) return json({ error: 'Unknown event.' }, 400);
  // One row per person and step. shortcut: made-up visitors can still inflate the numbers, add a limit per address if they look wrong.
  await env.DB.prepare('INSERT OR IGNORE INTO steps (visitor, type, at) VALUES (?1, ?2, ?3)').bind(v, type, new Date().toISOString()).run();
  return json({});
}

async function stats(url, env) {
  if (!env.STATS_KEY || url.searchParams.get('key') !== env.STATS_KEY) return json({ error: 'Not found.' }, 404);
  const { results } = await env.DB.prepare('SELECT type, COUNT(*) AS n FROM steps GROUP BY type').all();
  const people = Object.fromEntries(TYPES.map((t) => [t, results.find((r) => r.type === t)?.n ?? 0]));
  const made = (await env.DB.prepare("SELECT COUNT(DISTINCT visitor) AS n FROM steps WHERE type LIKE 'made-%'").first()).n;
  return json({ people, made_percent: people.visit ? Math.round((100 * made) / people.visit) : null }); // the test passes at 40
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'POST' && url.pathname === '/api/event') return event(req, env);
    if (req.method === 'GET' && url.pathname === '/api/stats') return stats(url, env);
    return json({ error: 'Not found.' }, 404);
  },
};
