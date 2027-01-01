import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import times from '../public/audio/times.js';
import { GUESTS, KILLER, LINES, MEANWHILE, MIN, MAX, PROOF, calendar, caption, deal, freeUntil, groupChat, invitation, payForUs, receipt, result, starter, steps, tellAFriend } from '../public/game.js';

const all = Object.keys(GUESTS), core = all.slice(0, 4), extra = all.slice(4);
const tables = Array.from({ length: 2 ** extra.length }, (_, bits) => [...core, ...extra.filter((_, i) => bits >> i & 1)]);
const seat = (guests) => guests.map((guest) => ({ name: guest, guest }));

test('every table has one answer, and round two points at the wrong woman', () => {
  assert.equal(tables.length, 16);
  for (const table of tables) {
    const gold = table.filter((g) => GUESTS[g].shoes === 'gold heels');
    const milan = table.filter((g) => /Milan/.test(GUESTS[g].lie));
    assert.deepEqual(gold.filter((g) => milan.includes(g)), [KILLER], 'stairs + pocket recording = only the killer');
    assert.deepEqual(gold.filter((g) => GUESTS[g].lips === 'red'), ['bianca'], 'lipstick + stairs = only Bianca, who is innocent');
  }
});

test('the finger count exposes a lie: only the killer can leave a gap at Milan', () => {
  for (const table of tables) {
    const list = calendar(seat(table));
    assert.equal(new Set(list.map((l) => l.number)).size, table.length, 'no number twice');
    const honest = table.filter((g) => g !== KILLER).map((g) => GUESTS[g].number);
    assert.deepEqual(list.filter((l) => !honest.includes(l.number)).map((l) => l.lie), ['In Milan until Monday']);
    assert.ok(list.every((l) => l.number <= 10), 'fits on two hands');
  }
});

test('the cover of the killer leaves two suspects, and the call to the bar clears the other one', () => {
  const { cover, advice } = GUESTS[KILLER], { lie, number, secret, answers } = GUESTS.bianca, kept = steps(seat(core)).filter((s) => s.type === 'last').map((s) => s.guest);
  assert.ok(cover.includes(lie.toLowerCase()), 'she claims the same lie as Bianca');
  assert.equal(number, 5);
  assert.match(advice, /show five.*Do not say the word “Milan” before that/s, 'the word that gives her away comes from the phone first');
  for (const table of tables) {
    const shown = table.map((g) => (g === KILLER ? number : GUESTS[g].number));
    assert.deepEqual(table.filter((_, i) => shown.filter((n) => n === shown[i]).length > 1).sort(), ['bianca', KILLER].sort());
  }
  assert.match(PROOF[1], new RegExp(`number ${GUESTS[KILLER].number}\\.`));
  assert.match(PROOF.at(-1), new RegExp(`Milan was for ${GUESTS[KILLER].name}\\.`));
  assert.match(secret, /at 10:50 you each drank a Negroni/i);
  assert.match(GUESTS[KILLER].ask, /^To Bianca: “Whose lipstick/, 'somebody at every table asks for it, so that Bianca has to admit it');
  assert.match(answers, /same number as you\. Yours is the real one/, 'she can find out who the killer is, but the card does not say it');
  assert.match(advice, /First he told her Milan\. Then she caught him/, 'her story still fits after the call to the bar, so the last duel is open');
  assert.deepEqual(kept, ['margot', 'ines'], 'after the fingers comes one clue against Bianca, and before the vote comes one for her, at every table');
  assert.match(GUESTS.margot.last, /Bianca.*“I am not finished with him\.”/);
  assert.match(GUESTS.ines.last, /ten to eleven.*Room 909.*I told her that I have a headache\. She came up anyway/);
  assert.ok(all.every((g) => !!GUESTS[g].last === kept.includes(g)), 'no clue is lost');
  for (const g of all) assert.ok(GUESTS[g].gossip, 'the killer has something to tell too, or the table sees that she has nothing');
  assert.match(caption('pocket'), /going to call you FROM Milan/);
});

test('no recording breaks the alibi that the card gives to the killer', () => {
  const { was, gossip } = GUESTS[KILLER], alibi = was.split('“')[1].split('”')[0];
  for (const word of ['lift', 'stairs', 'bar', 'terrace', 'lobby']) assert.ok(!alibi.includes(word), word);
  assert.match(gossip, /Bianca/);
  assert.match(GUESTS.bianca.was, /Ask me later/, 'Bianca must not deny the room before her second card tells her about it');
});

test('the phone clears Bianca only after the vote, so the last word is a real choice', () => {
  const s = steps(seat(core)), at = (f) => s.findIndex(f);
  assert.ok(at((x) => x.type === 'fingers') < at((x) => x.round === 3) && at((x) => x.round === 3) < at((x) => x.round === 4) && at((x) => x.round === 4) < at((x) => x.type === 'vote'));
  assert.equal(at((x) => x.line === 'slip'), s.findLastIndex((x) => x.type === 'vote') + 1);
  assert.equal(at((x) => x.line === 'reveal'), at((x) => x.line === 'slip') + 1);
});

test('in round one Bianca speaks after the killer, in every order of seats', () => {
  for (let i = 0; i < 4; i++) for (const order of [core, core.toReversed()]) {
    const p = seat([...order.slice(i), ...order.slice(0, i)]), from = p.indexOf(starter(p));
    assert.equal(p[(from + p.length - 1) % p.length].guest, 'bianca');
  }
});

