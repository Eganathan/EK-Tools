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
