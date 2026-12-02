import { TEMPLATES } from '../templates';
import { LAYOUT_MASTER_SPECS } from '../../cover/layout/catalog';
import type { CoverMaster, CoverSeriesId } from './types';

export const COVER_SERIES: { id: CoverSeriesId; zh: string; en: string }[] = [
  { id: 'brand', zh: '品牌經典', en: 'Brand Classic' },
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

/**
 * 退役的 02–50（2026-12-02 改為 A–E 版式母版）→ 氣質最接近的新款。舊書稿讀檔、舊的自訂母版都經這裡換新。
 * 有館藏圖的舊款對到也用圖的新款，沒圖的對到純字排或幾何款。鍵、值都省略 pcm- 前綴。
 */
const UPGRADE: Record<string, string> = Object.fromEntries(
  Object.entries({
    'a-sujian': 'yazheng chongli mingfan zhiben',
    'b-jingdian': 'hongwen boguan shuyuan',
    'b-wenku': 'jingshi dingxin honggui shouzheng hongce',
    'b-tongshi': 'zhidao hengce',
    'c-zheshu': 'chunqiu shijian wenmai',
    'c-huayi': 'shanhe jinshi changjuan yiyun',
    'a-mohen': 'xuansi wendao jingguan mingxin zongyuan',
    'e-xiaojing': 'chenghuai konggu',
    'a-zhukuang': 'huanyu jingjie huiliu huantu xiangdu',
    'd-changtian': 'yuanjian tongdao',
    'e-sejie': 'xingtu zhiyuan shuyu guangpu yunju suanheng qianyan',
    'd-chuangjing': 'moyun yaji',
    'c-tiqian': 'qingge liuguang jiyue jinshu cangzhen',
  }).flatMap(([to, from]) => from.split(' ').map((f) => ['pcm-' + f, 'pcm-' + to])),
);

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

export const COVER_MASTERS: CoverMaster[] = [WENHENG, ...LAYOUT_ACTIVE, ...RETIRED];

/** 退役母版 ID → 現行母版 ID；不是退役的 02–50 時回傳 undefined。 */
export const upgradeMasterId = (id: string): string | undefined => UPGRADE[id];

/** 母版顯示編號：文衡 01；A–E 版式母版（101–145）顯示為 A1、B2…。 */
export function masterCode(no: number | null): string {
  if (no == null) return '';
  if (no > 100) return ('ABCDE'[Math.floor((no - 101) / 10)] ?? '') + (((no - 101) % 10) + 1);
  return String(no).padStart(2, '0');
}

export const coverMaster = (id: string) => COVER_MASTERS.find((m) => m.id === id);

/** 可出現在選擇器的母版：文衡＋A–E，依編號排列（retired 與 preview 不列）。 */
export const selectableMasters = () => COVER_MASTERS.filter((m) => m.status === 'active');
