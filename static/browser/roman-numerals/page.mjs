import { mountConverter } from '../_shared/converter.mjs';
import * as tool from './logic.mjs';
export const mount = root => mountConverter(root, tool);
