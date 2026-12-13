import type { FinishProcess } from '../core/types';
import type { GoldPreset, SilverPreset } from './model';

/**
 * Finish Preset Registry：各現行母版的工藝設計推薦。
 *
 * 推薦只是設計建議：不會自動寫入書稿、不會產生加工指令，也不會覆蓋書稿已有的工藝設定。
 * 使用者在「特殊工藝」選「母版推薦工藝」時先看到會加工哪些元素、用哪些工藝，確認後才套用（可復原）。
 * 加工能力與推薦分開：任何實際存在、有有效加工遮罩的元素都可以自訂任何相容工藝，不限於推薦清單。
 *
 * 每個推薦項目列出候選元素鍵（data-el／data-fx）；套用時只取這本書封面上實際存在且未隱藏的元素。
 * 母版 ID 以 src/cover/layout/catalog.ts 與 src/cover/masters/registry.ts 的註冊表為準，測試會核對兩邊一致，
 * 不在這裡寫死母版總數。
 */

export type FinishLook = FinishProcess | 'matteGold' | 'antiqueGold' | 'oldGold';

export interface PresetItem {
  process: FinishProcess;
  /** 候選元素鍵（依序；存在的都加工） */
  keys: string[];
  /** 這一項的設計用意（顯示在推薦預覽） */
  note?: string;
}

export interface FinishPreset {
  master: string;
  /** 推薦的兩種工藝外觀（顯示用；啞金、古銅金是燙金的材質） */
  looks: [FinishLook, FinishLook];
  items: PresetItem[];
  /** 套用時一併設定的模擬材質 */
  material?: { gold?: GoldPreset; silver?: SilverPreset };
  /** 驗收樣本類別 */
  sample?: 'gold' | 'relief' | 'silver' | 'uv' | 'combo';
}

const TITLE = ['front.title', 'front.title1', 'front.title2', 'front.connector'];
const SPINE_TITLE = ['spine.title', 'spine.spineTitle'];
/** 海帆變局下方可換的圖案：哪一種顯示就加工哪一種（隱藏的不算在內）。 */
const MOTIFS = ['deco:ships', 'deco:gate', 'deco:caravan', 'deco:pavilion'];

const P = (master: string, looks: [FinishLook, FinishLook], items: PresetItem[], extra: Partial<FinishPreset> = {}): FinishPreset => ({ master, looks, items, ...extra });
const it = (process: FinishProcess, keys: string[], note?: string): PresetItem => ({ process, keys, ...(note ? { note } : {}) });

