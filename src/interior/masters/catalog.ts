/**
 * 正文模板總目錄（2026-12-02 起）：依「學術書參考板」五個方向 A–E 重新設計，素簡為預設。
 *
 * - `id` 一律加 `psg-` 前綴。原有 48 款正文母版（含文衡）已刪除（使用者 2026-12-02 決定），
 *   舊書稿開啟時由 `legacy`／RETIRED_MASTERS 換成對應的新模板並套用新預設值。
 * - `legacy` 列出對應的舊模板（2026-11 以前的 40 款 ID）：舊書稿開啟時換成第一個列出該舊 ID 的模板；
 *   第一個橫排舊 ID 也是正文細部（表格、方框）沿用的排印底層，直排書用第一個 v- 舊 ID。
 */

export type SeriesId = 'a' | 'b' | 'c' | 'd' | 'e';

export const SERIES: { id: SeriesId; no: string; name: string; en: string }[] = [
  { id: 'a', no: 'A', name: '純字排・大留白', en: 'Pure Typography' },
  { id: 'b', no: 'B', name: '書系色碼', en: 'Series Colour' },
  { id: 'c', no: 'C', name: '東方古典・直排', en: 'East Asian Vertical' },
  { id: 'd', no: 'D', name: '圖像主導', en: 'Image-led' },
  { id: 'e', no: 'E', name: '現代平面・網格', en: 'Modern Grid' },
];

export interface CatalogEntry {
  no: number;
  id: string;
  name: string;
  sub: string;
  en: string;
  series: SeriesId;
  /** 設計要點（對應參考板的內頁版式） */
  concept: string;
  /** 對應的舊模板 ID（遷移與排印底層） */
  legacy: string[];
  stage: 'sample' | 'planned';
}

const E = (no: number, id: string, name: string, sub: string, en: string, series: SeriesId, concept: string, legacy: string[]): CatalogEntry => ({ no, id: `psg-${id}`, name, sub, en, series, concept, legacy, stage: 'sample' });

export const CATALOG: CatalogEntry[] = [
  E(1, 'sujian', '素簡', '純字排・寬邊距', 'Sujian · Pure Typography', 'a', '單欄橫排，切口與地腳大於訂口；書眉居中細線；章首正文下沉三分之一頁，章號、章名分兩級', ['classic', 'annotated', 'critical', 'compact', 'thesis', 'report', 'legal', 'ink', 'scroll', 'annals', 'airy', 'literary', 'nordic', 'poetry', 'mono', 'german']),
  E(2, 'plain', 'Plain', '英文純字排', 'Plain · English Edition', 'a', '素簡的英文版：小型大寫書眉、Chapter One 章號、舊式數字頁碼；英文學術書與中譯本', ['western', 'british', 'american']),
  E(3, 'congshu', '叢書', '書系統一版心', 'Congshu · Series Edition', 'b', '整個書系同一版心、同一頁眉與注釋格式；書系色只落在書口色標、章號與注號；支援左右對照', ['journal', 'thinktank', 'governance', 'economics', 'textbook']),
  E(4, 'guya', '古雅', '直排古典', 'Guya · Vertical Classic', 'c', '由右至左直排；書眉移到書口外側直排；章名在上方留白中，朱色雙細線；仿清華學報、中華書局直排學術書', ['guji', 'v-classic', 'v-guji', 'v-commentary', 'v-academic', 'v-literary', 'v-poetry', 'japanese']),
  E(5, 'tuban', '圖版', '圖文書', 'Tuban · Illustrated', 'd', '章首上半頁一幅公版名畫（可換成自己的圖），章名落在下方空白；圖版可跨頁，圖說小字；正文單欄', ['magazine', 'kids']),
  E(6, 'pangzhu', '旁注', '網格＋寬側注', 'Pangzhu · Grid & Sidenotes', 'e', '版心靠訂口，切口留寬欄放注釋與圖說；黑體粗標題、巨大章號色塊；書眉頁碼在頁頂側欄', ['modern', 'swiss', 'tech', 'science', 'medical', 'interdisciplinary']),
];

/**
 * 2026-12-02 刪除的 48 款正文母版 → 新模板。舊書稿開啟時自動換成新模板並套用新版預設值（只保留排列方向與繁簡）。
 * 依舊母版的性質歸到最接近的方向：純文字→A，叢書報告→B，東亞直排→C，插畫主導→D，網格理工→E。
 */
export const RETIRED_MASTERS: Record<string, string> = {
  'psg-wenheng': 'psg-sujian',
  'psg-yunzhang': 'psg-guya', 'psg-shuyuan': 'psg-sujian', 'psg-jinshi': 'psg-sujian', 'psg-jingshi': 'psg-congshu',
  'psg-gezhi': 'psg-sujian', 'psg-boya-research': 'psg-sujian', 'psg-xueyuan': 'psg-congshu',
  'psg-jingwei': 'psg-pangzhu', 'psg-lixing': 'psg-sujian', 'psg-shuju': 'psg-pangzhu', 'psg-guancha': 'psg-congshu',
  'psg-lunzheng': 'psg-congshu', 'psg-celue': 'psg-congshu', 'psg-pinggu': 'psg-pangzhu', 'psg-moxing': 'psg-pangzhu',
  'psg-qingxu': 'psg-sujian', 'psg-modian': 'psg-guya', 'psg-yaji': 'psg-sujian', 'psg-cangshu': 'psg-sujian',
  'psg-fengwu': 'psg-tuban', 'psg-boya-humanities': 'psg-sujian', 'psg-shiyi': 'psg-sujian', 'psg-shilun': 'psg-tuban',
  'psg-collegiate': 'psg-plain', 'psg-english-humanities': 'psg-plain', 'psg-english-theory': 'psg-plain',
  'psg-modern-academic': 'psg-pangzhu', 'psg-comparative': 'psg-congshu', 'psg-global-studies': 'psg-pangzhu',
  'psg-interdisciplinary': 'psg-pangzhu', 'psg-international': 'psg-congshu',
  'psg-hexu': 'psg-guya', 'psg-dongya': 'psg-guya', 'psg-fengya': 'psg-sujian', 'psg-chosonhak': 'psg-guya',
  'psg-yanxiu': 'psg-congshu', 'psg-keji': 'psg-pangzhu', 'psg-shengtai': 'psg-tuban', 'psg-zonghe': 'psg-congshu',
  'psg-ink-landscape': 'psg-tuban', 'psg-huizhou': 'psg-tuban', 'psg-dunhuang': 'psg-tuban', 'psg-maritime': 'psg-tuban',
  'psg-cosmic': 'psg-pangzhu', 'psg-urban': 'psg-tuban', 'psg-creative-arts': 'psg-tuban', 'psg-natural-sciences': 'psg-tuban',
};
