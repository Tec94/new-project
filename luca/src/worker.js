// Counts the steps of the sale per day. No visitor, no address, no cookie. The game itself is static and never needs this.
const TYPES = ['visit', 'ask', 'back', 'start', 'table', 'pay', 'paid', 'end', 'ig', 'tt'];

async function count(req, env) {
  const { value } = (await req.body?.getReader().read()) ?? {}; // the first piece only, so nobody can fill the memory
  const type = new TextDecoder().decode(value);
  if (!TYPES.includes(type)) return new Response(null, { status: 400 });
  // shortcut: anybody can send made-up counts. Compare `paid` with the sales in Stripe, which are the number that decides.
  await env.DB.prepare('INSERT INTO counts (day, type, n) VALUES (?1, ?2, 1) ON CONFLICT (day, type) DO UPDATE SET n = n + 1').bind(new Date().toISOString().slice(0, 10), type).run();
  return new Response(null, { status: 204 });
}

async function stats(url, env) {
  if (!env.STATS_KEY || url.searchParams.get('key') !== env.STATS_KEY) return new Response(null, { status: 404 });
  const { results } = await env.DB.prepare('SELECT day, type, n FROM counts ORDER BY day').all();
  const sum = (rows) => Object.fromEntries(TYPES.map((t) => [t, rows.filter((r) => r.type === t).reduce((a, r) => a + r.n, 0)]));
  return Response.json({ total: sum(results), days: Object.fromEntries([...new Set(results.map((r) => r.day))].map((d) => [d, sum(results.filter((r) => r.day === d))])) }, { headers: { 'cache-control': 'no-store' } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'POST' && url.pathname === '/api/count') return count(req, env);
    if (req.method === 'GET' && url.pathname === '/api/stats') return stats(url, env);
    return new Response(null, { status: 404 });
  },
};