export const FINISH_PRESETS: FinishPreset[] = [
  P('pcm-wenheng', ['gold', 'emboss'], [it('gold', [...TITLE, ...SPINE_TITLE], '書名與書脊書名燙金'), it('emboss', [...TITLE, 'front.seal'], '書名擊凸，與燙金同版對位')], { sample: 'combo' }),
  // A
  P('pcm-a-zhukuang', ['emboss', 'gold'], [it('gold', ['base.frame'], '只燙朱色外框，不燙底色'), it('emboss', TITLE, '書名擊凸')]),
  P('pcm-a-sujian', ['deboss', 'matteGold'], [it('deboss', TITLE, '書名壓凹'), it('gold', ['base.rule1', 'base.rule2', ...SPINE_TITLE], '細飾線與書脊書名啞金')], { material: { gold: 'matte' }, sample: 'relief' }),
  P('pcm-a-yedu', ['gold', 'silver'], [it('gold', [...TITLE, ...SPINE_TITLE], '深底書名燙金'), it('silver', ['front.authors', 'front.subtitle'], '作者與副書名燙銀')], { sample: 'gold' }),
  P('pcm-a-mohen', ['emboss', 'deboss'], [it('emboss', TITLE, '書法書名擊凸'), it('deboss', ['front.subtitle', 'front.authors'], '副書名與作者壓凹')], { sample: 'relief' }),
  // B
  P('pcm-b-wenku', ['uv', 'emboss'], [it('uv', ['base.panel1'], '主色塊局部 UV'), it('emboss', ['front.seriesMark'], '書系色塊擊凸')]),
  P('pcm-b-jingdian', ['gold', 'uv'], [it('gold', [...TITLE, ...SPINE_TITLE], '書名燙金'), it('uv', ['art.main'], '館藏圖局部 UV')]),
  P('pcm-b-tongshi', ['uv', 'emboss'], [it('uv', ['art.main'], '館藏圖局部 UV'), it('emboss', TITLE, '書名擊凸')]),
  // C
  P('pcm-c-tiqian', ['gold', 'emboss'], [it('gold', ['base.pattern1', ...TITLE], '只燙回紋與書名'), it('emboss', ['front.slip'], '題簽底框擊凸')], { sample: 'gold' }),
  P('pcm-c-huayi', ['emboss', 'deboss'], [it('emboss', TITLE, '書名擊凸'), it('deboss', ['front.subtitle', 'front.authors'], '副書名與作者壓凹')]),
  P('pcm-c-zheshu', ['deboss', 'antiqueGold'], [it('deboss', ['base.pattern1'], '斜紋區壓凹'), it('gold', [...TITLE, ...SPINE_TITLE], '書名古銅金')], { material: { gold: 'antique' } }),
  P('pcm-c-jiandu', ['gold', 'deboss'], [it('gold', [...TITLE, ...SPINE_TITLE], '書名燙金'), it('deboss', ['base.pattern1'], '竹簡紋壓凹')]),
  // D
  P('pcm-d-chuangjing', ['uv', 'silver'], [it('uv', ['art.main'], '窗中館藏圖局部 UV'), it('silver', [...TITLE, ...SPINE_TITLE], '書名燙銀')], { sample: 'uv' }),
  P('pcm-d-changtian', ['uv', 'emboss'], [it('uv', ['art.main'], '滿版圖局部 UV'), it('emboss', TITLE, '書名擊凸')]),
  P('pcm-d-qiwu', ['uv', 'deboss'], [it('uv', ['art.main.cut'], '只在器物有效輪廓上局部 UV（不含背景）'), it('deboss', TITLE, '書名壓凹')], { sample: 'uv' }),
  // E
  P('pcm-e-sejie', ['uv', 'deboss'], [it('uv', ['front.shape1', 'front.shape2', 'front.shape3', 'front.shape4', 'front.shape5', 'front.shape6'], '色階色條局部 UV'), it('deboss', TITLE, '書名壓凹')]),
  P('pcm-e-zibiao', ['emboss', 'silver'], [it('emboss', ['front.big'], '只擊凸巨型字形'), it('silver', [...TITLE, ...SPINE_TITLE], '書名燙銀')], { sample: 'silver' }),
  P('pcm-e-yuanrong', ['uv', 'emboss'], [it('uv', ['art.main'], '圖版局部 UV'), it('emboss', TITLE, '書名擊凸')]),
  P('pcm-e-qihao', ['deboss', 'uv'], [it('deboss', TITLE, '書名壓凹'), it('uv', ['deco:contents', 'base.rule1', 'base.rule2'], '目次與飾線局部 UV')]),
  P('pcm-e-xiaojing', ['emboss', 'silver'], [it('emboss', TITLE, '書名擊凸'), it('silver', ['front.authors', ...SPINE_TITLE], '作者與書脊書名燙銀')]),
  // F
  P('pcm-f-tiba', ['emboss', 'gold'], [it('gold', [...TITLE, 'art.main.frame'], '書名與圖框燙金'), it('emboss', [...TITLE, 'front.title.hi'], '書名與印章擊凸')], { sample: 'combo' }),
  P('pcm-f-cuoluo', ['emboss', 'deboss'], [it('emboss', TITLE, '錯落書名擊凸'), it('deboss', ['front.authors'], '作者壓凹')]),
  P('pcm-f-yinzi', ['emboss', 'uv'], [it('emboss', ['front.title.hi'], '只加工點題字'), it('uv', ['front.subtitle', 'front.authors'], '副書名與作者局部 UV')]),
  P('pcm-f-yuanyue', ['matteGold', 'emboss'], [it('gold', ['front.shape1'], '圓月啞金'), it('emboss', TITLE, '書名擊凸')], { material: { gold: 'matte' } }),
  P('pcm-f-yingzi', ['deboss', 'silver'], [it('deboss', TITLE, '中軸書名壓凹'), it('silver', ['front.authors', ...SPINE_TITLE], '作者與書脊書名燙銀')], { sample: 'relief' }),
  P('pcm-f-ceye', ['deboss', 'matteGold'], [it('gold', ['art.main.frame', 'art.art2.frame', 'art.art3.frame'], '三開冊頁的框線各自啞金'), it('deboss', TITLE, '書名壓凹')], { material: { gold: 'matte' } }),
  P('pcm-f-yuemen', ['emboss', 'gold'], [it('emboss', ['art.main'], '月門圓窗擊凸'), it('gold', [...TITLE, ...SPINE_TITLE], '書名燙金')]),
  P('pcm-f-juanzhou', ['matteGold', 'emboss'], [it('gold', [...TITLE, ...SPINE_TITLE], '書名啞金'), it('emboss', TITLE, '書名擊凸')], { material: { gold: 'matte' } }),
  // G
  P('pcm-g-fenjin', ['oldGold', 'emboss'], [it('gold', [...TITLE, ...SPINE_TITLE], '書名古金'), it('emboss', TITLE, '書名擊凸')], { material: { gold: 'old' }, sample: 'combo' }),
  P('pcm-g-yege', ['gold', 'emboss'], [it('gold', [...TITLE, 'art.main.frame', ...SPINE_TITLE], '書名與窗框燙金'), it('emboss', ['base.rule1'], '飾線擊凸')], { sample: 'gold' }),
  P('pcm-g-xuege', ['silver', 'uv'], [it('silver', [...TITLE, ...SPINE_TITLE], '書名燙銀'), it('uv', ['art.main'], '雪景圖局部 UV')], { sample: 'silver' }),
  P('pcm-g-songyun', ['deboss', 'matteGold'], [it('deboss', ['front.big'], '巨字壓凹'), it('gold', [...TITLE, ...SPINE_TITLE], '書名啞金')], { material: { gold: 'matte' } }),
  P('pcm-g-qingci', ['uv', 'silver'], [it('uv', ['art.main'], '青瓷圖局部 UV'), it('silver', [...TITLE, ...SPINE_TITLE], '書名燙銀')], { sample: 'uv' }),
  P('pcm-g-tuanshan', ['emboss', 'uv'], [it('emboss', ['art.main'], '團扇圓形輪廓擊凸'), it('uv', ['art.main'], '團扇圖面局部 UV')]),
  // H
  P('pcm-h-shanju', ['deboss', 'matteGold'], [it('deboss', TITLE, '直排書名壓凹'), it('gold', ['front.shape1', ...SPINE_TITLE], '朱印與書脊書名啞金')], { material: { gold: 'matte' }, sample: 'relief' }),
  P('pcm-h-bishan', ['gold', 'emboss'], [it('gold', ['deco:goldline', ...TITLE, ...SPINE_TITLE], '線描山月與書名燙金'), it('emboss', TITLE, '書名擊凸')], { sample: 'gold' }),
  P('pcm-h-zhebian', ['gold', 'deboss'], [it('gold', [...TITLE, ...SPINE_TITLE], '色帶上的書名燙金'), it('deboss', ['base.pattern1'], '回紋壓凹')]),
  P('pcm-h-qingbian', ['silver', 'deboss'], [it('silver', [...TITLE, ...SPINE_TITLE], '色帶上的書名燙銀'), it('deboss', ['base.pattern1'], '回紋壓凹')]),
  P('pcm-h-mobian', ['gold', 'deboss'], [it('gold', [...TITLE, ...SPINE_TITLE], '色帶上的書名燙金'), it('deboss', ['base.pattern1'], '回紋壓凹')]),
  P('pcm-h-jijin', ['antiqueGold', 'deboss'], [it('gold', [...TITLE, 'deco:cartouche', ...SPINE_TITLE], '書名與題框古銅金'), it('deboss', ['deco:pattern'], '雲雷紋壓凹')], { material: { gold: 'antique' }, sample: 'combo' }),
  P('pcm-h-yunlei', ['emboss', 'uv'], [it('emboss', TITLE, '書名擊凸'), it('uv', ['deco:pattern'], '雲雷紋局部 UV')]),
  // I
  P('pcm-i-cangcui', ['gold', 'deboss'], [it('gold', [...TITLE, ...SPINE_TITLE], '毛筆書名燙金'), it('deboss', ['deco:print'], '版畫山壓凹')]),
  P('pcm-i-dianqing', ['gold', 'deboss'], [it('gold', [...TITLE, ...SPINE_TITLE], '毛筆書名燙金'), it('deboss', ['deco:print'], '版畫山壓凹')]),
  P('pcm-i-danzhe', ['matteGold', 'deboss'], [it('gold', [...TITLE, ...SPINE_TITLE], '毛筆書名啞金'), it('deboss', ['deco:print'], '版畫山壓凹')], { material: { gold: 'matte' } }),
  P('pcm-i-shuangbi', ['silver', 'emboss'], [it('silver', [...TITLE, ...SPINE_TITLE], '中文書名燙銀'), it('emboss', ['deco:hills'], '層山擊凸')]),
  P('pcm-i-dancai', ['emboss', 'uv'], [it('emboss', TITLE, '書名擊凸'), it('uv', ['front.shape1'], '色印局部 UV')]),
  P('pcm-i-xuanhu', ['gold', 'deboss'], [it('gold', [...TITLE, ...SPINE_TITLE], '反白書名燙金'), it('deboss', ['deco:shadow'], '書影格線壓凹')]),
  P('pcm-i-chicheng', ['uv', 'deboss'], [it('uv', TITLE, '巨字書名局部 UV'), it('deboss', ['deco:skyline'], '網點城影壓凹')]),
  P('pcm-i-yundai', ['gold', 'uv'], [it('gold', [...TITLE, ...SPINE_TITLE], '宋體書名燙金'), it('uv', ['deco:ribbon'], '綢帶局部 UV')]),
  P('pcm-i-mingwen', ['antiqueGold', 'deboss'], [it('gold', [...TITLE, 'deco:bronze', ...SPINE_TITLE], '書名與銘文帶古銅金'), it('deboss', ['deco:ghost'], '影字壓凹')], { material: { gold: 'antique' } }),
  P('pcm-i-shenlin', ['gold', 'deboss'], [it('gold', [...TITLE, ...SPINE_TITLE], '宋體書名燙金'), it('deboss', ['deco:quote'], '引文框壓凹')]),
  P('pcm-j-qingbu', ['deboss', 'gold'], [it('deboss', ['deco:ghost'], '行書影字壓凹'), it('gold', [...TITLE, ...SPINE_TITLE], '宋體書名燙金')]),
  P('pcm-j-yutu', ['gold', 'uv'], [it('gold', [...TITLE, ...SPINE_TITLE], '毛筆書名燙金'), it('uv', ['deco:map'], '古地圖局部 UV')]),
  P('pcm-j-shike', ['gold', 'deboss'], [it('gold', [...TITLE, 'deco:stone', ...SPINE_TITLE], '書名與石刻線描燙金'), it('deboss', ['deco:brush'], '刷痕壓凹')]),
  P('pcm-j-haifan', ['gold', 'emboss'], [it('gold', [...TITLE, ...MOTIFS, ...SPINE_TITLE], '書名與下方圖案燙金'), it('emboss', MOTIFS, '下方圖案擊凸')]),
  P('pcm-j-tazi', ['uv', 'emboss'], [it('uv', ['deco:rubbing'], '拓字巨字局部 UV'), it('emboss', TITLE, '書名擊凸')]),
  P('pcm-j-liebo', ['gold', 'deboss'], [it('gold', ['front.subtitle', ...SPINE_TITLE], '副書名燙金'), it('deboss', ['deco:tear'], '裂口壓凹')]),
  P('pcm-j-zhuanyin', ['emboss', 'antiqueGold'], [it('emboss', ['deco:stamp'], '素白巨字擊凸'), it('gold', [...TITLE, ...SPINE_TITLE], '書名古銅金')], { material: { gold: 'antique' } }),
];

