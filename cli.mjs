#!/usr/bin/env node
// For agents and scripts. No browser, no network.
//   node cli.mjs <tool> '<input JSON>'        run a tool and print the result as JSON (exit code 1 when ok is false)
//   node cli.mjs link <tool> '<input JSON>' [--present] [--base URL]
//                                             print a link that opens the tool filled in (compressed when it is long)
//   node cli.mjs report <file.md> [--present] [--base URL] [--check]
//                                             print a link for a report written in Markdown; --check also runs it and lists problems
// Result: { ok, input, summary, matches: [{ id, label, detail }], notes, slots, view }
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import path from 'node:path';
const root = path.dirname(fileURLToPath(import.meta.url)), base = path.join(root, 'static/tools');
const args = process.argv.slice(2), flag = n => args.includes(`--${n}`), opt = n => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const positional = args.filter((a, i) => !a.startsWith('--') && !['--base'].includes(args[i - 1]));
const names = (await readdir(base, { withFileTypes: true })).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name);
const tools = {};
for (const name of names) tools[name] = { data: JSON.parse(await readFile(path.join(base, name, 'data.json'), 'utf8')), run: (await import(pathToFileURL(path.join(base, name, 'logic.mjs')))).run };
const host = { run: (id, input) => { if (!tools[id]) throw new Error(`no tool called ${id}`); return tools[id].run(tools[id].data, input, host); } };
const use = (id, input) => { if (!tools[id]) { console.error(`no tool called "${id}". Tools: ${names.join(', ')}`); process.exit(2); } return tools[id].run(tools[id].data, input, host); };
const b64url = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const makeLink = (id, input, siteBase) => {
  const params = new URLSearchParams(); for (const [k, v] of Object.entries(input)) { const t = Array.isArray(v) ? v.join(',') : v; if (t && String(t).trim()) params.set(k, t); }
  const present = flag('present') ? '&mode=present' : '';
  const plain = `${siteBase}/tools/${id}/#${params}${present}`;
  return plain.length < 1500 ? plain : `${siteBase}/tools/${id}/#z=${b64url(deflateRawSync(Buffer.from(params.toString())))}${present}`;
};
const siteBase = (opt('base') ?? 'https://tools.eknath.dev').replace(/\/$/, '');
const [cmd, a, b] = positional;
const usage = () => { console.error("usage: node cli.mjs <tool> '<input JSON>' | link <tool> '<JSON>' | report <file.md>   (tools: " + names.join(', ') + ')'); process.exit(2); };
const parseJson = raw => { try { return raw ? JSON.parse(raw) : {}; } catch (e) { console.error(`invalid JSON input: ${e.message}`); process.exit(2); } };
if (!cmd) usage();
if (cmd === 'link') { if (!a) usage(); if (!tools[a]) { console.error(`no tool called "${a}". Tools: ${names.join(', ')}`); process.exit(2); } console.log(makeLink(a, parseJson(b), siteBase)); }
else if (cmd === 'report') {
  if (!a) usage();
  if (a.trimStart().startsWith('{')) {
    const result = use('report', parseJson(a));
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  }
  const text = await readFile(a, 'utf8'), input = { report: text };
  if (flag('check')) { const r = use('report', input); console.error(`${r.ok ? 'ok' : 'NOT OK'}: ${r.summary}`); for (const n of r.notes ?? []) console.error(`  - ${n}`); if (!r.ok) process.exit(1); }
  console.log(makeLink('report', input, siteBase));
} else { const result = use(cmd, parseJson(a)); console.log(JSON.stringify(result, null, 2)); process.exit(result.ok ? 0 : 1); }
