import { mountConverter } from '../_shared/converter.mjs';
import * as tool from './logic.mjs';
export const mount = root => {
  mountConverter(root, tool);
  const field = root.querySelector('input[name=pattern]');   // the pattern is the main input: give it the whole row
  field.closest('label').style.flexBasis = '100%'; field.style.width = '100%';
};
