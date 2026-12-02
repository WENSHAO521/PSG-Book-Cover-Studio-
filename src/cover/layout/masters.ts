import type { MasterDef } from '../masters/types';
import { LAYOUT_MASTER_SPECS } from './catalog';
import { fromSpec } from './render';

/** 版式引擎產生的母版（A–E）。 */
export const LAYOUT_MASTERS: MasterDef[] = LAYOUT_MASTER_SPECS.map(fromSpec);
