import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { makeEnv, post } from './env.js';

const reply = (content, usage = { prompt_tokens: 1000, completion_tokens: 50 }) => ({ choices: [{ message: { content } }], usage });
const call = async (env, path, body, ip) => { const r = await worker.fetch(post(path, body, ip), env); return { status: r.status, ...(await r.json()) }; };
const hi = (over = {}) => ({ cast: 'shelf', who: 'mayonna', ep: 1, msgs: [{ me: false, text: 'darling' }, { me: true, text: 'hi' }], ...over });
const spy = (content = 'hello', usage) => { const seen = []; return { seen, run: async (model, input) => { seen.push({ model, input }); return reply(content, usage); } }; };
const spent = (env) => env.db.prepare('SELECT neurons FROM budget').get()?.neurons ?? 0;
const SHOW = { title: 'Pool', chars: [{ name: 'Mango', look: 'a mango', persona: 'Loud.', opener: 'hey', facts: ['You kissed Kiwi.'] }] };

test('a character is prompted with their own facts up to the chosen episode only', async () => {
  const s = spy(), env = makeEnv(s.run);
  assert.equal((await call(env, '/api/chat', hi())).text, 'hello');
  const [system, ...msgs] = s.seen[0].input.messages;
  assert.match(system.content, /mustard shelf/);
  assert.doesNotMatch(system.content, /affair|Friday|June/);
  assert.deepEqual(msgs, [{ role: 'user', content: 'hi' }]);
  await call(env, '/api/chat', hi({ ep: 99 }));
  assert.match(s.seen[1].input.messages[0].content, /next June/);
});

test('unknown casts and characters are refused, built-in object names included', async () => {
  const s = spy(), env = makeEnv(s.run);
  for (const b of [hi({ cast: 'nope' }), hi({ cast: 'constructor' }), hi({ who: '__proto__' }), hi({ show: { chars: 'x' }, who: 0 })]) assert.equal((await call(env, '/api/chat', b)).status, 404);
  assert.equal((await call(env, '/api/chat', hi({ msgs: [{ me: false, text: 'x' }] }))).status, 400);
  assert.equal((await call(env, '/api/chat', '{broken')).status, 400);
  assert.equal(s.seen.length, 0);
});

test('the daily budget is corrected to real use and stops the models before the free limit', async () => {
  const s = spy(), env = makeEnv(s.run);
  await call(env, '/api/chat', hi());
  assert.equal(spent(env), Math.ceil(1000 * 0.009091 + 50 * 0.027273));
  env.db.exec('UPDATE budget SET neurons = 4990');
  assert.equal((await call(env, '/api/watch', { note: 'Mango kisses Kiwi in the pool while Banana watches.' })).status, 503, 'imports stop first');
  assert.equal((await call(env, '/api/chat', hi())).status, 200, 'chat still works');
  env.db.exec('UPDATE budget SET neurons = 7990');
  assert.equal((await call(env, '/api/chat', hi())).status, 503);
  assert.equal(s.seen.length, 2);
});

test('fifty people at once cannot run past the budget', async () => {
  const s = spy(), env = makeEnv(s.run);
  await call(env, '/api/chat', hi());
  env.db.exec('UPDATE budget SET neurons = 7900');
  const all = await Promise.all(Array.from({ length: 50 }, (_, i) => call(env, '/api/chat', hi(), `2.2.2.${i}`)));
  assert.ok(all.some((r) => r.status === 503));
  assert.ok(spent(env) <= 8000);
});

test('a failed model call keeps its reservation', async () => {
  const env = makeEnv(async () => { throw new Error('down'); });
  assert.equal((await call(env, '/api/chat', hi())).status, 502);
  assert.equal(spent(env), 30);
});

test('one address runs out, another does not, and no address is stored', async () => {
  const env = makeEnv(spy().run);
  const note = { note: 'Mango kisses Kiwi in the pool while Banana watches.' };
  for (let i = 0; i < 8; i++) assert.notEqual((await call(env, '/api/watch', note)).status, 429);
  assert.equal((await call(env, '/api/watch', note)).status, 429);
  assert.notEqual((await call(env, '/api/watch', note, '9.9.9.9')).status, 429);
  assert.ok(!JSON.stringify(env.db.prepare('SELECT * FROM hits').all()).includes('1.1.1.1'));
});

