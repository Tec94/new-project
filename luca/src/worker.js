// Counts the steps of the sale per day. No visitor, no address, no cookie. And it sends the recordings in parts.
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

// An iPhone plays sound only from a server that sends parts of a file, and the static files of Cloudflare do not.
// https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/#range-requests
async function recording(req, env) {
  const ask = new Request(req);
  ask.headers.delete('range');
  const whole = await env.ASSETS.fetch(ask);
  if (whole.status !== 200) return whole;
  const headers = new Headers(whole.headers), [, a, b] = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range')) ?? [];
  headers.set('accept-ranges', 'bytes');
  if (req.method !== 'GET' || (!a && !b)) return new Response(whole.body, { headers });
  const bytes = await whole.arrayBuffer(), size = bytes.byteLength;
  const from = a ? +a : Math.max(0, size - b), to = a && b ? Math.min(+b, size - 1) : size - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  headers.delete('content-length'); // the one of the whole file
  headers.set('content-range', `bytes ${from}-${to}/${size}`);
  return new Response(bytes.slice(from, to + 1), { status: 206, headers });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'POST' && url.pathname === '/api/count') return count(req, env);
    if (url.pathname.startsWith('/audio/')) return recording(req, env);
    if (req.method === 'GET' && url.pathname === '/api/stats') return stats(url, env);
    return new Response(null, { status: 404 });
  },
};
