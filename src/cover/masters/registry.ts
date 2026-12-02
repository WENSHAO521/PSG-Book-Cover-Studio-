import type { MasterDef, SeriesId } from './types';
import * as scholarly from './defs/scholarly';
import * as governance from './defs/governance';
import * as history from './defs/history';
import * as philosophy from './defs/philosophy';
import * as global from './defs/global';
import * as science from './defs/science';
import * as arts from './defs/arts';
import { wenheng } from './defs/wenheng';
import { LAYOUT_MASTERS } from '../layout/masters';
import { LAYOUT_SERIES } from '../layout/catalog';

export const SERIES: { id: SeriesId; zh: string; en: string }[] = [
  { id: 'brand', zh: '品牌經典', en: 'Brand Classic' },
  { id: 'scholarly', zh: '經典學術', en: 'Scholarly Classics' },
  { id: 'governance', zh: '政策治理', en: 'Governance & Policy' },
  { id: 'history', zh: '歷史文明', en: 'History & Civilization' },
  { id: 'philosophy', zh: '哲學宗教', en: 'Philosophy & Spiritual Traditions' },
  { id: 'global', zh: '國際學術', en: 'Global Scholarship' },
  { id: 'science', zh: '科技現代', en: 'Science & Innovation' },
  { id: 'arts', zh: '人文藝文', en: 'Arts & Humanities' },
  ...LAYOUT_SERIES.map((s) => ({ ...s })),
];

export { wenheng as WENHENG } from './defs/wenheng';

const all = [scholarly, governance, history, philosophy, global, science, arts].flatMap((m) => Object.values(m) as MasterDef[]);

/** 文衡＋02–50 舊引擎母版。02–50 已退役（舊書稿讀檔時自動換成 A–E 對應款），定義留着供樣張庫對照與測試。 */
export const MASTERS: MasterDef[] = [wenheng, ...all.sort((a, b) => a.no - b.no)];

/** 現行母版：文衡（基礎盤）＋ A–E 五個方向的版式母版。選擇器與樣張庫預設只列這些。 */
export const CURRENT_MASTERS: MasterDef[] = [wenheng, ...LAYOUT_MASTERS];

/** 舊名稱：A–E 版式母版。 */
export const PREVIEW_MASTERS: MasterDef[] = LAYOUT_MASTERS;

/** 舊模板 ID：退出選單，但舊書稿仍照原樣渲染（登記在正式註冊表）。 */
export { RETIRED_TEMPLATE_IDS } from '../../template/masters/registry';

export const masterById = (id: string) => CURRENT_MASTERS.find((m) => m.id === id) ?? MASTERS.find((m) => m.id === id);
