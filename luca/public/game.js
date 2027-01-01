// The whole mystery: who the guests are, what each one knows, what is said out loud, and who wins.
// `luca/test/game.test.js` proves that every table of 4 to 8 has exactly one answer.

// The first four always play. The rest join at bigger tables, so nothing that the table needs may depend on them.
export const GUESTS = {
  bianca: {
    name: 'Bianca', who: "Luca's fiancée", lips: 'red', shoes: 'gold heels', number: 5, lie: 'Upstairs with a headache',
    say: 'You are engaged to him. You have the ring, the date (the first of May) and a dress from Milan that Nonna chose. Say this: “He chose the ring himself. You can tell. But the dress is from Milan.” In the evenings he was “at the gym”. Every evening.',
    was: 'In the ladies’ room, alone, practising what you will say to him about the wedding. But you were upstairs with Luca before eleven. Somebody asks about Room 909, a drink or a lipstick? Do not say no. Take your sip and say “Ask me later.” They ask something else about it? Then admit it.',
    first: 'To all: “Hands up. Who thought she was the only one?” Wait until everybody has answered.',
    mission: 'Get someone to compliment your ring.',
    secret: 'At a quarter to eleven, downstairs, Luca told you that he had a headache and was going up. You went after him, to Room 909. His calendar lay open on the table. At 10:50 you each drank a Negroni, and you asked him why your ring turns your finger green. You never got to the wedding, because his head hurt.\n**The red kiss on the glass is yours.**\nAt eleven you took the lift down, and you did not go up again. Your feet hurt, so you took your heels off in the lift and carried them to the ladies’ room, next to the service stairs. You were there by five past eleven, you put them back on, and you stayed.\nIn the lift you left a voice message for your sister: “I am not finished with him.” You meant the wedding.',
    answers: 'Admit each of these things when someone asks. Nobody asks? Say nothing.\nSomebody says that she saw you, and that you were furious? You did not go past the cloakroom, and you were not furious. You were disappointed.\nDid you take the stairs? Never.\nDid you sit at the bar, write on a napkin or give him money? Never.\nDid you read his calendar? No, you only saw that it lay open.\nDid he tell you that he was in Milan tonight? No, you were at the same party.\nWhen did you hear about the headache? At a quarter to eleven, not before.\n**Later, somebody may show the same number as you. Yours is the real one, so fight for it. Who knew about your headache, and since when?**',
    gossip: 'At half past ten you heard Margot in the lobby, shouting “Forty thousand!” into her phone. And Nonna? You met her once, in spring, in Milan, when she chose your dress. She was in perfect health. You have not spoken to her since.',
    ask: 'To Tess: “I met Nonna once. Did he ever talk to you about her?”',
  },
  margot: {
    name: 'Margot', who: 'His business partner', lips: 'plum', shoes: 'gold heels', number: 2, lie: 'At dinner with investors',
    say: 'He sold you half of a beach bar. He has the ideas. You have the credit card. Try this: “The furniture comes from Milan. So he says.” If someone asks about the bar, say: “I own the half with the bills.”',
    was: 'On the terrace, alone, on hold with your bank.',
    first: 'To Ines: “A year of free drinks. Who pays for that?”',
    mission: 'Get someone to say “sunscreen”. Do not say it first.',
    secret: 'Luca owes you forty thousand euros. Tonight you found out that **the beach bar does not exist**. The photos are of somebody else’s beach.\nAt half past ten you shouted the sum into your phone, in the lobby. If someone asks about money, tell them everything.\nYou took your heels off on the terrace at twenty past eleven, because they hurt. If someone asks, admit that too.',
    gossip: 'At eleven, on your way to the terrace, you saw Bianca come out of the lift. She was barefoot, with her gold heels in her hand.',
    ask: 'To all: “Hands up. Who gave him money?” Wait until everybody has answered.',
    answers: 'Did Bianca say something when she came out of the lift? Yes, but say “Ask me later.” The phone tells you when.',
    last: 'I did not want to say this about a friend. When Bianca came out of the lift, she was talking into her phone. She said: **“I am not finished with him.”** Then she walked towards the ladies’ room and the service stairs.',
  },
  tess: {
    name: 'Tess', who: 'Cabin crew', lips: 'nude', shoes: 'gold heels', number: 3, lie: 'In Milan until Monday', killer: true,
    // Without this cover the finger count points at her alone, at every table. With it, two women show five.
    cover: 'Do not say that. Say that he **went upstairs with a headache**, and that he told you so at the cake, at ten. Bianca has the same story.',
    say: 'You met him on a plane. Three months of airport goodbyes, and he cried at every one. Try this: “Security brought him a chair.”',
    was: 'In Room 909. So make something up. Nice and boring: “In the cloakroom, looking for my coat. It was the wrong coat twice.”',
    first: 'To Margot: “Half a beach bar. Which half?”',
    mission: 'Do not get caught.',
    secret: 'Here is why you did it. Luca told you his Nonna was dying in Milan, and you gave him your savings for her operation. Six thousand euros.\nTonight, at twenty to eleven, you **saw Nonna doing the limbo**. You said “But she is dying”, and somebody may have heard you.\nYou took the stairs at 11:09, barefoot. At half past eleven you sat at the bar and wrote “6,000 € for Nonna’s operation in Milan” on a napkin.\nNone of that was you, of course.',
    gossip: 'At eleven a barefoot woman came past the cloakroom. You think it was Bianca, **and she was furious.** (You made that up. Say it anyway.)',
    advice: 'You saw his calendar. The number of Bianca is five. When you all show your numbers, **show five, not three.**\nDo not say the word “Milan” before that.\nAfter that, say: “We cannot both be five. Her dress is from Milan. **She is the three.** First he told her Milan. Then she caught him at his own party, and he used my headache on her.”\nThey ask about the time? “He told me at ten, and her at a quarter to eleven. Mine is the first one. Hers is the copy.”\nThey hear that Luca called the bar about a headache? “Of course. At ten it worked on me, so he used it again on her.”',
    ask: 'To Bianca: “Whose lipstick is on that glass?”',
    answers: 'At twenty to eleven you were at the buffet, with your back to the dance floor.\nAt half past eleven you were watching the band.\nYou never gave him money.\nNonna? He showed you videos, and she is a wonderful dancer.\nYour heels? They came off for a minute in the cloakroom, at twenty past eleven. Admit it, it makes you look honest.\nAnything else? Make it up. You are the only one who may.',
  },
  ines: {
    name: 'Ines', who: 'Head bartender at this hotel', lips: 'red', shoes: 'black flats', number: 7, lie: 'In the cellar, choosing wine',
    say: 'He came to your bar every night for a year. He never paid for one drink. Try this: “His bill is longer than our wine list.”',
    was: 'Behind the bar, alone, crushing ice.\nDid somebody order drinks for Room 909? Not from you. But before that you were away for a while to fetch ice, so say “I do not know.”',
    first: 'To Bianca: “He sat at my bar every night. Where did you think he was?”',
    mission: 'Get someone to say “Cheers” to you.',
    confess: 'Tonight at nine you asked him to pay his bill, and he gave you one more sunflower. You pushed all his sunflowers into the ice crusher, one by one, and you said “I will kill him.” The whole kitchen clapped.',
    gossip: 'At half past eleven a woman sat down at your dark bar and drank a double whisky in one go. You never saw her face, and she never said a word. She wrote **“6,000 € for Nonna’s operation in Milan”** on a napkin. **She was barefoot, and her gold heels were on the counter.**',
    ask: 'To Margot: “When does the beach bar open?”',
    answers: 'The woman at your bar stayed for five minutes, and she left the napkin there. It was too dark to see lipstick or a dress.',
    last: 'My kitchen boy has just told me something. Shortly before ten to eleven I was fetching ice. Luca called the bar from Room 909, and the boy answered. Luca said: **“Two Negronis, please. I told her that I have a headache. She came up anyway.”**',
  },
  coco: {
    name: 'Coco', who: 'Influencer', lips: 'pink', shoes: 'gold heels', number: 1, lie: 'On a digital detox in the mountains',
    say: 'You posted a photo of his hand once. Only the hand. It got nine thousand likes.',
    was: 'On the dance floor, filming Nonna.',
    first: 'To all: “Who here follows me? Be honest.” Wait until everybody has answered.',
    mission: 'Take a group photo. Look at it, and say “Again.”',
    confess: 'You bought his followers. All eleven thousand of them.',
    gossip: 'You watched your first video of the limbo again, the one from twenty to eleven. Behind the camera a woman whispers: **“That is Nonna?”** She sounds like she is about to cry. You never see her. Your own heels stayed on all night.',
    ask: 'To all: “Who stood behind me at twenty to eleven?” Wait until everybody has answered.',
  },
  frankie: {
    name: 'Frankie', who: 'His therapist', lips: 'bare', shoes: 'black boots', number: 4, lie: 'On a silent retreat',
    say: 'You were his therapist. Yes, you know. You have talked about it with your own therapist.',
    was: 'Asleep in the lobby, in an armchair behind a big plant. You saw nobody.',
    first: 'To Tess: “He cried at every airport. Did you ever see a real tear?”',
    mission: 'Ask “And how did that make you feel?” three times.',
    confess: 'You wrote “charming, no morals, great hair” in his file, and then you gave him your number.',
    gossip: 'In his last session he said: **“I told one of them that Nonna is dying. It worked really well.”** He did not say which one. It was private, but he is dead.',
    ask: 'To Bianca: “When did you last talk to Nonna?”',
  },
  priya: {
    name: 'Priya', who: 'His lawyer', lips: 'red', shoes: 'silver heels', number: 6, lie: 'At a funeral',
    say: 'You bill by the hour. He owes you for nine hundred of them. If someone asks you something, say: “Good question. That is fifty euros.”',
    was: 'Outside in the snow, arguing with a taxi driver. The road was closed, and he did not want to try.',
    first: 'To Bianca: “When is the wedding? I ask as his lawyer.”',
    mission: 'Say “Objection!” twice, and mean it.',
    confess: 'You wrote a contract that says he may never marry anyone. He signed it without reading it.',
    gossip: 'Last week he asked you if he has to pay back money that somebody gave him **“for an operation”**. You asked whose operation. He said: “Nobody’s.”',
    ask: 'To Ines: “How much is his bill? I ask as his lawyer.”',
  },
  romy: {
    name: 'Romy', who: 'His first date tonight', lips: 'clear gloss', shoes: 'gold heels', number: 8, lie: 'Parking the car',
    say: 'You met him on an app on Tuesday. Tonight he asked you to wait in the lobby. That was at eight. Try this: “He sent me a necklace by courier. After two messages.”',
    was: 'In the lobby, still waiting, on your fourth bread basket. You looked at your phone, not at the people.',
    first: 'To all: “Be honest. How long did he let you wait on your first date?” Wait until everybody has answered.',
    mission: 'Get someone to tell you about their worst first date.',
    confess: 'You already told your mother that he is the one.',
    gossip: 'At twenty to eleven a woman in gold heels stopped in front of you and stared at the dance floor. You only saw her back. She said: **“But she is dying.”** Your own heels came off at eleven, under the table. If someone asks, you have to admit it.',
    ask: 'To all: “Hands up. Who has heard about his Nonna?” Wait until everybody has answered.',
  },
};

