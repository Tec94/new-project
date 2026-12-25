// Asks the real model, through a running copy of the page, and checks the list it writes.
//   node check-model.mjs http://localhost:8787
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:8787';
const v = '00000000-0000-4000-8000-00000000abcd';
const post = async (name, body) => { const r = await fetch(`${base}/api/${name}`, { method: 'POST', body: JSON.stringify({ v, ...body }) }); const j = await r.json(); assert.ok(r.ok, `${name}: ${r.status} ${j.error}`); return j; };
const { chat, closed } = JSON.parse(readFileSync(new URL('./public/example.json', import.meta.url), 'utf8'));

const t0 = Date.now();
const { title, piles } = await post('sort', { chat, closed });
const sec = (Date.now() - t0) / 1000;
const text = (p) => piles[p].map((i) => i.t).join(' | ').toLowerCase();
const checks = {
  'the third photo, with the window': /third|window/.test(text('do')),
  'bigger small text is a task': /text|font/.test(text('do')),
  'sage background': /sage/.test(text('do')),
  'dark green buttons': /dark green/.test(text('do')),
  'Priya is spelled right': /priya/.test(text('do')),
  'Monday 18:30': /18:30/.test(text('do')),
  'Thursday is back at 19:15': /19:15/.test(text('do')),
  'no old wish among the tasks': !/terracotta|orange|bigger logo|members/.test(text('do')),
  'the cold feeling is a question': /cold/.test(text('ask')),
  'the page merge needs an OK': /merge/.test(text('ok')),
  'every task has proof in the chat': piles.do.every((i) => i.seen),
};
console.log(JSON.stringify({ title, piles }, null, 1));
const { questions } = await post('ask', { ask: piles.ask.map((i) => i.t), decided: piles.do.map((i) => i.t), closed });
console.log(JSON.stringify(questions, null, 1));
checks['1 to 5 questions with answers to tap'] = questions.length >= 1 && questions.length <= 5 && questions.every((q) => q.choices.length >= 2);
for (const [name, ok] of Object.entries(checks)) console.log(ok ? 'ok  ' : 'FAIL', name);
console.log(`${sec.toFixed(1)} s to sort`);
process.exitCode = Object.values(checks).every(Boolean) ? 0 : 1;