test('each question goes to somebody who is always there, and never to herself', () => {
  for (const g of all) for (const q of ['first', 'ask']) {
    const to = GUESTS[g][q].match(/^To (the woman on your left|\w+)[,:]/)[1];
    assert.ok(['all', 'the woman on your left'].includes(to) || (core.includes(to.toLowerCase()) && to.toLowerCase() !== g), g);
  }
});

test('nothing said out loud names a guest who may be missing', () => {
  for (const id in LINES) for (const g of extra) assert.ok(!caption(id).includes(GUESTS[g].name), `${id} names ${g}`);
  for (const g of all) for (const e of extra) if (g !== e) assert.ok(!Object.values(GUESTS[g]).join().includes(GUESTS[e].name), `${g} mentions ${e}`);
});

test('before the reveal, no shared line names the killer', () => {
  for (const id of Object.keys(LINES).slice(0, Object.keys(LINES).indexOf('reveal'))) assert.ok(!caption(id).includes(GUESTS[KILLER].name), id);
});

test('the table has a different question for each card, and none of them is about a guest', () => {
  assert.equal(new Set(MEANWHILE).size, 2 * MAX);
  for (const q of MEANWHILE) for (const g of all) assert.ok(!q.includes(GUESTS[g].name), q);
});

test('the invitation is the one that the last line of the evening talks about', () => {
  assert.ok(caption('goodnight').includes(invitation('', '').split('\n')[0]));
  assert.equal(invitation('', '').includes('undefined'), false);
  assert.match(invitation('Friday', 'My kitchen'), /\n\nWhen: Friday\nWhere: My kitchen\n\n/);
  for (const g of all) assert.ok(!invitation('', '').includes(GUESTS[g].name));
});

test('the message for the group chat says that it is a game, and the invitation does not', () => {
  assert.match(groupChat('Saturday at eight', 'My kitchen', 'https://x.test/?from=chat'), /^Saturday at eight\? My kitchen\. It’s a murder mystery game\..*\nhttps:\/\/x\.test\/\?from=chat$/);
  assert.match(groupChat('', '', ''), /^Girls’ night\?.*Who’s in\?$/);
  assert.doesNotMatch(invitation('', ''), /mystery|game|murder/i);
});

test('the two messages that leave the table carry the link and no name of a guest', () => {
  for (const text of [payForUs('https://x.test/pay'), tellAFriend('https://x.test/')]) {
    assert.match(text, /\nhttps:\/\/x\.test\//);
    for (const g of all) assert.ok(!text.includes(GUESTS[g].name), g);
  }
  assert.ok(!tellAFriend('').includes('\n'), 'no link while the page is private');
});

test('deal gives each player a different guest and always seats the first four', () => {
  for (let n = MIN; n <= MAX; n++) for (let i = 0; i < 200; i++) {
    const guests = deal(Array(n).fill('x')).map((p) => p.guest);
    assert.equal(new Set(guests).size, n);
    assert.ok(core.every((g) => guests.includes(g)));
  }
});

test('she is caught only with more votes than anyone else', () => {
  const players = seat(core); // bianca, margot, tess, ines
  assert.deepEqual(result(players, ['tess', 'tess', 'bianca', 'bianca']).winners.map((p) => p.guest), ['tess'], 'a tie lets her go');
  const r = result(players, ['tess', 'tess', 'bianca', 'margot']);
  assert.equal(r.caught, true);
  assert.deepEqual(r.winners.map((p) => p.guest), ['bianca', 'margot']);
});

test('everyone gets two cards and one vote, and every line has its recording', () => {
  for (const table of tables) {
    const s = steps(seat(table));
    for (const [type, n] of [['card', 2], ['vote', 1]]) assert.equal(s.filter((x) => x.type === type).length, n * table.length);
  }
  for (const id in LINES) assert.equal(times[id].length, caption(id).split(' ').length, `${id}: one time for each word`);
  for (const id in LINES) assert.ok(existsSync(new URL(`../public/audio/${id}.mp3`, import.meta.url)), `${id}.mp3 is missing`);
  assert.ok(Object.keys(LINES).every((id) => !/[[\]]/.test(caption(id))));
});

test('the free part ends after the recording of the stairs, and never between two cards', () => {
  for (const table of tables) {
    const all = steps(seat(table)), free = all.slice(0, freeUntil(seat(table)));
    assert.deepEqual(free.slice(-3), [{ type: 'talk', round: 1 }, { type: 'point' }, { type: 'play', line: 'stairs' }]);
    assert.equal(free.filter((s) => s.type === 'card').length, table.length, 'each guest had her first card');
    assert.ok(!all.slice(free.length).some((s) => s.part === 1 || s.round === 1));
  }
});

test('only the return address of a Stripe payment counts as a receipt', () => {
  const id = `cs_live_${'a1B2'.repeat(12)}`;
  assert.equal(receipt(`?paid=${id}&utm_source=x`), id);
  for (const end of ['.', ',', ' ', ')']) assert.equal(receipt(`?paid=${id}${end}`), id, 'a link copied out of a sentence');
  for (const q of ['', '?paid=', '?paid=1', '?paid=true', '?paid=cs_live_', `?paid=${id}"><b>`, '?paid={CHECKOUT_SESSION_ID}']) assert.equal(receipt(q), undefined, q);
});
