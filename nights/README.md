# Seven nights

One page for people who cannot stop thinking about someone. She says what she wants, hears one full voice note free, and then sees the price.
It runs in its own worker, apart from the soap in the folder above.

- `public/`: the page. No build step. What visitors write stays in their browser.
  The colors and the motion rules are in `DESIGN.md`. The font is Newsreader (`public/fonts/OFL.txt`).
- `public/audio/`: the recorded parts. A note is four parts in a row, chosen by the answers (`public/note.js`). No AI runs per visitor, so a busy day costs nothing.
- `src/worker.js`: counts the steps, one row per person and step.
- `clips/scripts.json`: the 14 clips. `clips/note.json`: the words of the voice note.
- `clips/build.py`: makes the clips. `clips/note.py`: adds the pauses to the note and writes `public/audio/`.

Nothing is for sale. The price button counts the tap and says so.

## Run

    npm test                      # needs Node 22.13 or newer, nothing to install
    npx wrangler dev

## Put it online

1. `npx wrangler login`
2. `npx wrangler d1 create seven-nights`, then put the id into `wrangler.jsonc`
3. `npx wrangler secret put STATS_KEY` (any long random text)
4. `npm run deploy`
5. Numbers: `/api/stats?key=<STATS_KEY>`

Add a legal notice before real visitors come.

## The test

14 days, one clip a day, one account.

- Pass: two clips over 50,000 views, and `made_percent` is 40 or more.
- Stop: no clip passes 20,000 views.

Never post a clip that claims a result ("he texted me back"), and never promise one.
