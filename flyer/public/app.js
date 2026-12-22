import { atAirport, duration, forecast, headline, wind, WORDS } from './flight.js';
import { legal, payLink, price } from './config.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const FEEL = [
  '',
  'Like a car on an old road. Drinks ripple. People keep walking around.',
  'You feel your seatbelt hold you. Drinks slosh, and the crew may sit down. Unpleasant, and normal for the plane.',
  'Strong jolts and short drops. Everyone sits. Pilots know this air is here and look for a way around or above it.',
];
// People type a city. Its big airport goes first.
const BIG = ('ATL DFW DEN ORD LAX JFK LAS MCO MIA CLT SEA PHX EWR SFO IAH BOS FLL MSP LGA DTW PHL SLC BWI DCA SAN IAD TPA BNA AUS MDW HNL PDX STL MSY '
  + 'YYZ YVR YUL YYC YOW MEX CUN GRU EZE BOG LIM SCL PTY LHR LGW CDG ORY AMS FRA MUC BER HAM DUS CGN STR BCN MAD PMI AGP FCO MXP VCE NAP ZRH GVA VIE CPH ARN OSL HEL '
  + 'DUB MAN EDI STN LTN BRU LIS OPO ATH IST SAW WAW KRK PRG BUD OTP DXB AUH DOH RUH TLV CAI JNB CPT NBO ADD LOS CMN DEL BOM BLR SIN KUL BKK CGK DPS MNL SGN HAN '
  + 'HKG TPE ICN HND NRT KIX PEK PVG CAN SYD MEL BNE PER AKL').split(' ');

let airports;
const loadAirports = () => (airports ??= getJson('airports.json')
  .then((rows) => rows.map(([code, city, name, lat, lon, zone]) => ({ code, city, name, lat, lon, zone })))
  .catch((e) => { airports = null; throw e; }));
async function getJson(url) { const r = await fetch(url); if (!r.ok) throw new Error(url); return r.json(); }

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function search(all, text) {
  const q = plain(text.trim());
  if (q.length < 2) return [];
  const score = (a) => {
    const hit = plain(a.code) === q ? 8 : plain(a.city).startsWith(q) ? 4 : plain(a.name).includes(q) ? 2 : 0;
    const rank = BIG.indexOf(a.code);
    return hit && hit + (rank < 0 ? 0 : 3 - rank / BIG.length) + (plain(a.city) === q ? 1 : 0);
  };
  return all.map((a) => [score(a), a]).filter(([s]) => s).sort((x, y) => y[0] - x[0]).slice(0, 5).map(([, a]) => a);
}
const label = (a) => `${a.city} (${a.code})`;

const chosen = {};
function picker(id) {
  const input = $(id), list = $(`${id}-list`);
  let found = [], at = 0;
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const pick = (a) => { chosen[id] = a; input.value = label(a); close(); };
  const draw = () => {
    list.innerHTML = found.map((a, i) => `<li role="option" id="${id}-${i}" aria-selected="${i === at}"><b>${esc(a.code)}</b><span>${esc(a.city)}, ${esc(a.name.replace(/ (International )?Airport$/, ''))}</span></li>`).join('');
    list.hidden = !found.length;
    input.setAttribute('aria-expanded', String(!!found.length));
    if (found.length) input.setAttribute('aria-activedescendant', `${id}-${at}`); else input.removeAttribute('aria-activedescendant');
  };
  input.addEventListener('focus', () => { loadAirports().catch(() => {}); input.select(); });
  input.addEventListener('input', async () => {
    chosen[id] = null;
    const all = await loadAirports().catch(() => []);
    found = search(all, input.value); at = 0; draw();
  });
  input.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; draw(); }
    if (e.key === 'Enter') { e.preventDefault(); pick(found[at]); }
    if (e.key === 'Escape') close();
  });
  list.addEventListener('pointerdown', (e) => { // before the input loses focus
    const li = e.target.closest('li');
    if (li) { e.preventDefault(); pick(found[[...list.children].indexOf(li)]); }
  });
  input.addEventListener('blur', () => { if (!chosen[id] && found.length && input.value.trim().length > 1) pick(found[0]); close(); });
  return pick;
}
const pick = { from: picker('from'), to: picker('to') };

const files = new Map();
function getMap(n) {
  if (!files.has(n)) {
    files.set(n, fetch(`data/${n}.gz`).then(async (r) => {
      if (!r.ok) throw new Error('map');
      return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    }).catch((e) => { files.delete(n); throw e; }));
  }
  return files.get(n);
}

