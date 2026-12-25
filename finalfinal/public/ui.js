// Small helpers for both pages.
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== 'list' && k !== 'role') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat(9).filter((c) => c != null && c !== false));
  return n;
}

// Two-tone icons: `a` is the quiet layer, `b` the strong one.
const ICONS = {
  paste: ['M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z', 'M9 1.5h6A1.5 1.5 0 0 1 16.5 3v1A1.5 1.5 0 0 1 15 5.5H9A1.5 1.5 0 0 1 7.5 4V3A1.5 1.5 0 0 1 9 1.5zM8.5 10h7a1 1 0 1 1 0 2h-7a1 1 0 1 1 0-2zm0 4.5h4a1 1 0 1 1 0 2h-4a1 1 0 1 1 0-2z'],
  list: ['M9 4h11.5a1.5 1.5 0 0 1 0 3H9zm0 6.5h11.5a1.5 1.5 0 0 1 0 3H9zM9 17h11.5a1.5 1.5 0 0 1 0 3H9z', 'M4 3h2a1.5 1.5 0 0 1 1.5 1.5v2A1.5 1.5 0 0 1 6 8H4a1.5 1.5 0 0 1-1.5-1.5v-2A1.5 1.5 0 0 1 4 3zm0 6.5h2A1.5 1.5 0 0 1 7.5 11v2A1.5 1.5 0 0 1 6 14.5H4A1.5 1.5 0 0 1 2.5 13v-2A1.5 1.5 0 0 1 4 9.5zM4 16h2a1.5 1.5 0 0 1 1.5 1.5v2A1.5 1.5 0 0 1 6 21H4a1.5 1.5 0 0 1-1.5-1.5v-2A1.5 1.5 0 0 1 4 16z'],
  ask: ['M12 2.5c5.8 0 10 3.7 10 8.7s-4.2 8.7-10 8.7c-1 0-2-.1-2.9-.3L4.3 22c-.6.3-1.2-.3-1-1l1-3.9C2.8 15.6 2 13.5 2 11.2c0-5 4.2-8.7 10-8.7z', 'M9 9.2a3 3 0 1 1 4.3 2.7c-.3.2-.4.3-.4.6a1 1 0 1 1-2 0c0-1.3.8-2 1.5-2.4a1 1 0 1 0-1.4-.9 1 1 0 0 1-2 0zM11.9 14.2a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4z'],
  copy: ['M4 8a2.5 2.5 0 0 1 2.5-2.5h7A2.5 2.5 0 0 1 16 8v11a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 19z', 'M10 2.5h7.5A2.5 2.5 0 0 1 20 5v10a2.5 2.5 0 0 1-2 2.45V8A4.5 4.5 0 0 0 13.5 3.5H8.2A2.5 2.5 0 0 1 10 2.5z'],
  image: ['M5 3.5h14A2.5 2.5 0 0 1 21.5 6v12a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 18V6A2.5 2.5 0 0 1 5 3.5z', 'M8 7a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM4.5 17.2l3.6-3.7a1.3 1.3 0 0 1 1.8 0l1.5 1.4 3.4-3.9a1.3 1.3 0 0 1 2 0l3 3.7V18a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1z'],
  check: ['M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20z', 'M16.9 8.3a1.2 1.2 0 0 1 0 1.7l-5.3 5.5a1.2 1.2 0 0 1-1.7 0l-2.7-2.7a1.2 1.2 0 1 1 1.7-1.7l1.8 1.8 4.5-4.6a1.2 1.2 0 0 1 1.7 0z'],
  trash: ['M5.5 8h13l-.9 11.2a2.5 2.5 0 0 1-2.5 2.3H8.9a2.5 2.5 0 0 1-2.5-2.3z', 'M9.5 2.5h5A1.5 1.5 0 0 1 16 4v.8h3.5a1.2 1.2 0 0 1 0 2.4h-15a1.2 1.2 0 1 1 0-2.4H8V4a1.5 1.5 0 0 1 1.5-1.5z'],
  plus: ['M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20z', 'M12 7a1.2 1.2 0 0 1 1.2 1.2v2.6h2.6a1.2 1.2 0 0 1 0 2.4h-2.6v2.6a1.2 1.2 0 0 1-2.4 0v-2.6H8.2a1.2 1.2 0 0 1 0-2.4h2.6V8.2A1.2 1.2 0 0 1 12 7z'],
};
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'icon');
  for (const d of ICONS[name]) { const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); }
  return s;
}

export const sprite = (name, cls = '') => el('img', { src: `art/${name}.png`, alt: '', width: 48, height: 48, className: `sprite ${cls}`, draggable: false });
export const pigeon = (mood = '') => el('span', { className: `pigeon ${mood}`, 'aria-hidden': 'true' });

const store = (() => { try { return localStorage; } catch { return { getItem: () => null, setItem() {}, removeItem() {} }; } })();
export { store };
export const visitor = store.getItem('ff-v') ?? crypto.randomUUID();
store.setItem('ff-v', visitor);

/** Throws an Error whose message can be shown as it is. */
export async function api(name, body) {
  let r;
  try { r = await fetch(`/api/${name}`, { method: 'POST', body: JSON.stringify({ v: visitor, ...body }) }); } catch { throw new Error('No connection. Your text is still here, try again.'); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? 'Something broke. Try again.');
  return data;
}
export const count = (type) => { api('event', { type }).catch(() => {}); };

/** A design with numbered dots. `onmove` makes the dots draggable. */
export function design(src, questions, { at = 0, onpick, onmove } = {}) {
  const box = el('div', { className: 'design-in' }, el('img', { src, alt: 'The design', draggable: false }));
  questions.forEach((q, i) => {
    const dot = el('button', { type: 'button', className: `dot${i === at ? ' on' : ''}`, 'aria-label': `Question ${i + 1}${onmove ? '. Drag it, or use the arrow keys.' : ''}`, onclick: () => onpick?.(i) }, String(i + 1));
    const put = (x, y) => { q.x = Math.min(980, Math.max(20, Math.round(x))); q.y = Math.min(980, Math.max(20, Math.round(y))); dot.style.left = `${q.x / 10}%`; dot.style.top = `${q.y / 10}%`; };
    put(q.x ?? 500, q.y ?? 500);
    if (onmove) {
      dot.addEventListener('pointerdown', (e) => { dot.setPointerCapture(e.pointerId); dot.classList.add('held'); });
      dot.addEventListener('pointermove', (e) => { if (!dot.classList.contains('held')) return; const r = box.getBoundingClientRect(); put(((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.height) * 1000); });
      for (const t of ['pointerup', 'pointercancel']) dot.addEventListener(t, () => { dot.classList.remove('held'); onmove(); });
      dot.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, -15], ArrowDown: [0, 15] }[e.key]; if (d) { e.preventDefault(); put(q.x + d[0], q.y + d[1]); onmove(); } });
    }
    box.append(dot);
  });
  return el('div', { className: 'design' }, box);
}
