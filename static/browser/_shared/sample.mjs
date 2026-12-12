// A sample picture the page makes itself, so a visitor can see a tool work before trusting a real file (Browser Tool Spec B-10).
// It is not symmetrical on purpose: a red square top-left, a blue square bottom-right, a sun top-right and the word SAMPLE with an
// arrow, so a rotation, a flip, a crop or a watermark can be seen at a glance.
import { canvasBlob } from './ui.mjs';
export async function makeSamplePicture({ width = 640, height = 420 } = {}) {
  const c = document.createElement('canvas'); c.width = width; c.height = height;
  const x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, height); sky.addColorStop(0, '#6fb1ff'); sky.addColorStop(1, '#d9ecff');
  x.fillStyle = sky; x.fillRect(0, 0, width, height);
  x.fillStyle = '#ffd34d'; x.beginPath(); x.arc(width * 0.82, height * 0.2, height * 0.1, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#3d8a4f'; x.beginPath(); x.moveTo(0, height); x.lineTo(0, height * 0.62); x.lineTo(width * 0.28, height * 0.4); x.lineTo(width * 0.55, height * 0.7); x.lineTo(width * 0.8, height * 0.5); x.lineTo(width, height * 0.72); x.lineTo(width, height); x.fill();
  x.fillStyle = '#e63946'; x.fillRect(0, 0, width * 0.1, height * 0.1);
  x.fillStyle = '#1d4ed8'; x.fillRect(width * 0.9, height * 0.9, width * 0.1, height * 0.1);
  x.fillStyle = '#12203a'; x.font = `700 ${Math.round(height * 0.14)}px sans-serif`; x.textBaseline = 'top'; x.fillText('SAMPLE →', width * 0.14, height * 0.12);
  return new File([await canvasBlob(c, 'image/png')], 'sample.png', { type: 'image/png' });
}

// A sample PDF the page makes itself (B-10): five pages, each with a big number and its name, page 3 sideways, so a split, a reorder,
// a rotation or a stamp can be seen at a glance. The library is passed in because it is loaded only when needed.
export async function makeSamplePdf(L) {
  const d = await L.PDFDocument.create(), f = await d.embedFont(L.StandardFonts.HelveticaBold), n = await d.embedFont(L.StandardFonts.Helvetica);
  const colours = [[0.9, 0.22, 0.27], [0.11, 0.31, 0.85], [0.24, 0.54, 0.31], [0.85, 0.55, 0.1], [0.45, 0.25, 0.7]];
  d.setTitle('Sample PDF'); d.setAuthor('tools.eknath.dev');
  for (let i = 0; i < 5; i++) {
    const [w, h] = i === 2 ? [842, 595] : [595, 842], p = d.addPage([w, h]);
    p.drawRectangle({ x: 0, y: h - 90, width: w, height: 90, color: L.rgb(...colours[i]) });
    p.drawText(`Sample page ${i + 1}`, { x: 40, y: h - 58, size: 30, font: f, color: L.rgb(1, 1, 1) });
    p.drawText(String(i + 1), { x: w / 2 - 60, y: h / 2 - 60, size: 220, font: f, color: L.rgb(...colours[i]), opacity: 0.85 });
    p.drawText(i === 2 ? 'This page is sideways (landscape).' : 'This is a sample page, made in your browser.', { x: 40, y: 50, size: 14, font: n, color: L.rgb(0.2, 0.2, 0.2) });
  }
  return new File([await d.save()], 'sample.pdf', { type: 'application/pdf' });
}
