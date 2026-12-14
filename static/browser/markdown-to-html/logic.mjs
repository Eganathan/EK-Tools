// Markdown to HTML: CommonMark's everyday syntax, with tables, task lists and ~~struck~~ text. HTML written inside the Markdown is shown as text,
// never passed through, and a link that would run a script loses its address, so the result is safe to put on a page.
import { tooLong } from '../_shared/json-doc.mjs';
export const meta = { id: 'markdown-to-html', access: 'open', sample: { input: '# Release notes\n\nA **fast** release with _small_ fixes, see [the guide](/docs/guide "Guide").\n\n- [x] Parser\n- [ ] Docs\n    1. Setup\n    2. Usage\n\n| Name | Size |\n|:-----|-----:|\n| app  | 12   |\n\n> Quoted `code` here.\n\n```js\nconsole.log("<hi>");\n```' }, inputs: [
  { name: 'input', label: 'Markdown', type: 'textarea', rows: 14, placeholder: 'Write or paste Markdown here' }] };

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const escText = s => String(s).replace(/&(?!(?:#\d{1,7}|#x[0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});)/g, '&amp;').replace(/[<>"]/g, c => ({ '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const unescapeMd = s => s.replace(/\\([!-/:-@[-`{-~])/g, '$1');
export function safeUrl(url) {
  const bare = url.replace(/[\u0000-\u0020]/g, '').toLowerCase();
  if (/^(javascript|vbscript|file|data):/.test(bare) && !/^data:image\/(png|gif|jpe?g|webp);/.test(bare)) return '';
  return url.replace(/ /g, '%20');
}

// ---------- inline ----------
const PUNCT = /[!-/:-@[-`{-~\p{P}\p{S}]/u;
// Which ] closes which [, found in one pass: looking forward from each [ in turn would take minutes on a long run of them.
function bracketPairs(s) {
  const pairs = new Map(), open = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') i++;
    else if (s[i] === '`') { let n = 1; while (s[i + n] === '`') n++; const end = s.indexOf('`'.repeat(n), i + n); i = end < 0 ? i + n - 1 : end + n - 1; }
    else if (s[i] === '[') open.push(i);
    else if (s[i] === ']' && open.length) pairs.set(open.pop(), i);
  }
  return pairs;
}
function target(s, at, refs, label) {  // what follows a ] : (address "title"), [ref], or nothing
  const direct = /^\(\s*(?:<([^<>\n]*)>|((?:\\.|\((?:\\.|[^()\s\\])*\)|[^()\s\\])*))(?:\s+(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|\(((?:\\.|[^()\\])*)\)))?\s*\)/.exec(s.slice(at));
  if (direct) return { url: unescapeMd(direct[1] ?? direct[2] ?? ''), title: unescapeMd(direct[3] ?? direct[4] ?? direct[5] ?? ''), end: at + direct[0].length };
  const ref = /^\[([^\]]*)\]/.exec(s.slice(at));
  const found = refs.get(key(ref?.[1] || label));
  return found ? { ...found, end: at + (ref ? ref[0].length : 0) } : null;
}
const key = label => label.trim().replace(/\s+/g, ' ').toLowerCase();

export function inline(source, refs = new Map(), depth = 0) {
  const s = source, parts = [];
  const text = v => parts.push({ html: v });
  let i = 0, plain = '', pairs = null;
  const flush = () => { if (plain) { text(escText(plain)); plain = ''; } };
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') {
      if (s[i + 1] === '\n') { flush(); text('<br>\n'); i += 2; continue; }
      if (/[!-/:-@[-`{-~]/.test(s[i + 1] ?? '')) { flush(); text(esc(s[i + 1])); i += 2; continue; }
    }
    if (c === '\n') { const hard = / {2,}$/.test(plain); plain = plain.replace(/ +$/, ''); flush(); text(hard ? '<br>\n' : '\n'); i++; while (s[i] === ' ') i++; continue; }
    if (c === '`') {
      const run = /^`+/.exec(s.slice(i))[0];
      let end = i + run.length, found = -1;
      for (const m of s.slice(end).matchAll(/`+/g)) if (m[0].length === run.length) { found = end + m.index; break; }
      if (found < 0) { plain += run; i += run.length; continue; }
      let code = s.slice(end, found).replace(/\n/g, ' ');
      if (code.startsWith(' ') && code.endsWith(' ') && code.trim()) code = code.slice(1, -1);
      flush(); text(`<code>${esc(code)}</code>`); i = found + run.length; continue;
    }
    if (c === '<') {
      const auto = /^<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/.exec(s.slice(i)), mail = /^<([\w.+-]+@[\w-]+(?:\.[\w-]+)+)>/.exec(s.slice(i));
      if (auto || mail) { const shown = (auto ?? mail)[1]; flush(); text(`<a href="${esc(safeUrl(mail ? `mailto:${shown}` : shown))}">${esc(shown)}</a>`); i += (auto ?? mail)[0].length; continue; }
    }
    const image = c === '!' && s[i + 1] === '[';
    if ((c === '[' || image) && depth < 20) {
      const open = i + (image ? 2 : 1), close = (pairs ??= bracketPairs(s)).get(open - 1) ?? -1;
      const to = close < 0 ? null : target(s, close + 1, refs, s.slice(open, close));
      if (to) {
        const label = s.slice(open, close), url = esc(safeUrl(to.url)), title = to.title ? ` title="${escText(to.title)}"` : '';
        const inside = inline(label, refs, depth + 1);
        // A link cannot hold a link: then these brackets are only brackets, and the one inside is the link.
        if (!image && inside.includes('<a href=')) { plain += c; i++; continue; }
        flush();
        text(image ? `<img src="${url}" alt="${inside.replace(/<img[^>]*alt="([^"]*)"[^>]*>/g, '$1').replace(/<[^>]*>/g, '')}"${title}>` : `<a href="${url}"${title}>${inside}</a>`);
        i = to.end; continue;
      }
    }
    if (c === '*' || c === '_' || (c === '~' && s[i + 1] === '~')) {
      let n = 1; while (s[i + n] === c) n++;
      const before = i ? s[i - 1] : ' ', after = s[i + n] ?? ' ';
      const left = !/\s/.test(after) && (!PUNCT.test(after) || /\s/.test(before) || PUNCT.test(before));
      const right = !/\s/.test(before) && (!PUNCT.test(before) || /\s/.test(after) || PUNCT.test(after));
      flush();
      parts.push({ mark: c, count: n, length: n, open: c === '_' ? left && (!right || PUNCT.test(before)) : left, close: c === '_' ? right && (!left || PUNCT.test(after)) : right, before: '', after: '' });
      i += n; continue;
    }
    plain += c; i++;
  }
  flush();
  // Pair the marks, nearest first (CommonMark's rule, including the multiple-of-three case).
  const marks = parts.filter(p => p.mark), bottom = {};   // below bottom[kind], an earlier closer of that kind found nothing
  for (let c = 0; c < marks.length; c++) {
    const closer = marks[c];
    while (closer.close && closer.count) {
      const kind = `${closer.mark}${closer.open ? 1 : 0}${closer.length % 3}`, floor = bottom[kind] ?? -1;
      let o = c - 1;
      for (; o > floor; o--) {
        const m = marks[o];
        if (m.mark === closer.mark && m.open && m.count && !((m.close || closer.open) && (m.length + closer.length) % 3 === 0 && !(m.length % 3 === 0 && closer.length % 3 === 0))) break;
      }
      if (o <= floor) { bottom[kind] = c - 1; break; }
      const opener = marks[o];
      const use = closer.mark === '~' ? 2 : opener.count >= 2 && closer.count >= 2 ? 2 : 1;
      if (opener.count < use || closer.count < use) break;
      const tag = closer.mark === '~' ? 'del' : use === 2 ? 'strong' : 'em';
      opener.after = `<${tag}>${opener.after}`; closer.before += `</${tag}>`;
      opener.count -= use; closer.count -= use;
      for (let k = o + 1; k < c; k++) { marks[k].open = false; marks[k].close = false; }
    }
  }
  return parts.map(p => (p.mark ? p.before + p.mark.repeat(p.count) + p.after : p.html)).join('').replace(/ +$/, '');
}

// ---------- blocks ----------
const BLANK = /^[ \t]*$/;
const FENCE = /^( {0,3})(`{3,}(?=[^`]*$)|~{3,})[ \t]*(.*)$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))??(?:[ \t]+#+)?[ \t]*$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}> ?/;
const ITEM = /^( {0,3})([-+*]|(\d{1,9})([.)]))(?:([ \t]+)(.*))?$/;
const DIVIDER = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const DEFINITION = /^ {0,3}\[((?:\\.|[^\]\\])+)\]:[ \t]*(?:<([^<>]*)>|(\S+))(?:[ \t]+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\)))?[ \t]*$/;
const cells = line => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
const startsBlock = line => FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || /^ {0,3}(?:[-+*]|1[.)])[ \t]+\S/.test(line);

