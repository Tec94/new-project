# Everyone Dated Luca

A voiced murder mystery for 4 to 8 friends on one phone. The phone narrates, goes around for secret cards, and counts the vote. A static page with no account, no server and no tracking.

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

Not online. When it is time: `npx wrangler deploy -c luca/wrangler.jsonc`

## Not checked yet

- A real evening with real people: the length (45 minutes is a guess), the balance, and whether it is fun. On paper, a table that listens to everything has two suspects left after the finger count, and needs one more thought.
- The page and the sound on a real iPhone.
