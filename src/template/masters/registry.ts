import { TEMPLATES } from '../templates';
import { LAYOUT_MASTER_SPECS } from '../../cover/layout/catalog';
import type { CoverMaster, CoverSeriesId } from './types';

/** 註冊表格式版本。欄位有不相容變動時加一。 */
export const COVER_REGISTRY_VERSION = 1;

export const COVER_SERIES: { id: CoverSeriesId; zh: string; en: string }[] = [
  { id: 'brand', zh: '品牌經典', en: 'Brand Classic' },
  { id: 'scholarly', zh: '經典學術', en: 'Scholarly Classics' },
  { id: 'governance', zh: '政策治理', en: 'Governance & Policy' },
  { id: 'history', zh: '歷史文明', en: 'History & Civilization' },
  { id: 'philosophy', zh: '哲學宗教', en: 'Philosophy & Spiritual Traditions' },
  { id: 'global', zh: '國際學術', en: 'Global Scholarship' },
  { id: 'science', zh: '科技現代', en: 'Science & Innovation' },
  { id: 'arts', zh: '人文藝文', en: 'Arts & Humanities' },
  { id: 'legacy', zh: '舊版模板', en: 'Legacy Templates' },
  { id: 'pure', zh: 'A 純字排・大留白', en: 'A · Typographic' },
  { id: 'serieskit', zh: 'B 書系色碼', en: 'B · Series Colour' },
  { id: 'oriental', zh: 'C 東方古典意趣', en: 'C · Oriental Classic' },
  { id: 'image', zh: 'D 圖像主導', en: 'D · Image-led' },
  { id: 'geometric', zh: 'E 現代平面・幾何', en: 'E · Modern Geometric' },
];

/** 01 文衡：由母版引擎渲染（版面沿用原有結構與 jacket.css，外觀零改動）；書稿仍存 classic。 */
export const WENHENG: CoverMaster = {
  id: 'pcm-wenheng', no: 1, name: { zh: '文衡', en: 'Classic Heritage' }, series: 'brand',
  version: '1.1.0', status: 'active', renderer: 'engine', templateId: 'classic',
  swatch: { paper: '#ffffff', ink: '#33251e', accent: '#a0713a', mute: '#6e4423' },
  refs: [], assets: [],
};

type Row = [id: string, no: number, zh: string, en: string, series: CoverSeriesId, swatch: [string, string, string, string], refs: string[], assets: string[]];

