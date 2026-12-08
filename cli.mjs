#!/usr/bin/env node
// Run any tool from a terminal, or build a link to it. Needs only Node 18 or newer.
//
//   curl -s https://tools.eknath.dev/cli.mjs | node - <tool> '<input JSON>'     nothing to install
//   npx github:Eganathan/EK-Tools <tool> '<input JSON>'                          from the repository
//   node cli.mjs <tool> '<input JSON>'                                           inside a clone of the repository
//
//   <tool> name=value ...  or  <tool> '<input JSON>'
//                                               run a tool and print the result as JSON (exit code 1 when ok is false)
//   list                                        every tool, with its title
//   link <tool> name=value ... [--present|--edit] [--base URL]
//                                               print a link that opens the tool filled in (compressed when it is long)
//   report <file.md> [--present|--edit] [--base URL] [--check]
//                                               print a link for a report written in Markdown; --check also runs it and lists problems
//   export <tool> name=value ... --pdf|--png|--svg <file> [--fit] [--base URL]
//   export report <file.md> --pdf|--png|--svg <file> [--fit]
//                                               save the result as a file, using a Chrome, Edge, Brave or Chromium on this machine
//                                               (EK_TOOLS_BROWSER points at one). --fit puts a PDF on one A4 page. With no such browser
//                                               it prints the link instead and exits with 3.
//
// Inside a clone it reads the tools from static/tools and needs no network. Anywhere else it fetches the tools it needs from the
// site (--base URL, default https://tools.eknath.dev), so it always runs the same code as the page.
// Result: { ok, input, summary, matches: [{ id, label, detail }], notes, slots, view }
import { readFile, readdir, writeFile, copyFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2), flag = n => args.includes(`--${n}`), opt = n => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const positional = args.filter((a, i) => !a.startsWith('--') && !['--base', '--pdf', '--png', '--svg'].includes(args[i - 1]));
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
// Export: the page draws the result, so the file is the same as the one its own buttons save. The browser is driven through its
// debugging pipe (no port, no libraries) with a throwaway profile.
function findBrowser() {
  if (process.env.EK_TOOLS_BROWSER) return existsSync(process.env.EK_TOOLS_BROWSER) ? process.env.EK_TOOLS_BROWSER : null;
  const mac = ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium'].map(n => `/Applications/${n}.app/Contents/MacOS/${n}`);
  const windows = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean)
    .flatMap(root => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe', 'BraveSoftware/Brave-Browser/Application/brave.exe'].map(p => path.join(root, p)));
  const unix = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean)
    .flatMap(dir => ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'].map(n => path.join(dir, n)));
  return [...mac, ...windows, ...unix].find(p => existsSync(p)) ?? null;
}
async function render(browser, url, kind, file) {
  const dir = await mkdtemp(path.join(tmpdir(), 'ek-export-'));
  const child = spawn(browser, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${path.join(dir, 'profile')}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const gone = new Promise(done => { child.once('exit', done); child.once('error', done); });
  let id = 0, buffer = '', saved, timer;
  const waiting = new Map(), download = new Promise(done => { saved = done; });
  const broken = new Promise((_, no) => { gone.then(() => no(new Error('the browser stopped'))); timer = setTimeout(() => no(new Error('the browser took more than 45 seconds')), 45000); });
  broken.catch(() => {});
  child.stdio[3].on('error', () => {});
  child.stdio[4].setEncoding('utf8').on('data', chunk => {
    buffer += chunk;
    for (let end; (end = buffer.indexOf('\0')) >= 0; buffer = buffer.slice(end + 1)) {
      const m = JSON.parse(buffer.slice(0, end));
      if (m.id) waiting.get(m.id)?.(m);
      else if (m.method === 'Browser.downloadProgress' && m.params.state === 'completed') saved(m.params.guid);
    }
  });
  const send = (method, params = {}, sessionId) => Promise.race([broken, new Promise((yes, no) => {
    waiting.set(++id, m => (m.error ? no(new Error(`${method}: ${m.error.message}`)) : yes(m.result)));
    child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  })]);
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: dir, eventsEnabled: true });
    await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 1100, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] }, sessionId);
    await send('Page.navigate', { url: kind === 'pdf' ? url : `${url}&do=download&as=${kind}` }, sessionId);
    if (kind === 'pdf') {
      const drawn = `new Promise(done => { const look = () => document.querySelector('.tool-out .tool-figure') ? document.fonts.ready.then(() => setTimeout(done, 500)) : setTimeout(look, 100); look(); })`;
      let ready = false;
      // The page may still be loading when first asked, which ends the question with an error: ask again.
      while (!ready) ready = await send('Runtime.evaluate', { expression: drawn, awaitPromise: true }, sessionId).then(r => !r.exceptionDetails, async e => { if (child.exitCode !== null) throw e; await new Promise(r => setTimeout(r, 200)); return false; });
      const { data } = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, paperWidth: 8.27, paperHeight: 11.69 }, sessionId);
      await writeFile(file, Buffer.from(data, 'base64'));
    } else {
      const guid = await Promise.race([broken, download]);
      await copyFile(path.join(dir, guid), file);
    }
  } finally {
    clearTimeout(timer); child.kill(); await gone;
    await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
}
async function exportFile(id, rest) {
  const kind = ['pdf', 'png', 'svg'].find(k => flag(k)), file = kind && opt(kind);
  if (!id || !file || file.startsWith('--')) fail('usage: export <tool> name=value ... --pdf|--png|--svg <file> [--fit]  (for a report: export report <file.md> --pdf out.pdf)');
  const fromFile = id === 'report' && rest.length === 1 && !rest[0].includes('=') && !rest[0].trimStart().startsWith('{');
  const input = fromFile ? { report: await readFile(rest[0], 'utf8') } : parseInput(rest);
  const result = await use(id, input);
  if (!result.ok) fail(`NOT OK: ${result.summary}`, 1);
  for (const n of result.notes ?? []) console.error(`  - ${n}`);
  const url = `${makeLink(id, input).replace(/&mode=(present|edit)$/, '')}&mode=present${flag('fit') ? '&fit=page' : ''}`;
  const browser = findBrowser();
  if (!browser) { console.log(url); fail('no Chrome, Edge, Brave or Chromium found, so nothing was saved. Open the link above and use Download, or set EK_TOOLS_BROWSER.', 3); }
  try { await render(browser, url, kind, file); } catch (e) { console.log(url); fail(`could not save the file (${e.message}). Open the link above and use Download.`, 3); }
  console.log(file);
}
const [cmd, a] = positional;
const usage = () => fail("usage: <tool> name=value ...  |  <tool> '<JSON>'  |  list  |  link <tool> name=value ...  |  report <file.md>  |  export <tool> ... --pdf out.pdf\n(tools: " + names.join(', ') + ')\nExample: curl -s https://tools.eknath.dev/cli.mjs | node - percentage a=20 b=150');
// The input is JSON, or plain name=value words: percentage a=20 b=150. In a value, \n means a new line, as it does in JSON.
const parseInput = words => {
  const raw = words.filter(w => w !== undefined);
  if (!raw.length) return {};
  if (raw[0].trimStart().startsWith('{')) { try { return JSON.parse(raw[0]); } catch (e) { return fail(`invalid JSON input: ${e.message}`); } }
  const input = {};
  for (const word of raw) { const at = word.indexOf('='); if (at < 1) return fail(`could not read "${word}". Write name=value (for example a=20), or one JSON object.`); input[word.slice(0, at)] = word.slice(at + 1).replace(/\\n/g, '\n'); }
  return input;
};
const finish = result => { console.log(JSON.stringify(result, null, 2)); process.exit(result.ok ? 0 : 1); };

if (!cmd || cmd === 'help' || flag('help')) usage();
else if (cmd === 'list') { await Promise.all(names.map(load)); for (const id of names) console.log(`${id.padEnd(22)}${titles[id] ?? ''}`); }
else if (cmd === 'export') await exportFile(a, positional.slice(2));
else if (cmd === 'link') { if (!a) usage(); known(a); console.log(makeLink(a, parseInput(positional.slice(2)))); }
else if (cmd === 'report') {
  if (!a) usage();
  if (a.trimStart().startsWith('{')) finish(await use('report', parseInput([a])));
  const text = await readFile(a, 'utf8'), input = { report: text };
  if (flag('check')) { const r = await use('report', input); console.error(`${r.ok ? 'ok' : 'NOT OK'}: ${r.summary}`); for (const n of r.notes ?? []) console.error(`  - ${n}`); if (!r.ok) process.exit(1); }
  console.log(makeLink('report', input));
} else finish(await use(cmd, parseInput(positional.slice(1))));
