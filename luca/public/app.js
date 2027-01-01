import { GUESTS, KILLER, LINES, MEANWHILE, MIN, MAX, PROOF, calendar, caption, deal, freeUntil, groupChat, invitation, payForUs, receipt, result, starter, steps, tellAFriend } from './game.js';
import { contact, legal, payLink, price, refundDays, seller } from './config.js';
import times from './audio/times.js';

const app = document.getElementById('app'), SAVE = 'everyone-dated-luca';

// ---- State. It survives a locked phone or a reload, because the game takes 45 minutes.
let game = { players: null, at: 0, votes: [] };
const load = () => { try { const g = JSON.parse(localStorage.getItem(SAVE)); return g.votes && steps(g.players)[g.at] && g.players.every((p) => p.name && GUESTS[p.guest]) ? g : null; } catch { return null; } };
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(game)); } catch { /* private mode: play without it */ } };
const go = (at) => { game.at = at; game.since = Date.now(); save(); show(); };
const minutes = (since) => Math.round((Date.now() - since) / 6e4);
const next = () => { const { type, round } = step(); if (type === 'talk') { game.talked ??= {}; game.talked[round] = (game.talked[round] ?? 0) + minutes(game.since); } const at = game.back ?? game.at + 1; delete game.back; go(at); }; // back: they left the payment screen to talk a little more
let place = -1; // the button that opened a card or a recording again
let again = []; // cards or recordings that somebody opens a second time. The game itself does not move.
const step = () => again[0] ?? (locked() && game.at >= freeUntil(game.players) ? { type: 'pay' } : steps(game.players)[game.at]);

// ---- Paid once, on this phone. The link with the receipt opens the game on any other phone.
const PAID = `${SAVE}-paid`;
let paid = receipt(location.search);
const bought = !!paid;
try {
  if (!paid) paid = localStorage.getItem(PAID);
  else { localStorage.setItem(PAID, paid); history.replaceState(null, '', location.pathname); } // saved, so nobody shares the paid link by accident
} catch { /* private mode: the receipt stays in the address */ }
addEventListener('storage', (e) => { if (e.key === PAID) location.reload(); });      // paid in another tab
addEventListener('pageshow', (e) => { try { if (e.persisted && !paid && localStorage.getItem(PAID)) location.reload(); } catch { /* private mode: keep the evening on the screen */ } });      // Back from Stripe shows an old, locked page
const live = payLink || legal; // online, free or for sale. The owner needs a legal notice before the first visitor.
const locked = () => payLink && !paid;
// Counts a step of the sale, once per page load. No name, no id. See `src/worker.js`.
const counted = new Set();
const count = (type) => { if (live && !counted.has(type)) { counted.add(type); navigator.sendBeacon?.('/api/count', type); } };
const paidLink = () => `${location.origin}${location.pathname}?paid=${paid}`;

