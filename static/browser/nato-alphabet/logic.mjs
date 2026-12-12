// Spell text out with the NATO (ICAO) phonetic alphabet, for reading a code or a name over a phone.
export const meta = { id: 'nato-alphabet', access: 'open', sample: { input: 'Ann-7 B42', spoken: false }, inputs: [
  { name: 'input', label: 'Text', type: 'textarea', rows: 3, placeholder: 'A name, a code, a registration number' },
  { name: 'spoken', label: 'Say the digits the way pilots do (Wun, Too, Tree, Fower, Fife, Niner)', type: 'checkbox', default: false }] };
const LETTERS = 'Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu'.split(' ');
const DIGITS = 'Zero One Two Three Four Five Six Seven Eight Nine'.split(' '), SPOKEN = 'Zero Wun Too Tree Fower Fife Six Seven Eight Niner'.split(' ');
const MARKS = { '-': 'Dash', '.': 'Point', ',': 'Comma', '/': 'Slash', '@': 'At', '_': 'Underscore', '#': 'Hash', '&': 'Ampersand', '+': 'Plus', '=': 'Equals', ':': 'Colon', '!': 'Exclamation' };
export function spell(text, spoken = false) {
  return [...String(text).normalize('NFD').replace(/[̀-ͯ]/g, '')].map(ch => {
    if (/[A-Za-z]/.test(ch)) return { ch, word: LETTERS[ch.toUpperCase().charCodeAt(0) - 65], upper: ch === ch.toUpperCase() };
    if (/\d/.test(ch)) return { ch, word: (spoken ? SPOKEN : DIGITS)[Number(ch)] };
    if (/\s/.test(ch)) return { ch: ' ', word: null };
    return { ch, word: MARKS[ch] ?? null };
  });
}
export function run({ input = '', spoken = false } = {}) {
  if (!String(input).trim()) return { ok: true, summary: 'Write a name or a code to spell out.', outputs: [] };
  const parts = spell(input, spoken), skipped = parts.filter(p => !p.word && p.ch !== ' ').map(p => p.ch);
  const line = parts.map(p => (p.word ? (p.upper === false ? p.word.toLowerCase() : p.word) : p.ch === ' ' ? '/' : '')).filter(Boolean).join(' ');
  return { ok: true, summary: `${parts.filter(p => p.word).length} characters spelled.`, outputs: [{ label: 'Spelled out', value: line, note: 'A slash marks a space. A lower-case word marks a lower-case letter.' }, { label: 'One per line', value: parts.filter(p => p.word).map(p => `${p.ch} ${p.word}`).join('\n') }], notes: skipped.length ? [`Left out, because the alphabet has no word for ${skipped.length === 1 ? 'it' : 'them'}: ${[...new Set(skipped)].join(' ')}`] : [] };
}
