import { el, icon, sprite, pigeon, store, api, count, design } from './ui.js';
import { leftOut, asText } from './text.js';
import { shine } from './shine.js';

const PILES = {
  do: { name: 'Do now', art: 'pencil', empty: 'Nothing to do. Enjoy it while it lasts.', about: 'Clear, and still wanted after the last message.' },
  ask: { name: 'Ask', art: 'bubble', empty: 'Nothing vague in this chat.', about: 'Too vague to act on, or nobody has decided yet.' },
  ok: { name: 'Needs OK', art: 'lock', empty: 'Nobody reopened anything.', about: 'New work, or something you already closed. Agree on it before you start.' },
  dropped: { name: 'Dropped', art: 'crumple', empty: 'No change of heart. Rare.', about: 'Replaced or cancelled later in the chat. Do not build these.' },
};
const main = document.getElementById('main');
const $ = (id) => document.getElementById(id);

let lists = [];
try { lists = JSON.parse(store.getItem('ff-lists')) ?? []; } catch { /* a broken save starts empty */ }
let current = lists[0]?.id;
let pile = 'do';
let fresh = false; // a new list arrives with a stagger, later views do not
const draft = { chat: '', closed: '' };
const list = () => lists.find((l) => l.id === current);

function save() {
  // Pictures are the heavy part. When the browser is full, the older ones go first.
  for (let i = lists.length; i >= 0; i--) {
    try { store.setItem('ff-lists', JSON.stringify(lists)); return; } catch { if (lists[i]) lists[i].image = null; }
  }
  toast('This browser is full, so your last change is not saved. Copy your list.');
}

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 4000);
}
const copy = async (text, said) => { try { await navigator.clipboard.writeText(text); toast(said); } catch { toast('Your browser blocked the copy. Select the text yourself.'); } };

const key = (text, onclick, { kind = '', art, ...rest } = {}) => el('button', { type: 'button', className: `key ${kind}`, onclick, ...rest }, art && icon(art), el('span', {}, text));

/** Shows the button as busy while `work` runs, and the error under it when it fails. */
async function busy(button, text, work) {
  if (button.classList.contains('busy')) return;
  const label = button.querySelector('span'), before = label.textContent;
  const error = button.parentElement.querySelector('.error');
  button.classList.add('busy'); button.setAttribute('aria-disabled', 'true'); label.textContent = text; error.textContent = '';
  button.shineGo?.();
  try { await work(); } catch (e) { error.textContent = e.message; }
  button.classList.remove('busy'); button.removeAttribute('aria-disabled'); label.textContent = before;
}
const errorLine = () => el('p', { className: 'error', role: 'alert' });

// ---------- the side ----------
function side() {
  const l = list(), view = here();
  const steps = [['new', 'New list', 'paste'], ['list', 'The list', 'list'], ['questions', 'Questions', 'ask']];
  $('nav').replaceChildren(...steps.map(([id, name, art]) => el('a', { href: `#${id}`, className: id === view ? 'on' : '', 'aria-current': id === view && 'page', 'aria-disabled': id !== 'new' && !l && 'true' },
    icon(art), el('span', {}, name), id === 'questions' && l?.reply && el('b', { className: 'badge' }, 'Answered'))));
  $('project').hidden = !l;
  if (!l) { $('lists').hidden = true; return; }
  const all = l.piles.do.length, done = l.piles.do.filter((i) => i.done).length;
  $('project').replaceChildren(sprite('letter'), el('span', { className: 'who' }, el('strong', {}, l.title), el('small', {}, el('i', { className: 'ring', style: `--p:${all ? done / all : 0}` }), `${done} of ${all} done`)), el('span', { className: 'chev', 'aria-hidden': 'true' }));
  $('lists').replaceChildren(...lists.map((x) => el('div', { className: x.id === current ? 'on' : '' },
    el('button', { type: 'button', onclick: () => { current = x.id; pile = 'do'; toggleLists(false); go('list'); } }, x.title),
    el('button', { type: 'button', className: 'plain', 'aria-label': `Delete ${x.title}`, onclick: () => remove(x) }, icon('trash')))));
}
const toggleLists = (open) => { $('lists').hidden = !open; $('project').setAttribute('aria-expanded', open); };
$('project').onclick = () => toggleLists($('lists').hidden);

