// Report: a message as a page. Markdown text, with any of the other tools inside fenced blocks, drawn together. For a model's summary
// at the end of a session, a status update, a decision record. Needs the host (the page or the command line) to run the embedded
// tools, so every tool still runs from its own logic.mjs:
//
//   ```pie-chart Todos by state        <- the tool, then an optional title
//   @legend Share of all todos         <- @name value sets any other input of that tool
//   Done=50                            <- everything else is the tool's main input
//   Open=19
//   ```
const MAX_BLOCKS = 40, MAX_CHARS = 30000;
// Small helpers, kept inside this file so the tool is one download (logic.mjs + data.json).
const MAX_LEN = 120;
// Split a list: one item per line if there are line breaks (commas stay inside items), otherwise on commas and semicolons.
// Quotes keep a comma inside one item: "Write, review docs".
function split(text) {
  const s = String(text ?? '').replace(/\r/g, '');
  const parts = []; let cur = '', quoted = false;
  const lines = s.includes('\n');
  for (const ch of s) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && (ch === '\n' || (!lines && (ch === ',' || ch === ';')))) { parts.push(cur); cur = ''; } else cur += ch;
  }
  parts.push(cur);
  return parts.map(p => p.trim()).filter(Boolean);
}
const clean = (text, notes) => {
  let t = text.replace(/^"(.*)"$/, '$1').replace(/\s+/g, ' ').trim();
  if (t.length > MAX_LEN) { notes.add(`Shortened an item to ${MAX_LEN} characters.`); t = t.slice(0, MAX_LEN - 1) + '…'; }
  return t;
};
// Optional text slots a model or person can fill: title, description, summary (a headline for people), legend (how to read it), note.
// Empty ones are left out, so the page shows no blank heading or gap.
const SLOT_MAX = { title: 100, description: 300, summary: 200, legend: 200, note: 300 };
function slots(input) {
  const out = {};
  for (const [key, max] of Object.entries(SLOT_MAX)) {
    const text = String(input?.[key] ?? '').replace(/\s+/g, ' ').trim();
    if (text) out[key] = text.length > max ? text.slice(0, max - 1) + '…' : text;
  }
  return out;
}
const fail = (input, summary, notes) => ({ ok: false, input, summary, matches: [], notes: [...(notes ?? [])] });
// A number from text: 1,000  40%  10^5  1e5  2k  1.5m
function toNumber(text) {
  let t = String(text ?? '').trim().toLowerCase().replace(/[%$€£\s_]/g, '').replace(/,/g, '');
  const power = /^(\d+(?:\.\d+)?)\^(-?\d+)$/.exec(t); if (power) return Math.pow(Number(power[1]), Number(power[2]));
  const unit = /^(-?\d+(?:\.\d+)?)([kmb])$/.exec(t); if (unit) return Number(unit[1]) * { k: 1e3, m: 1e6, b: 1e9 }[unit[2]];
  return /^-?\d*\.?\d+(e[+-]?\d+)?$/.test(t) ? Number(t) : NaN;
}
export function run(data, input, host) {
  const notes = new Set();
  let text = String(input?.report ?? '').replace(/\r/g, '');
  if (!text.trim()) return fail(input, 'Write the report as Markdown. Put a tool in a fenced block, for example ```checklist and then the items.', notes);
  if (text.length > MAX_CHARS) { text = text.slice(0, MAX_CHARS); notes.add(`The report was cut to ${MAX_CHARS} characters.`); }
  const embeds = data.embeds ?? {}, lines = text.split('\n'), blocks = [];
  let md = [], i = 0;
  const flush = () => { const t = md.join('\n').trim(); if (t) blocks.push({ kind: 'text', md: t }); md = []; };
  while (i < lines.length) {
    const open = /^```\s*([a-z][a-z0-9-]*)?(?:\s+(.*))?\s*$/.exec(lines[i]);
    if (!open) { md.push(lines[i++]); continue; }
    const name = open[1] ?? '', body = []; let j = i + 1;
    while (j < lines.length && !/^```\s*$/.test(lines[j])) body.push(lines[j++]);
    const closed = j < lines.length;
    if (!(name in embeds)) { md.push(lines[i], ...body, ...(closed ? ['```'] : [])); i = closed ? j + 1 : j; if (!closed) notes.add('A code block was not closed.'); continue; }
    if (!closed) notes.add(`The ${name} block was not closed with \`\`\`; everything after it was used as its content.`);
    flush();
    const params = {}, rest = [];
    for (const l of body) { const m = /^@([a-z_]+)[ \t]+(.*)$/.exec(l); if (m) params[m[1]] = m[2]; else rest.push(l); }
    const primary = embeds[name];
    if (primary) params[primary] = rest.join('\n').trim();
    else if (rest.some(l => l.trim())) notes.add(`The ${name} block takes only @name value lines; the other lines were ignored.`);
    const title = clean(open[2] ?? '', notes);
    if (title && !params.title) params.title = title;
    let result;
    if (!host?.run) result = fail(params, 'This host cannot run embedded tools. Open the report in the page, or run it with cli.mjs.');
    else { try { result = host.run(name, params); } catch (e) { result = fail(params, `The ${name} tool stopped: ${e.message}`); } }
    blocks.push({ kind: 'tool', tool: name, title: title || result?.slots?.title || '', input: params, result });
    i = closed ? j + 1 : j;
  }
  flush();
  if (blocks.length > MAX_BLOCKS) { notes.add(`Only the first ${MAX_BLOCKS} sections are used.`); blocks.length = MAX_BLOCKS; }
  if (!blocks.length) return fail(input, 'The report has no content.', notes);
  const tools = blocks.filter(b => b.kind === 'tool'), broken = tools.filter(b => !b.result?.ok);
  for (const b of tools) for (const n of b.result?.notes ?? []) notes.add(`${b.tool}: ${n}`);
  for (const b of broken) notes.add(`${b.tool} needs fixing: ${b.result?.summary ?? 'no result'}`);
  const heading = md => /^#{1,6}\s+(.+)$/m.exec(md)?.[1] ?? md.split('\n')[0].slice(0, 60);
  return {
    ok: true, input,
    summary: `${blocks.length} section${blocks.length === 1 ? '' : 's'}, ${tools.length} embedded tool${tools.length === 1 ? '' : 's'}${broken.length ? `, ${broken.length} need fixing` : ''}`,
    matches: blocks.map((b, k) => b.kind === 'text' ? { id: `text-${k + 1}`, label: heading(b.md), detail: 'text' } : { id: `${b.tool}-${k + 1}`, label: b.title || b.tool, detail: `${b.tool}: ${b.result?.summary ?? ''}` }),
    notes: [...notes], slots: slots(input), view: { type: 'report', blocks }
  };
}
