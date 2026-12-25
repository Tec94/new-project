import { el, sprite, store, api, count, design } from './ui.js';
import { shine } from './shine.js';

const main = document.getElementById('main');
const id = location.hash.slice(1);
const slot = `ff-a-${id}`;
let data, at = 0;
let mine = { answers: [], note: '' };
try { mine = JSON.parse(store.getItem(slot)) ?? mine; } catch { /* start empty */ }
const save = () => { try { store.setItem(slot, JSON.stringify(mine)); } catch { /* private mode: the answers live as long as the page */ } };
const given = (i) => mine.answers[i]?.pick || mine.answers[i]?.note?.trim();
const say = (art, title, text, ...more) => main.replaceChildren(el('div', { className: 'lost' }, sprite(art, 'big'), el('h1', { tabIndex: -1 }, title), el('p', {}, text), ...more));

function show() {
  const { questions, image, title } = data;
  const last = at === questions.length, q = questions[at];
  const a = (mine.answers[at] ??= last ? undefined : {});
  const pic = image && design(image, questions, { at, onpick: (i) => { at = i; show(); } });
  if (pic) questions.forEach((_, i) => given(i) && pic.querySelectorAll('.dot')[i].classList.add('ok'));
  const error = el('p', { className: 'error', role: 'alert' });
  const send = last && shine(el('button', { type: 'button', className: 'key main', onclick: async () => {
    if (send.classList.contains('busy')) return;
    send.classList.add('busy'); send.shineGo?.(); error.textContent = '';
    try { await api('answer', { id, answers: mine.answers, note: mine.note }); done(); } catch (e) { error.textContent = e.message; }
    send.classList.remove('busy');
  } }, el('span', {}, 'Send my answers')));
  const step = (to) => { at = to; show(); main.querySelector('.asking h2').focus(); };

  main.className = `answer${image ? '' : ' bare'}`;
  const card = el('section', { className: 'card asking' },
    el('div', { className: 'steps' }, questions.map((_, i) => el('i', { className: `${given(i) ? 'ok' : ''}${i === at ? ' on' : ''}` })), el('small', {}, last ? 'Last thing' : `Question ${at + 1} of ${questions.length}`)),
    el('h2', { tabIndex: -1 }, last ? 'Anything else on your mind?' : q.q),
    !last && el('div', { className: 'picks', role: 'radiogroup', 'aria-label': q.q }, [...q.choices, 'Not sure'].map((c) => el('label', { className: 'pick' },
      el('input', { type: 'radio', name: 'pick', value: c, checked: a.pick === c, onchange: () => { a.pick = c; save(); mark(); } }), el('span', {}, c)))),
    el('textarea', { rows: 2, maxLength: last ? 1000 : 500, value: (last ? mine.note : a.note) ?? '', 'aria-label': last ? 'Anything else' : 'Add your own words', placeholder: last ? 'Half a thought is fine.' : 'Or say it in your own words',
      oninput: (e) => { if (last) mine.note = e.target.value; else a.note = e.target.value; save(); mark(); } }),
    el('div', { className: 'row' }, at > 0 && el('button', { type: 'button', className: 'key quiet', onclick: () => step(at - 1) }, el('span', {}, 'Back')),
      last ? send : el('button', { type: 'button', className: `key next ${given(at) ? 'main flat' : 'quiet'}`, onclick: () => step(at + 1) }, el('span', {}, given(at) ? 'Next' : 'Skip')), error));
  function mark() {
    if (last) return;
    main.querySelectorAll('.dot')[at]?.classList.toggle('ok', !!given(at));
    main.querySelectorAll('.steps i')[at].classList.toggle('ok', !!given(at));
    main.querySelector('.next').className = `key next ${given(at) ? 'main flat' : 'quiet'}`;
    main.querySelector('.next span').textContent = given(at) ? 'Next' : 'Skip';
  }
  main.replaceChildren(
    el('header', { className: 'top' }, el('h1', {}, title || 'Your project'), el('p', {}, `${questions.length} quick ${questions.length === 1 ? 'question' : 'questions'}. Tap an answer, or skip it.${data.answered ? ' You answered before. Sending again replaces it.' : ''}`)),
    ...(pic ? [pic] : []), card);
  pic?.querySelector('.dot.on')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

function done() {
  data.answered = true;
  say('letter', 'Sent. That helps a lot.', 'Changed your mind? This link keeps working, just answer again.',
    el('button', { type: 'button', className: 'key quiet', onclick: () => { at = 0; show(); } }, el('span', {}, 'Change my answers')));
  main.querySelector('h1').focus();
}

if (!/^[0-9a-f]{32}$/.test(id)) say('crumple', 'This link is not complete.', 'Ask for it again, and copy all of it.');
else {
  try { data = await api('open', { id }); show(); count('client_open'); } catch (e) { say('crumple', 'Nothing to answer here.', e.message); }
}
