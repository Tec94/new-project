#!/usr/bin/env node
// Builds the vertical clips of clips.mjs from the recordings, the pictures and the running game.
//   node luca/clips/build.mjs <output folder> [clip id ...] [--still 1.2,5]   (--still writes only pictures, at these seconds)
// GAME=<folder> takes the game from another checkout of luca/.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CAST, CLIPS, NOTES } from './clips.mjs';
import noteTimes from './audio/times.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const game = new URL('public/', process.env.GAME ? pathToFileURL(`${resolve(process.env.GAME)}/`) : new URL('../', import.meta.url)), PUBLIC = fileURLToPath(game), FPS = 30, GAP = 0.13, LUFS = -14;
const { GUESTS, KILLER, LINES, caption, steps } = await import(new URL('game.js', game)), { default: gameTimes } = await import(new URL('audio/times.js', game)), times = { ...gameTimes, ...noteTimes };
Object.assign(LINES, NOTES);
const args = process.argv.slice(2), still = args.includes('--still') ? args.splice(args.indexOf('--still'), 2)[1].split(',').map(Number) : null;
const [out, ...only] = args;
if (!out) { console.error('Give an output folder.'); process.exit(1); }
mkdirSync(out, { recursive: true });
const fail = (text) => { throw new Error(text); };
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-hide_banner', '-y', ...a], { maxBuffer: 1e9 }); if (r.status) fail(String(r.stderr).slice(-2000)); return r; };
const loudness = (...a) => Number(String(ff(...a, '-f', 'null', '-').stderr).match(/Integrated loudness:\s+I:\s+(\S+)/)[1]);

// ---- No spoiler leaves this folder
const killer = new RegExp(`\\b${GUESTS[KILLER].name}\\b`, 'i');
if (CAST.includes(KILLER) || CLIPS.some((c) => killer.test(JSON.stringify(c)) || c.beats.some(({ show: s }) => [s.card, ...(s.lies ?? [])].some((g) => g && !CAST.includes(g))))) fail('A clip names the killer, or a guest who is not in CAST.');

// ---- Recordings: where words are silent, how loud each file is, and its waveform
const file = (line) => NOTES[line] ? fileURLToPath(new URL(`audio/${line}.mp3`, import.meta.url)) : `${PUBLIC}audio/${line}.mp3`, known = {};
const recording = (line) => known[line] ??= {
  words: caption(line).split(' '), at: times[line],
  silent: [...String(ff('-i', file(line), '-af', 'silencedetect=n=-38dB:d=0.12', '-f', 'null', '-').stderr).matchAll(/silence_start: (\S+)[^]*?silence_end: (\S+)/g)].map((m) => [+m[1], +m[2]]),
  gain: -16 - loudness('-i', file(line), '-af', 'ebur128'),
  peaks: (() => {
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file(line), '-ac', '1', '-ar', '3000', '-f', 'f32le', '-'], { maxBuffer: 1e9 }), s = new Float32Array(raw.buffer, raw.byteOffset, raw.length >> 2), n = 150;
    const p = Array.from({ length: Math.floor(s.length / n) }, (_, i) => Math.sqrt(s.subarray(i * n, i * n + n).reduce((a, x) => a + x * x, 0) / n)), top = Math.max(...p);
    return p.map((x) => +(x / top).toFixed(3));
  })(),
};
const cut = ([line, text]) => {
  const r = recording(line), want = text.split(' '), i = r.words.findIndex((_, k) => want.every((w, j) => r.words[k + j] === w));
  if (i < 0) fail(`"${text}" is not in the recording "${line}".`);
  // The word times are a little late, so a cut begins at the end of the silence before the word.
  const last = i + want.length - 1, before = r.silent.findLast(([, e]) => e < r.at[i] + 0.06 && e > r.at[i] - 0.4), quiet = r.silent.find(([s, e]) => s > r.at[last] + 0.1 && e - s > 0.2);
  const from = Math.max(0, before ? before[1] - 0.04 : r.at[i] - (i ? 0.09 : 0.2)), to = Math.min((r.at[last + 1] ?? Infinity) - 0.03, (quiet ? quiet[0] : r.at[last] + 0.6) + 0.09);
  return { line, i, last, from, length: to - from, words: want.map((w, j) => [w, r.at[i + j] - from]) };
};

