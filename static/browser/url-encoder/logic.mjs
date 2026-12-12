// Percent-encoding for web addresses. "Part of a link" encodes everything that is not a letter, digit or - _ . ! ~ * ' ( ); "whole link" keeps the characters a link needs.
export const meta = { id: 'url-encoder', access: 'open', sample: { mode: 'encode', scope: 'part', input: 'name=Ann & Bob/50% café' }, inputs: [
  { name: 'mode', label: 'What to do', type: 'select', default: 'encode', options: [['encode', 'Encode'], ['decode', 'Decode']] },
  { name: 'scope', label: 'The text is', type: 'select', default: 'part', options: [['part', 'A part of a link (a value, a path piece)'], ['whole', 'A whole link']] },
  { name: 'input', label: 'Input', type: 'textarea', rows: 5, placeholder: 'Type or paste here' }] };
export function run({ mode = 'encode', scope = 'part', input = '' } = {}) {
  if (!String(input).length) return { ok: true, summary: 'Write something to convert.', outputs: [] };
  try {
    if (mode === 'encode') { const out = scope === 'whole' ? encodeURI(input) : encodeURIComponent(input); return { ok: true, summary: `${input.length} characters became ${out.length}.`, outputs: [{ label: 'Encoded', value: out }] }; }
    const out = (scope === 'whole' ? decodeURI : decodeURIComponent)(String(input).replace(/\+/g, scope === 'part' ? ' ' : '+'));
    return { ok: true, summary: 'Decoded.', outputs: [{ label: 'Decoded', value: out }], notes: scope === 'part' ? ['A + was read as a space, as in a form value.'] : [] };
  } catch { return { ok: false, summary: 'This is not valid percent-encoding: a % must be followed by two hex digits, and the bytes must make valid UTF-8 text.' }; }
}
