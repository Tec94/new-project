import { needsCare, parts, nightOf, tonight } from './note.js';

const app = document.querySelector('#app');
const BYTES_PER_SECOND = 8000; // the parts are 64 kbit/s MP3, so the length is known before the browser has read the file
const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const store = {
  get: (k, or) => { try { return JSON.parse(localStorage.getItem(k)) ?? or; } catch { return or; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: works without memory */ } },
};
const visitor = store.get('v', null) ?? crypto.randomUUID();
store.set('v', visitor);
const track = (type) => { fetch('/api/event', { method: 'POST', body: JSON.stringify({ v: visitor, type }), keepalive: true }).catch(() => {}); };

/** Tiny element builder. Text goes in as text, never as HTML. */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(Boolean));
  return el;
}
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const helpline = (text) => h('a', { href: 'https://findahelpline.com', target: '_blank', rel: 'noopener' }, text);

const ORDER = ['goal', 'words', 'hard'];
const QUESTIONS = {
  goal: ['What do you want tonight?', [['over', 'To let them go'], ['back', 'To have them back']]],
  hard: ["What's hardest right now?", [['phone', 'I keep checking my phone'], ['night', 'The nights'], ['replay', 'I keep going over it']]],
};
const ROOFS = `<svg viewBox="0 0 390 120" preserveAspectRatio="xMidYMax slice" class="roofs">
  <path class="far" d="M0 120V62h22V50l18-14 18 14v12h30V44h34v22h26V38l22-16 22 16v24h28V52h20V40h8v12h22v14h30V46l20-15 20 15v18h26V54h24v66z"/>
  <path class="near" d="M0 120V84h38V70l27-20 27 20v14h22V66h12V54h10v12h40v18h34V76l26-19 26 19v12h36V62h52v20h14V72h26v48z"/>
  ${[[60, 74], [140, 78], [242, 82], [312, 74], [330, 74]].map(([x, y], i) => `<rect class="win w${i}" x="${x}" y="${y}" width="7" height="9"/>`).join('')}</svg>`;

let note = store.get('note', null) ?? { words: '', nights: [] };
const audio = new Audio();
let length = 0, step = 0, loads = 0;

const back = h('button', { class: 'back', onclick: () => ask(step - (app.dataset.screen === 'listen' ? 0 : 1)) }, '←');
const steps = h('div', { class: 'steps' });
const words = h('blockquote', { class: 'words', tabindex: -1 });
const night = h('p', { class: 'night' });
const dashes = h('div', { class: 'dashes', 'aria-hidden': 'true' }, Array.from({ length: 7 }, () => h('i')));
const play = h('button', { class: 'play', 'aria-label': 'Play', disabled: true, onclick: () => (audio.paused ? begin() : audio.pause()) }, h('i', { class: 'to-play' }), h('i', { class: 'to-pause' }));
const seek = h('input', { type: 'range', min: 0, max: 1, step: 'any', value: 0, 'aria-label': 'Place in the note', oninput: () => { audio.currentTime = seek.value; draw(); } });
const now = h('span', {}, '0:00'), end = h('span');
const status = h('p', { class: 'status soft', role: 'status' });
const answer = h('p', { class: 'answer', role: 'status' });
const tomorrow = h('div', { 'aria-hidden': 'true' });
const offerTitle = h('h2', { tabindex: -1 }, 'This note is yours for all seven nights.');
const offer = h('section', { class: 'offer', 'aria-label': 'A new note every night' }, tomorrow, offerTitle,
  h('p', {}, 'Want a new one every night? Tell it how the day went, and it writes the next note for you.'),
  h('button', { class: 'main', onclick: () => {
    track('tap');
    answer.textContent = "It isn't on sale yet. Nothing was ordered and you haven't paid anything. Your free note stays here.";
  } }, 'Get one every night, $39 a year'),
  answer,
  h('button', { class: 'quiet', onclick: () => { audio.currentTime = 0; begin(); play.focus({ preventScroll: true }); } }, 'Play it again'));