export const LOOK_LABEL: Record<FinishLook, string> = { gold: '燙金', silver: '燙銀', uv: '局部 UV', emboss: '擊凸', deboss: '壓凹', matteGold: '啞金', antiqueGold: '古銅金', oldGold: '古金' };

/** 書稿模板 → 母版 ID（文衡的書稿存 classic）。 */
export const masterIdOf = (template: string) => (template === 'classic' ? 'pcm-wenheng' : template);

export function presetFor(template: string): FinishPreset | null {
  const id = masterIdOf(template);
  return FINISH_PRESETS.find((p) => p.master === id) ?? null;
}

/**
 * 推薦方案落到這本書：只取封面上實際存在的元素。available 為封面上可加工的元素鍵。
 * 回傳每個元素的工藝與找不到的推薦元素（預覽時列出，不加工）。
 */
export function planPreset(preset: FinishPreset, available: Set<string>): { items: { key: string; processes: FinishProcess[] }[]; missing: string[] } {
  const map = new Map<string, FinishProcess[]>();
  const missing: string[] = [];
  for (const item of preset.items) {
    const hits = item.keys.filter((k) => available.has(k));
    // 書名：有分段就加工分段（front.title 是外層時只加工外層）
    const keys = hits.includes('front.title') ? hits.filter((k) => !['front.title1', 'front.title2', 'front.connector'].includes(k)) : hits;
    if (!keys.length) missing.push(item.keys[0]!);
    for (const k of keys) {
      const cur = map.get(k) ?? [];
      if (!cur.includes(item.process) && !(item.process === 'emboss' && cur.includes('deboss')) && !(item.process === 'deboss' && cur.includes('emboss'))) map.set(k, [...cur, item.process]);
    }
  }
  return { items: [...map].map(([key, processes]) => ({ key, processes })), missing };
}
