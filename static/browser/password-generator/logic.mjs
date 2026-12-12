// Random passwords and tokens. The randomness comes from the browser's secure generator, and every character is chosen without bias (a value that
// would favour the first characters is thrown away and drawn again). `rand(max)` can be replaced in a test. Plain functions (Browser Tool Spec B-21).
export const SETS = { lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', symbols: '!@#$%^&*()-_=+[]{};:,.<>?/~' };
export const AMBIGUOUS = 'Il1O0o|`\'"';
export function secureInt(max) {   // an integer from 0 to max-1, with every value equally likely
  if (!(max >= 1 && max <= 2 ** 32)) throw new RangeError('max must be between 1 and 2^32');
  const limit = Math.floor(2 ** 32 / max) * max, buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % max;
}
export function pool({ lower = true, upper = true, digits = true, symbols = false, ambiguous = false, exclude = '', custom = '' } = {}) {
  let chars = custom ? [...new Set([...custom])].join('') : ['lower', 'upper', 'digits', 'symbols'].filter(k => ({ lower, upper, digits, symbols })[k]).map(k => SETS[k]).join('');
  const drop = new Set([...(ambiguous ? '' : AMBIGUOUS), ...exclude]);
  return [...chars].filter(c => !drop.has(c)).join('');
}
export function generate(o = {}, rand = secureInt) {
  const length = Math.round(Number(o.length) || 0);
  if (length < 1 || length > 1024) throw new RangeError('The length must be between 1 and 1024.');
  const chars = pool(o); if (!chars) throw new RangeError('Choose at least one kind of character.');
  const groups = o.custom ? [] : ['lower', 'upper', 'digits', 'symbols'].filter(k => o[k] !== false && (o[k] || k === 'lower' || k === 'upper' || k === 'digits')).map(k => pool({ ...o, lower: k === 'lower', upper: k === 'upper', digits: k === 'digits', symbols: k === 'symbols' })).filter(Boolean);
  const out = Array.from({ length }, () => chars[rand(chars.length)]);
  if (o.each !== false && groups.length && length >= groups.length) {   // make sure every chosen kind appears at least once, at random places
    const spots = new Set(); for (const g of groups) { let i; do i = rand(length); while (spots.has(i)); spots.add(i); out[i] = g[rand(g.length)]; }
  }
  return out.join('');
}
export const entropyBits = (length, poolSize) => (poolSize > 1 ? length * Math.log2(poolSize) : 0);
export function strength(bits) {
  return bits < 40 ? { label: 'Weak', level: 0 } : bits < 60 ? { label: 'Fair', level: 1 } : bits < 80 ? { label: 'Good', level: 2 } : bits < 112 ? { label: 'Strong', level: 3 } : { label: 'Very strong', level: 4 };
}