/** Deleting waits a few seconds, so a slip can be undone without a question first. */
function remove(l) {
  const at = lists.indexOf(l);
  lists.splice(at, 1); save();
  if (current === l.id) current = lists[0]?.id;
  if (!lists.length) toggleLists(false);
  render();
  toast(`"${l.title}" deleted. `);
  $('toast').append(el('button', { type: 'button', onclick: () => { lists.splice(at, 0, l); current = l.id; save(); render(); toast('It is back.'); } }, 'Undo'));
}

// ---------- 1. paste ----------
async function example() {
  const e = await (await fetch('example.json')).json();
  const blob = await (await fetch('art/example.jpg')).blob();
  const image = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
  count('example');
  lists = lists.filter((l) => l.id !== 'example');
  add({ id: 'example', ...e, image, questions: e.questions.map((q) => ({ ...q, yes: false })) });
}
function add(l) {
  lists.unshift(l);
  current = l.id; pile = 'do'; fresh = true;
  save(); go('list');
}

function paste() {
  const chat = el('textarea', { id: 'chat', rows: 9, value: draft.chat, placeholder: 'Ana: love it!! can the button be terracotta\nTom: orange. trust me\nAna: ignore Tom. dark green, final final', oninput: () => { draft.chat = chat.value; } });
  const closed = el('input', { id: 'closed', value: draft.closed, maxLength: 1000, autocomplete: 'off', placeholder: 'The logo, the five pages. Ana decides.', oninput: () => { draft.closed = closed.value; } });
  const sort = shine(key('Sort the chat', () => busy(sort, 'Reading every message', async () => {
    main.classList.add('working');
    try {
      const out = await api('sort', { chat: draft.chat, closed: draft.closed });
      if (!Object.values(out.piles).some((p) => p.length)) throw new Error('No requests found in there. Is it the right chat?');
      add({ id: crypto.randomUUID(), title: out.title || 'My project', piles: out.piles, chat: draft.chat, closed: draft.closed, questions: [], image: null });
      draft.chat = draft.closed = '';
    } finally { main.classList.remove('working'); }
  }), { kind: 'main' }));
  return [
    el('header', { className: 'hero' }, pigeon(), el('div', {}, el('h1', {}, 'Paste the whole mess. Get one list.'),
      el('p', {}, 'Your client changed their mind four times. This finds what still counts, and what is dead.'))),
    el('form', { className: 'card paste', onsubmit: (e) => e.preventDefault() },
      el('label', { htmlFor: 'chat' }, 'Client chat, emails or notes'), chat,
      el('label', { htmlFor: 'closed' }, 'Already approved ', el('small', {}, 'if you like')), closed,
      el('div', { className: 'row' }, sort, key('Try it with a yoga studio', () => example().catch(() => toast('The example did not load. Try again.')), { kind: 'quiet' }), errorLine()),
      el('p', { className: 'fine' }, 'The chat goes to an AI at Cloudflare to be read. We do not keep it. Your lists stay in this browser.')),
  ];
}

// ---------- 2. the list ----------
function item(l, name, i, n) {
  const move = (to) => { l.piles[name].splice(l.piles[name].indexOf(i), 1); if (to) l.piles[to].push(i); save(); render(); if (to) toast(`Moved to ${PILES[to].name}.`); };
  const text = el('p', { className: 'what', contentEditable: 'plaintext-only', role: 'textbox', 'aria-label': 'Edit this line', spellcheck: false, onblur: () => { const t = text.textContent.trim(); if (t) i.t = t; text.textContent = i.t; save(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); text.blur(); } } }, i.t);
  return el('li', { className: i.done ? 'done' : '', style: `--n:${n}` },
    name === 'do' && el('input', { type: 'checkbox', checked: !!i.done, 'aria-label': `Done: ${i.t}`, onchange: (e) => { i.done = e.target.checked; e.target.closest('li').classList.toggle('done', i.done); save(); side(); } }),
    el('div', {}, text,
      i.was?.length && el('p', { className: 'was' }, el('b', {}, 'Changed their mind'), ...i.was.map((w) => el('s', {}, w))),
      i.why && el('p', { className: 'why' }, i.why),
      i.q && el('q', {}, i.q),
      i.seen === false && el('p', { className: 'warn' }, 'These words are not in the chat. Check this one.')),
    el('div', { className: 'tools' },
      el('select', { 'aria-label': `Move: ${i.t}`, onchange: (e) => move(e.target.value) }, el('option', { value: '', hidden: true }, 'Move'), ...Object.entries(PILES).filter(([p]) => p !== name).map(([p, { name: to }]) => el('option', { value: p }, to))),
      el('button', { type: 'button', className: 'plain', 'aria-label': `Remove: ${i.t}`, onclick: () => move() }, icon('trash'))));
}