// shortcut: a pass is only remembered in this browser and the payment is not checked. Check it on a server once people really buy.
const store = { get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const hasPass = (flight) => (store.get('passes') ?? []).includes(flight);

function picture(f) {
  const W = 350, H = 110, mid = 46, x = (m) => (m / f.total) * W;
  const level = (m) => { // eases between samples, so the line swells instead of jumping
    const i = Math.min(f.samples.length - 2, Math.floor(m / 5)), s = m / 5 - i;
    return f.samples[i].level * (1 - s) + f.samples[i + 1].level * s;
  };
  let d = '', out = '', was = null;
  for (let px = 0; px <= W; px += 1) {
    const m = (px / W) * f.total, l = level(m), y = mid + Math.sin(px * 0.8) * l * 12;
    const now = Math.min(3, Math.round(l)), point = `${px} ${y.toFixed(1)}`;
    if (now !== was) { if (d) out += `<path class="l${was}" d="${d}L${point}"/>`; d = `M${point}`; was = now; } else d += `L${point}`;
  }
  out += `<path class="l${was}" d="${d}"/>`;
  const step = [30, 60, 120, 180, 240].find((s) => f.total / s < 5) ?? 300;
  for (let m = step; m < f.total - step * 0.7; m += step) out += `<text x="${x(m)}" y="${H - 4}" text-anchor="middle">${duration(m)}</text>`;
  return `<svg class="line" viewBox="0 0 ${W} ${H}" role="img" aria-label="Your flight as a line. It is flat where the air looks calm.">${out}
    <text x="0" y="${H - 4}">Takeoff</text><text x="${W}" y="${H - 4}" text-anchor="end">Landing</text><rect x="-4" y="0" width="${W + 8}" height="${H - 20}"/></svg>`;
}

function render(f, from, to, flight) {
  const bumpy = f.patches.reduce((n, p) => n + p.end - p.start, 0);
  const paid = hasPass(flight);
  const strong = f.patches.filter((p) => p.peak === 3).reduce((n, p) => n + p.peakFor, 0);
  const facts = bumpy ? `The air looks unsettled for about ${duration(bumpy)} of your ${duration(f.total)} in the air.${strong ? ` The strongest part is about ${duration(strong)}.` : ''}` : `About ${duration(f.total)} in the air, and no unsettled air on your route. A few bumps can still happen on any flight.`;
  const steps = [
    `<li><time>Takeoff</time><div>${wind(f.takeoff)}.</div></li>`,
    ...f.patches.map((p) => `<li><time>About ${duration(p.start)} in</time><div><h3 class="l${p.level}">${WORDS[p.level][0].toUpperCase()}${WORDS[p.level].slice(1)}</h3><p class="soft">for about ${duration(p.end - p.start)}</p><p>${FEEL[p.level]}</p>${p.peak > p.level ? `<p><b>${WORDS[p.peak][0].toUpperCase()}${WORDS[p.peak].slice(1)}</b> about ${duration(p.peakAt)} in, for ${duration(p.peakFor)}. ${FEEL[p.peak]}</p>` : ''}${p.storm ? '<p>Storm clouds are likely near here. Pilots go around them, so you may turn a little.</p>' : ''}</div></li>`),
    `<li><time>Landing</time><div>${wind(f.landing)}.</div></li>`,
  ].join('');
  $('result').innerHTML = `
    <p class="soft">${esc(label(from))} to ${esc(label(to))}</p>
    <h2>${headline(f)}</h2>
    <p>${facts}</p>
    ${paid || !bumpy ? `${picture(f)}<ol class="steps">${steps}</ol><p class="soft">Forecasts change. Check again on the day you fly.</p>` : `
    <div class="pass">
      <h3>Know which part to expect it</h3>
      <ul><li>The parts of your flight where bumps are likely</li><li>What it would feel like</li><li>The wind at takeoff and landing</li><li>A new forecast every 6 hours until you take off</li></ul>
      <button class="main" id="buy" ${payLink ? '' : 'disabled'}>${payLink ? `Show my flight, ${price}` : 'Opens soon'}</button>
      <p class="soft">For this one flight. You pay once. Nothing renews.</p>
    </div>`}`;
  $('result').hidden = false;
  $('buy')?.addEventListener('click', () => { store.set('buying', flight); location.href = payLink; });
}

async function check() {
  const { from, to } = chosen, day = $('day').value, clock = $('clock').value;
  $('error').textContent = '';
  $('result').hidden = true;
  if (!from || !to) { $('error').textContent = 'Pick both airports from the list.'; return; }
  if (from.code === to.code) { $('error').textContent = 'Pick two different airports.'; return; }
  $('go').disabled = true; $('go').textContent = 'Reading the wind…';
  try {
    const flight = [from.code, to.code, `${day}T${clock}`].join('/');
    const f = await forecast(from, to, atAirport(day, clock, from.zone), await getJson('data/meta.json'), getMap);
    if (!f) { $('error').textContent = 'We can see about four days ahead. Pick a flight in that time, or come back closer to it.'; return; }
    history.replaceState(null, '', `#${flight}`);
    render(f, from, to, flight);
    $('result').focus({ preventScroll: true });
    $('result').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } catch {
    $('error').textContent = 'We could not load the forecast. Check your connection and try again.';
  } finally { $('go').disabled = false; $('go').textContent = 'Check my flight'; }
}

$('form').addEventListener('submit', (e) => { e.preventDefault(); check(); });
const local = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
$('day').min = local(new Date(Date.now() - 864e5));
$('day').value = local(new Date(Date.now() + 864e5));
$('legal').textContent = legal;

// Back from the payment page, or a shared link.
let open = location.hash.slice(1);
if (new URLSearchParams(location.search).get('paid') && store.get('buying')) {
  open = store.get('buying');
  store.set('passes', [...new Set([...(store.get('passes') ?? []), open])]);
  history.replaceState(null, '', `${location.pathname}#${open}`);
}
const [, a, b, day, clock] = open.match(/^([A-Z]{3})\/([A-Z]{3})\/(\d{4}-\d\d-\d\d)T(\d\d:\d\d)$/) ?? [];
if (a) {
  const all = await loadAirports().catch(() => []);
  const [from, to] = [a, b].map((c) => all.find((x) => x.code === c));
  if (from && to) { pick.from(from); pick.to(to); $('day').value = day; $('clock').value = clock; check(); }
}