/** Puts every beat, spoken word and sound of a clip on one clock. */
const timeline = (clip) => {
  let t = 0;
  const voice = [], captions = [], sfx = [], beats = [];
  let on = null; // the recording that simply runs on into the next words
  const cuts = clip.beats.map((b) => (b.say ?? []).map(cut));
  cuts.forEach((list, k) => list.forEach((c, j) => {
    const n = list[j + 1] ?? cuts[k + 1]?.[0];
    if (n && n.line === c.line && n.i === c.last + 1 && n.from - c.from - c.length < 0.35) { c.length = n.from - c.from; c.joined = true; }
  }));
  clip.beats.forEach((b, k) => {
    const at = t, parts = cuts[k].map((c) => { c.at = on ?? t; c.follows = on !== null; t = c.at + c.length; on = c.joined ? t : null; if (!c.joined) t += GAP; return c; });
    t = b.hold ? Math.max(at + b.hold, t) : on ?? t - GAP + (b.tail ?? 0.18);
    t = Math.round(t * FPS) / FPS; // a beat ends on a frame
    voice.push(...parts);
    for (const p of parts) {
      // Split at the full stops and the commas, then into even groups of four words at most, so that no word is left alone.
      const sentences = p.words.reduce((list, [w, s], i) => { if (!i || /[.?!]$/.test(p.words[i - 1][0]) || /,$/.test(p.words[i - 1][0]) && list.at(-1).length > 2 && p.words.length - i > 2) list.push([]); list.at(-1).push([w, +(p.at + s).toFixed(3)]); return list; }, []);
      for (const s of sentences) for (let i = 0, left = Math.ceil(s.length / 4); left; left--) { const n = Math.ceil((s.length - i) / left); captions.push({ who: LINES[p.line][0], words: s.slice(i, i += n), to: p.at + p.length }); }
    }
    sfx.push(...(b.sfx ?? []).map(([name, s]) => [name, at + s]));
    beats.push({ ...b.show, say: !!b.say, at, to: t, voice: parts.map(({ line, from, at: a, length }) => ({ line, from, at: a, length })) });
  });
  captions.forEach((c, i) => { const n = captions[i + 1]; c.to = Math.min(c.to + 0.12, n ? n.words[0][1] : Infinity); });
  return { voice, captions, sfx, beats, length: t };
};

// ---- Sounds, made from formulas: a tap, a key, a hotel bell. No music.
const SFX = {
  tap: ['0.5*sin(2*PI*420*t)*exp(-45*t)+0.25*(random(0)-0.5)*exp(-90*t)', 0.15], key: ['0.5*(random(0)-0.5)*exp(-110*t)+0.12*sin(2*PI*1500*t)*exp(-120*t)', 0.06],
  pop: ['0.2*sin(2*PI*(320+2200*t)*t)*exp(-24*t)', 0.2], swish: ['0.3*(random(0)*2-1)*pow(sin(PI*t/0.24),2)', 0.24], tick: ['0.22*sin(2*PI*2100*t)*exp(-160*t)+0.12*(random(0)-0.5)*exp(-200*t)', 0.05],
  stop: ['0.4*sin(2*PI*(260*t-420*t*t))*exp(-9*t)+0.2*(random(0)-0.5)*exp(-60*t)', 0.28], bell: ['0.16*(sin(2*PI*2093*t)+0.6*sin(2*PI*5274*t)*exp(-5*t)+0.35*sin(2*PI*7900*t)*exp(-9*t))*exp(-3.2*t)*min(1,t*400)', 1.6],
};
const mix = (tl, dir) => {
  const a = [], f = [];
  for (const v of tl.voice) {
    f.push(`[${a.length / 2}:a]atrim=${v.from}:${v.from + v.length},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,${v.follows ? '' : 'afade=t=in:d=0.012,'}${v.joined ? '' : `afade=t=out:st=${v.length - 0.03}:d=0.03,`}volume=${recording(v.line).gain}dB,adelay=${Math.round(v.at * 48000)}S|${Math.round(v.at * 48000)}S[a${a.length / 2}]`);
    a.push('-i', file(v.line));
  }
  let n = tl.voice.length;
  const src = [];
  for (const [name, at] of tl.sfx) { src.push(`aevalsrc='${SFX[name][0]}':d=${SFX[name][1]}:s=48000,aformat=channel_layouts=stereo,adelay=${Math.round(at * 1000)}:all=1[a${n++}]`); }
  src.push(`anoisesrc=c=brown:a=0.012:r=48000:d=${tl.length}:seed=1,aformat=channel_layouts=stereo[a${n++}]`); // the quiet of a room, so that pauses are not dead
  const graph = [...f, ...src, `${Array.from({ length: n }, (_, i) => `[a${i}]`).join('')}amix=inputs=${n}:normalize=0,apad,atrim=0:${tl.length}[m]`].join(';');
  ff(...a, '-filter_complex', graph, '-map', '[m]', '-c:a', 'pcm_f32le', `${dir}/raw.wav`);
  // One gain for the whole clip, then a limiter for the peaks. The second pass corrects what the limiter took away.
  let gain = LUFS - loudness('-i', `${dir}/raw.wav`, '-af', 'ebur128');
  const chain = () => `volume=${gain}dB,alimiter=limit=0.78:level=disabled:attack=2:release=60`;
  for (let i = 0; i < 2; i++) gain += LUFS - loudness('-i', `${dir}/raw.wav`, '-af', `${chain()},ebur128`);
  ff('-i', `${dir}/raw.wav`, '-af', chain(), '-c:a', 'pcm_s16le', `${dir}/mix.wav`);
};

