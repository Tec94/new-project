# Text the cast

Tiny AI soaps. A clip ends on a secret, and the viewer texts the character who does not know it.

- `src/casts.js`: the shows. Each episode lists what every character saw. A character is only ever prompted with their own list.
- `src/worker.js`: the API. Limits per person and one hard daily AI budget, below Cloudflare's free allowance.
- `src/show.js`: prompts, and shows that visitors import.
- `public/`: the page. No build step.
- `clips/make.py`: pictures + voice lines + word times in, vertical clip with captions out.

## Import a show

A link is checked and saved, and its public title is shown. The video is never fetched: TikTok, YouTube and Instagram do not allow it.
To text the characters, the visitor adds a screen recording or writes what happens. The browser cuts it into small pictures and sound,
the model works out who saw what, and the show is kept in that browser only.

## Run

    npm test                      # needs Node 22.13 or newer, nothing to install
    npx wrangler dev              # needs a Cloudflare login: the models run there

## Put it online

1. `npx wrangler login`
2. Only on a new account: `npx wrangler d1 create text-the-cast`, then put the id into `wrangler.jsonc`
3. `npx wrangler secret put STATS_KEY` (any long random text)
4. `npm run deploy`
5. Numbers: `/api/stats?key=<STATS_KEY>`

Before the first real visitor: set `released` in `src/casts.js` to the number of episodes that are posted, and add the site owner's legal notice.