offer.addEventListener('transitionend', (e) => { if (e.target === offer && 'ended' in app.dataset) offerTitle.focus({ preventScroll: true }); });
const listen = h('div', { class: 'listen' }, night, dashes, play, h('div', { class: 'bar' }, seek, now, end), status);
const skies = h('div'), ground = h('div', { class: 'ground' });
ground.innerHTML = ROOFS;
app.append(h('div', { class: 'scene', 'aria-hidden': 'true' }, skies, ground), words, steps, back, listen, offer);

/** A new sky fades in over the old one. No time means at once. */
function sky(name, ms = 1200) {
  const before = [...skies.children];
  if (before.at(-1)?.className === `sky ${name}`) return;
  const el = h('div', { class: `sky ${name}` });
  skies.append(el);
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(el).getPropertyValue('--a').trim();
  const clear = () => before.forEach((b) => b.remove());
  if (!before.length) return;
  el.animate([{ opacity: 0, transform: calm.matches ? 'none' : 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: calm.matches ? 200 : ms, easing: 'ease-in-out' }).finished.then(clear, clear);
}

function showNight() {
  const t = tonight(note, nightOf(new Date()));
  night.textContent = `Night ${t.night} of 7`;
  [...dashes.children].forEach((d, i) => d.toggleAttribute('data-lit', i < t.heard));
  tomorrow.className = `tomorrow n${Math.min(7, t.night + 1)}`;
  return t;
}

/** The old question leaves in 120 ms, the new one comes from the side she moves to. It starts from wherever the old one is, so fast taps never jump. */
function swap(next, dir) {
  const old = steps.querySelector(':scope > :not(.ghost)');
  const x = calm.matches ? 0 : dir;
  if (old) {
    const { opacity, transform } = getComputedStyle(old);
    old.getAnimations().forEach((a) => a.cancel());
    old.classList.add('ghost'); old.inert = true;
    const gone = () => old.remove();
    old.animate([{ opacity, transform }, { opacity: 0, transform: `translateX(${x * -12}px)` }], { duration: 120, easing: OUT, fill: 'forwards' }).finished.then(gone, gone);
  }
  steps.append(next);
  if (dir) next.animate([{ opacity: 0, transform: `translateX(${x * 24}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, delay: old ? 60 : 0, easing: OUT, fill: 'backwards' });
}

function ask(i, first) {
  const fromNote = app.dataset.screen === 'listen', dir = Math.sign(i - step);
  step = i; audio.pause();
  app.dataset.screen = 'ask'; app.dataset.step = i + 1;
  delete app.dataset.ended;
  back.hidden = i === 0; back.setAttribute('aria-label', 'Back');
  listen.inert = offer.inert = true; steps.inert = false;
  const q = ORDER[i];
  const next = () => { if (i === 2) make(); else ask(i + 1); };
  const box = h('section', { class: 'step' }, i === 0 && h('div', { class: 'cap' }, h('h1', {}, 'It gets lighter.\nOne night at a time.'), h('p', {}, "A free voice note for when you can't stop thinking about them.")));
  if (q === 'words') {
    const area = h('textarea', { maxlength: 200, rows: 3, 'aria-label': 'Say it in your own words', placeholder: 'I want to stop looking for his car.' });
    area.value = note.words;
    box.append(h('h2', { tabindex: -1 }, 'Say it in your own words.'), area, h('p', { class: 'soft' }, 'It stays on this phone. We never see it.'),
      h('button', { class: 'main', onclick: () => {
        const text = area.value.trim();
        if (!text) return area.focus();
        if (needsCare(text)) return careScreen();
        note.words = text; next();
      } }, 'Next'));
  } else {
    const [title, options] = QUESTIONS[q];
    box.append(h('h2', { tabindex: -1 }, title), h('div', { class: 'picks' }, options.map(([value, label]) =>
      h('button', { class: 'pick', 'aria-pressed': String(note[q] === value), onclick: (e) => {
        note[q] = value;
        for (const b of box.querySelectorAll('.pick')) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        next();
      } }, label))));
    if (q === 'goal') box.append(h('p', { class: 'soft' }, 'If they hurt you or scared you, choose letting go.'));
  }
  box.append(h('p', { class: 'help' }, 'Not therapy. Hard night? ', helpline('Talk to someone for free')));
  swap(box, dir);
  if (!first) box.querySelector('h1, h2').focus({ preventScroll: true });
  if (fromNote) scrollTo(0, 0);
  sky(`dusk${i}`);
}

function careScreen() {
  const box = h('section', { class: 'step', role: 'alert' }, h('h2', { tabindex: -1 }, 'This needs a person, not a voice note.'),
    h('p', {}, 'If you might hurt yourself, call your local emergency number now.'),
    h('p', {}, 'You can talk to someone for free at ', helpline('findahelpline.com'), '. It lists helplines in your country.'),
    h('button', { class: 'quiet', onclick: () => ask(1) }, 'Go back'));
  swap(box, 1);
}

function make() {
  store.set('note', note); // the nights stay, also when she changes her answers
  track(`made-${note.goal}`);
  noteScreen();
  words.focus({ preventScroll: true });
}

function noteScreen() {
  step = 2;
  words.textContent = note.words;
  words.dataset.size = note.words.length > 110 ? 's' : note.words.length > 55 ? 'm' : 'l';
  app.dataset.screen = 'listen';
  back.hidden = false; back.setAttribute('aria-label', 'Change my answers');
  steps.inert = offer.inert = true; listen.inert = false;
  sky(`n${showNight().sky}`);
  scrollTo(0, 0);
  load();
}

async function load() {
  const mine = ++loads;
  status.textContent = 'Making your note…'; play.disabled = true;
  try {
    const blobs = await Promise.all(parts(note).map(async (p) => {
      const r = await fetch(`audio/${p}.mp3`);
      if (!r.ok) throw new Error(p);
      return r.blob();
    }));
    if (mine !== loads) return;
    const file = new Blob(blobs, { type: 'audio/mpeg' });
    length = file.size / BYTES_PER_SECOND;
    if (audio.src) URL.revokeObjectURL(audio.src);
    audio.src = URL.createObjectURL(file);
    seek.max = length; end.textContent = clock(length); draw();
    play.disabled = false; status.textContent = 'Lie down first. Then press play.';
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: 'Your note for tonight', artist: 'Seven nights' });
  } catch {
    if (mine === loads) status.replaceChildren('The note did not load. ', h('button', { class: 'quiet', onclick: load }, 'Try again'));
  }
}

function begin() {
  delete app.dataset.ended;
  offer.inert = true; listen.inert = false; answer.textContent = '';
  audio.play().catch(() => {});
}

function draw() {
  const t = audio.currentTime;
  if (document.activeElement !== seek || !audio.paused) seek.value = t;
  seek.style.setProperty('--p', `${length ? Math.min(100, (t / length) * 100) : 0}%`);
  seek.setAttribute('aria-valuetext', clock(t)); now.textContent = clock(t);
}

audio.addEventListener('play', () => {
  app.dataset.playing = ''; play.setAttribute('aria-label', 'Pause'); status.textContent = '';
  // Also from the lock screen, where begin() does not run.
  delete app.dataset.ended; offer.inert = true; listen.inert = false;
  const today = nightOf(new Date());
  if (note.nights.includes(today)) return;
  note.nights.push(today); store.set('note', note);
  if (note.nights.length > 1 && note.nights.length < 8) track(`night${note.nights.length}`);
  sky(`n${showNight().sky}`, 6000); // the one big move, once a night
});
audio.addEventListener('pause', () => { delete app.dataset.playing; play.setAttribute('aria-label', 'Play'); });
audio.addEventListener('timeupdate', draw);
audio.addEventListener('ended', () => {
  if (!note.heard) { note.heard = true; track('heard'); }
  note.done = nightOf(new Date()); store.set('note', note); showNight();
  app.dataset.ended = ''; listen.inert = true; offer.inert = false;
  track('price');
});

document.querySelector('#forget').addEventListener('click', () => { localStorage.removeItem('note'); location.reload(); });
track('visit');
if (note.words && note.goal && note.hard) noteScreen(); else ask(0, true);
