import type { MasterDef, SeriesId } from './types';
import * as scholarly from './defs/scholarly';
import * as governance from './defs/governance';
import * as history from './defs/history';
import * as philosophy from './defs/philosophy';
import * as global from './defs/global';
import * as science from './defs/science';
import * as arts from './defs/arts';

export const SERIES: { id: SeriesId; zh: string; en: string }[] = [
  { id: 'brand', zh: '品牌經典', en: 'Brand Classic' },
  { id: 'scholarly', zh: '經典學術', en: 'Scholarly Classics' },
  { id: 'governance', zh: '政策治理', en: 'Governance & Policy' },
  { id: 'history', zh: '歷史文明', en: 'History & Civilization' },
  { id: 'philosophy', zh: '哲學宗教', en: 'Philosophy & Spiritual Traditions' },
  { id: 'global', zh: '國際學術', en: 'Global Scholarship' },
  { id: 'science', zh: '科技現代', en: 'Science & Innovation' },
  { id: 'arts', zh: '人文藝文', en: 'Arts & Humanities' },
];

/** 01 文衡由正式 Jacket 元件渲染，這裡只登記名稱與配色。 */
export const WENHENG: MasterDef = {
  id: 'pcm-wenheng', no: 1, zh: '文衡', en: 'Classic Heritage', series: 'brand',
  pal: { paper: '#ffffff', ink: '#111111', accent: '#c8102e', mute: '#888888' },
  refs: [],
  front: () => null,
};

const all = [scholarly, governance, history, philosophy, global, science, arts].flatMap((m) => Object.values(m) as MasterDef[]);

export const MASTERS: MasterDef[] = [WENHENG, ...all.sort((a, b) => a.no - b.no)];

/** 舊模板 ID：退出選單，但舊書稿仍照原樣渲染（Cover-04 實作）。 */
export const RETIRED_TEMPLATE_IDS = ['rule', 'band', 'night', 'axis', 'vertical', 'sidebar', 'framed', 'foot', 'seal', 'grid', 'diagonal', 'guji', 'split', 'oversize', 'journal', 'minimal', 'gilded', 'stripes', 'window'];

export const masterById = (id: string) => MASTERS.find((m) => m.id === id);
