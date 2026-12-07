#!/usr/bin/env node
// Run any tool from a terminal, or build a link to it. Needs only Node 18 or newer.
//
//   curl -s https://tools.eknath.dev/cli.mjs | node - <tool> '<input JSON>'     nothing to install
//   npx github:Eganathan/EK-Tools <tool> '<input JSON>'                          from the repository
//   node cli.mjs <tool> '<input JSON>'                                           inside a clone of the repository
//
//   <tool> '<input JSON>'                       run a tool and print the result as JSON (exit code 1 when ok is false)
//   list                                        every tool, with its title
//   link <tool> '<input JSON>' [--present|--edit] [--base URL]
//                                               print a link that opens the tool filled in (compressed when it is long)
//   report <file.md> [--present|--edit] [--base URL] [--check]
//                                               print a link for a report written in Markdown; --check also runs it and lists problems
//
// Inside a clone it reads the tools from static/tools and needs no network. Anywhere else it fetches the tools it needs from the
// site (--base URL, default https://tools.eknath.dev), so it always runs the same code as the page.
// Result: { ok, input, summary, matches: [{ id, label, detail }], notes, slots, view }
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import path from 'node:path';

const args = process.argv.slice(2), flag = n => args.includes(`--${n}`), opt = n => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const positional = args.filter((a, i) => !a.startsWith('--') && !['--base'].includes(args[i - 1]));
const siteBase = (opt('base') ?? process.env.EK_TOOLS_BASE ?? 'https://tools.eknath.dev').replace(/\/$/, '');

// Where the tools come from: this folder when it is a clone of the repository, otherwise the site.
const here = import.meta.url.startsWith('file:') ? path.dirname(fileURLToPath(import.meta.url)) : '';
const localBase = here ? path.join(here, 'static/tools') : '';
const local = Boolean(localBase) && existsSync(localBase);
const tools = {}, titles = {};
let names;
const fail = (message, code = 2) => { console.error(message); process.exit(code); };
const getText = async url => {
  let r;
  try { r = await fetch(url); } catch (e) { fail(`could not reach ${url} (${e.cause?.code ?? e.message}). Check the network, or run this inside a clone of the repository.`); }
  if (!r.ok) fail(`${url} answered ${r.status}`);
  return r.text();
};
if (local) {
  names = (await readdir(localBase, { withFileTypes: true })).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name);
} else {
  const registry = JSON.parse(await getText(`${siteBase}/index.json`));
  names = registry.tools.map(t => t.id);
  for (const t of registry.tools) titles[t.id] = t.title;
}
// Load a tool the first time it is needed (all of them are cheap to read; a remote one is two small downloads).
async function load(id) {
  if (tools[id]) return;
  if (local) {
    tools[id] = { data: JSON.parse(await readFile(path.join(localBase, id, 'data.json'), 'utf8')), run: (await import(pathToFileURL(path.join(localBase, id, 'logic.mjs')))).run };
  } else {
    const [data, logic] = await Promise.all([getText(`${siteBase}/tools/${id}/data.json`), getText(`${siteBase}/tools/${id}/logic.mjs`)]);
    tools[id] = { data: JSON.parse(data), run: (await import('data:text/javascript;base64,' + Buffer.from(logic).toString('base64'))).run };
  }
  titles[id] ??= tools[id].data.title;
}
const host = { run: (id, input) => { if (!tools[id]) throw new Error(`no tool called ${id}`); return tools[id].run(tools[id].data, input, host); } };
const known = id => { if (!names.includes(id)) fail(`no tool called "${id}". Tools: ${names.join(', ')}`); };
async function use(id, input) {
  known(id); await load(id);
  // A report runs the tools inside it, so they are loaded too.
  if (id === 'report') await Promise.all(Object.keys(tools.report.data.embeds ?? {}).map(load));
  return tools[id].run(tools[id].data, input, host);
}
const b64url = buf => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const modeParam = flag('present') ? '&mode=present' : flag('edit') ? '&mode=edit' : '';
const makeLink = (id, input) => {
  const params = new URLSearchParams(); for (const [k, v] of Object.entries(input)) { const t = Array.isArray(v) ? v.join(',') : v; if (t && String(t).trim()) params.set(k, t); }
  const plain = `${siteBase}/tools/${id}/#${params}${modeParam}`;
  return plain.length < 1500 ? plain : `${siteBase}/tools/${id}/#z=${b64url(deflateRawSync(Buffer.from(params.toString())))}${modeParam}`;
};
const [cmd, a] = positional;
const usage = () => fail("usage: <tool> '<input JSON>'  |  list  |  link <tool> '<JSON>'  |  report <file.md>\n(tools: " + names.join(', ') + ')\nExample: curl -s https://tools.eknath.dev/cli.mjs | node - pie-chart \'{"data":"Done=5\\nPending=3"}\'');
const parseJson = raw => { try { return raw ? JSON.parse(raw) : {}; } catch (e) { return fail(`invalid JSON input: ${e.message}`); } };
const finish = result => { console.log(JSON.stringify(result, null, 2)); process.exit(result.ok ? 0 : 1); };

if (!cmd || cmd === 'help' || flag('help')) usage();
else if (cmd === 'list') { await Promise.all(names.map(load)); for (const id of names) console.log(`${id.padEnd(22)}${titles[id] ?? ''}`); }
else if (cmd === 'link') { if (!a) usage(); known(a); console.log(makeLink(a, parseJson(positional[2]))); }
else if (cmd === 'report') {
  if (!a) usage();
  if (a.trimStart().startsWith('{')) finish(await use('report', parseJson(a)));
  const text = await readFile(a, 'utf8'), input = { report: text };
  if (flag('check')) { const r = await use('report', input); console.error(`${r.ok ? 'ok' : 'NOT OK'}: ${r.summary}`); for (const n of r.notes ?? []) console.error(`  - ${n}`); if (!r.ok) process.exit(1); }
  console.log(makeLink('report', input));
} else finish(await use(cmd, parseJson(a)));
