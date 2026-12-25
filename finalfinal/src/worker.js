import { sortPrompt, askPrompt, readSort, readQuestions } from './sort.js';

const MODEL = '@cf/google/gemma-4-26b-a4b-it';
// Cloudflare gives the whole account 10,000 free neurons a day. The soap in the folder above may use 8,000 of them.
const DAY_CAP = 1900;
const COST = 70; // reserved before a call, corrected after it
const PER_DAY = { sort: 10, ask: 15, link: 10, open: 200, answer: 30, event: 200 }; // per network address
const EVENTS = ['visit', 'example', 'copy', 'pay', 'client_open'];
const DAYS_KEPT = 30;
const MAX_CHAT = 12000;

const now = () => new Date().toISOString();
const today = () => now().slice(0, 10);
const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const fail = (status, error) => json({ error }, status);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v, n, max) => (Array.isArray(v) ? v : []).slice(0, n).map((i) => str(i, max)).filter(Boolean);
const picture = (v) => (typeof v === 'string' && v.length < 600_000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null);

async function hash(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Counts one use. False when this address is over its limit for today. The address itself is never stored. */
async function allowed(req, env, kind) {
  const who = await hash(`${today()}|${env.STATS_KEY ?? ''}|${req.headers.get('cf-connecting-ip') ?? ''}`);
  const row = await env.DB.prepare(
    'INSERT INTO hits (day, who, kind, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT (day, who, kind) DO UPDATE SET n = n + 1 RETURNING n',
  ).bind(today(), who, kind).first();
  return row.n <= PER_DAY[kind];
}

/** Runs the model inside the daily budget. Returns null when the budget is used up. */
async function runAI(env, content) {
  const day = today();
  const add = (n, cap) => env.DB.prepare(
    'INSERT INTO budget (day, neurons) VALUES (?1, ?2) ON CONFLICT (day) DO UPDATE SET neurons = neurons + ?2 WHERE neurons + ?2 <= ?3 RETURNING neurons',
  ).bind(day, n, cap).first();
  if (!(await add(COST, DAY_CAP))) return null;
  // On an error the reservation stays: a failed call may still be billed.
  const out = await env.AI.run(MODEL, { messages: [{ role: 'user', content }], max_completion_tokens: 2500, temperature: 0.1, chat_template_kwargs: { enable_thinking: false } });
  if (out.usage) await add(Math.ceil(out.usage.prompt_tokens * 0.009091 + out.usage.completion_tokens * 0.027273) - COST, 1e9);
  return out.choices?.[0]?.message?.content ?? out.response ?? '';
}

const count = (env, v, type) => (/^[0-9a-f-]{36}$/.test(v)
  ? env.DB.prepare('INSERT INTO events (at, visitor, type) VALUES (?1, ?2, ?3)').bind(now(), v, type).run() : null);

const FULL = 'The pigeon has sorted all it can today. Come back tomorrow.';
const GONE = 'This link does not exist, or it is older than 30 days.';

async function sort(b, req, env) {
  const chat = typeof b.chat === 'string' ? b.chat.trim() : '';
  if (chat.length < 40) return fail(400, 'Paste a bit more of the chat first.');
  if (chat.length > MAX_CHAT) return fail(413, `That is ${chat.length.toLocaleString('en')} characters. Paste the newest ${MAX_CHAT.toLocaleString('en')}.`);
  if (!(await allowed(req, env, 'sort'))) return fail(429, 'That is 10 chats today. Come back tomorrow.');
  const text = await runAI(env, sortPrompt(chat, str(b.closed, 1000)));
  if (text === null) return fail(503, FULL);
  const out = readSort(text, chat);
  if (!out) return fail(502, 'The sorting went wrong. Try again.');
  await count(env, b.v, 'sort');
  return json(out);
}

async function ask(b, req, env) {
  const image = picture(b.image);
  if (b.image && !image) return fail(400, 'That picture did not work. Try a smaller one.');
  const points = list(b.ask, 12, 300);
  if (!points.length && !image) return fail(400, 'Add a picture of the design, so there is something to ask about.');
  if (!(await allowed(req, env, 'ask'))) return fail(429, 'You reached the question limit for today.');
  const prompt = askPrompt({ ask: points, decided: list(b.decided, 40, 200), closed: str(b.closed, 1000), image });
  const text = await runAI(env, image ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: image } }] : prompt);
  if (text === null) return fail(503, FULL);
  const questions = readQuestions(text, image);
  if (!questions.length) return fail(502, 'No questions came back. Try again.');
  await count(env, b.v, 'ask');
  return json({ questions });
}

async function link(b, req, env) {
  const image = picture(b.image);
  if (b.image && !image) return fail(400, 'That picture did not work. Try a smaller one.');
  const questions = readQuestions(b.questions, image);
  if (!questions.length) return fail(400, 'Approve at least one question first.');
  if (!(await allowed(req, env, 'link'))) return fail(429, 'You reached the link limit for today.');
  const id = crypto.randomUUID().replaceAll('-', '');
  const key = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO links (id, key, at, body, image) VALUES (?1, ?2, ?3, ?4, ?5)')
    .bind(id, await hash(key), now(), JSON.stringify({ title: str(b.title, 60), questions }), image).run();
  await count(env, b.v, 'link');
  return json({ id, key });
}

