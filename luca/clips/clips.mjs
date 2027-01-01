// The clips: what is said, what is shown. Spoken text is copied from LINES in game.js, and the build stops if it does not match.
//
// A beat lasts as long as its words (`say`) plus `tail`, or `hold` seconds. Sounds (`sfx`) are at seconds from the start of the beat.
// Never show or name the killer. Leaving out only her would point at her too, so every clip uses the same five guests
// and never shows three: Bianca, Ines and the killer. `build.mjs` checks this.
export const CAST = ['coco', 'margot', 'frankie', 'priya', 'romy'];

const end = (say, extra) => ({ say, hold: 2.9, show: { end: extra || '4 to 8 friends. One phone.' }, sfx: [['bell', 0]] });
const kiss = ['note', 'Kiss, kiss... sunflower.'];
const flag = (say, text, hold = 1.35) => [
  { say: [say], tail: 0.02, show: { photo: 'luca', zoom: [1.02, 1.06], x: 62 } },
  { hold, show: { photo: 'luca', zoom: [1.2, 1.22], x: 62, grey: true, note: text, flag: 1 }, sfx: [['stop', 0], ['pop', 0.16]] },
];
const pick = (guest, line, hold) => ({ hold, show: { card: guest, line }, sfx: [['swish', 0], ['tick', 0.6], ['tick', 1.2], ['tick', 1.8], ['tick', 2.4]] });

