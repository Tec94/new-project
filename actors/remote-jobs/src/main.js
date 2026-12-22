import { readFileSync } from 'node:fs';
import { Actor, log } from 'apify';
import { SOURCES, eachLimit, getJson, makeFilter } from './boards.js';

await Actor.init();
const input = { maxItems: 100, includeDescription: true, ...await Actor.getInput() };
const boards = JSON.parse(readFileSync(new URL('../boards.json', import.meta.url)));
const matches = makeFilter(input);

const todo = Object.entries(boards).flatMap(([source, slugs]) => slugs.map((slug) => ({ source, slug })));
// A different order each run, so a small run does not always show the same employers.
for (let i = todo.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [todo[i], todo[j]] = [todo[j], todo[i]]; }

let read = 0;
let failed = 0;
let found = 0;
let full = false;
const seen = new Set();
await eachLimit(todo, 25, async ({ source, slug }) => {
  if (full) return;
  const { url, parse, detailUrl, addDetail } = SOURCES[source];
  const data = await getJson(url(slug));
  if (!data) { failed++; return; }
  if (++read % 250 === 0) await Actor.setStatusMessage(`Read ${read} of ${todo.length} job boards, ${found} jobs found`);
  for (let job of parse(data, slug).filter(matches)) {
    if (full || found >= input.maxItems) { full = true; return; }
    if (seen.has(job.id)) continue;
    seen.add(job.id);
    found++;
    if (input.includeDescription && detailUrl) {
      const detail = await getJson(detailUrl(job, slug));
      if (detail) job = addDetail(job, detail);
    }
    if (!input.includeDescription) job.description = null;
    const { eventChargeLimitReached, chargedCount } = await Actor.pushData(job, 'job');
    if (eventChargeLimitReached) { full = true; if (!chargedCount) found--; return; }
  }
});

log.info(`Read ${read} job boards, ${failed} did not answer.`);
if (!read) await Actor.fail('No job board could be read. Please try again in a few minutes.');
await Actor.exit(`${found} remote jobs from ${read} job boards${full ? ' (stopped at your limit)' : ''}`);