function theList(l) {
  const items = l.piles[pile], P = PILES[pile];
  const minds = l.piles.dropped.length;
  const missed = leftOut(l.chat, Object.values(l.piles).flat());
  const choose = (p, focus) => { pile = p; render(); if (focus) main.querySelector('.tiles .on').focus(); };
  const names = Object.keys(PILES);
  const out = [
    el('header', { className: 'top' }, el('h1', {}, l.title), l.id === 'example' && el('b', { className: 'badge' }, 'Example'),
      el('p', {}, `${l.piles.do.length} things to do. ${minds ? `${minds} dead ${minds === 1 ? 'wish' : 'wishes'} you can ignore.` : 'Nothing was dropped.'}`)),
    el('div', { className: 'tiles', role: 'tablist', 'aria-label': 'Piles' }, names.map((p) => el('button', { type: 'button', role: 'tab', id: `tab-${p}`, 'aria-selected': String(p === pile), 'aria-controls': 'pile', tabIndex: p === pile ? 0 : -1,
      className: `tile lift ${p}${p === pile ? ' on' : ''}${l.piles[p].length ? '' : ' none'}`, onclick: () => choose(p, true),
      onkeydown: (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) choose(names[(names.indexOf(p) + d + 4) % 4], true); } },
      sprite(PILES[p].art), el('span', {}, el('strong', {}, String(l.piles[p].length)), PILES[p].name)))),
    el('section', { className: `card pile${fresh ? ' fresh' : ''}`, id: 'pile', role: 'tabpanel', 'aria-labelledby': `tab-${pile}` },
      el('p', { className: 'about' }, P.about),
      items.length ? el('ul', {}, items.map((i, n) => item(l, pile, i, n))) : el('p', { className: 'empty' }, P.empty),
      pile === 'ask' && items.length > 0 && el('a', { className: 'key main flat', href: '#questions' }, el('span', {}, 'Turn these into questions'))),
    el('div', { className: 'row' }, key('Copy the list', () => { count('copy'); copy(asText(l), 'List copied. Paste it anywhere.'); }, { art: 'copy' }),
      pile !== 'ask' && el('a', { className: 'key quiet', href: '#questions' }, icon('ask'), el('span', {}, 'Questions for the client'))),
    missed.length > 0 && el('details', { className: 'missed' }, el('summary', {}, `${missed.length} ${missed.length === 1 ? 'message is' : 'messages are'} not on the list`),
      el('p', {}, 'Mostly small talk. Have a quick look, in case one is a request.'),
      el('ul', {}, missed.map((m) => el('li', {}, el('span', {}, m), el('button', { type: 'button', className: 'plain text', onclick: () => { l.piles.do.push({ t: m.slice(0, 200), q: m.slice(0, 300), why: '', seen: true }); save(); render(); toast('Added to Do now.'); } }, 'Add'))))),
    pay(),
  ];
  fresh = false;
  return out;
}

function pay() {
  if (store.getItem('ff-pay')) return null;
  const box = el('section', { className: 'card pay' }, pigeon('small'),
    el('div', {}, el('h2', {}, 'Should this stay open all project long?'), el('p', {}, 'The next version would keep the list up to date, and show your client how many changes they have left. About $10 a month. It is not for sale yet.')),
    key('I would pay for that', () => { count('pay'); store.setItem('ff-pay', '1'); box.replaceChildren(sprite('letter'), el('div', { role: 'status' }, el('h2', {}, 'Noted, thank you.'), el('p', {}, 'Nothing was charged. We counted one yes, that is all.'))); }, { kind: 'quiet' }));
  return box;
}

