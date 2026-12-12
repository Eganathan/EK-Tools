import { mountPdfTool } from '../_shared/pdf-tool.mjs';
import { mergePdfs } from '../_shared/pdf-ops.mjs';
export function mount(root) {
  mountPdfTool(root, {
    combine: true, outName: 'merged', zipName: 'merged', button: 'Join the PDFs', verb: 'Joining',
    run: (L, files) => mergePdfs(L, files).then(r => [r]),
    note: 'PDFs stay on this device. The pages are copied in the order shown above; use Up and Down to change it. A PDF locked with a password has to be unlocked first.',
  });
}