// ---- The picture. This function runs in the browser. draw(t) shows the clip at second t, always the same way.
async function stage({ clip, tl, peaks, guests, steps: order, SAVE }) {
  const W = 1080, root = document.getElementById('stage'), el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
  const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3, pop = (x) => { const c = Math.min(1, Math.max(0, x)); return c === 0 ? 0 : 1 + 2.2 * (c - 1) ** 3 + 1.2 * (c - 1) ** 2; };
  const petals = (n, r, len, w, fill, turn) => Array.from({ length: n }, (_, i) => `<path fill="${fill}" transform="rotate(${turn + i * 360 / n}) translate(0 ${-r})" d="M0 0C${w} ${-len * .3} ${w * .8} ${-len * .75} 0 ${-len}C${-w * .8} ${-len * .75} ${-w} ${-len * .3} 0 0Z"/>`).join('');
  const sunflower = (id, size) => `<svg class="sun" style="width:${size}px" viewBox="-200 -200 400 400"><g class="petals">${petals(18, 88, 108, 26, '#e08600', 10)}${petals(18, 84, 104, 25, '#fff1b8', 0)}</g><circle r="104" fill="#3a1a10"/><clipPath id="${id}"><circle r="96"/></clipPath><image href="/img/luca.jpg" x="-112" y="-104" width="200" height="248" clip-path="url(#${id})"/></svg>`;
  const flagIcon = '<svg viewBox="0 0 60 70"><path d="M8 4v64" stroke="#fff6dc" stroke-width="7" stroke-linecap="round"/><path d="M12 6c14-8 24 8 44 0v32c-20 8-30-8-44 0z" fill="#c8102e" stroke="#fff6dc" stroke-width="3"/></svg>';
  const wave = '<div class="wave"><svg class="p" viewBox="0 0 24 24"><path d="M5 4h5v16H5zM14 4h5v16h-5z"/></svg><div class="bars"></div><b></b></div>';
  const spoken = (b, t) => b.voice.findLast((v) => v.at <= t) ?? b.voice[0];
  const drawWave = (e, b, t) => {
    const v = spoken(b, t), now = Math.min(v.from + t - v.at, v.from + v.length), i = Math.floor(now * 20), n = e.querySelector('.bars').childElementCount;
    e.querySelectorAll('.bars i').forEach((bar, k) => { const at = i - Math.floor(n / 2) + k; bar.style.height = `${8 + 92 * (peaks[v.line][at] ?? 0)}%`; bar.className = at <= i ? 'on' : ''; });
    e.querySelector('b').textContent = `0:${String(Math.floor(now)).padStart(2, '0')}`;
  };
  const bars = (e, n) => { e.querySelector('.bars').innerHTML = '<i></i>'.repeat(n); return e; };

  // The real game, in a phone. The state is set the way the game saves it, and every tap is a real click.
  const NAMES = ['Mia', 'Ana', 'Jo', 'Lea', 'Sam'];
  const openGame = async (g, scale, height, parent) => {
    const first = g.guest ?? 'coco', players = [first, ...Object.keys(guests).filter((x) => x !== first)].map((guest, i) => ({ name: NAMES[i], guest }));
    const at = { card: 2, vote: order.findIndex((s) => s.type === 'vote'), talk: order.findIndex((s) => s.type === 'talk') }[g.step] ?? order.findIndex((s) => s.line === g.step);
    const free = ['cover', 'setup', 'invite'].includes(g.step);
    free ? localStorage.removeItem(SAVE) : localStorage.setItem(SAVE, JSON.stringify({ players, at, votes: [], since: Date.now() }));
    const phone = el(`<div class="phone" style="width:${390 * scale}px;height:${height}px"><iframe style="width:390px;height:${height / scale}px;transform:scale(${scale})"></iframe><i class="finger"></i></div>`), frame = phone.firstElementChild;
    parent.prepend(phone); root.append(parent); // an iframe that moves later would load again
    await new Promise((ok) => { frame.onload = ok; frame.src = '/index.html'; });
    const doc = frame.contentDocument, click = async (q) => { await new Promise((ok) => setTimeout(ok, 450)); (doc.querySelector(q) ?? fail(q)).click(); }, type = (q, text) => { const i = doc.querySelector(q); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); };
    const fail = (q) => { throw new Error(`The game has no ${q} on the screen "${g.step}".`); };
    while (!doc.querySelector('[data-act]')) await new Promise((ok) => setTimeout(ok, 20));
    // The game ignores a second tap within 0.4 seconds, so every click waits.
    for (const q of free ? { cover: [], setup: ['setup'], invite: ['ask', 'invite'] }[g.step] : ['resume']) await click(`[data-act=${q}]`);
    if (g.step === 'setup') { await click('[data-act=add]'); NAMES.forEach((n, i) => type(`#name${i}`, n)); }
    if (g.filled) { type('[name=when]', 'Saturday, 13 February'); type('[name=where]', 'My kitchen'); }
    if (g.open) await click('[data-act=open]');
    // The red line on a card says who did it, and the alibi under it is a clue, so no clip shows them.
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: 'dl>div:nth-child(n+3){visibility:hidden}.guilt,.guilt b{color:transparent!important}.guilt{position:relative}.guilt::after{content:"Did you do it? Only you can read this.";position:absolute;inset:0;display:grid;place-items:center;color:#fff;font-weight:600;padding:12px;text-align:center}::-webkit-scrollbar{display:none}' }));
    const images = [...doc.images]; await Promise.all(images.map((i) => i.decode().catch(() => {}))); await doc.fonts.ready;
    const box = (q) => doc.querySelector(q).getBoundingClientRect(), from = frame.contentWindow.scrollY, scroll = g.top ? from + box(g.top).top - 14 : g.bottom ? from + box(g.bottom).bottom + 14 - height / scale : 0;
    frame.contentWindow.scrollTo(0, scroll);
    const taps = (g.tap ?? []).map(([s, q]) => ({ s, q, done: false }));
    const draw = (t, b) => {
      const s = t - b.at, v = b.voice.length && spoken(b, t), sound = frame.contentWindow.sound;
      if (v && sound?.dataset.line === v.line) { sound.currentTime = Math.min(v.from + t - v.at, v.from + v.length - 0.05); sound.duration = peaks[v.line].length / 20; sound.paused = false; sound.dispatchEvent(new Event('play')); }
      else if (g.step === 'pocket') { sound.currentTime = 6.1; sound.duration = 21; sound.dispatchEvent(new Event('pause')); }
      for (const [a, z, q, text] of g.type ?? []) if (s >= a) type(q, text.slice(0, Math.ceil(text.length * Math.min(1, (s - a) / (z - a)))));
      const finger = phone.querySelector('.finger'), tap = taps.find((x) => s < x.s + 0.2);
      finger.style.opacity = tap && s > tap.s - 0.35 ? 0.85 : 0;
      if (tap && !tap.done) { const r = doc.querySelector(tap.q).getBoundingClientRect(); finger.style.left = `${(r.left + r.width / 2) * scale}px`; finger.style.top = `${(r.top + r.height / 2) * scale}px`; finger.style.transform = `translate(-50%,-50%) scale(${1.5 - 0.6 * ease((s - tap.s + 0.35) / 0.35)})`; }
      if (tap && s >= tap.s && !tap.done) { tap.done = true; doc.querySelector(tap.q).click(); }
    };
    return { phone, draw };
  };

  const KIND = {
    photo: (b) => {
      const e = el(`<div class="full dark"><img src="/img/${b.photo}.jpg" style="object-position:${b.x}% ${b.y ?? 30}%;transform-origin:${b.x}% ${b.y ?? 30}%"><div class="shade"></div>${b.label ? `<p class="label">${b.label}</p>` : ''}${b.note ? `<p class="note">${b.note}</p>` : ''}${b.snow ? '<canvas width="1080" height="1920"></canvas>' : ''}${b.wave ? wave : ''}${b.rain ? Array.from({ length: 8 }, () => `<span class="flag">${flagIcon}</span>`).join('') : ''}</div>`), img = e.firstElementChild;
      if (b.wave) bars(e, 46);
      if (b.grey) img.style.filter = 'grayscale(1) contrast(1.05) brightness(.8)';
      return (t) => {
        const s = t - b.at, k = s / (b.to - b.at);
        img.style.transform = `scale(${b.zoom[0] + (b.zoom[1] - b.zoom[0]) * k})`;
        if (b.note) { const p = pop((s - 0.1) / 0.3); e.querySelector('.note').style.transform = `rotate(-3deg) scale(${p})`; }
        if (b.wave) drawWave(e, b, t);
        if (b.rain) e.querySelectorAll('.flag').forEach((f, i) => { const x = (s - 1.55 - i * 0.16) / 0.25; f.style.cssText = `left:${150 + (i % 4) * 205}px;top:${640 + Math.floor(i / 4) * 270}px;transform:scale(${pop(x)}) rotate(${(i % 3 - 1) * 8}deg)`; });
        if (b.snow) { const c = e.querySelector('canvas').getContext('2d'); c.clearRect(0, 0, 1080, 1920); c.fillStyle = '#fff'; for (let i = 0; i < 130; i++) { const r = (i * 7919 % 97) / 97, q = (i * 104729 % 89) / 89; c.globalAlpha = 0.35 + 0.6 * q; c.beginPath(); c.arc((r * 1180 + 40 * Math.sin(t * 1.5 + i) - 40), ((i * 613 % 1920) + t * (160 + 260 * q)) % 1920, 3 + 8 * q, 0, 7); c.fill(); } }
        return e;
      };
    },
    flowers: (b) => {
      const e = el(`<div class="full sunny">${b.flowers === 1 ? sunflower(`c${b.at * 30 | 0}`, 620) : Array.from({ length: 8 }, (_, i) => sunflower(`c${b.at * 30 | 0}-${i}`, 340)).join('')}${b.wave ? wave : ''}</div>`), all = e.querySelectorAll('.sun');
      if (b.wave) bars(e, 46);
      const place = b.flowers === 1 ? [[540, b.wave ? 765 : 900]] : [[200, 400], [540, 400], [880, 400], [370, 720], [710, 720], [200, 1040], [540, 1040], [880, 1040]];
      return (t) => {
        all.forEach((f, i) => { const s = b.flowers === 1 ? 1 : pop((t - b.at - i * 0.09) / 0.3); f.style.left = `${place[i][0]}px`; f.style.top = `${place[i][1]}px`; f.style.transform = `translate(-50%,-50%) scale(${s})`; f.querySelector('.petals').setAttribute('transform', `rotate(${t * 9 + i * 20})`); });
        if (b.wave) drawWave(e, b, t);
        return e;
      };
    },
    tape: (b) => {
      const e = bars(el(`<div class="full night"><p class="rec"><i></i>11:14 pm</p>${wave}</div>`), 60);
      return (t) => { drawWave(e, b, t); e.querySelector('.rec i').style.opacity = t % 1 < 0.6 ? 1 : 0.15; return e; };
    },
    cut: (b) => { const e = el(`<div class="full night"><p class="big">${b.cut}</p></div>`); return (t) => { e.firstElementChild.style.opacity = t - b.at > 0.35 ? 1 : 0; return e; }; },
    lies: (b) => {
      const e = el(`<div class="full sunny"><h2 class="head">Where he told them he was that night</h2><ul class="list">${b.lies.map((g) => `<li><small>${guests[g].name}, ${guests[g].who[0].toLowerCase() + guests[g].who.slice(1)}</small>${guests[g].lie}</li>`).join('')}</ul><p class="punch">${b.punch}</p></div>`);
      if (!guests[b.lies.at(-1)].say.includes(b.punch)) throw new Error('The punch line is not on the card.');
      return (t) => { const s = t - b.at; e.querySelectorAll('li').forEach((l, i) => { const x = (s - 0.12 - i * b.every) / 0.28; l.style.opacity = x > 0 ? 1 : 0; l.style.transform = `translateY(${30 * (1 - ease(x))}px)`; }); e.querySelector('.punch').style.transform = `rotate(-3deg) scale(${pop((s - 6.4) / 0.3)})`; return e; };
    },
    card: async (b) => {
      const g = guests[b.card], e = el('<div class="full wine"><p class="line"></p></div>'), game = await openGame({ step: 'card', guest: b.card, open: true }, 2.1, 850, e);
      if (!g.say.includes(b.line)) throw new Error(`"${b.line}" is not on the card of ${g.name}.`);
      e.querySelector('.line').textContent = b.line; game.phone.style.top = '150px';
      return (t) => { const x = ease((t - b.at) / 0.25); game.phone.style.transform = `translateX(${(1 - x) * 260}px)`; e.querySelector('.line').style.transform = `translateX(-50%) rotate(-2deg) scale(${pop((t - b.at - 0.22) / 0.3)})`; return e; };
    },
    game: async (b) => {
      const e = el(`<div class="full sunny desk">${b.head ? `<h2 class="head">${b.head}</h2>` : ''}${b.sub ? `<p class="sub">${b.sub}</p>` : ''}</div>`), game = await openGame(b.game, b.game.zoom ?? 1.75, b.head ? (b.say || b.sub ? 820 : 1110) : 1010, e);
      game.phone.style.top = b.head ? '430px' : '230px'; if (b.game.open) e.classList.replace('sunny', 'wine');
      return (t) => { game.draw(t, b); return e; };
    },
    end: (b) => { const e = el(`<div class="full sunny endcard"><h2>Everyone Dated Luca</h2><p class="kind">A murder mystery for 4 to 8 friends</p>${sunflower('cend', 500)}<p class="free">Round one is free</p><p class="extra">${b.end}</p><small>Voices and pictures are made with AI</small></div>`); return (t) => { const x = ease((t - b.at) / 0.3), f = e.querySelector('.sun'); f.style.transform = `translate(-50%,-50%) scale(${0.85 + 0.15 * x})`; f.querySelector('.petals').setAttribute('transform', `rotate(${t * 9})`); return e; }; },
  };
  const beats = [];
  for (const b of tl.beats) beats.push({ b, draw: await KIND[Object.keys(KIND).find((k) => b[k] !== undefined)](b) });
  const cap = document.getElementById('cap'), title = document.getElementById('title'), count = document.getElementById('count');
  const until = clip.title ? tl.beats[Math.min(clip.until, tl.beats.length - 1) - 1].to : 0;
  title.textContent = clip.title ?? '';
  await document.fonts.load('80px Gloock'); await document.fonts.load('700 80px "Instrument Sans"');
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
  window.draw = (t) => {
    const now = beats.findLast(({ b }) => b.at <= t + 1e-4) ?? beats[0], shown = now.draw(t);
    if (shown.parentNode !== root) root.append(shown);
    for (const e of root.children) e.style.visibility = e === shown ? 'visible' : 'hidden';
    const light = shown.classList.contains('sunny');
    title.style.display = t < until - 1e-4 ? '' : 'none'; title.className = light ? 'ink' : '';
    const flags = tl.beats.filter((b) => b.flag && b.at <= t).reduce((n, b) => n + (b.rain ? Array.from({ length: 8 }).filter((_, i) => t - b.at > 1.55 + i * 0.16).length : t - b.at > 0.1 ? 1 : 0), 0), flagged = tl.beats.some((b) => b.flag);
    count.style.display = flagged && t < until - 1e-4 ? '' : 'none'; count.innerHTML = `${flagIcon}<b>${flags}</b>`;
    const c = tl.captions.findLast((x) => x.words[0][1] <= t + 0.04 && t < x.to);
    cap.className = `${light ? 'ink' : ''}${shown.classList.contains('endcard') ? ' low' : ''}`;
    cap.innerHTML = c ? `<small>${{ celeste: 'Celeste', luca: 'Luca', adrian: 'Adrian' }[c.who]}</small>${c.words.map(([w, at], i) => `<span class="${at <= t + 0.04 && !(c.words[i + 1]?.[1] <= t + 0.04) ? 'now' : ''}">${w.replace(/'/g, '’')}</span>`).join(' ')}` : '';
    return cap.textContent;
  };
}
const CSS = `
html,body{background:#2a0b14;overflow:hidden}#stage,.full{position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:hidden}
.full.sunny{background:#ffc61a;color:#2a0b14}.full.wine{background:#4d0b20;color:#fff6dc}.full.sunny.desk{background:#fff6dc}.full.night,.full.dark{background:#16050a;color:#fff6dc}
.full>img{width:100%;height:1560px;object-fit:cover;display:block}.shade{position:absolute;inset:0;background:linear-gradient(#16050ac0,#16050a50 24%,transparent 34%,transparent 54%,#16050ad0 68%,#16050a 80%)}
canvas{position:absolute;inset:0}.sun{position:absolute;display:block;transform:translate(-50%,-50%)}
#title,.head{position:absolute;left:120px;width:840px;top:250px;margin:0;text-align:center;text-wrap:balance;font:400 92px/1.04 Gloock;color:#fff6dc}#title{z-index:5}#title.ink,.head{color:#2a0b14}.wine .head{color:#fff6dc}.head{top:215px;font-size:84px}
#cap{position:absolute;z-index:6;left:120px;width:840px;top:1290px;height:250px;text-align:center;text-wrap:balance;font:700 82px/1.1 'Instrument Sans';letter-spacing:-.02em;color:#fff6dc;text-shadow:0 4px 18px #16050a}
#cap small{display:block;font:600 36px/1 'Instrument Sans';letter-spacing:0;margin:0 0 14px;opacity:.85}#cap .now{color:#ffc61a}#cap.ink{color:#2a0b14;text-shadow:none}#cap.ink .now{color:#b00c26}
#cap.low{top:1408px;font-size:54px}#cap.low small{display:none}
.label{position:absolute;left:120px;width:840px;top:270px;text-align:center;font:600 46px/1.2 'Instrument Sans'}
.note{position:absolute;left:150px;width:780px;top:800px;text-align:center;text-wrap:balance;font:400 86px/1.08 Gloock;background:#fff6dc;color:#2a0b14;padding:34px 30px 40px;border-radius:26px}
.wave{position:absolute;left:120px;width:840px;top:1105px;height:132px;border-radius:66px;background:#2a0b14;color:#fff6dc;display:flex;align-items:center;gap:22px;padding:0 36px 0 22px}.wave .p{width:88px;height:88px;padding:24px;border-radius:50%;background:#c8102e;fill:#fff;flex:none}.wave .bars{flex:1;height:84px;display:flex;align-items:center;gap:5px}.bars i{flex:1;background:#fff6dc55;border-radius:9px}.bars i.on{background:#ffc61a}.wave b{font:600 36px 'Instrument Sans';font-variant-numeric:tabular-nums}
.night .wave{top:800px;height:360px;background:none;padding:0}.night .wave .p,.night .wave b{display:none}.night .wave .bars{height:340px;gap:6px}
.rec{position:absolute;left:120px;width:840px;top:600px;text-align:center;font:600 50px/1 'Instrument Sans'}.rec i{display:inline-block;width:34px;height:34px;border-radius:50%;background:#e8213f;margin-right:20px;vertical-align:-3px}
.big{position:absolute;left:120px;width:840px;top:840px;text-align:center;text-wrap:balance;font:400 104px/1.05 Gloock}
.list{position:absolute;left:120px;width:840px;top:470px;background:#fff6dc;border-radius:36px;padding:14px 44px}.list li{font:400 58px/1.1 Gloock;padding:28px 0;border-top:3px solid #e6cf97}.list li:first-child{border:0}.list small{display:block;font:600 36px/1.2 'Instrument Sans';margin-bottom:8px;color:#7a1730}
.punch{position:absolute;left:190px;width:700px;top:1330px;text-align:center;font:400 80px/1.1 Gloock;background:#c8102e;color:#fff;border-radius:24px;padding:22px}
.phone{position:absolute;left:50%;margin-left:0;translate:-50% 0;border-radius:54px;overflow:hidden;background:#ffc61a;outline:10px solid #2a0b14}.phone iframe{border:0;transform-origin:0 0;display:block}.wine .phone{outline:0;border-radius:0;background:none}
.finger{position:absolute;width:110px;height:110px;border-radius:50%;background:#fff9;border:6px solid #2a0b14;opacity:0}
.line{position:absolute;left:50%;width:840px;top:1045px;text-align:center;text-wrap:balance;font:400 82px/1.1 Gloock;background:#fff6dc;color:#2a0b14;border-radius:28px;padding:40px 36px 46px}
.sub{position:absolute;z-index:4;left:190px;width:700px;top:1330px;text-align:center;font:600 50px/1.2 'Instrument Sans';background:#2a0b14;color:#fff6dc;border-radius:60px;padding:24px}
#count{position:absolute;z-index:5;left:120px;width:840px;top:390px;display:flex;justify-content:center;align-items:center;gap:24px;font:400 130px/1 Gloock;color:#fff6dc}#count svg{width:110px}.flag{position:absolute;width:170px}
.endcard h2{position:absolute;left:100px;width:880px;top:190px;text-align:center;font:400 138px/.98 Gloock;text-wrap:balance}.endcard .sun{left:540px;top:835px}.kind{position:absolute;left:100px;width:880px;top:500px;margin:0;text-align:center;font:600 50px/1.2 'Instrument Sans'}.free,.extra,.endcard small{position:absolute;left:120px;width:840px;text-align:center}.free{top:1135px;font:400 84px/1 Gloock;background:#2a0b14;color:#ffc61a;border-radius:60px;padding:26px 0 32px;left:150px;width:780px}.extra{top:1312px;font:600 50px/1.2 'Instrument Sans'}.endcard small{top:1480px;font:500 34px/1 'Instrument Sans'}`;

// ---- Run
const PAGE = `<!DOCTYPE html><meta charset="utf-8"><link rel="stylesheet" href="/style.css"><style>${CSS}</style><div id="stage"></div><div id="title"></div><div id="count"></div><div id="cap"></div>`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = createServer((q, r) => {
  const path = new URL(q.url, 'http://x').pathname;
  if (path === '/clip') return r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
  try { const data = readFileSync(join(PUBLIC, path)); r.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'application/octet-stream' }).end(data); } catch { r.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch();
const SAVE = readFileSync(`${PUBLIC}app.js`, 'utf8').match(/SAVE = '([^']+)'/)[1];

const build = async (clip) => {
  const tl = timeline(clip), dir = mkdtempSync(join(tmpdir(), 'luca-'));
  if (tl.length < 12 || tl.length > 30) fail(`${clip.id} is ${tl.length.toFixed(1)} s long.`);
  const context = await browser.newContext({ viewport: { width: 1080, height: 1920 }, reducedMotion: 'reduce' });
  // The game gets a silent player whose clock we set, so that its words light up with our sound.
  await context.addInitScript(() => {
    window.Audio = class extends EventTarget { constructor() { super(); Object.assign(this, { dataset: {}, currentTime: 0, duration: 1, paused: true, ended: false }); window.sound = this; } play() { return Promise.resolve(); } pause() {} };
    navigator.share = async () => {}; // like a phone
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => { console.error(clip.id, e.message); process.exitCode = 1; });
  await page.goto(`http://127.0.0.1:${server.address().port}/clip`);
  const cast = Object.fromEntries(CAST.map((g) => [g, GUESTS[g]])), lines = new Set([...tl.voice.map((v) => v.line), 'pocket', 'note']);
  await page.evaluate(`(${stage})(${JSON.stringify({ clip, tl, peaks: Object.fromEntries([...lines].map((l) => [l, recording(l).peaks])), guests: cast, steps: steps(CAST.map((guest) => ({ guest }))), SAVE })})`);
  const shot = (t) => page.evaluate((s) => window.draw(s), t);
  if (still) {
    for (const t of still) { if (t < tl.length) { await shot(t); await page.screenshot({ path: join(out, `${clip.id}@${t}.png`) }); } }
  } else {
    mix(tl, dir);
    const video = join(out, `${clip.id}.mp4`), frames = Math.round(tl.length * FPS);
    const enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', FPS, '-i', '-', '-i', `${dir}/mix.wav`, '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-profile:v', 'high', '-crf', '18', '-preset', 'medium', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', String(tl.length), '-movflags', '+faststart', video], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < frames; i++) {
      await shot(i / FPS);
      if (!enc.stdin.write(await page.screenshot({ type: 'jpeg', quality: 95 }))) await once(enc.stdin, 'drain');
    }
    enc.stdin.end();
    const [code] = await once(enc, 'close'); if (code) fail(`ffmpeg stopped at ${clip.id}.`);
    ff('-ss', String(clip.cover), '-i', video, '-frames:v', '1', join(out, `${clip.id}.png`));
    writeFileSync(join(out, `${clip.id}.json`), JSON.stringify({ length: tl.length, cuts: tl.beats.map((b) => +b.at.toFixed(2)), captions: tl.captions.map((c) => [c.words[0][1], c.words.map((w) => w[0]).join(' ')]) }, null, 1));
    console.log(`${video}  ${tl.length.toFixed(1)} s`);
  }
  await context.close(); rmSync(dir, { recursive: true });
};
try { for (const c of CLIPS.filter((x) => !only.length || only.includes(x.id))) await build(c); } finally { await browser.close(); server.close(); }