// ---- Small pieces of page
const money = (n) => `$${n.toFixed(2).replace('.00', '')}`;
const esc = (s) => s.replace(/'/g, '’').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const COLOR = { red: '#c8102e', plum: '#6d2348', nude: '#c98b6b', pink: '#f0569a', bare: '#e7c9b0', 'clear gloss': '#f3b9b2', 'gold heels': '#d99a00', 'silver heels': '#9aa3ad', 'black flats': '#1c1418', 'black boots': '#1c1418' };
const lips = (c) => `<svg class="icon" viewBox="0 0 34 26" aria-hidden="true"><path fill="${COLOR[c]}" stroke="#fff6dc" d="M1 12C6 7 10 2 13 2c2 0 3 2 4 2s2-2 4-2c3 0 7 5 12 10-5 7-10 12-16 12S6 19 1 12Z"/><path fill="none" stroke="#2a0b14" stroke-opacity=".5" stroke-width="1.5" d="M4 12c5-2 8 1 13 1s8-3 13-1"/></svg>`;
const SHOE = {
  heels: 'M2 5c3 0 5 1 7 4 4 5 9 8 17 9 4 .5 6 2 6 4H18C12 22 9 17 6 13v10H4L2 5Z',
  flats: 'M2 13c3 1 5 1 8 0 3 4 8 5 15 5 4 0 7 1 7 4H3c-1-3-1-6-1-9Z',
  boots: 'M4 1h11v12c4 3 8 3 13 4 3 1 4 3 4 5H15l-2-3-2 3H4V1Z',
};
const shoes = (s) => `<svg class="icon" viewBox="0 0 34 26" aria-hidden="true"><path fill="${COLOR[s]}" stroke="#fff6dc" d="${SHOE[s.split(' ')[1]]}"/></svg>`;
const petals = (n, r, len, w, fill, turn = 0) => Array.from({ length: n }, (_, i) => `<path fill="${fill}" transform="rotate(${turn + i * 360 / n}) translate(0 ${-r})" d="M0 0C${w} ${-len * .3} ${w * .8} ${-len * .75} 0 ${-len}C${-w * .8} ${-len * .75} ${-w} ${-len * .3} 0 0Z"/>`).join('');
const flower = (inside, cls) => `<svg class="${cls}" viewBox="-200 -200 400 400" aria-hidden="true">${petals(18, 88, 108, 26, '#e08600', 10)}${petals(18, 84, 104, 25, cls === 'flower' ? '#fff1b8' : '#ffc61a')}<circle r="104" fill="#3a1a10"/>${petals(30, 90, 14, 5, '#7a3d14')}${inside}</svg>`;
const button = (label, act, cls = 'go', extra = '') => `<button class="${cls}" data-act="${act}" ${extra}>${label}</button>`;
const mouth = (g) => ({ bare: 'no lipstick', 'clear gloss': 'clear gloss' })[g.lips] ?? `${g.lips} lipstick`;
const guestList = () => `<section class="paper"><h2>Who is here</h2><ul class="guests">${game.players.map((p, i) => { const g = GUESTS[p.guest]; return `<li><p><b>${g.name}</b> · ${esc(p.name)}</p><small>${esc(g.who)}</small><span class="wear"><span>${lips(g.lips)}${mouth(g)}</span><span>${shoes(g.shoes)}${g.shoes}</span></span>${button('My card', 'card', 'quiet', `data-p="${i}" aria-label="My card, ${esc(p.name)}"`)}</li>`; }).join('')}</ul></section>`;
const about = () => (live ? `<small>Voices and pictures are made with AI.${legal ? ` <a href="${esc(legal)}">Legal notice</a>` : ''}</small>` : '');
const lies = () => `<ul class="lies">${calendar(game.players).map((l) => `<li><b>${l.number}</b><span>${esc(l.lie)}</span></li>`).join('')}</ul>`;

/** What the table knows by now, in the order of the night. */
const evidence = (round) => {
  const f = [['11:12', 'Luca sends one voice note to all of you. He is alive. Somebody is at the door.', 'note'], ['11:40', 'Celeste finds him. One hit with an ice bucket.']];
  f.unshift(['Room', 'Two glasses in Room 909. One has a kiss in red lipstick.']);
  if (round > 1) f.splice(1, 0, ['11:05', 'The lift breaks. Only the stairs go up.'], ['11:09', 'A woman walks up the stairs. Barefoot, gold heels in her hand.', 'stairs']);
  if (round > 2) {
    f[0][1] += ' His calendar lay open there, so anybody in the room could read every lie in it.';
    f.splice(4, 0, ['11:14', '“I can explain Milan. I was going to call you from Milan!” Then the bucket.', 'pocket'], ['11:30', 'A barefoot woman leaves a napkin at the bar: “6,000 € for Nonna’s operation in Milan.”']);
  }
  return `<section class="paper"><h2>What we know</h2><ul class="facts">${f.map(([t, x, line]) => `<li><time>${t}</time><span>${x}</span>${line ? button(PLAY, 'hear', 'hear', `data-line="${line}" aria-label="Hear the ${t} recording again"`) : ''}</li>`).join('')}</ul></section>`;
};

// ---- Sound
const WHO = { celeste: ['Celeste', 'Night manager'], adrian: ['Adrian Vale', 'Owner of the hotel, brother of Luca'], luca: ['Luca', 'Voice note, 11:12'] };
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5v17l15-8.500z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h5v16H5zM14 4h5v16h-5z"/></svg>';
const sound = new Audio();
let frame;
const follow = () => {
  cancelAnimationFrame(frame);
  const bar = app.querySelector('.bar i'), words = app.querySelectorAll('.said span'), at = times[sound.dataset.line];
  if (!bar) return;
  bar.style.width = `${100 * sound.currentTime / (sound.duration || 1)}%`;
  let last;
  words.forEach((w, i) => { if ((sound.ended || at[i] <= sound.currentTime) && !w.classList.contains('on')) { w.classList.add('on'); last = w; } });
  if (last) { const box = last.parentElement; box.scrollTop = Math.max(box.scrollTop, last.offsetTop + last.offsetHeight - box.offsetTop - box.clientHeight); } // only the words, never the page
  if (!sound.paused) frame = requestAnimationFrame(follow);
};
const speak = (line) => {
  const who = LINES[line][0], [name, role] = WHO[who];
  return `<header class="speaker"><img class="${who}" src="img/${who}.jpg" alt=""><h1>${name}<small>${line === 'pocket' ? 'Recorded by accident, 11:14' : role}</small></h1><button class="play" data-act="play" aria-label="Play">${PLAY}</button></header>
    <div class="bar"><i></i></div><p class="said">${caption(line).split(' ').map((w) => `<span>${esc(w)}</span>`).join(' ')}</p>`;
};
const kept = {};
const cue = (line) => { sound.dataset.line = line; sound.src = kept[line] || `audio/${line}.mp3`; };
// Loads every recording while the first one plays, so that a weak connection cannot stop the evening.
let faces; // holds the portraits, so that they show without a connection
// "no-store": without it the player waits until this copy is complete.
const copy = async (line) => { const r = await fetch(`audio/${line}.mp3`, { cache: 'no-store' }); if (r.ok) kept[line] ??= URL.createObjectURL(await r.blob()); };
const keep = async () => {
  faces = Object.keys(WHO).map((who) => Object.assign(new Image(), { src: `img/${who}.jpg` }));
  for (const line in LINES) try { if (!kept[line]) await copy(line); } catch { /* it loads when they play it */ }
};
const playing = () => {
  const b = app.querySelector('.play'), n = app.querySelector('[data-act=next]');
  if (b) { b.innerHTML = sound.paused ? PLAY : PAUSE; b.setAttribute('aria-label', sound.paused ? 'Play' : 'Pause'); }
  const done = sound.ended || sound.error;
  if (n && n.dataset.after) { n.textContent = done ? n.dataset.after : 'Skip'; n.className = done ? 'go' : 'quiet'; }
  const after = app.querySelector('.after');
  if (after && done) after.hidden = false;
};
const readIt = () => app.querySelectorAll('.said span').forEach((w) => w.classList.add('on')); // no sound: read it
sound.addEventListener('stalled', () => { if (!sound.paused && !sound.currentTime) readIt(); });
for (const e of ['play', 'pause', 'ended']) sound.addEventListener(e, () => { playing(); follow(); });

// A dead connection gives no error for half a minute, only silence. So play the copy.
sound.addEventListener('waiting', () => {
  const { line } = sound.dataset;
  if (!kept[line] || sound.src.startsWith('blob:')) return;
  const at = sound.currentTime; cue(line); sound.currentTime = at; ACT.play();
});
sound.addEventListener('error', async () => {
  const { line } = sound.dataset;
  // An iPhone plays only from a server that sends a file in parts. The copy in memory plays from any server.
  if (kept[line] === undefined) { await copy(line).catch(() => {}); if (sound.dataset.line !== line || !sound.error) return; }
  if (kept[line]) {
    const wasPlaying = !sound.paused, at = sound.currentTime;
    if (sound.src.startsWith('blob:')) kept[line] = ''; // a page that may not play from memory
    cue(line); sound.currentTime = at; if (wasPlaying) ACT.play(); else playing();
    return;
  }
  sound.pause(); playing(); readIt();
});

// ---- Screens
let open = false, choice = null, ticking, names = ['', '', '', ''], invite = { when: '', where: '' };
const ROUNDS = [
  ['Tell us about him', ['Say who you are to Luca, where he told you he was tonight, and where you were at a quarter past eleven.', 'Then ask the question on your card. She answers at once. Now the next one.', 'After the last one, ask anything.']],
  ['Compare notes', ['Go around once. Say what you noticed tonight, then ask the question on your card. She answers at once.', 'Then ask anything, but nobody gets two questions in a row. “Was it you?” is a waste. Ask about money, Nonna or the napkin. Shoes alone will not catch her.']],
  ['Somebody is lying', ['Compare your numbers with his calendar. No two necklaces have the same number, and the killer may lie with her fingers too. You may not check a necklace.', '<b>Did two of you show the same number? Only the killer may lie, so it is one of those two.</b> If not, count to three and point. The two with the most fingers are in trouble.', 'The others take turns. The first asks one of the two a question, the next one asks the other. At the end the two ask each other.'], 'Is a number missing? Who of you would he have to explain it to?'],
  ['One minute each', ['Each of the two in trouble gets one minute. Nobody interrupts. Then the others ask each of them one last question.', 'The necklaces stay closed until the vote is over.', 'Then vote. She is caught only if she has the most votes. With a tie, she walks.'], 'Two of you say “headache”. When did he tell each of them?'],
];
const HOUSE = [
  'Only the killer may lie. One question, one answer, then the next one. A question to all? Everybody answers, one after the other. No answer? Then she takes a sip.',
  'It is not on your card? Then it did not happen, so say no. About somebody else, say “I do not know.”',
  'You do not like a question? Take a sip and say “Ask me later.” Once each round. Then nobody asks it again in this round.',
  'Nobody can prove anything tonight, so do not ask for tickets or receipts. Ten minutes for each round is plenty.',
];
const FAQ = [
  ['Is it made with AI?', 'The voices and the pictures, yes, and AI helped to write the story. It is one finished mystery. Nothing is made up while you play.'],
  ['Who can play?', '4 to 8 people at one table, with one phone. You do not have to act. Your card tells you what to say. It is written for women who like to accuse each other.'],
  ['How long does it take?', 'About an hour, if nobody cries.'],
  ['Can we play it twice?', 'No. The killer is the same in every game. But you can host it again for friends who do not know the ending.'],
  payLink && refundDays && contact && ['What if we do not like it?', `Write to ${esc(contact)} within ${refundDays} days and you get the ${money(price)} back.`],
  seller && ['Who sells this?', esc(seller)],
].filter(Boolean);
const whenWhere = () => `<label>When<input name="when" value="${esc(invite.when)}" placeholder="Saturday at eight" maxlength="60" autocomplete="off"></label><label>Where<input name="where" value="${esc(invite.where)}" placeholder="My kitchen" maxlength="60" autocomplete="off"></label>`;
// What the button on each of these screens sends.
const letter = {
  ask: () => groupChat(invite.when, invite.where, live && `${location.origin}${location.pathname}?from=chat`),
  invite: () => invitation(invite.when, invite.where),
  paid: paidLink,
  pay: () => payForUs(checkout('friend')),
  end: () => tellAFriend(live && `${location.origin}${location.pathname}`),
};
const SEND = !!navigator.share;
const from = new URLSearchParams(location.search).get('from');
const checkout = (where) => { const to = new URL(payLink); to.searchParams.set('client_reference_id', where); return to.href; };
const early = () => (locked() && !load() ? button(`Buy it before the party, ${money(price)}`, 'pay', 'quiet') : '');
// A stranger is alone, so the chat comes first. Somebody who paid or comes from the chat is there to play.
const begin = () => {
  const alone = live && !paid && from !== 'chat';
  const two = [button('Start the evening', 'setup', alone ? 'quiet' : 'go'), button('Ask the group chat', 'ask', alone ? 'go' : 'quiet')];
  return (alone ? two.reverse() : two).join('');
};
const SCREEN = {
  cover: () => `<h1>Everyone Dated Luca</h1><p>Luca is dead. You all dated him. One of you did it. A murder mystery for 4 to 8 friends${locked() ? `. Round one is free, then ${money(price)} for all of you` : ' and one phone'}.</p>
    <div class="hero">${flower('<clipPath id="disk"><circle r="96"/></clipPath><image href="img/luca.jpg" x="-112" y="-104" width="200" height="248" clip-path="url(#disk)"/>', 'flower')}<button class="last" data-act="tease">${PLAY}Hear his last voice note</button></div>
    <div class="band">${load() ? button('Continue the evening', 'resume') + button('Start a new game', 'setup', 'quiet') + button('Ask the group chat', 'ask', 'quiet') : begin()}${early()}${payLink && paid ? button('Open it on another phone', 'paid', 'quiet') : ''}<small>One phone, about an hour. The host plays too. Nothing to print, nothing to install.</small></div>
    <section class="paper"><h2>How the night goes</h2><ol class="proof"><li>The phone tells you what happened. Then it goes around, and each of you reads a secret card.</li><li>You talk for three rounds. Each round brings new evidence. Only the killer may lie.</li><li>You vote in secret. Then you hear who did it, and how you could have known.</li></ol></section>
    <section class="paper"><h2>Who would you be?</h2><ul class="cast">${Object.values(GUESTS).map((g) => `<li>${lips(g.lips)}<span><b>${g.name}</b> ${esc(g.who)}</span></li>`).join('')}</ul><p>The phone decides. Coco’s card starts like this: “${esc(GUESTS.coco.say)}”</p></section>
    ${live ? `<h2>Before you ask</h2>${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}` : ''}${about()}`,
  tease: () => `${speak('note')}<p class="after" hidden>He sent that at 11:12. To all of you. At 11:40 he was dead.</p><div class="foot">${button('Ask the group chat', 'ask')}${button('Start the evening', 'setup', 'quiet')}${button('Back', 'cover', 'quiet')}</div>`,
  ask: () => `<h1>Ask the group chat</h1><p>You need 4 to 8 people, you included. Day and place can stay empty.</p>${whenWhere()}
    <section class="paper"><p class="letter">${esc(letter.ask())}</p></section>
    <div class="foot">${button(SEND ? 'Send to the group chat' : 'Copy the message', 'send')}${button('Everybody is in. Now the secret invitation', 'invite', 'quiet')}${early()}${button('Back', 'cover', 'quiet')}</div>`,
  invite: () => `<h1>The secret invitation</h1><p>Send this on the day, to each of them alone. Not to the group. You will see why at the end.</p>${whenWhere()}
    <section class="paper"><p class="letter">${esc(letter.invite())}</p></section>
    <div class="foot">${button(SEND ? 'Send the invitation' : 'Copy the invitation', 'send')}${button('Back', 'cover', 'quiet')}</div>`,
  pay: () => {
    const n = game.players?.length, promise = refundDays && contact ? ` Not your thing, or the party is off? Write to ${esc(contact)} within ${refundDays} days and you get the ${money(price)} back.` : '';
    return (n
      ? `<div><p>That was round one</p><h1>Somebody is lying to you</h1></div><p>${money(price)} opens the rest for the whole table. That is ${money(price / n)} for each of you. One of you pays, once.</p>
        <section class="paper"><h2>Still to come</h2><ul class="more"><li>Who the woman on the stairs was</li><li>A second secret card for each of you</li><li>The last recording of Luca</li><li>Your vote, and who did it</li></ul></section>
        <p>${load() ? 'Your evening waits here while you pay.' : 'This browser cannot save your evening. Open this page in Safari or Chrome before you pay.'}${promise}</p>`
      : `<div><p>Before the party</p><h1>Have the whole night ready</h1></div><p>${money(price)} once, for the whole group. If you pay now, the game will not stop after round one.</p>
        <section class="paper"><h2>What you get</h2><ul class="more"><li>The whole mystery, for 4 to 8 players</li><li>It works on any phone with a browser</li><li>You can host it again for friends who do not know the ending</li></ul></section><p>No account, nothing to install.${promise}</p>`)
      + `<div class="foot">${button(`Pay ${money(price)}`, 'buy')}${n ? button('Let somebody else pay', 'send', 'quiet') : ''}${n ? '<details><summary>Somebody else paid?</summary><label>Paste her link<input name="receipt" inputmode="url" autocomplete="off" autocapitalize="none" placeholder="https://…"></label></details>' : ''}${button(n ? 'Back to the game' : 'Play round one first, for free', 'unpay', 'quiet')}<small>You pay with Stripe, then come back here.${contact ? ` Paid, and still locked? Write to ${esc(contact)}.` : ''}</small>${about()}</div>`;
  },
  paid: () => `<div><p>Paid. Thank you.</p><h1>Save your link first</h1></div><p>It opens the whole game on any phone. You need it on the night, because this browser may forget you. You paid for a friend? Send it to her, and her evening goes on.</p>
    <section class="paper"><p class="link">${esc(paidLink())}</p></section>
    <div class="foot">${button(SEND ? 'Send my link' : 'Copy my link', 'send')}${load() ? button('Continue the evening', 'resume', 'quiet') : button('Ask the group chat', 'ask', 'quiet') + button('Start the evening', 'setup', 'quiet')}${contact ? `<small>Lost it? Write to ${esc(contact)}.</small>` : ''}</div>`,
  setup: () => `<h1>Are all of you in the room?</h1><p>Deal only when you are. The killer is the same in every game, and the cards give her away. Somebody knows the ending? Then she only keeps time.</p><ul class="names">${names.map((n, i) => `<li><input id="name${i}" data-i="${i}" value="${esc(n)}" placeholder="Player ${i + 1}" maxlength="14" autocomplete="off" required pattern=".*\\S.*" title="A name for each player" enterkeyhint="next" aria-label="Name of player ${i + 1}">${names.length > MIN ? button('×', 'drop', 'drop', `data-i="${i}" aria-label="Remove player ${i + 1}"`) : ''}</li>`).join('')}</ul>
    ${names.length < MAX ? button('Add a player', 'add', 'quiet') : ''}<div class="foot">${button('We are all here. Deal the cards', 'deal')}${button('Not yet. Ask the group chat', 'ask', 'quiet')}</div>`,
  play: (s) => `${speak(s.line)}<div class="foot">${again.length ? button('Back to the table', 'next') : button('Skip', 'next', 'quiet', 'data-after="Continue"')}</div>`,
  gate: (s, p) => `<div class="grow"></div><p>Pass the phone to</p><h1 class="role">${esc(p.name)}</h1><p>${s.type === 'vote' ? 'Your vote is secret.' : 'Everybody else looks away.'}</p><div class="grow"></div>${s.type === 'card' && !again.length ? `<section class="paper"><p>${esc(p.name)}, read this out first. The others talk about it while you read your card.</p><h2>${esc(MEANWHILE[s.p + MAX * (s.part - 1)])}</h2></section>` : ''}<div class="foot">${button(`I am ${esc(p.name)}`, 'open')}${again.length ? button('Back to the table', 'back', 'quiet') : ''}</div>`,
  card: (s, p) => {
    const g = GUESTS[p.guest], row = (t, d) => `<div><dt>${t}</dt>${d.split('\n').map((x) => `<dd>${rich(x)}</dd>`).join('')}</div>`;
    // Both sides get the same red box, so that a neighbour cannot spot the killer from the colour.
    return (s.part === 1
      ? `<div><p>Tonight you are</p><h1 class="role">${g.name}</h1><p>${esc(g.who)}</p></div><p class="guilt">${g.killer ? '<b>You killed Luca.</b> You may lie. Nobody else at this table may.' : '<b>You did not kill Luca.</b> You may not lie. Only the killer may.'}</p>
        <dl>${row('How you know him', g.say)}${row('Where he told you he was tonight', g.cover ? `${g.lie}. ${g.cover}` : g.lie)}${row('Where you were at a quarter past eleven', g.was)}${row('Your question for round one', g.first)}${g.confess ? row('Your secret. Say it in round one, out loud', g.confess) : ''}<div><dt>What you are wearing</dt><dd class="wear"><span>${lips(g.lips)}${mouth(g)}</span><span>${shoes(g.shoes)}${g.shoes}</span></dd></div>${row('Your side mission', g.mission)}</dl>`
      : `<h1>${g.name}, one more thing</h1>${flower(`<text y="46" text-anchor="middle" font-family="Gloock, Georgia, serif" font-size="140" fill="#ffc61a">${g.number}</text>`, 'pendant')}
        <dl>${row('Your necklace', `Luca gave you a sunflower necklace. There is a small **${g.number}** on the back. ${g.killer ? 'Never show that number.' : 'Keep the number to yourself until the phone counts to three.'}`)}${g.secret ? row('Your secret', g.secret) : ''}${row('What you noticed. Tell the others in the next round', g.gossip)}${row('Your question for round two', g.ask)}${g.advice ? row('Some advice', g.advice) : ''}${g.answers ? row('If they ask', g.answers) : ''}</dl>${g.secret ? '' : '<p>Your card is short. Keep looking at it for a moment, so that nobody notices.</p>'}`)
      + `<div class="foot">${button(again.length > 1 ? 'My second card' : 'Hide my card', 'next')}</div>`;
  },
  talk: (s) => `<div><p>${s.round < 4 ? `Round ${s.round} of 3` : 'Before you vote'} · <span class="clock">0:00</span></p><h1>${ROUNDS[s.round - 1][0]}</h1></div><ol class="proof">${ROUNDS[s.round - 1][1].map((x, i) => `<li>${s.round === 1 && !i ? `<b>${esc(starter(game.players).name)} starts.</b> ` : ''}${x}</li>`).join('')}</ol>
    ${ROUNDS[s.round - 1][2] ? `<details><summary>We are stuck</summary><p>${ROUNDS[s.round - 1][2]}</p></details>` : ''}${s.round < 4 ? `<details${s.round === 1 ? ' open' : ''}><summary>House rules</summary>${HOUSE.map((x) => `<p>${x}</p>`).join('')}</details>` : ''}${s.round > 2 ? `<section class="paper"><h2>What he told you</h2>${lies()}</section>` : ''}${evidence(s.round)}${guestList()}
    <div class="foot">${button(s.round === 4 ? 'We are ready to vote' : 'We are done talking', 'next')}</div>`,
  fingers: () => `<h1>Your number, on your fingers</h1><p class="ready">After “1”, all of you hold up the number on your necklace. No talking. Keep your hands up.</p><div class="count" aria-live="assertive"></div><div class="foot">${button('Count us down', 'count')}</div>`,
  point: () => `<h1>Who do you trust least?</h1><p class="ready">After “1”, all of you point at her. The woman with the most fingers gets one more question.</p><p>Do you want this on video? Ask everybody, then film it with a second phone. It spoils nothing.</p><div class="count" aria-live="assertive"></div><div class="foot">${button('Count us down', 'count')}</div>`,
  heels: () => `<h1>Who wears gold heels?</h1><p class="ready">After “1”, hands up if you wear them. Keep your hand up if they came off tonight.</p><div class="count" aria-live="assertive"></div><div class="foot">${button('Count us down', 'count')}</div>`,
  last: (s) => `<div><p>Something new</p><h1>${esc(game.players.find((p) => p.guest === s.guest).name)}, it is time to tell them</h1></div><p>Read this to the table, word for word.</p><section class="paper"><p class="letter">${rich(GUESTS[s.guest].last)}</p></section><div class="foot">${button('I read it to them', 'next')}</div>`,
  vote: (s, p) => `<h1>${esc(p.name)}, who killed Luca?</h1><ul class="pick">${game.players.filter((o) => o !== p).map((o) => `<li><button data-act="pick" data-guest="${o.guest}" aria-pressed="${choice === o.guest}">${GUESTS[o.guest].name}<small>${esc(o.name)}</small></button></li>`).join('')}</ul><div class="foot">${button('Lock in my vote', 'vote', 'go', choice ? '' : 'disabled')}</div>`,
  verdict: () => {
    const { count, caught } = result(game.players, game.votes);
    return `${speak(caught ? 'caught' : 'escaped')}<section class="paper"><h2>Your votes</h2><ul class="tally">${game.players.map((p) => `<li class="${p.guest === KILLER ? 'hit' : ''}"><span>${GUESTS[p.guest].name}</span><i style="width:${100 * count[p.guest] / game.players.length}%"></i><b>${count[p.guest]}</b>${count[p.guest] ? `<small>from ${esc(game.players.filter((_, i) => game.votes[i] === p.guest).map((o) => o.name).join(', '))}</small>` : ''}</li>`).join('')}</ul></section><section class="paper"><h2>How you could have known</h2><ol class="proof">${PROOF.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></section><div class="foot">${button('Skip', 'next', 'quiet', 'data-after="One last thing"')}</div>`;
  },
  end: () => {
    const { winners, caught } = result(game.players, game.votes);
    game.took ??= minutes(game.dealt); save();
    const long = game.talked && game.took > 9 && game.took < 360 ? `<p>You played for ${game.took} minutes. The talks took ${new Intl.ListFormat('en').format(Object.values(game.talked).map(String))}.</p>` : ''; // not for a quick look, not after a night in between
    return `<div><p>${caught ? 'The best detectives' : 'She got away with it'}</p><h1>${winners.map((p) => esc(p.name)).join(' & ')}</h1></div>${long}
      <section class="paper"><h2>Did they do it?</h2><p>Each of you had a side mission. The table is the judge.</p><ul class="facts missions">${game.players.map((p) => `<li><span><b>${esc(p.name)}</b></span><span>${esc(GUESTS[p.guest].mission)}</span></li>`).join('')}</ul></section>
      <div class="foot">${button('Finish', 'finish')}<span class="story"></span>${button('Send it to a friend who was not here', 'send', 'quiet')}<small>You know who did it now. Host it for friends who do not.</small></div>`;
  },
};

let picture; // for a story
let shown = 0; // the second tap of a double tap must not land on the next screen
const show = (name) => {
  shown = performance.now();
  sound.pause(); clearInterval(ticking);
  const s = name ? { type: name } : step(), p = game.players?.[s.p];
  const secret = p && open;
  document.body.className = secret ? 'secret' : '';
  document.querySelector('[name=theme-color]').content = secret ? '#4d0b20' : '#ffc61a';
  app.className = secret ? '' : `on-${s.type}`;
  app.innerHTML = SCREEN[p && !open ? 'gate' : s.type](s, p);
  if (s.type === 'pay' && Date.now() - game.dealt > 6e5) count('table'); // ten minutes: a real table, not somebody who taps through
  if (s.type === 'end') {
    count('end');
    // Made before the tap, because a share menu opens only right after one. No button on a phone that cannot share a picture.
    story().then((f) => { const at = app.querySelector('.story'); if (!at || !navigator.canShare?.({ files: [f] })) return; at.outerHTML = button('Picture for your story', 'story', 'quiet'); picture = f; }).catch(() => {});
  }
  if (s.line) cue(s.line);
  if (s.type === 'verdict') cue(result(game.players, game.votes).caught ? 'caught' : 'escaped');
  if (s.type === 'talk') {
    const tick = () => { const t = Math.max(0, Math.floor((Date.now() - game.since) / 1000)); app.querySelector('.clock').textContent = t < 3600 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : ''; }; // no clock when they continue on another day
    tick(); ticking = setInterval(tick, 1000);
  }
  scrollTo(0, 0); const h = app.querySelector('h1'), over = h.previousElementSibling;
  if (over?.tagName === 'P') { over.id = 'over'; h.id = 'title'; h.setAttribute('aria-labelledby', 'over title'); } // “Pass the phone to Jule”, not only “Jule”
  h.tabIndex = -1; h.focus({ preventScroll: true });
  if (place >= 0 && !again.length) { app.querySelectorAll('[data-act]')[place]?.focus(); place = -1; }
};

// A picture for a story. It says who played and how it went, never who did it.
const story = async () => {
  const image = (src) => { const i = new Image(); i.src = src; return i.decode().then(() => i); };
  const [sun, luca] = await Promise.all([image(`data:image/svg+xml,${encodeURIComponent(flower('', 'flower').replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"'))}`), image('img/luca.jpg'), document.fonts.load('96px Gloock'), document.fonts.load('600 44px "Instrument Sans"')]);
  const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 }), x = c.getContext('2d'), { caught } = result(game.players, game.votes);
  const line = (text, y, font, color = '#2a0b14') => { x.fillStyle = color; x.font = font; x.fillText(text, 540, y, 920); };
  x.textAlign = 'center'; x.fillStyle = '#ffc61a'; x.fillRect(0, 0, 1080, 1920);
  line('We all dated', 390, '110px Gloock'); line('the same man', 505, '110px Gloock');
  x.drawImage(sun, 90, 560, 900, 900);
  x.save(); x.beginPath(); x.arc(540, 1010, 205, 0, 7); x.clip(); x.drawImage(luca, 300, 790, 480, 596); x.restore();
  const names = game.players.map((p) => p.name), half = Math.ceil(names.length / 2);
  line(`${names.slice(0, half).join(', ')},`, 1510, '600 44px "Instrument Sans"'); line(new Intl.ListFormat('en').format(names.slice(half)), 1566, '600 44px "Instrument Sans"');
  line(caught ? 'We caught her.' : 'She got away with it.', 1672, '76px Gloock', '#c8102e');
  line(['Everyone Dated Luca', live && location.host].filter(Boolean).join(' · '), 1740, '600 34px "Instrument Sans"');
  return new File([await new Promise((done) => c.toBlob(done))], 'everyone-dated-luca.png', { type: 'image/png' });
};