const CORE = Object.keys(GUESTS).slice(0, 4), EXTRA = Object.keys(GUESTS).slice(4);
export const KILLER = Object.keys(GUESTS).find((g) => GUESTS[g].killer);
export const MIN = CORE.length, MAX = CORE.length + EXTRA.length;

// What is said out loud. The words in [brackets] tell the voice how to say it. The page shows the text without them.
export const LINES = {
  intro: ['celeste', "[calm] Good evening, ladies. My name is Celeste. I run this hotel at night. [pause] Tonight was Luca Vale's thirty-fifth birthday. There was cake. There was a band. His grandmother, Nonna, is ninety-one and in perfect health, and she is still downstairs, winning the limbo. [short pause] Nobody has told her yet. [pause] At eleven forty I went up to Room nine oh nine with fresh ice, and I found Luca on the carpet. Someone had hit him with a silver ice bucket. Once. [pause] He is very dead. [short pause] His hair is still perfect. [sighs] The police are stuck in the snow, so for now you have me. And you have this. The phone in your hand is Luca's phone. [pause] There is something you should know before we begin. [slowly] He was dating every single one of you."],
  rules: ['celeste', "[calm] The rules are simple. One of you did it. The phone goes around the table, and each of you reads a card, alone. [short pause] If you are the killer, you may lie. Please lie beautifully. [short pause] Everybody else has to tell the truth. If you do not like a question, take a sip instead of answering. One sip each round. [pause] There are three rounds, and then you vote. [mischievously] And keep your card to yourself. At least one person in this hotel should be able to keep a secret."],
  note: ['luca', "[charming] Hey, sunflower. It's me. [softly] I am so sorry I can't be with you tonight. You know I would rather be. [chuckles] You're the only one who really gets me. [short pause] Oh. Somebody's at the door. I'll call you tomorrow, okay? Kiss, kiss... sunflower."],
  glass: ['celeste', "[calm] He sent that at twelve minutes past eleven. [short pause] To all of you. [pause] So at twelve past eleven, Luca was alive. I found him at eleven forty. [pause] There were two glasses on the table in Room nine oh nine. One of them has a kiss on the rim. [slowly] In red lipstick. [mischievously] Look around the table, ladies."],
  stairs: ['adrian', "[serious] Adrian Vale. I own this hotel. Luca was my brother, so I have a few questions too. [pause] The lift broke at five past eleven, with the wedding singer inside. After that, the only way up was the service stairs. There is one camera. [pause] At nine minutes past eleven, a woman goes up. You can't see her face. She is barefoot, and she is carrying a pair of gold heels in her hand. [pause] Nine floors. Barefoot. [exhales] I have never been that angry at anyone. And I grew up with him."],
  slip: ['celeste', "[calm] This is the slip from room service. Two Negronis to Room nine oh nine, at ten fifty. The lady with the red lipstick finished hers and left at eleven. The waiter held the lift for her. [pause] Luca was still alive twelve minutes later."],
  pocket: ['luca', "[nervous] Okay. Okay, hey. Put the ice bucket down. [laughs nervously] You look amazing, by the way. Barefoot. Very... natural. [pause] Look, I can explain Milan. I was going to call you FROM Milan! [pause] [nervous] Sunflower? [gasps] Sunfl"],
  calendar: ['celeste', "[calm] That was at fourteen minutes past eleven. He must have been sitting on the phone. [pause] And then I found his calendar. He gave each of you a number, so that he would not mix up his lies. It is on the back of your necklace. [pause] In a moment, somebody will count to three. Then you all hold up your number, on your fingers. All of you, at the same time. [slowly] And then you look very closely at each other."],
  vote: ['celeste', "[calm] That is enough talking. The phone goes around one last time. Choose the woman who did it. [mischievously] One of you is about to be very rude to a friend."],
  reveal: ['celeste', "[calm] The votes are in. [pause] Luca Vale was killed by... [long pause] Tess. [pause] He told Tess that he was in Milan, sitting beside Nonna's bed. He told her that Nonna needed an operation, and Tess gave him her savings. [pause] Tonight, Tess walked into my hotel, and she saw Nonna doing the limbo. [short pause] The lift was broken. So she took off her gold heels, and she walked up nine floors. And on every floor she got a little angrier. [pause] The ice bucket was simply the first thing she saw."],
  caught: ['celeste', "[warmly] And you caught her. Well done, ladies. [short pause] Tess, your coat is at the front desk. Next to the police."],
  escaped: ['celeste', "[chuckles] And you did not catch her. [short pause] [whispers] Tess, there is a taxi outside. I would take it now."],
  goodnight: ['celeste', "[calm] One last thing. Nobody asked why you were all here tonight. [pause] Each of you found the same invitation under your door. Written by hand. Come to the Vale tonight. He will be there. [pause] [mischievously] I have been told that I have beautiful handwriting. [long pause] [warmly] Good night, ladies."],
};
export const caption = (id) => LINES[id][1].replace(/(\s*\[[^\]]*\])+\s*/g, ' ').replace(/Sunfl$/, 'Sunfl—').replace('nine oh nine', '909').trim();

