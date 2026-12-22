import { readFrames, readSound } from './video.js';

const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');

// Everything personal stays here: the visitor's chats and imported shows live in this browser only.
const store = {
  get: (k, or) => { try { return JSON.parse(localStorage.getItem(k)) ?? or; } catch { return or; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: works without memory */ } },
};
const visitor = store.get('v', null) ?? crypto.randomUUID();
store.set('v', visitor);

/** Tiny element builder. Text goes in as text, never as HTML: model output and imported names are untrusted. */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k.startsWith('aria-')) el.setAttribute(k, v); // needs "true" and "false" spelled out
    else if (v !== undefined && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

async function api(path, body) {
  let r;
  try {
    r = await fetch(`/api/${path}`, body === undefined ? {} : { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
  } catch { throw new Error('No connection. Try again.'); }
  const j = await r.json().catch(() => ({ error: 'Something broke. Try again.' }));
  if (!r.ok) throw new Error(j.error);
  return j;
}
const track = (type, cast, ep) => { api('event', { v: visitor, type, cast, ep }).catch(() => {}); };

const casts = await api('casts').catch(() => ({}));
const shows = () => store.get('shows', []);

const face = (c) => (c.img ? h('img', { class: 'face', src: c.img, alt: '' }) : h('span', { class: 'face', 'aria-hidden': true }, c.name[0]));

/** One shape for our casts and for imported shows, so there is one chat screen. */
function openShow(id) {
  if (Object.hasOwn(casts, id)) {
    const c = casts[id];
    return { id, title: c.title, eps: c.episodes, lead: c.episodes.at(-1).lead,
      chars: Object.fromEntries(Object.entries(c.chars).map(([k, v]) => [k, { ...v, img: `img/${k}.jpg` }])),
      ask: (who, ep, msgs) => ({ cast: id, who, ep, msgs }) };
  }
  const s = shows().find((x) => x.id === id);
  return s && { id, title: s.title, own: true, lead: '0', chars: Object.fromEntries(s.chars.map((c, i) => [i, c])),
    ask: (who, _, msgs) => ({ show: { title: s.title, chars: s.chars }, who, msgs }) };
}

// ---------- Screens. The address after # says which one: #shelf, #shelf/rico, #import, #import/<id> ----------
function route() {
  const [a, b] = location.hash.slice(1).split('/').map(decodeURIComponent);
  const show = a && a !== 'import' ? openShow(a) : null;
  document.body.dataset.cast = Object.hasOwn(casts, a) ? a : '';
  document.title = show ? `${show.title} · Text the cast` : 'Text the cast';
  if (a === 'import') importScreen(b);
  else if (show) chatScreen(show, Object.hasOwn(show.chars, b ?? '') ? b : show.lead);
  else homeScreen();
}

function homeScreen() {
  const mine = shows();
  app.replaceChildren(h('div', { class: 'home' },
    h('header', {}, h('h1', {}, 'Text the one who has no idea.'), h('p', { class: 'soft' }, 'Tiny AI soaps. Watch the clip, then text a character. They know only what they saw.')),
    Object.keys(casts).length ? null : h('p', { class: 'error' }, 'The casts did not load. Refresh the page.'),
    h('div', { class: 'cards' }, Object.entries(casts).map(([id, c]) => h('a', { class: 'card', href: `#${id}`, 'data-cast': id },
      h('img', { src: `img/${id}.jpg`, alt: '' }), h('span', {}, h('b', {}, c.title), c.line, h('em', {}, c.episodes.at(-1).cta))))),
    h('section', { class: 'own' }, h('h2', {}, 'Text the cast of another show'),
      h('p', { class: 'soft' }, 'Found an animated or AI soap you love? Bring the clip and text its characters.'),
      mine.length ? h('ul', {}, mine.map((s) => h('li', {}, h('button', { class: 'pill', onclick: () => { location.hash = s.id; } }, s.title)))) : null,
      h('button', { class: 'main', onclick: () => { location.hash = 'import'; } }, 'Bring a show')),
    h('details', {}, h('summary', {}, 'What happens to my texts?'),
      h('p', {}, 'Your chats stay in this browser. Each message is sent to an AI service to write the reply, and we do not keep it. We count visits and taps with a random number, and we keep the links people paste. Do not text anything private.'),
      h('button', { class: 'quiet', onclick: () => { localStorage.clear(); location.hash = ''; location.reload(); } }, 'Delete my chats and shows'))));
}

function chatScreen(show, who) {
  const c = show.chars[who], key = `chat:${show.id}:${who}`;
  const state = store.get(key, null) ?? { msgs: [{ me: false, text: c.opener }], ep: show.eps?.length };
  if (show.eps) state.ep = Math.min(state.ep, show.eps.length);
  const save = () => store.set(key, { ...state, msgs: state.msgs.slice(-60) });
  track('open', show.id, state.ep);

  const log = h('div', { class: 'log', role: 'log', 'aria-label': `Chat with ${c.name}` });
  const add = (el) => { log.append(el); log.scrollTop = log.scrollHeight; return el; };
  const bubble = (m) => add(m.note ? h('p', { class: 'note' }, m.text) : h('div', { class: `msg ${m.me ? 'me' : 'them'}` }, m.text));

  const setEp = (n) => {
    if (n === state.ep) return;
    state.ep = n;
    const m = { note: true, text: `${c.name} has now lived through episode ${n}: ${show.eps[n - 1].title}` };
    state.msgs.push(m); bubble(m); save(); track('next', show.id, n);
    eps.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', i + 1 === n));
  };
  const eps = show.eps
    ? h('div', { class: 'eps', role: 'group', 'aria-label': `How much ${c.name} has lived through` }, show.eps.map((e, i) => h('button', { 'aria-pressed': i + 1 === state.ep, onclick: () => setEp(i + 1) }, `Ep ${i + 1}: ${e.title}`)))
    : h('div', { class: 'eps' }, h('button', { onclick: () => { location.hash = `import/${show.id}`; } }, '+ Add the next episode'));

  const input = h('input', { name: 'text', maxlength: 500, autocomplete: 'off', placeholder: `Text ${c.name}`, 'aria-label': `Text ${c.name}`, enterkeyhint: 'send' });
  let busy = false;
  const send = async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;
    busy = true; input.value = '';
    const mine = { me: true, text };
    state.msgs.push(mine); const el = bubble(mine); save();
    const dots = add(h('div', { class: 'msg them dots', 'aria-label': `${c.name} is typing` }, h('i'), h('i'), h('i')));
    try {
      const r = await api('chat', show.ask(who, state.ep, state.msgs.filter((m) => !m.note).slice(-12)));
      dots.remove();
      if (r.care) add(care());
      else {
        const m = { me: false, text: r.text };
        state.msgs.push(m); bubble(m); save();
        track(show.own ? 'import_text' : 'text', show.id, state.ep);
        if (!show.own && state.msgs.filter((x) => x.me).length === 4) add(h('p', { class: 'note' }, 'Whose show should we do next? ', h('button', { onclick: () => { location.hash = 'import'; } }, 'Paste a link')));
      }
    } catch (err) {
      dots.remove(); el.remove();
      state.msgs.splice(state.msgs.indexOf(mine), 1); save();
      if (!input.value) input.value = text; // nothing typed is lost
      add(h('p', { class: 'note', role: 'alert' }, err.message));
    }
    busy = false; input.focus();
  };

  app.replaceChildren(h('div', { class: 'chat' },
    h('header', { class: 'top' },
      h('div', { class: 'who' }, h('button', { class: 'back', 'aria-label': 'All shows', onclick: () => { location.hash = ''; } }, '‹'),
        h('div', {}, h('h1', {}, c.name), h('p', { class: 'soft' }, `AI character · ${show.title}`)),
        h('div', { class: 'faces' }, Object.entries(show.chars).slice(0, 4).map(([k, v]) => h('button', { 'aria-pressed': k === who, 'aria-label': `Text ${v.name}`, onclick: () => { location.replace(`#${show.id}/${k}`); } }, face(v))))),
      eps),
    log, h('form', { class: 'send', onsubmit: send }, input, h('button', { 'aria-label': 'Send' }, '↑'))));
  state.msgs.forEach(bubble);
}

const care = () => h('div', { class: 'care', role: 'alert' },
  h('p', {}, "Stepping out of the story for a second. That sounds really heavy, and you deserve a real person for it, not an AI character. Please reach out to someone you trust or a free helpline now."),
  h('p', {}, h('a', { href: 'https://findahelpline.com', target: '_blank', rel: 'noopener' }, 'Find a free helpline in your country'), '. If you are in danger, call your local emergency number.'));

function importScreen(id) {
  const old = id ? shows().find((s) => s.id === id) : null;
  track('import_open');
  const found = h('p', { class: 'soft', 'aria-live': 'polite' });
  const status = h('p', { 'aria-live': 'polite' });
  const url = h('input', { type: 'url', inputmode: 'url', placeholder: 'https://www.tiktok.com/…' });
  const file = h('input', { type: 'file', accept: 'video/*' });
  const note = h('textarea', { maxlength: 1500, placeholder: 'Mango kisses Kiwi in the pool. Banana sees it from the window and says nothing.' });
  const go = h('button', { class: 'main' }, old ? 'Add this episode' : 'Meet the cast');

  let sent = '';
  const checkLink = async () => {
    const u = url.value.trim();
    if (!u || u === sent) return;
    sent = u;
    try {
      const r = await api('link', { v: visitor, url: u });
      found.className = 'found';
      found.textContent = r.title || r.author ? `Found it: ${r.title || 'a clip'}${r.author ? ` by ${r.author}` : ''}` : 'Link saved.';
    } catch (e) { sent = ''; found.className = 'error'; found.textContent = e.message; }
  };
  url.addEventListener('change', checkLink);
  url.addEventListener('paste', () => setTimeout(checkLink));

  const submit = async (e) => {
    e.preventDefault();
    const f = file.files[0], text = note.value.trim();
    status.className = '';
    if (!f && text.length < 40) { status.className = 'error'; status.textContent = 'Add the video, or write a few sentences about what happens.'; return; }
    go.disabled = true;
    try {
      let sheets = [], transcript = '';
      if (f) {
        status.textContent = 'Watching your video…';
        sheets = await readFrames(f, (p) => { status.textContent = `Watching your video… ${Math.round(p * 100)}%`; });
        status.textContent = 'Listening to who says what…';
        const parts = await Promise.all((await readSound(f)).map(async (s) => {
          const r = await api('listen', s.audio);
          return (r.segments.length ? r.segments : [{ at: 0, text: r.text }]).map((x) => `[${(s.at + x.at).toFixed(1)}s] ${x.text}`);
        }));
        transcript = parts.flat().join('\n');
      }
      status.textContent = 'Working out who knows what…';
      const { show } = await api('watch', { sheets, transcript, note: text, show: old ? { title: old.title, chars: old.chars } : undefined });
      const saved = { ...show, id: old?.id ?? `own-${crypto.randomUUID().slice(0, 8)}` };
      store.set('shows', [saved, ...shows().filter((s) => s.id !== saved.id)].slice(0, 10));
      // Characters who already have a chat text first after a new episode.
      if (old) saved.chars.forEach((c, i) => {
        const chat = store.get(`chat:${saved.id}:${i}`, null);
        if (chat) store.set(`chat:${saved.id}:${i}`, { ...chat, msgs: [...chat.msgs, { note: true, text: `${c.name} has now lived through the new episode` }, { me: false, text: c.opener }] });
      });
      track('import_done');
      castScreen(saved);
    } catch (err) {
      track('import_fail');
      status.className = 'error'; status.textContent = err.message; go.disabled = false;
    }
  };

  app.replaceChildren(h('div', { class: 'import' },
    h('div', {}, h('button', { class: 'back', 'aria-label': 'Back', onclick: () => { location.hash = old ? old.id : ''; } }, '‹')),
    h('header', { class: 'field' }, h('h1', {}, old ? `Next episode of ${old.title}` : 'Bring a show'),
      h('p', { class: 'soft' }, old ? 'The characters you know learn only what they see in this one.' : 'Animated and AI shows only. No real people.')),
    h('form', { onsubmit: submit },
      h('label', {}, '1. Paste the link', url, found),
      h('label', {}, '2. Add the video', h('span', { class: 'soft' }, 'TikTok, YouTube and Instagram do not let us open their videos. Screen record the clip and pick it here. It stays on your phone: only small pictures and the sound are sent to the AI. First 90 seconds.'), file),
      h('label', {}, 'Or say what happens', h('span', { class: 'soft' }, 'Who is there, what they do, who sees it. Also helps when the video is hard to follow.'), note),
      go, status)));
}

function castScreen(show) {
  app.replaceChildren(h('div', { class: 'import' },
    h('header', { class: 'field' }, h('h1', { tabindex: -1 }, show.title), h('p', { class: 'soft' }, 'Who do you want to text? Each one knows only what they saw.')),
    h('ul', { class: 'people' }, show.chars.map((c, i) => h('li', {}, h('button', { onclick: () => { location.hash = `${show.id}/${i}`; } }, face(c), h('span', {}, h('b', {}, c.name), h('span', { class: 'soft' }, c.look)))))),
    h('p', { class: 'soft' }, 'AI guesses who said what, so it can be wrong. You can add the next episode from the chat.')));
  $('h1').focus();
}

// ---------- Start ----------
track('visit', location.hash.slice(1).split('/')[0]);
addEventListener('hashchange', route);
route();
const gate = $('#gate');
if (!store.get('adult', false)) {
  gate.addEventListener('cancel', (e) => e.preventDefault());
  $('#enter').addEventListener('click', () => { store.set('adult', true); gate.close(); });
  gate.showModal();
}