// The share menu of the phone. Without one, or when the browser refuses it: copy.
const send = async (b) => {
  const name = app.className.slice(3), text = letter[name](); b.dataset.label ??= b.textContent; b.ariaLive = 'polite';
  const sent = () => name === 'ask' && count('ask');
  try { if (SEND) { await navigator.share({ text }); return sent(); } } catch (e) { if (/^(Abort|InvalidState)Error$/.test(e.name)) return; }
  try { await navigator.clipboard.writeText(text); sent(); b.textContent = 'Copied. Now paste it'; }
  catch {
    const box = app.querySelector('.letter, .link') ?? b.insertAdjacentElement('beforebegin', Object.assign(document.createElement('p'), { className: 'link', textContent: text }));
    getSelection().selectAllChildren(box); b.textContent = 'Now copy the marked text';
  }
};
const spot = (b) => [...app.querySelectorAll('[data-act]')].indexOf(b);
const ACT = {
  ...Object.fromEntries(['cover', 'ask', 'invite', 'pay', 'paid', 'setup'].map((name) => [name, () => show(name)])),
  tease: () => { show('tease'); cue('note'); ACT.play(); },
  send,
  story: () => navigator.share({ files: [picture] }).catch(() => {}),
  buy: () => { count('pay'); location.href = checkout(game.players ? 'table' : 'cover'); },
  unpay: () => (game.players ? (game.back = game.at, go(steps(game.players).findIndex((s) => s.type === 'talk'))) : show('setup')),
  resume: () => { const g = load(); if (!g) return show('cover'); game = g; awake(); keep(); show(); },
  add: () => { names.push(''); show('setup'); document.getElementById(`name${names.length - 1}`).focus(); shown = 0; },
  drop: (b) => { names.splice(b.dataset.i, 1); show('setup'); app.querySelector('[data-act=add]').focus({ preventScroll: true }); },
  deal: () => {
    if ([...app.querySelectorAll('input')].some((i) => !i.reportValidity())) return;
    game = { players: deal(names.map((n) => n.trim()).map((n, i, all) => (all.indexOf(n) < i ? `${n} (${i + 1})` : n))), votes: [], dealt: Date.now() }; count('start'); awake(); keep(); go(0);
  },
  play: () => { if (sound.error) sound.load(); if (sound.ended) sound.currentTime = 0; sound.paused ? sound.play().catch(() => {}) : sound.pause(); },
  open: () => { open = true; choice = null; show(); },
  next: () => { open = again.length > 1 && open; if (again.length) { again.shift(); show(); return; } const speaks = () => /^(play|verdict)$/.test(step().type), was = speaks(); next(); if (was && speaks()) ACT.play(); }, // one recording leads to the next
  card: (b) => { place = spot(b); again = (step().round === 1 ? [1] : [1, 2]).map((part) => ({ type: 'card', p: +b.dataset.p, part })); show(); },
  hear: (b) => { place = spot(b); again = [{ type: 'play', line: b.dataset.line }]; show(); ACT.play(); },
  back: () => { again = []; show(); },
  pick: (b) => { choice = b.dataset.guest; app.querySelectorAll('.pick button').forEach((o) => o.setAttribute('aria-pressed', o === b)); app.querySelector('[data-act=vote]').disabled = false; },
  vote: () => { game.votes[steps(game.players)[game.at].p] = choice; ACT.next(); },
  count: (b) => {
    const box = app.querySelector('.count'), say = ['3', '2', '1'], { type } = step();
    b.disabled = true; app.querySelector('.ready').remove(); box.textContent = say.shift();
    ticking = setInterval(() => {
      if (say.length) { box.textContent = say.shift(); return; }
      clearInterval(ticking); shown = performance.now();
      box.className = 'counted'; box.ariaLive = 'off'; box.innerHTML = { point: '<p>Point! Who has the most fingers? Ask her one more question, and look at her face.</p>', heels: '<p>Hands up! Is your hand still up? Then say where and when they came off. One sentence.</p>', fingers: `<p>Hands up! Look around. This is Luca’s calendar:</p><section class="paper">${lies()}</section>` }[type];
      b.textContent = { point: 'She has answered', heels: 'Now talk', fingers: 'Continue' }[type]; b.dataset.act = 'next'; b.disabled = false; box.tabIndex = -1; box.focus({ preventScroll: true });
    }, 1000);
  },
  finish: () => { try { localStorage.removeItem(SAVE); } catch { /* nothing was saved */ } game = { players: null, at: 0, votes: [] }; show('cover'); },
};
app.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && performance.now() - shown > 400) ACT[b.dataset.act](b); });
app.addEventListener('input', ({ target: t }) => {
  if (t.dataset.i) names[t.dataset.i] = t.value;
  else if (t.name === 'receipt') { paid = receipt(t.value.match(/\?paid=\S+/)?.[0]); if (paid) { try { localStorage.setItem(PAID, paid); } catch { /* private mode: open until the page closes */ } show(); } }
  else { const b = app.querySelector('[data-act=send]'); b.textContent = b.dataset.label ?? b.textContent; invite[t.name] = t.value; app.querySelector('.letter').textContent = letter[app.className.slice(3)]().replace(/'/g, '’'); }
});

// Keep the screen on while they talk. Phones that refuse simply go to sleep, and the game waits.
const awake = () => navigator.wakeLock?.request('screen').catch(() => {});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && open) { open = false; show(); } // a locked phone must not wake up with a secret card
  if (!document.hidden && game.players) awake();
});

count(bought ? 'paid' : from === 'chat' ? 'back' : 'visit');
if (/^(ig|tt)$/.test(from)) count(from); // the link in the profile on Instagram or TikTok
show(bought ? 'paid' : 'cover');
