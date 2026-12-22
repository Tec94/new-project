import { CASTS, factsFor } from './casts.js';
import { chatPrompt, watchPrompt, readShow, cleanShow, addEpisode, needsCare } from './show.js';

const CHAT = '@cf/google/gemma-4-26b-a4b-it';
const EAR = '@cf/openai/whisper-large-v3-turbo';

// Cloudflare gives 10,000 free neurons a day. On a paid plan it bills past that, so we stop ourselves.
// Imports stop earlier than chat, so a rush of imports cannot silence the casts.
const DAY_CAP = 8000;
const IMPORT_CAP = 5000;
const COST = { chat: 30, watch: 150, listen: 25 }; // reserved before a call, corrected after it
const PER_DAY = { chat: 150, watch: 8, listen: 24, link: 20, event: 300 }; // per network address
const EVENTS = ['visit', 'open', 'text', 'next', 'import_open', 'import_done', 'import_fail', 'import_text'];

const today = () => new Date().toISOString().slice(0, 10);
const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const fail = (status, error) => json({ error }, status);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function hash(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Counts one use. False when this address is over its limit for today. The address itself is never stored. */
async function allowed(req, env, kind) {
  const who = await hash(`${today()}|${env.STATS_KEY ?? ''}|${req.headers.get('cf-connecting-ip') ?? ''}`);
  const row = await env.DB.prepare(
    'INSERT INTO hits (day, who, kind, n) VALUES (?1, ?2, ?3, 1) ON CONFLICT (day, who, kind) DO UPDATE SET n = n + 1 RETURNING n',
  ).bind(today(), who, kind).first();
  return row.n <= PER_DAY[kind];
}

/** Runs a model inside the daily budget. Returns null when the budget is used up. */
async function runAI(env, kind, model, input, neurons) {
  const day = today();
  const add = (n, cap) => env.DB.prepare(
    'INSERT INTO budget (day, neurons) VALUES (?1, ?2) ON CONFLICT (day) DO UPDATE SET neurons = neurons + ?2 WHERE neurons + ?2 <= ?3 RETURNING neurons',
  ).bind(day, n, cap).first();
  if (!(await add(COST[kind], kind === 'chat' ? DAY_CAP : IMPORT_CAP))) return null;
  const out = await env.AI.run(model, input); // on an error the reservation stays: a failed call may still be billed
  await add(Math.ceil(neurons(out)) - COST[kind], 1e9);
  return out;
}
const textNeurons = (out) => {
  const u = out.usage;
  return u ? u.prompt_tokens * 0.009091 + u.completion_tokens * 0.027273 : 0;
};
const textOf = (out) => out.choices?.[0]?.message?.content ?? out.response ?? '';
const gemma = (messages, max) => ({
  messages, max_completion_tokens: max, temperature: 0.8, chat_template_kwargs: { enable_thinking: false },
});

const SLEEPING = 'The cast is asleep. Too many people texted today. Come back tomorrow.';

async function chat(req, env) {
  const b = await req.json();
  const msgs = (Array.isArray(b.msgs) ? b.msgs : []).slice(-12)
    .map((m) => ({ role: m?.me ? 'user' : 'assistant', content: str(m?.text, 500) })).filter((m) => m.content);
  if (msgs.at(-1)?.role !== 'user') return fail(400, 'Send a message first.');
  // Models expect the user to speak first. The character's opener is part of the prompt instead.
  const opener = msgs[0].role === 'assistant' ? msgs.shift().content : '';

  let who;
  if (b.show) {
    const show = cleanShow(b.show);
    const c = show?.chars[Number(b.who)];
    if (c) who = { ...c, title: show.title };
  } else {
    const cast = Object.hasOwn(CASTS, b.cast) ? CASTS[b.cast] : null;
    if (cast && Object.hasOwn(cast.chars, b.who)) {
      const ep = Math.min(Math.max(1, Number(b.ep) | 0), cast.released);
      who = { ...cast.chars[b.who], title: cast.title, facts: factsFor(cast, b.who, ep), cast: Object.values(cast.chars).map((c) => c.name) };
    }
  }
  if (!who) return fail(404, 'No such character.');
  if (needsCare(msgs.at(-1).content)) return json({ care: true });
  if (!(await allowed(req, env, 'chat'))) return fail(429, 'That is a lot of texting for one day. Come back tomorrow.');

  const out = await runAI(env, 'chat', CHAT, gemma([{ role: 'system', content: chatPrompt(who, opener) }, ...msgs], 160), textNeurons);
  if (!out) return fail(503, SLEEPING);
  const text = textOf(out).replace(/[*_]{1,2}([^*_]+)[*_]{1,2}/g, '$1').trim();
  return text ? json({ text }) : fail(502, 'No reply. Try again.');
}

async function listen(req, env) {
  const audio = await req.text();
  if (!audio || audio.length > 1_500_000 || !/^[A-Za-z0-9+/=]+$/.test(audio.slice(0, 200))) return fail(400, 'Bad sound data.');
  if (!(await allowed(req, env, 'listen'))) return fail(429, 'You reached the import limit for today.');
  const out = await runAI(env, 'listen', EAR, { audio }, () => COST.listen);
  if (!out) return fail(503, 'Imports are full for today. Come back tomorrow.');
  return json({ segments: (out.segments ?? []).map((s) => ({ at: s.start, text: str(s.text, 400) })), text: str(out.text, 2000) });
}

async function watch(req, env) {
  const b = await req.json();
  const sheets = (Array.isArray(b.sheets) ? b.sheets : []).slice(0, 6)
    .filter((s) => typeof s === 'string' && s.startsWith('data:image/jpeg;base64,') && s.length < 400_000);
  const note = str(b.note, 1500);
  if (!sheets.length && note.length < 40) return fail(400, 'Add a video, or write a few sentences about what happens.');
  if (!(await allowed(req, env, 'watch'))) return fail(429, 'You reached the import limit for today.');
  const show = b.show ? cleanShow(b.show) : null;
  const content = [
    { type: 'text', text: watchPrompt({ transcript: str(b.transcript, 5000), note, show, sheets: sheets.length }) },
    ...sheets.map((url) => ({ type: 'image_url', image_url: { url } })),
  ];
  const out = await runAI(env, 'watch', CHAT, { ...gemma([{ role: 'user', content }], 1800), temperature: 0.2 }, textNeurons);
  if (!out) return fail(503, 'Imports are full for today. Come back tomorrow.');
  const seen = readShow(textOf(out));
  if (seen.error) return fail(422, seen.error);
  return json({ show: addEpisode(show, seen.show) });
}

const PLAYERS = [
  { re: /^(www\.|m\.|vm\.|vt\.)?tiktok\.com$/, oembed: 'https://www.tiktok.com/oembed?url=' },
  { re: /^((www\.|m\.)?youtube\.com|youtu\.be)$/, oembed: 'https://www.youtube.com/oembed?format=json&url=' },
  { re: /^(www\.)?instagram\.com$/, oembed: null }, // Instagram's version needs an approved Meta app
];

async function link(req, env) {
  const b = await req.json();
  let url;
  try { url = new URL(str(b.url, 500)); } catch { return fail(400, 'That is not a link.'); }
  const player = url.protocol === 'https:' && PLAYERS.find((p) => p.re.test(url.hostname));
  if (!player) return fail(400, 'Paste a TikTok, YouTube or Instagram link.');
  if (!(await allowed(req, env, 'link'))) return fail(429, 'Too many links for one day.');
  // Only the public preview (title and creator). The video itself is never downloaded.
  let info = {};
  if (player.oembed) {
    const r = await fetch(player.oembed + encodeURIComponent(url.href), { signal: AbortSignal.timeout(5000) }).catch(() => null);
    if (r?.ok) info = await r.json().catch(() => ({}));
  }
  // TikTok's preview can come back without a name, but a full link holds the creator's handle.
  const author = str(info.author_name, 100) || (url.pathname.match(/^\/(@[\w.-]{1,40})\//)?.[1] ?? '');
  await env.DB.prepare('INSERT OR IGNORE INTO links (at, visitor, url, author) VALUES (?1, ?2, ?3, ?4)')
    .bind(new Date().toISOString(), str(b.v, 40), url.origin + url.pathname + (url.searchParams.has('v') ? `?v=${url.searchParams.get('v')}` : ''), author).run();
  return json({ title: str(info.title, 200), author });
}

async function event(req, env) {
  const b = await req.json();
  if (!EVENTS.includes(b.type)) return fail(400, 'Unknown event.');
  if (!(await allowed(req, env, 'event'))) return json({});
  await env.DB.prepare('INSERT INTO events (at, visitor, type, cast_id, ep) VALUES (?1, ?2, ?3, ?4, ?5)')
    .bind(new Date().toISOString(), str(b.v, 40), b.type, Object.hasOwn(CASTS, b.cast) ? b.cast : null, Number(b.ep) | 0).run();
  return json({});
}

async function stats(url, env) {
  if (!env.STATS_KEY || url.searchParams.get('key') !== env.STATS_KEY) return fail(404, 'Not found.');
  const all = async (sql) => (await env.DB.prepare(sql).all()).results;
  const [people, links, creators, budget] = await Promise.all([
    all("SELECT coalesce(cast_id, '-') AS cast_id, type, COUNT(DISTINCT visitor) AS people, COUNT(*) AS times FROM events GROUP BY 1, 2 ORDER BY 1, 2"),
    all('SELECT COUNT(DISTINCT visitor) AS people, COUNT(*) AS links FROM links'),
    all('SELECT author, COUNT(DISTINCT visitor) AS people FROM links GROUP BY author ORDER BY people DESC LIMIT 20'),
    all('SELECT day, neurons FROM budget ORDER BY day DESC LIMIT 14'),
  ]);
  return json({ people, links: links[0], creators, budget });
}

/** What the page may know: no personas, no facts, nothing unreleased. */
const publicCasts = () => Object.fromEntries(Object.entries(CASTS).map(([id, c]) => [id, {
  title: c.title, line: c.line,
  chars: Object.fromEntries(Object.entries(c.chars).map(([k, v]) => [k, { name: v.name, opener: v.opener }])),
  episodes: c.episodes.slice(0, c.released).map((e) => ({ title: e.title, cta: e.cta, lead: e.lead })),
}]));

const POST = { '/api/chat': chat, '/api/listen': listen, '/api/watch': watch, '/api/link': link, '/api/event': event };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (req.method === 'GET' && url.pathname === '/api/casts') return json(publicCasts());
      if (req.method === 'GET' && url.pathname === '/api/stats') return await stats(url, env);
      if (req.method === 'POST' && POST[url.pathname]) {
        if (Number(req.headers.get('content-length')) > 2_500_000) return fail(413, 'Too large.');
        return await POST[url.pathname](req, env);
      }
      return fail(404, 'Not found.');
    } catch (e) {
      if (e instanceof SyntaxError) return fail(400, 'Bad request.');
      console.error(url.pathname, e.message); // never log bodies: they hold private messages
      return fail(502, 'Something broke. Try again.');
    }
  },
};