function blocks(lines, refs, depth, tight = false) {
  const out = [];
  if (depth > 30) return escText(lines.join('\n'));
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (BLANK.test(line)) { i++; continue; }
    let m;
    if ((m = FENCE.exec(line))) {
      const [, indent, fence, info] = m, body = [];
      for (i++; i < lines.length; i++) {
        const end = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(lines[i]);
        if (end && end[1][0] === fence[0] && end[1].length >= fence.length) { i++; break; }
        body.push(lines[i].replace(new RegExp(`^ {0,${indent.length}}`), ''));
      }
      const lang = unescapeMd(info.trim().split(/\s+/)[0] ?? '');
      out.push(`<pre><code${lang ? ` class="language-${esc(lang)}"` : ''}>${body.map(l => `${esc(l)}\n`).join('')}</code></pre>`);
      continue;
    }
    if (/^ {4}/.test(line)) {
      const body = [];
      while (i < lines.length && (/^ {4}/.test(lines[i]) || BLANK.test(lines[i]))) body.push(lines[i++].slice(4));
      while (body.length && BLANK.test(body[body.length - 1])) body.pop();
      out.push(`<pre><code>${esc(body.join('\n'))}\n</code></pre>`);
      continue;
    }
    if ((m = HEADING.exec(line))) { out.push(`<h${m[1].length}>${inline((m[2] ?? '').replace(/^#+$/, ''), refs)}</h${m[1].length}>`); i++; continue; }
    if (RULE.test(line)) { out.push('<hr>'); i++; continue; }
    if (QUOTE.test(line)) {
      const body = [];
      while (i < lines.length && !BLANK.test(lines[i])) {
        if (QUOTE.test(lines[i])) body.push(lines[i].replace(QUOTE, ''));
        else if (!startsBlock(lines[i]) && body.length && !BLANK.test(body[body.length - 1])) body.push(lines[i]);   // a paragraph may go on without its >
        else break;
        i++;
      }
      out.push(`<blockquote>\n${blocks(body, refs, depth + 1)}\n</blockquote>`);
      continue;
    }
    if ((m = ITEM.exec(line))) {
      const ordered = m[3] !== undefined, kind = ordered ? m[4] : m[2], items = [];
      let loose = false, gap = false;
      while (i < lines.length) {
        const item = ITEM.exec(lines[i]);
        if (!item || RULE.test(lines[i]) || (item[3] !== undefined) !== ordered || (ordered ? item[4] : item[2]) !== kind) break;
        const spaces = (item[5] ?? ' ').replace(/\t/g, '    ').length;
        const width = item[1].length + item[2].length + (spaces > 4 || !item[6] ? 1 : spaces);
        const body = [spaces > 4 ? ' '.repeat(spaces - 1) + (item[6] ?? '') : item[6] ?? ''];
        if (gap) loose = true;
        gap = false;
        let code = FENCE.exec(body[0])?.[2] ?? null;   // blank lines inside a fenced block do not spread the list out
        for (i++; i < lines.length; i++) {
          const next = lines[i];
          if (BLANK.test(next)) { body.push(''); if (!code) gap = true; continue; }
          const spacesBefore = next.length - next.replace(/^ +/, '').length;
          if (spacesBefore >= width) {
            if (gap && body.some(l => l) && spacesBefore < width + 1) loose = true;
            const inner = next.slice(width), fence = FENCE.exec(inner);
            if (code && /^ {0,3}(`{3,}|~{3,})[ \t]*$/.test(inner) && inner.trim().startsWith(code)) code = null;
            else if (!code && fence) code = fence[2];
            body.push(inner); gap = false; continue;
          }
          if (!gap && !startsBlock(next) && !ITEM.test(next) && body[body.length - 1]) { body.push(next); continue; }
          break;
        }
        while (body.length && !body[body.length - 1]) body.pop();
        items.push(body);
      }
      const start = ordered && +m[3] !== 1 ? ` start="${+m[3]}"` : '';
      const html = items.map(body => {
        const task = /^\[([ xX])\][ \t]+/.exec(body[0] ?? '');
        if (task) body = [body[0].slice(task[0].length), ...body.slice(1)];
        const box = task ? `<input type="checkbox" disabled${task[1] === ' ' ? '' : ' checked'}> ` : '';
        const inner = blocks(body, refs, depth + 1, !loose);
        return `<li>${box}${inner.startsWith('<') && !/^<(a|em|strong|code|del|img|br)\b/.test(inner) ? `\n${inner}\n` : inner}</li>`;
      });
      out.push(`<${ordered ? 'ol' : 'ul'}${start}>\n${html.join('\n')}\n</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }
    if (line.includes('|') && i + 1 < lines.length && DIVIDER.test(lines[i + 1]) && lines[i + 1].includes('-') && cells(line).length === cells(lines[i + 1]).length) {
      const head = cells(line), align = cells(lines[i + 1]).map(c => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : ''));
      const at = n => (align[n] ? ` style="text-align:${align[n]}"` : '');
      const rows = [];
      for (i += 2; i < lines.length && !BLANK.test(lines[i]) && !startsBlock(lines[i]); i++) rows.push(cells(lines[i]));
      out.push(`<table>\n<thead>\n<tr>${head.map((c, n) => `<th${at(n)}>${inline(c, refs)}</th>`).join('')}</tr>\n</thead>${rows.length ? `\n<tbody>\n${rows.map(r => `<tr>${head.map((_, n) => `<td${at(n)}>${inline(r[n] ?? '', refs)}</td>`).join('')}</tr>`).join('\n')}\n</tbody>` : ''}\n</table>`);
      continue;
    }
    const para = [line.replace(/^[ \t]+/, '')];
    let level = 0;
    for (i++; i < lines.length; i++) {
      const next = lines[i];
      const under = /^ {0,3}(=+|-+)[ \t]*$/.exec(next);
      if (under) { level = under[1][0] === '=' ? 1 : 2; i++; break; }
      if (BLANK.test(next) || startsBlock(next)) break;
      para.push(next.replace(/^[ \t]+/, ''));
    }
    const html = inline(para.join('\n').replace(/[ \t]+$/, ''), refs);
    out.push(level ? `<h${level}>${html}</h${level}>` : tight ? html : `<p>${html}</p>`);
  }
  return out.join('\n');
}
export function toHtml(markdown) {
  const refs = new Map(), lines = [];
  let fence = null, previousBlank = true;
  for (const raw of String(markdown).replace(/\r\n?/g, '\n').replace(/\u0000/g, '\uFFFD').split('\n')) {
    const line = raw.replace(/^[ \t]+/, s => s.replace(/\t/g, '    '));
    const open = FENCE.exec(line);
    if (fence) { const end = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line); if (end && end[1][0] === fence[0] && end[1].length >= fence.length) fence = null; }
    else if (open) fence = open[2];
    const d = !fence && previousBlank && DEFINITION.exec(line);
    if (d) { const k = key(d[1]); if (!refs.has(k)) refs.set(k, { url: unescapeMd(d[2] ?? d[3]), title: d[4] ?? d[5] ?? d[6] ?? '' }); lines.push(''); continue; }
    previousBlank = BLANK.test(line) || HEADING.test(line);
    lines.push(line);
  }
  return blocks(lines, refs, 0);
}
export function run({ input = '' } = {}) {
  if (!String(input).trim()) return { ok: true, summary: 'Write some Markdown to see it as HTML.', outputs: [] };
  const long = tooLong(input); if (long) return long;
  const html = toHtml(input);
  const notes = /<\/?[A-Za-z][^<>\n]*>/.test(String(input).replace(/```[\s\S]*?```|`[^`]*`/g, '')) ? ['HTML in your Markdown is shown as text, not used.'] : [];
  return { ok: true, summary: `${String(input).length} characters became ${html.length} of HTML.`, outputs: [{ label: 'HTML', value: html, block: true, download: 'page.html', preview: html }], notes };
}
