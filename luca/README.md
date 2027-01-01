# Everyone Dated Luca

A voiced murder mystery for 4 to 8 friends on one phone. The phone narrates, goes around for secret cards, and counts the vote. A static page with no account. A small worker counts the steps of the sale and sends the recordings in parts, because an iPhone plays no others and the static files of Cloudflare come only whole. On a server without parts, the page plays a copy from memory.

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
2. Make a payment link for one product, a video game, at $12, paid once. Set the tax behaviour of the price to **inclusive**, because Stripe adds tax on top by default and the page promises $12 in total. After payment, redirect to `https://<site>/?paid={CHECKOUT_SESSION_ID}`.
3. Fill `public/config.js`. An empty `payLink` keeps the whole game free and hides the price. `refundDays` is a promise of the owner to the buyer: it shows only when `contact` is filled too. 30 days covers somebody who pays three weeks before the party.
4. In `luca/`: `npx wrangler deploy` (makes the database and writes its id into `wrangler.jsonc`, commit that), then `npx wrangler d1 migrations apply DB --remote`, then `npx wrangler secret put STATS_KEY` (any long random text).
5. If the address is not `everyone-dated-luca.jack-cao.workers.dev`, change it in the `og:` lines of `public/index.html`, or the group chat shows no picture.
6. Check that `curl -s -o /dev/null -w '%{http_code}' -H 'Range: bytes=0-1' https://<site>/audio/note.mp3` prints 206. Then open the page on an iPhone and listen.
7. Buy it once yourself, on a phone, from inside TikTok. Then refund it.

**Free at first?** Skip steps 1 and 2, leave `payLink` empty and fill only `legal`. The page then shows the legal notice, says that it is made with AI, puts its address in the message for the group chat, and counts the steps. Later, fill `payLink` and deploy again in the morning, because an evening after round one would stop at the payment screen.

Round one is free. The page asks for the payment after the recording of the stairs, never between two cards. The friend who pays can do it on her own phone: the payment screen sends her the payment link, and she sends the paid link back. The host opens that link, or pastes it on the payment screen when her chat app opens another browser. The payment opens the game on that phone, and the link on the thank-you page opens it on any other. The page does not ask Stripe if the receipt is real, so a buyer can share that link. That is a choice: a check that fails would stop a table that has paid, in the middle of its evening. `paid` against the sales in Stripe shows how often it happens.

The payment link gets `client_reference_id=cover`, `table` or `friend`, so Stripe shows which screen sold.

Use `https://<site>/?from=ig` as the profile link on Instagram and `?from=tt` on TikTok. Then the numbers say where the visits come from.

Numbers per day: `/api/stats?key=<STATS_KEY>`. They count steps, not people, and keep nothing about anybody. Nothing is counted while `payLink` and `legal` are both empty. While the page is free there is no `table`, `pay` or `paid`: read `start` and `end`.

| Step | When |
|---|---|
| `visit` | Opened the page |
| `ask` | Sent or copied the message for the group chat |
| `back` | Opened it from the message in the group chat |
| `start` | Dealt the cards |
| `table` | Reached the payment screen ten minutes or more after the cards, so a real table |
| `pay` | Tapped Pay |
| `paid` | Came back from Stripe, or opened the link of the buyer on another phone |
| `end` | Saw the ending |
| `ig`, `tt` | Came from the profile on Instagram or TikTok. They are in `visit` too |

How to read them on 14 February. The limits are guesses, so agree on them before the first clip.

| Numbers | Means |
|---|---|
| 10 sales or more to strangers | It sells. Write the second case. |
| Under 500 visits | The clips failed. The game was not tested. |
| 500 visits or more, `ask` under 25 | The first page does not get the evening planned. |
| `ask` 25 or more, `back` under 25 | The message for the group chat does not get the friends. |
| `table` 20 or more, `pay` under 5 | Round one does not earn the money. |
| `pay` 10 or more, under 5 sales | The checkout or the trust fails. |
| `paid` more than three times the sales | Buyers share their link. Let the worker ask Stripe before it opens the game. |

A TikTok account needs 1,000 followers, or a verified business, before its profile link can be tapped. Until then people type the address, so keep it short.

## Not checked yet

- A real evening with real people: the length (an hour is a guess; the last screen shows how many minutes it took), the balance, and whether it is fun. On paper, a table that listens to everything has two suspects left after the finger count, and needs one more thought.
- The page, the sound and the picture for a story on a real iPhone. Whole evenings ran without an error in the engine of Safari (WebKitGTK 2.52), at 320 to 844 pixels.
- A real payment. The way to Stripe and back was tested with a stand-in page.