/** 02–50：與 /cover-masters/ 樣張庫一一對應（測試會逐項比對）。Cover-06 起正式接入編輯器。 */
const ROWS: Row[] = [
  ['pcm-yazheng', 2, '雅正', 'Elegance', 'scholarly', ['#f6f1e7', '#3b2a1e', '#a8823a', '#7a6a58'], ["D11", "W01", "E17"], []],
  ['pcm-hongwen', 3, '弘文', 'Humanitas', 'scholarly', ['#f2efe8', '#161616', '#8c1d18', '#77706a'], ["W03", "W07", "E03"], ["met-45780"]],
  ['pcm-boguan', 4, '博觀', 'Panorama', 'scholarly', ['#efe9dc', '#23303a', '#8e6c3a', '#b9ad97'], ["W06", "D07", "E10"], ["met-36089"]],
  ['pcm-chongli', 5, '崇理', 'Ratio', 'scholarly', ['#f2f0eb', '#111111', '#c8361d', '#8a8a8a'], ["D03", "D04", "W13"], []],
  ['pcm-mingfan', 6, '明範', 'Canon', 'scholarly', ['#1f3b33', '#f1ead8', '#c9a45c', '#2c4b42'], ["W01", "D15", "D06"], []],
  ['pcm-shuyuan', 7, '書院', 'Academia', 'scholarly', ['#efe7d6', '#2a2622', '#8f2e22', '#8c7f68'], ["D15", "E12", "E01"], ["met-39654"]],
  ['pcm-zhiben', 8, '知本', 'Fundamentum', 'scholarly', ['#f5f3ee', '#141414', '#dcd6ca', '#6f6f6f'], ["E02", "W04", "D05", "E13"], []],
  ['pcm-jingshi', 9, '經世', 'Statecraft', 'governance', ['#eeece6', '#1c2430', '#b33a2b', '#bdb7aa'], ["D09", "W03", "D03"], []],
  ['pcm-zhidao', 10, '治道', 'Governance', 'governance', ['#f1efe9', '#1b2a3a', '#efe6cf', '#7d8995'], ["W03", "D15", "E10"], ["met-348799"]],
  ['pcm-hengce', 11, '衡策', 'Policy Balance', 'governance', ['#efe8dc', '#4a1f24', '#c9a45c', '#d9cdb8'], ["D03", "W06", "D13"], ["met-423841"]],
  ['pcm-dingxin', 12, '鼎新', 'Transformation', 'governance', ['#f3f0ea', '#121212', '#1f5fbf', '#c7d3e6'], ["D03", "W13", "D04"], []],
  ['pcm-honggui', 13, '宏規', 'Grand Design', 'governance', ['#e9ede6', '#20302a', '#2b4c3f', '#8fa89a'], ["D09", "D13", "E10"], []],
  ['pcm-shouzheng', 14, '守正', 'Principles', 'governance', ['#1b2440', '#eef0f3', '#c8a964', '#8d97ad'], ["D11", "W01", "D05"], []],
  ['pcm-hongce', 15, '鴻策', 'Strategy', 'governance', ['#e6e1d6', '#141414', '#c4552e', '#213b5c'], ["W03", "D04", "W13"], []],
  ['pcm-chunqiu', 16, '春秋', 'Annals', 'history', ['#e8dcc4', '#2b2118', '#8b2b20', '#a8926c'], ["E01", "E16", "D11"], []],
  ['pcm-shijian', 17, '史鑑', 'Historical Mirror', 'history', ['#ece6da', '#2a2522', '#6f5a3c', '#a8977a'], ["D07", "E05", "W01", "E14"], []],
  ['pcm-shanhe', 18, '山河', 'Lands & Rivers', 'history', ['#f1ece1', '#2b2b2b', '#9b2d20', '#8a8170'], ["W05", "E12", "E15", "D07"], ["met-36070"]],
  ['pcm-wenmai', 19, '文脈', 'Cultural Lineage', 'history', ['#f2ede2', '#2a2a2a', '#7b2f26', '#c9bba0'], ["D06", "W10", "E18"], []],
  ['pcm-jinshi', 20, '金石', 'Epigraphy', 'history', ['#f4f2ee', '#121212', '#8f1d1d', '#777'], ["E02", "D07", "E13"], ["met-64022"]],
  ['pcm-changjuan', 21, '長卷', 'Chronicle', 'history', ['#efe9dd', '#2a2622', '#7d2a1f', '#a99c86'], ["E15", "W05", "E12", "D16"], ["met-36019"]],
  ['pcm-yiyun', 22, '遺韻', 'Heritage', 'history', ['#e9e6df', '#1e1e1e', '#7a6a55', '#8a8a8a'], ["D07", "E05", "E14"], ["met-61239", "met-49393"]],
  ['pcm-xuansi', 23, '玄思', 'Metaphysics', 'philosophy', ['#0f1218', '#c9ccd4', '#e9e2cc', '#5d6578'], ["W14", "D05", "W06"], []],
  ['pcm-wendao', 24, '問道', 'Inquiry', 'philosophy', ['#f3efe6', '#1d1d1d', '#b0412e', '#8a8a8a'], ["W06", "D05", "W08"], []],
  ['pcm-chenghuai', 25, '澄懷', 'Clarity', 'philosophy', ['#f1ede4', '#3a3631', '#6e7d5c', '#9a948a'], ["E17", "D05", "W06"], ["met-48932"]],
  ['pcm-jingguan', 26, '靜觀', 'Contemplation', 'philosophy', ['#dfe3df', '#22302b', '#b9c3bd', '#58665f'], ["W14", "D05", "E17"], []],
  ['pcm-mingxin', 27, '明心', 'Illumination', 'philosophy', ['#f4efe4', '#2b2a28', '#e2a33c', '#d0663a'], ["W06", "D13", "W14"], []],
  ['pcm-zongyuan', 28, '宗源', 'Origins', 'philosophy', ['#f0ebe0', '#2a2420', '#2f4f6f', '#b08f4f'], ["D17", "E10", "W10"], []],
  ['pcm-konggu', 29, '空谷', 'Emptiness', 'philosophy', ['#f3f1ec', '#2a2a2a', '#9b2d20', '#8b8780'], ["E13", "E17", "D05", "W14"], ["met-45070"]],
  ['pcm-huanyu', 30, '寰域', 'Horizon', 'global', ['#fbfaf7', '#141414', '#d1432b', '#20303f'], ["W06", "W07", "W11"], []],
  ['pcm-jingjie', 31, '經界', 'Meridian', 'global', ['#efeee8', '#1b2733', '#b8442f', '#9aa6b2'], ["E11", "D13", "W13"], []],
  ['pcm-huiliu', 32, '匯流', 'Nexus', 'global', ['#f2f0ea', '#1a1a1a', '#1d4e89', '#d0582c'], ["W13", "D04", "D13"], []],
  ['pcm-huantu', 33, '寰圖', 'Atlas', 'global', ['#f1efe9', '#1b2a3a', '#c2452d', '#dfe3e6'], ["E11", "D13", "W13"], ["data-natural-earth-land"]],
  ['pcm-yuanjian', 34, '遠見', 'Insight', 'global', ['#fbfaf6', '#151515', '#2e5c8a', '#8b8b8b'], ["W07", "W06", "W11"], ["met-288555"]],
  ['pcm-tongdao', 35, '同道', 'Forum', 'global', ['#ece8e0', '#1f2a44', '#e3b23c', '#c8c1b3'], ["W04", "D04", "W15"], ["met-716834"]],
  ['pcm-xiangdu', 36, '向度', 'Vector', 'global', ['#f1f1ee', '#111111', '#e03c31', '#c9c9c4'], ["D04", "D03", "W04", "W09"], []],
  ['pcm-xingtu', 37, '星圖', 'Celestial Atlas', 'science', ['#0b1424', '#ece6d6', '#d8b26a', '#3a4c70'], ["E10", "D13", "D17"], ["data-bright-stars"]],
  ['pcm-zhiyuan', 38, '智源', 'Cognition', 'science', ['#f2f1ec', '#1c1c1c', '#e0482f', '#9a9a9a'], ["D13", "W13", "E10"], []],
  ['pcm-shuyu', 39, '數域', 'Data Field', 'science', ['#f3f1ea', '#1d2b3a', '#d9532c', '#b8c2cc'], ["D13", "W13", "D09"], []],
  ['pcm-guangpu', 40, '光譜', 'Spectrum', 'science', ['#f6f4ef', '#151515', '#2a2a2a', '#8a8a8a'], ["D13", "E10", "W13"], []],
  ['pcm-yunju', 41, '雲矩', 'Matrix', 'science', ['#eef0f2', '#1c2633', '#3a7bd5', '#9aa8b8'], ["D03", "D04", "W13"], []],
  ['pcm-suanheng', 42, '算衡', 'Algorithm', 'science', ['#f4f1e8', '#1b2a3a', '#c23b22', '#8fa3b5'], ["D04", "D17", "W13"], []],
  ['pcm-qianyan', 43, '前沿', 'Frontier', 'science', ['#f3f2ee', '#171717', '#4d8dff', '#0f1a2e'], ["W14", "D13", "D04"], []],
  ['pcm-moyun', 44, '墨韻', 'Ink Resonance', 'arts', ['#f2ede2', '#1e1e1e', '#b3261e', '#7a746a'], ["E15", "E17", "W14"], ["met-49134"]],
  ['pcm-qingge', 45, '清歌', 'Cantabile', 'arts', ['#f2ede4', '#2a2420', '#b04a2f', '#8e8577'], ["D10", "D11", "W13"], []],
  ['pcm-liuguang', 46, '流光', 'Luminous Time', 'arts', ['#15141b', '#efe9dc', '#f2b84b', '#8f8aa0'], ["W14", "D06", "W06"], []],
  ['pcm-yaji', 47, '雅集', 'Salon', 'arts', ['#f1ede5', '#2a2622', '#8a3b2a', '#d8d1c3'], ["D07", "E10", "W06"], ["met-36089", "met-45797", "met-36090", "met-53597", "met-36445", "met-36091", "met-62500"]],
  ['pcm-jiyue', 48, '霽月', 'Moonlight', 'arts', ['#101a2e', '#e8e4d8', '#f2e6c2', '#2a3654'], ["D13", "E17", "W14"], []],
  ['pcm-jinshu', 49, '錦書', 'Brocade', 'arts', ['#5a1f24', '#3a1c16', '#c9a45c', '#7a3a36'], ["D06", "W15", "D07", "W10"], []],
  ['pcm-cangzhen', 50, '藏真', 'Collectanea', 'arts', ['#2b3a35', '#c9a65a', '#c9a65a', '#1f2b27'], ["D06", "D15", "W01", "D16"], []],];