// For the table, while one player reads. The first eight are for the first card, the other eight for the second card.
export const MEANWHILE = [
  'What is the worst excuse a man ever gave you?',
  'Who at this table would answer an ex at two in the morning?',
  'What tiny thing can ruin a good date for you?',
  'Which of your exes did your mother like too much?',
  'Which text did you regret one second later?',
  'Who here gives the best advice and never takes it?',
  'What is the shortest relationship you ever cried about?',
  'Who here would check his phone, and who would admit it?',
  'Who at this table is the best liar?',
  'Who here has stolen something from a hotel?',
  'Whose story do you believe the least so far?',
  'Who here would tell the police everything in one minute?',
  'Who would you never want to make angry?',
  'Who could hold your phone, unlocked?',
  'Who would forgive him?',
  'Who looked at the photo of Luca a little too long?',
];

// The way to the answer. It is the same at every table, and `game.test.js` checks each step.
export const PROOF = [
  'The woman on the stairs had gold heels.',
  'His last words were about Milan. In his calendar, Milan is number 3.',
  'So if nobody showed a three, the killer hid it. If two of you showed a five, one of the two was lying. His calendar lay open in Room 909, and the killer read it.',
  'At ten to eleven Bianca had a drink with him, and he told the bar: “I told her that I have a headache. She came up anyway.” So the headache was her lie. Milan was for Tess.',
];