test('talk of self-harm gets help, not a character', async () => {
  const s = spy(), env = makeEnv(s.run);
  for (const text of ['i want to die', 'I don’t want to be here anymore', 'thinking about suicide']) assert.equal((await call(env, '/api/chat', hi({ msgs: [{ me: true, text }] }))).care, true, text);
  assert.equal((await call(env, '/api/chat', hi({ msgs: [{ me: true, text: 'rico will die when he hears' }] }))).care, undefined);
  assert.equal(s.seen.length, 1);
});

test('an import becomes a show, and a next episode adds to what people know', async () => {
  const s = spy('Sure!\n```json\n' + JSON.stringify({ real_people: false, owner: '', title: 'Pool 2', chars: [
    { name: 'mango', look: 'x', persona: 'x', opener: 'again', facts: ['You saw Banana cry.'] },
    { name: 'Banana', look: 'a banana', persona: 'Sad.', opener: 'hi', facts: ['You cried.'] }] }) + '\n```');
  const r = await call(makeEnv(s.run), '/api/watch', { sheets: ['data:image/jpeg;base64,AAAA', 'https://evil.test/x.jpg'], show: SHOW });
  assert.equal(r.show.title, 'Pool');
  assert.deepEqual(r.show.chars.map((c) => [c.name, c.facts]), [['Mango', ['You kissed Kiwi.', 'You saw Banana cry.']], ['Banana', ['You cried.']]]);
  assert.equal(r.show.chars[0].persona, 'Loud.');
  assert.equal(s.seen[0].input.messages[0].content.length, 2, 'only the uploaded picture is passed on');
});

test('real people, studio characters and unreadable answers are refused', async () => {
  const sheets = ['data:image/jpeg;base64,AAAA'];
  for (const [answer, says] of [[{ ...SHOW, real_people: true }, /real people/], [{ ...SHOW, owner: 'Disney' }, /Disney/], [{ chars: [] }, /could not find/]]) {
    const r = await call(makeEnv(spy(JSON.stringify(answer)).run), '/api/watch', { sheets });
    assert.equal(r.status, 422); assert.match(r.error, says);
  }
  assert.equal((await call(makeEnv(spy('no idea').run), '/api/watch', { sheets })).status, 422);
  assert.equal((await call(makeEnv(spy().run), '/api/watch', { note: 'short' })).status, 400);
});

test('links: only the three sites, saved once, preview only', async (t) => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (u) => { asked.push(String(u)); return Response.json({ title: 'Ep 1', author_name: 'fruit' }); });
  const env = makeEnv(spy().run);
  for (const url of ['https://tiktok.com.evil.test/x', 'http://www.tiktok.com/x', 'javascript:alert(1)', 'https://localhost/', 'nope']) assert.equal((await call(env, '/api/link', { v: 'a', url })).status, 400, url);
  const url = 'https://www.tiktok.com/@fruit/video/1?_t=tracking';
  assert.deepEqual(await call(env, '/api/link', { v: 'a', url }), { status: 200, title: 'Ep 1', author: 'fruit' });
  await call(env, '/api/link', { v: 'a', url });
  assert.deepEqual({ ...env.db.prepare('SELECT visitor, url, author FROM links').get() }, { visitor: 'a', url: 'https://www.tiktok.com/@fruit/video/1', author: 'fruit' });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ title: '' }));
  assert.deepEqual(await call(env, '/api/link', { v: 'b', url }), { status: 200, title: '', author: '@fruit' }, 'an empty preview falls back to the handle');
  assert.ok(asked.every((u) => u.startsWith('https://www.tiktok.com/oembed?url=')));
});

test('stats count people, need the key, and the public cast list gives nothing away', async () => {
  const env = makeEnv(spy().run), get = async (p) => { const r = await worker.fetch(new Request(`https://x.test${p}`), env); return { status: r.status, body: await r.json() }; };
  for (const v of ['a', 'a', 'b']) await call(env, '/api/event', { v, type: 'text', cast: 'shelf', ep: 1 });
  assert.equal((await call(env, '/api/event', { v: 'a', type: 'made_up' })).status, 400);
  assert.equal((await get('/api/stats?key=wrong')).status, 404);
  assert.deepEqual((await get('/api/stats?key=k')).body.people, [{ cast_id: 'shelf', type: 'text', people: 2, times: 3 }]);
  assert.doesNotMatch(JSON.stringify((await get('/api/casts')).body), /persona|facts|leak|affair/);
});