const find = (env, id) => env.DB.prepare('SELECT * FROM links WHERE id = ?1 AND at >= ?2')
  .bind(str(id, 32), new Date(Date.now() - DAYS_KEPT * 864e5).toISOString()).first();

async function open(b, req, env) {
  if (!(await allowed(req, env, 'open'))) return fail(429, 'Too many tries today.');
  const row = await find(env, b.id);
  return row ? json({ ...JSON.parse(row.body), image: row.image, answered: !!row.answers }) : fail(404, GONE);
}

async function answer(b, req, env) {
  if (!(await allowed(req, env, 'answer'))) return fail(429, 'That is a lot of answers for one day.');
  const row = await find(env, b.id);
  if (!row) return fail(404, GONE);
  const { questions } = JSON.parse(row.body);
  const given = Array.isArray(b.answers) ? b.answers : [];
  const answers = questions.map(({ choices }, i) => ({
    pick: [...choices, 'Not sure'].includes(given[i]?.pick) ? given[i].pick : null, // only what was on the card
    note: str(given[i]?.note, 500),
  }));
  const note = str(b.note, 1000);
  if (!note && !answers.some((a) => a.pick || a.note)) return fail(400, 'Answer at least one question first.');
  // A second answer replaces the first: a change of heart is allowed.
  await env.DB.prepare('UPDATE links SET answers = ?2, answered_at = ?3 WHERE id = ?1').bind(row.id, JSON.stringify({ answers, note }), now()).run();
  return json({});
}

/** Only the browser that made the link has the key. */
async function mine(b, env) {
  const row = await find(env, b.id);
  return row && row.key === await hash(str(b.key, 40)) ? row : null;
}
async function answers(b, req, env) {
  const row = await mine(b, env);
  return row ? json({ ...(row.answers ? JSON.parse(row.answers) : { answers: null }), at: row.answered_at }) : fail(404, GONE);
}
async function unlink(b, req, env) {
  const row = await mine(b, env);
  if (!row) return fail(404, GONE);
  await env.DB.prepare('DELETE FROM links WHERE id = ?1').bind(row.id).run();
  return json({});
}

async function event(b, req, env) {
  if (!EVENTS.includes(b.type)) return fail(400, 'Unknown event.');
  if (await allowed(req, env, 'event')) await count(env, b.v, b.type);
  return json({});
}

async function stats(url, env) {
  if (!env.STATS_KEY || url.searchParams.get('key') !== env.STATS_KEY) return fail(404, 'Not found.');
  const all = async (sql) => (await env.DB.prepare(sql).all()).results;
  const [steps, again, links, budget] = await Promise.all([
    all('SELECT type, COUNT(DISTINCT visitor) AS people, COUNT(*) AS times FROM events GROUP BY type ORDER BY people DESC'),
    // The test: does someone sort a second chat, and do they come back on another day to do it?
    all("SELECT COUNT(*) AS sorted, SUM(n > 1) AS sorted_twice, SUM(days > 1) AS on_two_days FROM (SELECT COUNT(*) AS n, COUNT(DISTINCT substr(at, 1, 10)) AS days FROM events WHERE type = 'sort' GROUP BY visitor)"),
    all('SELECT COUNT(*) AS made, COUNT(answers) AS answered FROM links'),
    all('SELECT day, neurons FROM budget ORDER BY day DESC LIMIT 14'),
  ]);
  return json({ steps, again: again[0], links_last_30_days: links[0], budget });
}

const POST = { sort, ask, link, open, answer, answers, unlink, event };

export default {
  /** Every night: old links go, with their pictures and answers. So do the counts per address. */
  async scheduled(_, env) {
    await env.DB.prepare('DELETE FROM links WHERE at < ?1').bind(new Date(Date.now() - DAYS_KEPT * 864e5).toISOString()).run();
    await env.DB.prepare('DELETE FROM hits WHERE day < ?1').bind(today()).run();
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    const name = url.pathname.replace('/api/', '');
    try {
      if (req.method === 'GET' && name === 'stats') return await stats(url, env);
      if (req.method !== 'POST' || !Object.hasOwn(POST, name)) return fail(404, 'Not found.');
      const text = await req.text();
      if (text.length > 700_000) return fail(413, 'Too large.');
      const b = JSON.parse(text);
      return b && typeof b === 'object' ? await POST[name](b, req, env) : fail(400, 'Bad request.');
    } catch (e) {
      if (e instanceof SyntaxError) return fail(400, 'Bad request.');
      console.error(url.pathname, e.message); // never log bodies: they hold private chats
      return fail(502, 'Something broke. Try again.');
    }
  },
};