export const CLIPS = [
  {
    id: '1-voice-note', cover: 1.2, title: 'The last voice note he ever sent', until: 3,
    beats: [
      { say: [['note', "Hey, sunflower. It's me."], ['note', "I am so sorry I can't be with you tonight."]], show: { flowers: 1, wave: 'note' } },
      { say: [['note', "You're the only one who really gets me."]], show: { photo: 'luca', zoom: [1.02, 1.1], x: 62, wave: 'note' } },
      { say: [['note', "Oh. Somebody's at the door."], ['note', "I'll call you tomorrow, okay?"], kiss], show: { flowers: 1, wave: 'note' } },
      { say: [['glass', 'He sent that at twelve minutes past eleven.']], tail: 0.35, show: { photo: 'celeste', zoom: [1.02, 1.1], x: 40 } },
      { say: [['glass', 'To all of you.']], tail: 0.7, show: { flowers: 8 }, sfx: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['pop', i * 0.09]) },
      { say: [['glass', 'I found him at eleven forty.']], tail: 0.3, show: { photo: 'luca', zoom: [1.15, 1.05], x: 62, grey: true } },
      end([['glass', 'Look around the table, ladies.']], 'One of you did it.'),
    ],
  },
  {
    id: '2-pick-your-character', cover: 0.8, title: 'Which of his girlfriends are you?', until: 1,
    beats: [
      { say: [['intro', 'He was dating every single one of you.']], show: { photo: 'luca', zoom: [1.02, 1.1], x: 62 } },
      pick('coco', 'You posted a photo of his hand once. Only the hand.', 2.8),
      pick('margot', 'He has the ideas. You have the credit card.', 2.6),
      pick('frankie', 'You were his therapist. Yes, you know.', 2.5),
      pick('romy', 'Tonight he asked you to wait in the lobby. That was at eight.', 2.7),
      pick('priya', 'You bill by the hour. He owes you for nine hundred of them.', 2.9),
      { say: [['rules', 'If you are the killer, you may lie.'], ['rules', 'Please lie beautifully.']], tail: 0.3, show: { photo: 'celeste', zoom: [1.02, 1.1], x: 40 } },
      end([['glass', 'Look around the table, ladies.']]),
    ],
  },
  {
    id: '3-worst-excuse', cover: 0.8, title: 'What is the worst excuse a man ever gave you?', until: 1,
    beats: [
      { say: [['note', "I am so sorry I can't be with you tonight."], ['note', 'You know I would rather be.']], tail: 0.25, show: { flowers: 1 } },
      { hold: 7.8, show: { lies: ['frankie', 'coco', 'priya', 'romy'], every: 1.7, punch: 'That was at eight.' }, sfx: [['pop', 0.12], ['pop', 1.82], ['pop', 3.52], ['pop', 5.22], ['bell', 6.4]] },
      { say: [['stairs', 'Luca was my brother,']], tail: 0.1, show: { photo: 'adrian', zoom: [1.02, 1.06], x: 50, label: 'Adrian, his brother' } },
      { say: [['stairs', 'I have never been that angry at anyone.'], ['stairs', 'And I grew up with him.']], tail: 0.3, show: { photo: 'adrian', zoom: [1.18, 1.26], x: 50, label: 'Adrian, his brother' } },
      { hold: 2.6, show: { game: { step: 'card', zoom: 2 }, head: 'The phone asks your table' }, sfx: [['swish', 0]] },
      end([kiss], 'So, what was yours?'),
    ],
  },
  {
    id: '4-meet-celeste', cover: 0.9, title: 'Your host for the evening has bad news', until: 2,
    beats: [
      { say: [['intro', 'He is very dead.']], tail: 0.3, show: { photo: 'celeste', zoom: [1.02, 1.06], x: 40 } },
      { say: [['intro', 'His hair is still perfect.']], tail: 0.3, show: { photo: 'luca', zoom: [1.25, 1.4], x: 50, y: 12, grey: true } },
      { say: [['intro', 'My name is Celeste.'], ['intro', 'I run this hotel at night.']], show: { photo: 'celeste', zoom: [1.2, 1.28], x: 30, label: 'Celeste, night manager' } },
      { say: [['intro', 'The police are stuck in the snow,'], ['intro', 'so for now you have me.']], show: { photo: 'celeste', zoom: [1.02, 1.08], x: 40, snow: true } },
      { say: [['intro', "The phone in your hand is Luca's phone."]], tail: 0.25, show: { game: { step: 'note', zoom: 1.75 } }, sfx: [['swish', 0]] },
      { say: [['intro', 'There is something you should know before we begin.']], tail: 0.3, show: { photo: 'celeste', zoom: [1.25, 1.35], x: 30 } },
      { say: [['intro', 'He was dating every single one of you.']], tail: 0.4, show: { flowers: 8 }, sfx: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['pop', i * 0.09]) },
      end([['goodnight', 'Good night, ladies.']]),
    ],
  },
  {
    id: '5-last-words', cover: 3, title: 'His last words, recorded by accident', until: 1,
    beats: [
      { say: [['pocket', 'Okay. Okay, hey.'], ['pocket', 'Put the ice bucket down.'], ['pocket', 'You look amazing, by the way.']], tail: 0, show: { tape: 'pocket' } },
      { hold: 1.5, show: { cut: 'The recording goes on.' }, sfx: [['stop', 0]] },
      { say: [['calendar', 'That was at fourteen minutes past eleven.'], ['calendar', 'He must have been sitting on the phone.']], tail: 0.25, show: { photo: 'celeste', zoom: [1.02, 1.12], x: 40 } },
      { say: [['intro', "The phone in your hand is Luca's phone."]], tail: 0.5, show: { game: { step: 'pocket', zoom: 1.75 }, head: 'You hear the rest at your own table' }, sfx: [['swish', 0]] },
      end([['rules', 'One of you did it.']]),
    ],
  },
  {
    id: '6-how-it-works', cover: 0.7,
    beats: [
      { say: [['rules', 'The rules are simple.']], show: { game: { step: 'cover', tap: [[1.25, '[data-act=setup]']] }, head: 'Girls’ night with one dead man' }, sfx: [['tap', 1.25]] },
      { say: [['rules', 'One of you did it.']], tail: 0.25, show: { game: { step: 'setup', bottom: '[data-act=deal]', tap: [[1.15, '[data-act=deal]']] }, head: '1. Type 4 to 8 names' }, sfx: [['tap', 1.15]] },
      { say: [['rules', 'The phone goes around the table,']], show: { game: { step: 'card', tap: [[1.45, '[data-act=open]']] }, head: '2. Pass the phone' }, sfx: [['tap', 1.45]] },
      { say: [['rules', 'and each of you reads a card, alone.']], tail: 0.2, show: { game: { step: 'card', zoom: 2.1, open: true }, head: '3. Read your secret card' } },
      { say: [['rules', 'If you are the killer, you may lie.'], ['rules', 'Everybody else has to tell the truth.']], show: { game: { step: 'talk', zoom: 2, top: '.paper' }, head: '4. Ask each other everything' }, sfx: [['swish', 0]] },
      { say: [['rules', 'There are three rounds,'], ['rules', 'and then you vote.']], show: { game: { step: 'vote' }, head: '5. Vote in secret' }, sfx: [['swish', 0]] },
      { say: [['reveal', 'Luca Vale was killed by...']], tail: 0.05, show: { game: { step: 'reveal' }, head: '6. Find out who did it' }, sfx: [['swish', 0]] },
      { hold: 0.5, show: { cut: '' }, sfx: [['stop', 0]] },
      end([kiss], 'The host plays too.'),
    ],
  },
  {
    id: '7-invitation', cover: 1,
    beats: [
      { say: [['goodnight', 'Come to the Vale tonight.'], ['goodnight', 'He will be there.']], tail: 0.35, show: { game: { step: 'invite', zoom: 2.05, top: '.letter' }, head: 'Do not send this to the group chat' } },
      { hold: 4, show: { game: { step: 'invite', zoom: 2.05, top: 'label', type: [[0.35, 1.9, '[name=when]', 'Saturday, 13 February'], [2.15, 3.1, '[name=where]', 'My kitchen']] }, head: 'Say when and where', sub: 'The 13th is Galentine’s' }, sfx: [...Array(13)].map((_, i) => ['key', 0.35 + i * 0.12]).concat([...Array(8)].map((_, i) => ['key', 2.15 + i * 0.12])) },
      { say: [['rules', 'At least one person in this hotel should be able to keep a secret.']], tail: 0.3, show: { game: { step: 'invite', zoom: 2.05, bottom: '.letter', filled: true }, head: 'Read the P.S.' } },
      { hold: 2.5, show: { game: { step: 'invite', zoom: 2.05, bottom: '[data-act=send]', filled: true, tap: [[0.7, '[data-act=send]']] }, head: 'Send it to each friend alone' }, sfx: [['tap', 0.7], ['swish', 0.8]] },
      end([kiss], 'They find out why at the end.'),
    ],
  },
  {
    id: '8-red-flags', cover: 2.1, title: 'Count the red flags', until: 99,
    beats: [
      ...flag(['note', 'Hey, sunflower.'], 'He calls all of you sunflower.'),
      ...flag(['note', "I am so sorry I can't be with you tonight."], 'You are in the same hotel.'),
      ...flag(['note', "You're the only one who really gets me."], 'There are eight of you.'),
      ...flag(['note', "I'll call you tomorrow, okay?"], 'He will not.', 1.5),
      { say: [['calendar', 'He gave each of you a number,'], ['calendar', 'so that he would not mix up his lies.']], tail: 0.7, show: { photo: 'celeste', zoom: [1.02, 1.1], x: 40, flag: 8, rain: true }, sfx: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['pop', 1.55 + i * 0.16]) },
      end([kiss]),
    ],
  },
];
