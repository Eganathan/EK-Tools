#!/usr/bin/env node
// Run any tool from the command line, for agents and tests: node cli.mjs <tool> '<input as JSON>'
// Prints the result as JSON: { ok, input, summary, matches: [{ id, label, detail }] }. Exit code 1 when ok is false.
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const root = path.dirname(fileURLToPath(import.meta.url));
const [name, raw] = process.argv.slice(2);
if (!name) { console.error("usage: node cli.mjs <tool> '<input JSON>'   (tools: see static/tools/)"); process.exit(2); }
const dir = path.join(root, 'static/tools', path.basename(name));
const data = JSON.parse(await readFile(path.join(dir, 'data.json'), 'utf8'));
const { run } = await import(pathToFileURL(path.join(dir, 'logic.mjs')));
const result = run(data, raw ? JSON.parse(raw) : {});
console.log(JSON.stringify(result, null, 2));
process.exit(result.ok ? 0 : 1);