/** 外觀有變動的母版（語意化版本）：43 前沿主色由 #14171c 改為中性黑 #171717（Cover-09，CMYK 小字只用黑版）。 */
const VERSIONS: Record<string, string> = { 'pcm-qianyan': '1.0.1' };

/** 02–50 已退役（2026-12-02 改為 A–E 版式母版）：不進選擇器，舊書稿讀檔時依 UPGRADE 換成對應新款。 */
const NEW_MASTERS: CoverMaster[] = ROWS.map(([id, no, zh, en, series, [paper, ink, accent, mute], refs, assets]) => ({
  id, no, name: { zh, en }, series, version: VERSIONS[id] ?? '1.0.0', status: 'retired', renderer: 'engine', swatch: { paper, ink, accent, mute }, refs, assets,
}));

/** 19 款舊模板：退出選擇器，舊書稿照原 ID 渲染。 */
export const RETIRED_TEMPLATE_IDS = ['rule', 'band', 'night', 'axis', 'vertical', 'sidebar', 'framed', 'foot', 'seal', 'grid', 'diagonal', 'guji', 'split', 'oversize', 'journal', 'minimal', 'gilded', 'stripes', 'window'] as const;

const RETIRED: CoverMaster[] = RETIRED_TEMPLATE_IDS.map((id) => {
  const t = TEMPLATES.find((x) => x.id === id)!;
  return {
    id, no: null, name: { zh: t.name, en: id }, series: 'legacy', version: '1.0.0', status: 'retired', renderer: 'jacket', templateId: id,
    swatch: { paper: t.palette.paper, ink: t.palette.ink, accent: t.palette.accent, mute: t.palette.band },
    refs: [], assets: [],
  };
});