// ---------- 3. questions ----------
/** Shrinks a picture until it fits through the door. */
async function shrink(file) {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('That file is not a picture this browser can read.'); });
  for (let size = 1500, i = 0; i < 6; i++, size *= .75) {
    const k = Math.min(1, size / bmp.width, (size * 2) / bmp.height);
    const c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', .82);
    if (url.length < 590_000) return url;
  }
  throw new Error('That picture is too large. Try a smaller part of the design.');
}

const linkOf = (l) => `${location.origin}/q#${l.link.id}`;

function questions(l) {
  const sent = !!l.link;
  const file = el('input', { type: 'file', accept: 'image/*', id: 'file', className: 'hide', onchange: async () => { try { if (file.files[0]) { l.image = await shrink(file.files[0]); save(); render(); } } catch (e) { toast(e.message); } } });
  const draftIt = key(l.questions.length ? 'Draft them again' : 'Draft the questions', () => busy(draftIt, 'Thinking of good questions', async () => {
    const texts = (p) => l.piles[p].map((i) => i.t);
    const r = await api('ask', { ask: texts('ask'), decided: texts('do'), closed: l.closed, image: l.image });
    l.questions = r.questions.map((q) => ({ ...q, yes: false })); save(); render();
  }), { kind: l.questions.length ? 'quiet' : 'main' });
  if (!l.questions.length) shine(draftIt);

  const picture = l.image
    ? design(l.image, l.questions, { onmove: sent ? null : save, onpick: (i) => { const c = main.querySelectorAll('.ask-card')[i]; c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); c.querySelector('textarea, h3')?.focus({ preventScroll: true }); } })
    : el('label', { className: 'drop lift', htmlFor: 'file' }, icon('image'), el('strong', {}, 'Add a picture of the design'), el('span', {}, 'Then each question points at a spot. You can also ask without one.'));

  const cards = l.questions.map((q, i) => sent ? answered(l, q, i) : card(l, q, i));
  const ready = l.questions.filter((q) => q.yes).length;
  const make = l.questions.length > 0 && !sent && shine(key('Make the client link', () => busy(make, 'Making the link', async () => {
    const yes = l.questions.filter((q) => q.yes && q.q.trim());
    if (!yes.length) throw new Error('Approve at least one question first.');
    l.link = await api('link', { title: l.title, questions: yes, image: l.image });
    l.questions = yes; l.reply = null; save(); render(); main.querySelector('.link input')?.select();
  }), { kind: 'main' }));

  return [
    el('header', { className: 'top' }, el('h1', {}, sent ? (l.reply ? 'Your client answered.' : 'Send this to your client.') : 'Ask once, not five times.'),
      el('p', {}, sent ? (l.reply ? 'Add what you will act on to your list.' : 'They tap answers on the design. No account, about a minute.') : 'Check each question, change the words, approve the good ones. Your client only sees what you approve.')),
    sent && el('div', { className: 'card link' }, sprite('letter'),
      el('input', { readOnly: true, value: linkOf(l), 'aria-label': 'Link for your client', onfocus: (e) => e.target.select() }),
      key('Copy link', () => copy(linkOf(l), 'Link copied. Send it to your client.'), { kind: 'main flat', art: 'copy' }),
      el('a', { className: 'key quiet', href: linkOf(l), target: '_blank' }, el('span', {}, 'See it as the client')),
      el('p', { className: 'fine' }, l.reply ? `Answered ${new Date(l.reply.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. They can still change their answers.` : 'No answer yet. This page checks when you open it. The link works for 30 days.')),
    l.reply?.note && el('div', { className: 'card said' }, el('h3', {}, 'They also said'), el('q', {}, l.reply.note), addTo(l, l.reply.note, l.reply.note)),
    el('div', { className: `studio${cards.length ? '' : ' bare'}` },
      el('div', { className: 'canvas' }, picture, file, l.image && !sent && el('div', { className: 'row' }, el('label', { className: 'plain text', htmlFor: 'file' }, 'Change the picture'), el('button', { type: 'button', className: 'plain text', onclick: () => { l.image = null; save(); render(); } }, 'Remove it'), l.questions.length > 0 && el('small', {}, 'Drag a number to move it.'))),
      el('div', { className: 'cards' }, cards,
        !sent && el('div', { className: 'row' }, make, draftIt,
          l.questions.length > 0 && l.questions.length < 5 && key('Write one', () => { l.questions.push({ q: '', choices: ['', ''], x: 500, y: 500, yes: true }); save(); render(); [...main.querySelectorAll('.ask-card textarea')].at(-1).focus(); }, { kind: 'quiet', art: 'plus' }), errorLine()),
        l.questions.length > 0 && !sent && el('p', { className: 'fine' }, `${ready} of ${l.questions.length} approved. The approved questions${l.image ? ' and the picture' : ''} are stored online for 30 days, so the link works.`),
        sent && el('div', { className: 'row' }, key('Delete link and edit', () => busy(main.querySelector('.unlink'), 'Deleting', async () => {
          await api('unlink', l.link).catch((e) => { if (!/older than 30/.test(e.message)) throw e; });
          l.link = l.reply = null; save(); render();
        }), { kind: 'quiet unlink', art: 'trash' }), errorLine()))),
  ];
}

