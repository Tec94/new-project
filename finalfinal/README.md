# Final Final

One free page for freelancers. Paste a messy client chat, get one clean list: what to do now, what to ask, what needs an OK first, and what the client dropped.
From the open points it drafts questions. The freelancer approves them, the client taps the answers on the design through a link.
It runs in its own worker, apart from the soap in the folder above. "Final Final" is a working name, not checked for trademarks or domains.

- `public/`: the page (`index.html`, `app.js`) and the client side (`q.html`, `q.js`). No build step. Lists stay in the browser of the freelancer.
- `public/example.json`: the example, written by hand. It costs no AI.
- `src/sort.js`: the two prompts, and the checks on what comes back. Each item must quote the chat. When the quote is not in the chat, the page says so.
- `src/worker.js`: the limits, the links and the counts. Pasted chats are never stored or logged. Links, pictures and answers are deleted after 30 days, or when the freelancer deletes the link.
- `art/make.py`: draws the sprites (needs Pillow and numpy).

The AI is Gemma 4 on Cloudflare, inside the free daily amount. The page stops for the day at 1,900 neurons, because the soap may use 8,000 of the 10,000.

## Run

    npm test                      # in the folder above, nothing to install
    npx wrangler d1 migrations apply DB --local
    npx wrangler dev              # needs a Cloudflare login for the AI
    node check-model.mjs http://localhost:8787

## Put it online

1. `npx wrangler login`
2. `npx wrangler d1 create final-final`, then put the id into `wrangler.jsonc`
3. `npx wrangler d1 migrations apply DB --remote`
4. `npx wrangler dev` and `node check-model.mjs`: every line must say ok, three runs in a row. Gemma itself was not tested yet, only a stand-in.
5. `npx wrangler deploy`
6. `npx wrangler secret put STATS_KEY` (any long random text)
7. Numbers: `/api/stats?key=<STATS_KEY>`

Add a legal notice and a privacy text before real visitors come: the page sends private chats to an AI.

## The test

Show it to 10 freelancers who build websites.

- Pass: 3 of the first 10 sort a second chat (`sorted_twice`), and at least 1 taps "I would pay for that".
- Stop: nobody sorts a second chat.