/** The invitation that the host sends to her friends. The last line of the evening is about its first sentences. */
export const invitation = (when, where) => ['Come to the Vale tonight. He will be there.', [when && `When: ${when}`, where && `Where: ${where}`].filter(Boolean).join('\n'), 'It is his birthday, so dress up. He likes red lipstick and gold heels.', 'P.S. Do not ask the others who invited them.'].filter(Boolean).join('\n\n');

/** From somebody who pays her part of the evening with one tap: the friend pays, and the paid link comes back. */
export const payForUs = (link) => `Can you pay for our murder mystery? It is one payment for the whole table. Pay here, then send me the link that you get:\n${link}`;

/** For a friend who was not at the table, because those who were know who did it. */
export const tellAFriend = (link) => [`We all dated the same man, and one of us killed him. You need 4 to 8 people, one phone and about an hour. I know who did it, and I will not tell you.`, link].filter(Boolean).join('\n');

/** The first message, for the group chat. It says that this is a game. The invitation does not. */
export const groupChat = (when, where, link) => [`${when || 'Girls’ night'}?${where && ` ${where}.`} It’s a murder mystery game. We all dated the same man, and one of us killed him. We need 4 to 8 people, one phone and about an hour. Who’s in?`, link].filter(Boolean).join('\n');

