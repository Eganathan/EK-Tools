import { mountImageTool } from '../_shared/image-tool.mjs';
import { fontSize, place, tile, POSITIONS } from './logic.mjs';
export function mount(root) {
  const labels = { 'top-left': 'Top left', 'top-center': 'Top', 'top-right': 'Top right', 'middle-left': 'Left', center: 'Middle', 'middle-right': 'Right', 'bottom-left': 'Bottom left', 'bottom-center': 'Bottom', 'bottom-right': 'Bottom right' };
  mountImageTool(root, {
    suffix: 'text', verb: 'Adding text to',
    optionsHtml: `<label>Text <input type="text" name="text" value="© Your name" maxlength="120"></label>
      <label>Where <select name="where">${POSITIONS.map(p => `<option value="${p}"${p === 'bottom-right' ? ' selected' : ''}>${labels[p]}</option>`).join('')}<option value="tile">Repeated across the picture</option></select></label>
      <label>Size <input type="range" name="size" min="2" max="30" value="6"></label>
      <label>Strength <input type="range" name="opacity" min="10" max="100" value="80"></label>
      <label>Colour <input type="color" name="color" value="#ffffff"></label>
      <label class="ft-check"><input type="checkbox" name="outline" checked> Dark outline, so it can be read</label>`,
    read: q => ({ text: q('text').value, where: q('where').value, size: Number(q('size').value), opacity: Number(q('opacity').value) / 100, color: q('color').value, outline: q('outline').checked }),
    apply(canvas, o) {
      if (!o.text.trim()) throw new Error('Write the text to add.');
      const out = document.createElement('canvas'); out.width = canvas.width; out.height = canvas.height;
      const x = out.getContext('2d'); x.drawImage(canvas, 0, 0);
      const px = fontSize(out.width, out.height, o.size); x.font = `700 ${px}px sans-serif`; x.textBaseline = 'top'; x.globalAlpha = o.opacity;
      const m = x.measureText(o.text), tw = Math.ceil(m.width), th = Math.ceil(px * 1.2);
      x.lineJoin = 'round'; x.lineWidth = Math.max(2, px / 8); x.strokeStyle = 'rgba(0,0,0,.65)'; x.fillStyle = o.color;
      const draw = (X, Y) => { if (o.outline) x.strokeText(o.text, X, Y); x.fillText(o.text, X, Y); };
      if (o.where === 'tile') { x.translate(out.width / 2, out.height / 2); x.rotate(-Math.PI / 6); x.translate(-out.width / 2, -out.height / 2); for (const p of tile(out.width, out.height, tw, th)) draw(p.x, p.y); }
      else { const p = place(out.width, out.height, tw, th, o.where); draw(p.x, p.y); }
      return out;
    },
    note: 'Pictures stay on this device. The text is drawn onto the picture itself, so it cannot be taken off again. Use a repeated mark across the picture to make a watermark that is hard to crop away.',
  });
}
