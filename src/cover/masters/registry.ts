import type { MasterDef, SeriesId } from './types';
import { wenheng } from './defs/wenheng';
import { LAYOUT_MASTERS } from '../layout/masters';
import { LAYOUT_SERIES } from '../layout/catalog';

export const SERIES: { id: SeriesId; zh: string; en: string }[] = [
  { id: 'brand', zh: '品牌經典', en: 'Brand Classic' },
  ...LAYOUT_SERIES.map((s) => ({ ...s })),
];

export { wenheng as WENHENG } from './defs/wenheng';

/** 現行母版：文衡（基礎盤）＋ A–E 五個方向的版式母版。舊 02–50 已退役，舊書稿讀檔時自動換成對應新款。 */
export const MASTERS: MasterDef[] = [wenheng, ...LAYOUT_MASTERS];

/** 舊模板 ID：退出選單，但舊書稿仍照原樣渲染（登記在正式註冊表）。 */
export { RETIRED_TEMPLATE_IDS } from '../../template/masters/registry';

export const masterById = (id: string) => MASTERS.find((m) => m.id === id);
