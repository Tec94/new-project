# Everyone Dated Luca

A voiced murder mystery for 4 to 8 friends on one phone. The phone narrates, goes around for secret cards, and counts the vote. A static page with no account. A small worker counts the steps of the sale, and the game plays without it.

**Spoiler: `public/game.js` and the tests name the killer. Play first, read later.**

- `public/game.js`: guests, spoken lines, and the order of the screens. No page code.
- `public/app.js`: the page. Yellow screens are for everybody, dark red ones for the player who holds the phone.
- `public/audio/`: made by `audio.py` from ElevenLabs voices (model `eleven_v4`). The script adds the pauses and writes the word times for the captions.
- `public/img/`: stills from our soap, made with AI. `public/fonts/`: Gloock and Instrument Sans, open licence in `OFL.txt`.

## Run

    npx serve luca/public
    node --test luca/test/*.test.js

## Change a spoken line

1. Change it in `LINES` in `public/game.js` and record it again with the same voice.
2. Save it as `<line>.mp3` with its word times as `<line>.json`, a list of `[word, start, end]`, next to the other raw files.
3. Run `python3 luca/audio.py <folder>`. A test fails when a line has no recording, or when the words and the times do not match.

## Publish

Not online. It needs the yes of the owner first.

1. In the Stripe Dashboard, turn on [Managed Payments](https://dashboard.stripe.com/settings/managed-payments). Stripe is then the seller for the customer: it handles sales tax, refunds and consumer rules, for an extra fee. Stripe checks each account first. Without it, a seller in Germany has to add a withdrawal button to this page (§ 356a BGB) and handle EU sales tax.
2. Make a payment link for one product, a video game, at $12, paid once. After payment, redirect to `https://<site>/?paid={CHECKOUT_SESSION_ID}`.
3. Fill `public/config.js`: the payment link and the address of the legal notice. An empty `payLink` keeps the whole game free and hides the price.
4. In `luca/`: `npx wrangler deploy` (makes the database and writes its id into `wrangler.jsonc`, commit that), then `npx wrangler d1 migrations apply DB --remote`, then `npx wrangler secret put STATS_KEY` (any long random text).
5. Buy it once yourself, on a phone, from inside TikTok. Then refund it.

Round one is free. The page asks for the payment before the stairs, never between two cards. The payment opens the game on that phone, and the link on the thank-you page opens it on any other. The page does not ask Stripe if the receipt is real, so a buyer can share that link. Fine for the first test, not after it.

Numbers per day: `/api/stats?key=<STATS_KEY>`. `visit` opened the page, `start` dealt the cards, `round1` reached the payment screen, `pay` tapped Pay, `paid` came back from Stripe, `end` saw the ending. It counts steps, not people, and keeps nothing about anybody. Nothing is counted while `payLink` is empty.

## Not checked yet

- A real evening with real people: the length (45 minutes is a guess), the balance, and whether it is fun. On paper, a table that listens to everything has two suspects left after the finger count, and needs one more thought.
- The page and the sound on a real iPhone.
- A real payment. The way to Stripe and back was tested with a stand-in page.
