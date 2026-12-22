import { needsCare, parts, nightOf } from './note.js';

const app = document.querySelector('#app');
const BYTES_PER_SECOND = 8000; // the parts are 64 kbit/s MP3, so the length is known before the browser has read the file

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

const pick = (name, legend, options) => h('fieldset', {}, h('legend', {}, legend),
  options.map(([value, label]) => h('label', { class: 'pick' }, h('input', { type: 'radio', name, value, required: true }), label)));

function askScreen() {
  document.body.classList.remove('playing');
  const form = h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      const note = Object.fromEntries(new FormData(form));
      note.words = note.words.trim();
      if (!note.words) return form.elements.words.focus();
      if (needsCare(note.words)) return careScreen();
      store.set('note', { ...note, nights: [] });
      track(`made-${note.goal}`);
      noteScreen();
    },
  },
  h('header', {}, h('h1', {}, "Can't stop thinking about them? Listen to this tonight."),
    h('p', { class: 'soft' }, 'Say what you want. Get three quiet minutes for tonight. The first note is free, and there is no account.')),
  pick('goal', 'What do you want?', [['over', 'To let them go'], ['back', 'To have them back']]),
  h('label', { class: 'words' }, 'Say it in your own words',
    h('textarea', { name: 'words', maxlength: 200, required: true, placeholder: 'I want to stop looking for his car.' }),
    h('span', { class: 'soft' }, 'It stays on this phone. We never see it.')),
  pick('hard', "What's hardest right now?", [['phone', 'I keep checking my phone'], ['night', 'The nights'], ['replay', 'I keep going over it']]),
  h('p', { class: 'soft' }, 'If they hurt you or scared you, choose letting go.'),
  h('button', { class: 'main' }, 'Make my note'));
  app.replaceChildren(form);
}

function careScreen() {
  app.replaceChildren(h('div', { class: 'card', role: 'alert' }, h('h2', {}, 'This needs a person, not a voice note.'),
    h('p', {}, 'If you might hurt yourself, call your local emergency number now.'),
    h('p', {}, 'You can talk to someone for free at ', h('a', { href: 'https://findahelpline.com' }, 'findahelpline.com'), '. It lists helplines in your country.'),
    h('button', { class: 'quiet', onclick: askScreen }, 'Go back')));
  scrollTo(0, 0);
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function noteScreen() {
  const note = store.get('note', null);
  if (!note) return askScreen();
  document.body.classList.add('playing');
  const audio = new Audio();
  let length = 0;

  const night = h('p', { class: 'soft' });
  const showNight = () => { night.textContent = `Night ${Math.min(7, note.nights.length || 1)} of 7`; };
  const play = h('button', { class: 'play', 'aria-label': 'Play', disabled: true, onclick: () => (audio.paused ? audio.play() : audio.pause()) });
  const seek = h('input', { type: 'range', min: 0, max: 1, step: 1, value: 0, 'aria-label': 'Place in the note', oninput: () => { audio.currentTime = seek.value; } });
  const now = h('span', { class: 'soft' }, '0:00'), end = h('span', { class: 'soft' });
  const status = h('p', { class: 'soft', role: 'status' }, 'Making your note…');
  const more = h('div', { style: 'width:100%' });

  audio.addEventListener('play', () => {
    play.classList.add('on'); play.setAttribute('aria-label', 'Pause'); status.textContent = '';
    const today = nightOf(new Date());
    if (note.nights.includes(today)) return;
    note.nights.push(today); store.set('note', note); showNight();
    if (note.nights.length > 1 && note.nights.length < 8) track(`night${note.nights.length}`);
  });
  audio.addEventListener('pause', () => { play.classList.remove('on'); play.setAttribute('aria-label', 'Play'); });
  audio.addEventListener('timeupdate', () => {
    seek.value = audio.currentTime; now.textContent = clock(audio.currentTime);
    seek.setAttribute('aria-valuetext', clock(audio.currentTime));
  });
  audio.addEventListener('ended', () => {
    if (!note.heard) { note.heard = true; store.set('note', note); track('heard'); }
    offer();
  });
  const offer = () => {
    if (more.firstChild) return;
    const answer = h('div', { role: 'status' });
    more.append(h('div', { class: 'card' }, h('h2', {}, 'This note is yours for all seven nights.'),
      h('p', {}, 'Want a new one every night? Tell it how the day went, and it writes the next note for you.'),
      h('button', { class: 'main', onclick: () => {
        track('tap');
        answer.replaceChildren(h('p', {}, "It isn't on sale yet. Nothing was ordered and you haven't paid anything. Your free note stays here."));
      } }, 'Get one every night, $39 a year'), answer));
    track('price');
  };

  app.replaceChildren(h('div', { class: 'note' }, night, h('blockquote', {}, note.words), play,
    h('div', { class: 'bar' }, now, seek, end), status, more));
  showNight(); scrollTo(0, 0);
  if (note.heard) offer();

  const load = () => Promise.all(parts(note).map(async (p) => {
    const r = await fetch(`audio/${p}.mp3`);
    if (!r.ok) throw new Error(p);
    return r.blob();
  })).then((blobs) => {
    const file = new Blob(blobs, { type: 'audio/mpeg' });
    length = file.size / BYTES_PER_SECOND;
    audio.src = URL.createObjectURL(file);
    seek.max = Math.floor(length); end.textContent = clock(length);
    play.disabled = false; status.textContent = 'Lie down first. Then press play.';
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: 'Your note for tonight', artist: 'Seven nights' });
  }).catch(() => {
    status.replaceChildren('The note did not load. ', h('button', { class: 'quiet', onclick: () => { status.textContent = 'Trying again…'; load(); } }, 'Try again'));
  });
  load();
}

document.querySelector('#forget').addEventListener('click', () => { localStorage.removeItem('note'); location.reload(); });
track('visit');
noteScreen();
