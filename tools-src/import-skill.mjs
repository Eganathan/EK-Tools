#!/usr/bin/env node
// Turn a QuickRef skill page (### N. Title steps: an italic question, an optional "Why it matters", Do bullets, optional
// "New words", Output and Guard) into journey data, read line by line.
//   node tools-src/import-skill.mjs <skill.md>   prints JSON: { title, steps: [{ title, ask, why, lead, do[], words, output, guard }] }
import { readFile } from 'node:fs/promises';
const text = await readFile(process.argv[2], 'utf8');
const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '';
const title = /^title:\s*"?(.+?)"?\s*$/m.exec(front)?.[1] ?? 'Journey';
const strip = t => t.replace(/\*\*/g, '').replace(/`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
const start = text.indexOf('\n## The Steps');
const end = text.indexOf('\n## ', start + 5);
const section = text.slice(start, end > 0 ? end : undefined);
const steps = [];
for (const block of section.split(/\n(?=### \d+\. )/).slice(1)) {
  const lines = block.split('\n'), head = /^### \d+\. (.+)$/.exec(lines[0]); if (!head) continue;
  const step = { title: strip(head[1]), ask: '', why: '', lead: '', do: [], words: '', output: '', guard: '' };
  let last = null;
  for (const raw of lines.slice(1)) {
    const line = raw.trimEnd();
    if (!line.trim()) { last = null; continue; }
    let m;
    if ((m = /^\*([^*].*[^*])\*$/.exec(line.trim())) && !step.ask) step.ask = strip(m[1]);
    else if ((m = /^\*\*Why it matters:\*\*\s*(.*)$/.exec(line))) { step.why = strip(m[1]); last = 'why'; }
    else if ((m = /^\*\*New words:\*\*\s*(.*)$/.exec(line))) { step.words = strip(m[1]); last = 'words'; }
    else if ((m = /^\*\*Output:\*\*\s*(.*)$/.exec(line))) { step.output = strip(m[1]); last = 'output'; }
    else if ((m = /^\*\*Guard:\*\*\s*(.*)$/.exec(line))) { step.guard = strip(m[1]); last = 'guard'; }
    else if ((m = /^- (.*)$/.exec(line))) { step.do.push(strip(m[1])); last = 'do'; }
    else if (/^\s+\S/.test(line) && last === 'do') step.do[step.do.length - 1] += ' ' + strip(line);
    else if (/^\s+\S/.test(line) && last && last !== 'do') step[last] += ' ' + strip(line);
    else if (!step.do.length && !step.output) step.lead = (step.lead ? step.lead + ' ' : '') + strip(line);
  }
  steps.push(step);
}
console.log(JSON.stringify({ title, steps }, null, 1));