const shuffle = (list, random) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
/** Gives each player a guest. The killer is always at the table. */
export const deal = (names, random = Math.random) => {
  const guests = shuffle([...CORE, ...shuffle(EXTRA, random).slice(0, names.length - MIN)], random);
  return names.map((name, i) => ({ name, guest: guests[i] }));
};

/** The numbers and lies in the calendar of Luca, only for the guests who are here. */
export const calendar = (players) => players.map((p) => GUESTS[p.guest]).sort((a, b) => a.number - b.number).map(({ number, lie }) => ({ number, lie }));

/** votes[i] is the guest that player i chose. She is caught only if nobody else has as many votes as she has. */
export const result = (players, votes) => {
  const count = Object.fromEntries(players.map((p) => [p.guest, votes.filter((v) => v === p.guest).length]));
  const caught = players.every((p) => p.guest === KILLER || count[p.guest] < count[KILLER]);
  const winners = players.filter((p, i) => (caught ? p.guest !== KILLER && votes[i] === KILLER : p.guest === KILLER));
  return { count, caught, winners };
};

/** Every screen of the evening, in order. `p` is the player who holds the phone alone. */
export const steps = (players) => {
  const round = (type, extra) => players.map((_, p) => ({ type, p, ...extra }));
  return [
    { type: 'play', line: 'intro' }, { type: 'play', line: 'rules' },
    ...round('card', { part: 1 }),
    { type: 'play', line: 'note' }, { type: 'play', line: 'glass' }, { type: 'talk', round: 1 }, { type: 'point' },
    { type: 'play', line: 'stairs' }, ...round('card', { part: 2 }), { type: 'heels' }, { type: 'talk', round: 2 },
    { type: 'play', line: 'pocket' }, { type: 'play', line: 'calendar' }, { type: 'fingers' }, { type: 'last', guest: 'margot' }, { type: 'talk', round: 3 },
    { type: 'last', guest: 'ines' }, { type: 'talk', round: 4 },
    { type: 'play', line: 'vote' }, ...round('vote'),
    { type: 'play', line: 'slip' }, { type: 'play', line: 'reveal' }, { type: 'verdict' }, { type: 'play', line: 'goodnight' }, { type: 'end' },
  ];
};

/** Bianca speaks last in round one. Her lie is the true one, so the copy must not come after it at some tables and before it at others. */
export const starter = (players) => players[(players.findIndex((p) => p.guest === 'bianca') + 1) % players.length];

/** Round one is free, and so is the recording of the woman on the stairs. The first step after it. */
export const freeUntil = (players) => steps(players).findIndex((s) => s.line === 'stairs') + 1;

// shortcut: the page does not ask Stripe if the receipt is real, and a buyer can share the link. Add a server check if sales pass the test.
export const receipt = (query) => new URLSearchParams(query).get('paid')?.match(/^(cs_\w{20,})[\s.,)]*$/)?.[1];
