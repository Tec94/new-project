/** Lower case letters and digits only, so quotes, dashes and spacing cannot hide a match. */
export const plain = (s) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The pieces of a quote. A model shortens long quotes with dots. */
export const pieces = (quote) => quote.split(/…|\.\.\./).map(plain).filter(Boolean);

/**
 * Messages that no item quotes. The sorting can miss a request without a word, so the page shows what it left out.
 * shortcut: works per line, so a missed second request inside a long voice note stays hidden. Split by sentence if that happens.
 */
export function leftOut(chat, items) {
  const quotes = items.flatMap((i) => pieces(i.q));
  return chat.split(/\n+/).map((l) => l.trim()).filter((line) => {
    const words = plain(line);
    return words.split(' ').length > 3 && !quotes.some((q) => ` ${words} `.includes(` ${q} `) || (q.length > 12 && words.includes(q)));
  });
}

/** The list as text, to paste into any other tool. */
export function asText({ title, piles }) {
  const block = (name, items, line) => (items.length ? `${name}\n${items.map(line).join('\n')}\n` : '');
  return [title,
    block('Do now', piles.do, (i) => `[${i.done ? 'x' : ' '}] ${i.t}`),
    block('Ask the client', piles.ask, (i) => `- ${i.t}`),
    block('Needs an OK first', piles.ok, (i) => `- ${i.t}${i.why ? ` (${i.why})` : ''}`),
    block('Dropped', piles.dropped, (i) => `- ${i.t}${i.why ? ` (${i.why})` : ''}`),
  ].filter(Boolean).join('\n');
}
