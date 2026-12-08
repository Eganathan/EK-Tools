// Link actions: a link can ask the page to save or print its result once it is drawn.
//   #...&do=download&as=png   (or as=svg; png when left out)
//   #...&do=print
// Handled once, for every tool. Only images are saved, never from inside another page's frame,
// and the page rewrites the address from the tool's inputs, so a reload does not repeat it.
export function linkAction(params, { framed = false } = {}) {
  if (framed) return null;
  const wanted = (params.get('do') ?? '').trim().toLowerCase();
  if (wanted === 'print') return { do: 'print' };
  if (wanted !== 'download') return null;
  const as = (params.get('as') ?? '').trim().toLowerCase() || 'png';
  return as === 'png' || as === 'svg' ? { do: 'download', as } : null;
}
