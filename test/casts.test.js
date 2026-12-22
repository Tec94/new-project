import test from 'node:test';
import assert from 'node:assert/strict';
import { CASTS, factsFor } from '../src/casts.js';

for (const [id, cast] of Object.entries(CASTS)) {
  test(`${id}: no character is told a secret that is kept from them`, () => {
    cast.episodes.forEach((e, i) => {
      for (const [who, words] of Object.entries(e.leak)) {
        const known = factsFor(cast, who, i + 1).join(' ').toLowerCase();
        for (const w of words) assert.ok(!known.includes(w), `episode ${i + 1}: ${who} knows "${w}"`);
      }
    });
  });
  test(`${id}: every name in an episode is a real character`, () => {
    for (const e of cast.episodes) {
      const names = [e.lead, ...e.script.map((l) => l[0]), ...Object.keys(e.facts), ...Object.keys(e.leak)];
      for (const n of names) assert.ok(cast.chars[n], n);
    }
  });
}
