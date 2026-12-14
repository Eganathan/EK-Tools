// Lay out SQL: a clause per line, lists one item per line, subqueries indented. Only spaces, line breaks and (if asked) the case of keywords change.
// The result is read again and compared token by token with the input; if anything else differs, it is not offered. This formats SQL; it does not check it.
import { tooLong, INDENTS, indentOf } from '../_shared/json-doc.mjs';
export const meta = { id: 'sql-formatter', access: 'open', sample: { input: "select u.id, u.name, count(o.id) as orders, case when u.active = 1 then 'yes' else 'no' end as active from users u left join orders o on o.user_id = u.id and o.total > -1 where u.created between '2026-01-01' and '2026-12-31' and u.id in (select user_id from admins) group by u.id, u.name order by orders desc limit 10;", keywords: 'upper', indent: '2' }, inputs: [
  { name: 'input', label: 'SQL', type: 'textarea', rows: 10, placeholder: 'Paste SQL here' },
  { name: 'keywords', label: 'Keywords', type: 'select', default: 'upper', options: [['upper', 'UPPER CASE'], ['lower', 'lower case'], ['keep', 'As written']] },
  { name: 'indent', label: 'Indent', type: 'select', default: '2', options: INDENTS }] };

// Words that are safe to recase. Names that are often columns (name, date, type, value, key, user) are left as written.
const KEYWORDS = new Set('add all alter and any as asc autoincrement begin between by cascade case cast check column commit conflict constraint create cross default delete desc distinct do drop else end except exists explain false filter first following for foreign from full group having if ignore ilike in index inner insert intersect into is join last lateral left like limit natural not nothing null nulls offset on or order outer over partition preceding primary recursive references replace returning right rollback row rows select set table then transaction trigger true truncate unbounded union unique update using values view when where window with'.split(' '));
const TOKEN = /(\s+)|(--[^\n]*|#(?![>\-])[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^']|'')*'|"(?:[^"]|"")*"|`(?:[^`]|``)*`|\[[^\]\n]*\]|\$([A-Za-z_]*)\$[\s\S]*?\$\4\$)|((?:0[xX][0-9a-fA-F]+|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?))(?![\p{L}_])|([\p{L}_@$:?][\p{L}\p{N}_$@]*|\?\d*)|(::|<>|!=|<=|>=|\|\||&&|<<|>>|->>|->|#>>|#>|@>|<@|:=|=>|\/\*|['"`]|[^\s])/uy;

export function tokens(sql) {
  const out = []; let at = 0, gap = false, line = false;
  while (at < sql.length) {
    TOKEN.lastIndex = at;
    let m = TOKEN.exec(sql);
    // "::" is a cast, not the start of a :parameter.
    if (sql.startsWith('::', at)) m = Object.assign(['::'], { 8: '::' });
    const text = m[0]; at += text.length;
    if (m[1] !== undefined) { gap = true; if (text.includes('\n')) line = true; continue; }
    if (text === '/*' || text === "'" || text === '"' || text === '`') return { ok: false, message: text === '/*' ? 'A /* comment is never closed.' : `A quote ${text} is never closed.` };
    const type = m[2] !== undefined ? 'comment' : m[3] !== undefined ? 'quoted' : m[5] !== undefined ? 'number' : m[6] !== undefined ? 'word' : 'op';
    out.push({ type, text, gap, ownLine: line || !out.length }); gap = false; line = false;
  }
  return { ok: true, list: out };
}

const CLAUSE = new Set(['select', 'from', 'where', 'having', 'limit', 'offset', 'returning', 'values', 'set', 'union', 'intersect', 'except', 'window', 'with']);
const JOIN = new Set(['join', 'left', 'right', 'inner', 'full', 'cross', 'natural']);

// Tokens written touching each other stay touching (N'text', %s, ~*), except next to brackets, commas and the everyday operators,
// where a space can never change what is read.
const PUNCTUATION = new Set(['(', ')', ',', ';']);
const BINARY = new Set(['=', '<>', '!=', '<=', '>=', '<', '>', '+', '-', '*', '/', '||', ':=']);
// "<-2" is "< -2": a minus before a number after a comparison can safely stand apart.
const COMPARE = new Set(['<', '>', '<=', '>=', '<>', '!=']);
export function mustTouch(prev, token, next) {
  if (token.gap || token.type === 'comment' || prev.type === 'comment') return false;
  if (prev.text === '%' || (prev.text === ')' && token.type === 'word' && !KEYWORDS.has(token.text.toLowerCase()))) return true;   // %(name)s
  if (PUNCTUATION.has(prev.text) || PUNCTUATION.has(token.text)) return false;
  if ((prev.text === '=' && (token.text === '-' || token.text === '+')) || (COMPARE.has(prev.text) && token.text === '-' && next?.type === 'number')) return false;
  return !(BINARY.has(prev.text) && token.type !== 'op') && !(BINARY.has(token.text) && prev.type !== 'op');
}

export function formatSql(list, { keywords = 'upper', indent = '  ' } = {}) {
  const lower = t => (t && t.type === 'word' ? t.text.toLowerCase() : t?.text);
  const out = [];                 // pieces, joined once at the end: adding to one long string and trimming it each line is far too slow
  let level = 0, fresh = true, lineDepth = 0, table = false;
  const parens = [];              // one entry per open bracket: { block, level, clause }
  let clause = '', between = 0, cases = [];
  const newline = (depth = level) => {
    while (out.length && /^[ \t]*$/.test(out[out.length - 1])) out.pop();
    if (out.length && !out[out.length - 1].endsWith('\n')) out.push('\n');
    lineDepth = Math.max(depth, 0); out.push(indent.repeat(lineDepth)); fresh = true;
  };
  const inline = () => parens.length && !parens[parens.length - 1].block;
  for (let i = 0; i < list.length; i++) {
    const token = list[i], prev = list[i - 1], next = list[i + 1];
    const word = lower(token), before = lower(prev), after = lower(next);
    const isWord = token.type === 'word';
    const known = KEYWORDS.has(word) || (word === 'key' && (before === 'primary' || before === 'foreign'));
    let text = isWord && known && before !== '.' && after !== '.' ? (keywords === 'upper' ? token.text.toUpperCase() : keywords === 'lower' ? token.text.toLowerCase() : token.text) : token.text;
    if (token.type === 'comment') {
      if (token.ownLine) newline(); else if (!fresh) out.push(' ');
      out.push(text); fresh = false;
      if (text.startsWith('--') || text.startsWith('#') || token.ownLine) newline(clause && CLAUSE.has(clause) ? level + 1 : level);
      continue;
    }
    if (isWord && before !== '.' && after !== '.' && !inline() && !cases.length) {   // u.from is a column, not a clause
      const startsClause = (CLAUSE.has(word) && !(word === 'from' && before === 'delete') && !(word === 'set' && before !== undefined && clause !== 'update') && !(word === 'with' && i && before !== ';' && before !== '(' && before !== 'as'))
        || (word === 'group' && after === 'by') || (word === 'order' && after === 'by') || (word === 'on' && after === 'conflict')
        || (word === 'insert' || word === 'update' || word === 'delete') && (before === undefined || before === ';' || before === ')');
      const startsJoin = JOIN.has(word) && !JOIN.has(before) && before !== 'outer' && after !== '(' ;
      if (startsClause) { newline(); clause = word; }
      else if (startsJoin) { newline(); clause = 'join'; }
      else if ((word === 'and' || word === 'or') && !(word === 'and' && between)) newline(level + 1);
    }
    if (word === 'between' && isWord) between++;
    else if (word === 'and' && isWord && between) between--;
    if (isWord && word === 'case' && before !== '.') cases.push(level);
    if (isWord && (word === 'when' || word === 'else') && cases.length && !inline()) newline(level + cases.length + 1);
    if (isWord && word === 'end' && before !== '.' && cases.length) { if (!inline()) newline(level + cases.length); cases.pop(); }
    if (text === ')') {
      const open = parens.pop();
      if (open?.block) { level = open.level; newline(open.depth); clause = open.clause; }
    }
    // A space goes before this token unless joining it to the one before is how SQL is written, and never where joining would change what is read.
    if (!fresh && prev) {
      const unary = /^[-+]$/.test(prev.text) && (!list[i - 2] || /^(\(|,|=|<|>|<=|>=|<>|!=|\+|-|\*|\/)$/.test(list[i - 2].text) || KEYWORDS.has(lower(list[i - 2])));
      const tight = text === ',' || text === ';' || text === ')' || text === '.' || prev.text === '.' || text === '::' || prev.text === '::' || prev.text === '('
        || (text === '(' && !token.gap && prev.type !== 'op') || (unary && !/^[-+]/.test(text)) || (text === '[' || text.startsWith('[')) && !token.gap;
      if (!tight && !mustTouch(prev, token, next)) out.push(' ');
    }
    out.push(text); fresh = false;
    if (text === '(') {
      const columns = table && !parens.length;   // the column list of CREATE TABLE
      const block = after === 'select' || after === 'with' || columns;
      parens.push({ block, level, depth: lineDepth, clause });
      if (block) { level = lineDepth + 1; newline(); clause = ''; }
      if (columns) table = false;
    } else if (text === ',' && !inline() && !cases.length) newline(level + (parens.length && clause === '' ? 0 : 1));
    else if (text === ';') { table = false; level = 0; parens.length = 0; cases = []; between = 0; clause = ''; newline(); out.push('\n'); newline(); }
    else if (isWord && word === 'select' && !inline() && after !== 'distinct' && after !== 'all') newline(level + 1);
    else if (isWord && (word === 'distinct' || word === 'all') && before === 'select' && !inline()) newline(level + 1);
    if (isWord && word === 'table' && (before === 'create' || before === 'temp' || before === 'temporary')) table = true;
  }
  return out.join('').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}
// The same tokens in the same order: keywords may differ in case, nothing else may differ at all.
export const sameTokens = (a, b) => a.length === b.length && a.every((t, i) => t.type === b[i].type && (t.type === 'word' && (KEYWORDS.has(t.text.toLowerCase()) || t.text.toLowerCase() === 'key') ? t.text.toLowerCase() === b[i].text.toLowerCase() : t.text === b[i].text) && !(i && mustTouch(a[i - 1], t, a[i + 1]) && b[i].gap));
export function run({ input = '', keywords = 'upper', indent = '2' } = {}) {
  if (!String(input).trim()) return { ok: true, summary: 'Paste some SQL to format it.', outputs: [] };
  const long = tooLong(input); if (long) return long;
  const read = tokens(String(input));
  if (!read.ok) return { ok: false, summary: read.message };
  // 'it\' is a whole string in standard SQL and an unfinished one in MySQL: guessing wrong would move spaces inside someone's text.
  if (read.list.some(t => t.type === 'quoted' && /^['"]/.test(t.text) && /(?<!\\)(?:\\\\)*\\.$/s.test(t.text)))
    return { ok: false, summary: 'A string ends in a backslash before its quote. Databases read that differently, so nothing was changed.' };
  const out = formatSql(read.list, { keywords, indent: indentOf(indent) });
  const again = tokens(out);
  if (!again.ok || !sameTokens(read.list, again.list)) return { ok: false, summary: 'This SQL could not be laid out without changing it, so nothing was changed. It may use a form this tool does not know.' };
  const statements = read.list.filter(t => t.text === ';').length + (read.list.at(-1)?.text === ';' ? 0 : 1);
  return { ok: true, summary: `${statements} statement${statements === 1 ? '' : 's'} laid out. This does not check that the SQL is correct.`, outputs: [{ label: 'Formatted', value: out, block: true, download: 'query.sql' }] };
}