/** A–E 版式母版（src/cover/layout）：正式可選，編號 101–145。 */
const LAYOUT_ACTIVE: CoverMaster[] = LAYOUT_MASTER_SPECS.map((m) => ({
  id: m.id, no: m.no, name: { zh: m.zh, en: m.en }, series: m.series as CoverSeriesId, version: '1.0.0', status: 'active', renderer: 'engine',
  swatch: { ...m.pal }, refs: m.refs ?? [], assets: (m.art ?? []).map((a) => `met-${a.met}`),
}));

export const COVER_MASTERS: CoverMaster[] = [WENHENG, ...LAYOUT_ACTIVE, ...NEW_MASTERS, ...RETIRED];

/**
 * 退役的 02–50 → 氣質最接近的 A–E 新款（依原書系）。舊書稿讀檔、舊的自訂母版都經這裡換新。
 * 有館藏圖的舊款優先對到也用圖的新款，沒圖的對到純字排或幾何款。
 */
const UPGRADE_BY_SERIES: Record<string, { art: string; plain: string }> = {
  scholarly: { art: 'pcm-b-jingdian', plain: 'pcm-a-sujian' },
  governance: { art: 'pcm-b-tongshi', plain: 'pcm-b-wenku' },
  history: { art: 'pcm-c-huayi', plain: 'pcm-c-zheshu' },
  philosophy: { art: 'pcm-e-xiaojing', plain: 'pcm-a-mohen' },
  global: { art: 'pcm-d-changtian', plain: 'pcm-a-zhukuang' },
  science: { art: 'pcm-d-qiwu', plain: 'pcm-e-sejie' },
  arts: { art: 'pcm-d-chuangjing', plain: 'pcm-c-tiqian' },
};

/** 退役母版 ID → 現行母版 ID；不是退役的 02–50 時回傳 undefined。 */
export function upgradeMasterId(id: string): string | undefined {
  const m = NEW_MASTERS.find((x) => x.id === id);
  if (!m) return undefined;
  const u = UPGRADE_BY_SERIES[m.series];
  return u ? (m.assets.some((a) => a.startsWith('met-')) ? u.art : u.plain) : undefined;
}

/** 母版顯示編號：文衡與舊款 01–50；A–E 版式母版（101–145）顯示為 A1、B2…。 */
export function masterCode(no: number | null): string {
  if (no == null) return '';
  if (no > 100) return ('ABCDE'[Math.floor((no - 101) / 10)] ?? '') + (((no - 101) % 10) + 1);
  return String(no).padStart(2, '0');
}

export const coverMaster = (id: string) => COVER_MASTERS.find((m) => m.id === id);

/** 可出現在選擇器的母版：文衡＋A–E，依編號排列（retired 與 preview 不列）。 */
export const selectableMasters = () => COVER_MASTERS.filter((m) => m.status === 'active');
