// Colour changes on the pixels of a picture (an RGBA array), in place: brightness, contrast, saturation (each -100 to 100), then
// black and white, sepia and invert. Plain arithmetic, so the same result comes out in every browser (a canvas filter does not).
export function adjustPixels(data, o = {}) {
  const b = (Number(o.brightness) || 0) * 2.55, c = Number(o.contrast) || 0, s = 1 + (Number(o.saturation) || 0) / 100;
  const f = (259 * (c * 2.55 + 255)) / (255 * (259 - c * 2.55));
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i], g = data[i + 1], bl = data[i + 2];
    r += b; g += b; bl += b;
    r = f * (r - 128) + 128; g = f * (g - 128) + 128; bl = f * (bl - 128) + 128;
    const grey = 0.299 * r + 0.587 * g + 0.114 * bl;
    r = grey + (r - grey) * s; g = grey + (g - grey) * s; bl = grey + (bl - grey) * s;
    if (o.grey) { const y = 0.299 * r + 0.587 * g + 0.114 * bl; r = g = bl = y; }
    if (o.sepia) { const nr = 0.393 * r + 0.769 * g + 0.189 * bl, ng = 0.349 * r + 0.686 * g + 0.168 * bl, nb = 0.272 * r + 0.534 * g + 0.131 * bl; r = nr; g = ng; bl = nb; }
    if (o.invert) { r = 255 - r; g = 255 - g; bl = 255 - bl; }
    data[i] = r; data[i + 1] = g; data[i + 2] = bl;   // a Uint8ClampedArray rounds and clamps
  }
  return data;
}