function card(l, q, i) {
  while (q.choices.length < 4) q.choices.push('');
  const ok = key(q.yes ? 'Approved' : 'Approve', () => { q.yes = !q.yes; save(); render(); main.querySelectorAll('.ask-card .key')[i]?.focus(); }, { kind: q.yes ? 'yes' : 'quiet', art: 'check', 'aria-pressed': String(!!q.yes) });
  return el('section', { className: `card ask-card${q.yes ? ' yes' : ''}`, 'aria-label': `Question ${i + 1}` },
    el('b', { className: 'num' }, String(i + 1)),
    el('textarea', { rows: 2, value: q.q, maxLength: 200, 'aria-label': `Question ${i + 1}`, placeholder: 'What do you want to know?', oninput: (e) => { q.q = e.target.value; save(); } }),
    el('div', { className: 'choices' }, q.choices.map((c, n) => el('input', { value: c, maxLength: 60, 'aria-label': `Answer ${n + 1} to question ${i + 1}`, placeholder: 'Another answer', oninput: (e) => { q.choices[n] = e.target.value; save(); } })), el('span', { className: 'fixed' }, '"Not sure" is always there too.')),
    el('div', { className: 'row' }, ok, el('button', { type: 'button', className: 'plain', 'aria-label': `Remove question ${i + 1}`, onclick: () => { l.questions.splice(i, 1); save(); render(); } }, icon('trash'))));
}

const addTo = (l, t, q) => el('button', { type: 'button', className: 'plain text', onclick: (e) => { l.piles.do.push({ t: t.slice(0, 200), q: q.slice(0, 300), why: '' }); save(); side(); e.target.replaceWith(el('small', {}, 'On the list')); } }, 'Add to Do now');

function answered(l, q, i) {
  const a = l.reply?.answers[i];
  return el('section', { className: `card ask-card sent${a?.pick || a?.note ? ' yes' : ''}` }, el('b', { className: 'num' }, String(i + 1)), el('h3', { tabIndex: -1 }, q.q),
    a?.pick && el('p', { className: 'pick' }, a.pick), a?.note && el('q', {}, a.note),
    a && !a.pick && !a.note && el('p', { className: 'why' }, 'Skipped'),
    a && (a.note || (a.pick && a.pick !== 'Not sure')) && addTo(l, `${q.q} ${a.pick ?? ''}`.trim(), a.note || a.pick));
}

async function check() {
  const l = list();
  if (!l?.link || here() !== 'questions') return;
  const r = await api('answers', l.link).catch(() => null);
  if (!r?.at || r.at === l.reply?.at) return;
  l.reply = r; save();
  if (list() === l && here() === 'questions') render();
}
addEventListener('focus', check);

// ---------- pages ----------
const here = () => { const h = location.hash.slice(1); return ['list', 'questions'].includes(h) && list() ? h : 'new'; };
const go = (view) => { if (location.hash === `#${view}`) render(); else location.hash = view; };
function render() {
  const view = here(), l = list();
  main.className = view;
  main.replaceChildren(...{ new: paste, list: theList, questions }[view](l).flat().filter(Boolean));
  side();
}
document.querySelector('.skip').onclick = (e) => { e.preventDefault(); main.focus(); };
addEventListener('hashchange', () => { render(); scrollTo(0, 0); main.focus({ preventScroll: true }); check(); });
render();
check();
count('visit');
