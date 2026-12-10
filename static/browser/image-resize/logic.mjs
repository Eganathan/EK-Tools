// Resize, convert and compress pictures: the size and quality arithmetic. The page does the drawing (a canvas) and calls these.
const MAX_SIDE = 16000;
const clampSide = n => Math.max(1, Math.min(MAX_SIDE, Math.round(n)));

// The new size. mode: 'keep' | 'longest' (the longer side becomes `side`) | 'percent' | 'exact' (width and/or height; one alone keeps the shape).
// A picture is never made bigger unless `enlarge` is true.
export function fitSize(w, h, { mode = 'keep', side = 0, percent = 100, width = 0, height = 0, enlarge = false } = {}) {
  let s = 1;
  if (mode === 'longest' && side > 0) s = side / Math.max(w, h);
  else if (mode === 'percent' && percent > 0) s = percent / 100;
  else if (mode === 'exact' && (width > 0 || height > 0)) {
    if (width > 0 && height > 0) return { w: clampSide(width), h: clampSide(height), scaled: true };
    s = width > 0 ? width / w : height / h;
  }
  if (s > 1 && !enlarge) s = 1;
  return { w: clampSide(w * s), h: clampSide(h * s), scaled: s !== 1 };
}

// Which type to save as. 'same' keeps JPEG, PNG and WebP, and turns anything else into JPEG.
export function outputType(original, choice) {
  const types = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  if (types[choice]) return types[choice];
  return ['image/jpeg', 'image/png', 'image/webp'].includes(original) ? original : 'image/jpeg';
}
export const extensionFor = type => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[type] ?? 'jpg');

// Find the best quality (0..1) whose file is no bigger than `targetBytes`. encode(quality) -> size in bytes. Sizes grow with quality.
// If even the lowest quality is too big, returns that lowest quality with `reached: false`.
export async function searchQuality(encode, targetBytes, { low = 0.05, high = 0.98, steps = 7 } = {}) {
  let size = await encode(high);
  if (size <= targetBytes) return { quality: high, size, reached: true };
  let best = null, lo = low, hi = high;
  size = await encode(lo);
  if (size > targetBytes) return { quality: lo, size, reached: false };
  best = { quality: lo, size, reached: true };
  for (let i = 0; i < steps; i++) {
    const mid = (lo + hi) / 2; size = await encode(mid);
    if (size <= targetBytes) { best = { quality: mid, size, reached: true }; lo = mid; } else hi = mid;
  }
  return best;
}

// The new file name: photo.png -> photo-small.jpg
export function outName(name, type, suffix = 'small') {
  const dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0, dot) : name;
  return `${base}-${suffix}.${extensionFor(type)}`;
}
