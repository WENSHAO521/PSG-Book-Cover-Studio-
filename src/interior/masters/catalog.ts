/**
 * 正文模板總目錄（2026-12-03 起）：依使用者提供的「全球 10 大出版國」內頁設計，十款各有完整的全書序列
 * （書名頁→目錄→序→編章首→正文→方框→注釋→參考文獻→後記），中國國標政經版為預設。
 *
 * - `id` 沿用設計稿的 ID；名稱不用真實出版社商標（企鵝、伽利瑪、芝加哥大學出版社等），避免看起來像授權版式。
 * - 2026-12-02 的參考板 A–E 六款與更早的 48 款已刪除（使用者 2026-12-03 決定），
 *   舊書稿開啟時由 `legacy`／RETIRED_MASTERS 換成對應的新模板並套用新預設值（只保留排列方向與繁簡）。
 * - `legacy` 列出對應的舊模板（2026-11 以前的 40 款 ID）：舊書稿開啟時換成第一個列出該舊 ID 的模板；
 *   第一個橫排舊 ID 也是正文細部（表格、方框）沿用的排印底層，直排書用第一個 v- 舊 ID。
 */

export type SeriesId = 'a' | 'b' | 'c';

export const SERIES: { id: SeriesId; no: string; name: string; en: string }[] = [
  { id: 'a', no: 'A', name: '東亞學術', en: 'East Asian Academic' },
  { id: 'b', no: 'B', name: '歐美人文', en: 'Western Humanities' },
  { id: 'c', no: 'C', name: '現代網格', en: 'Modern Grid' },
];

export interface CatalogEntry {
  no: number;
  id: string;
  name: string;
  sub: string;
  en: string;
  series: SeriesId;
  /** 設計要點 */
  concept: string;
  /** 對應的舊模板 ID（遷移與排印底層） */
  legacy: string[];
  stage: 'sample' | 'planned';
}

const E = (no: number, id: string, name: string, sub: string, en: string, series: SeriesId, concept: string, legacy: string[]): CatalogEntry => ({ no, id: `psg-${id}`, name, sub, en, series, concept, legacy, stage: 'sample' });

export const CATALOG: CatalogEntry[] = [
  E(1, 'cn-gb', '國標政經', '中國大陸・政經讀本', 'GB · Policy Reader', 'a', '文武雙線書眉、居中黑體編章、紅色編號；規劃原文專欄淺米底雙線；頁下 1/3 版心寬分隔線與圈碼①②注', ['report', 'governance', 'economics', 'thinktank', 'textbook', 'journal', 'legal']),
  E(2, 'tw-wenku', '人文書卷', '台灣繁體・切口旁註', 'Wenku · Humanities', 'a', '朱砂直書書籤標、楷體標題；注釋移到切口旁註欄〔註 1〕，與引用處同高；暖紙色、疏朗行距', ['classic', 'annotated', 'critical', 'ink', 'scroll', 'annals']),
  E(3, 'jp-bunko', '和式縱書', '日本・直排右翻', 'Bunko · Vertical', 'a', '預設由右至左直排；章題上方留白、藍色細線界欄；注號＊1；也可改橫排白書（注 1）頁下注）', ['japanese', 'guji', 'v-classic', 'v-guji', 'v-commentary', 'v-academic', 'v-literary', 'v-poetry']),
  E(4, 'kr-essay', '韓式留白', '韓國・沉底標題', 'Essay · Korean Modern', 'a', '章首上方約 45% 留白（可放自己的圖），標題沉到下方；冷灰無框色塊；注號 1) 加短線分隔', ['magazine', 'kids', 'airy']),
  E(5, 'uk-penguin', '英倫古典', '中軸對稱・星號注', 'Classic · British', 'b', '全書中軸對稱、小型大寫疏排書眉、花飾分隔 ❧；首字下沉；頁下注用 * † ‡ 符號', ['western', 'british', 'compact']),
  E(6, 'us-chicago', '美式智庫', '寬側注・政策分析', 'Policy · American', 'b', '粗頂線標題、正文＋切口寬側注欄（注釋與要點）；政策要點框深藍左線；頁碼與書眉小號黑體', ['american', 'thesis']),
  E(7, 'de-bauhaus', '德式比例', '奇辛格比例・左齊', 'Proportion · German', 'c', '訂口:天頭:切口:地腳＝2:3:4:6 的非對稱版心；黑體正文左齊右不齊、段間空行；紅色豎條與大號編號', ['german', 'mono']),
  E(8, 'fr-gallimard', '法式純排', '零色塊・斜體書眉', 'Pure · French', 'b', '不用任何框與底色，只靠字級、斜體與疏排建立層次；斜體書眉、法式引號強調句；1/4 欄寬細線注', ['literary', 'poetry']),
  E(9, 'ch-swiss', '瑞士網格', '八欄網格・側欄座標', 'Grid · Swiss', 'c', '八欄網格：正文六欄、切口兩欄放注釋 [01] 與座標；巨大紅色編號；重點框深炭灰反白', ['modern', 'swiss', 'tech', 'science', 'medical', 'interdisciplinary']),
  E(10, 'se-nordic', '北歐留白', '鼠尾草綠・圓角', 'Air · Nordic', 'c', '大留白、鼠尾草綠圓角色塊、膠囊形編號；頁下注不用分隔線，只以留白與 01 02 膠囊區隔', ['nordic']),
  E(11, 'cn-songya', '宋韻圖文', '宋代生活・名畫圖文', 'Song · Illustrated', 'a', '綠色直書章名立在切口滿高色帶上、薄荷青扉頁大字直排；目錄與方框淡青底無框；細宋標題、綠色節號；適合名畫多的生活史與藝術普及讀物', []),
  E(12, 'cn-guji', '古籍刻本', '線裝刻本・版框界行', 'Guji · Woodblock', 'a', '直排大字，每頁畫半葉版框：版框單雙邊、界行、版心象鼻與魚尾都可調，四款預設（朱絲單邊、綠格雙邊、青格疏行、墨板大字）；書名與葉碼直書在版心；適合古籍整理、影刻、詩文集與線裝書', []),
  E(13, 'cn-yian', '杏林醫案', '中醫醫案・方藥框', 'Case Records · TCM', 'a', '每篇醫案題目用楷書、頂上一抹淡墨山水；作者與單位一行小字；一、二、三節題赭色；處方用藥排在圓角框裡、藥名劑量四欄對齊；書腳書名與頁碼；適合醫案集、臨床經驗與中醫教材', []),
];

/**
 * 已刪除的正文模板 → 新模板。舊書稿開啟時自動換成新模板並套用新版預設值（只保留排列方向與繁簡）。
 * 參考板 A–E：素簡→法式純排、素簡英文→英倫古典、叢書→國標政經、古雅→和式縱書（直排）、圖版→韓式留白、旁注→瑞士網格。
 */
export const RETIRED_MASTERS: Record<string, string> = {
  // 2026-12-03 刪除的參考板 A–E 六款
  'psg-sujian': 'psg-fr-gallimard', 'psg-plain': 'psg-uk-penguin', 'psg-congshu': 'psg-cn-gb',
  'psg-guya': 'psg-jp-bunko', 'psg-tuban': 'psg-kr-essay', 'psg-pangzhu': 'psg-ch-swiss',
  // 2026-12-02 刪除的 48 款（經 A–E 轉到十款）
  'psg-wenheng': 'psg-fr-gallimard',
  'psg-yunzhang': 'psg-jp-bunko', 'psg-shuyuan': 'psg-fr-gallimard', 'psg-jinshi': 'psg-fr-gallimard', 'psg-jingshi': 'psg-cn-gb',
  'psg-gezhi': 'psg-fr-gallimard', 'psg-boya-research': 'psg-fr-gallimard', 'psg-xueyuan': 'psg-cn-gb',
  'psg-jingwei': 'psg-ch-swiss', 'psg-lixing': 'psg-fr-gallimard', 'psg-shuju': 'psg-ch-swiss', 'psg-guancha': 'psg-cn-gb',
  'psg-lunzheng': 'psg-cn-gb', 'psg-celue': 'psg-cn-gb', 'psg-pinggu': 'psg-ch-swiss', 'psg-moxing': 'psg-ch-swiss',
  'psg-qingxu': 'psg-fr-gallimard', 'psg-modian': 'psg-jp-bunko', 'psg-yaji': 'psg-fr-gallimard', 'psg-cangshu': 'psg-fr-gallimard',
  'psg-fengwu': 'psg-kr-essay', 'psg-boya-humanities': 'psg-fr-gallimard', 'psg-shiyi': 'psg-fr-gallimard', 'psg-shilun': 'psg-kr-essay',
  'psg-collegiate': 'psg-uk-penguin', 'psg-english-humanities': 'psg-uk-penguin', 'psg-english-theory': 'psg-uk-penguin',
  'psg-modern-academic': 'psg-ch-swiss', 'psg-comparative': 'psg-cn-gb', 'psg-global-studies': 'psg-ch-swiss',
  'psg-interdisciplinary': 'psg-ch-swiss', 'psg-international': 'psg-cn-gb',
  'psg-hexu': 'psg-jp-bunko', 'psg-dongya': 'psg-jp-bunko', 'psg-fengya': 'psg-fr-gallimard', 'psg-chosonhak': 'psg-jp-bunko',
  'psg-yanxiu': 'psg-cn-gb', 'psg-keji': 'psg-ch-swiss', 'psg-shengtai': 'psg-kr-essay', 'psg-zonghe': 'psg-cn-gb',
  'psg-ink-landscape': 'psg-kr-essay', 'psg-huizhou': 'psg-kr-essay', 'psg-dunhuang': 'psg-kr-essay', 'psg-maritime': 'psg-kr-essay',
  'psg-cosmic': 'psg-ch-swiss', 'psg-urban': 'psg-kr-essay', 'psg-creative-arts': 'psg-kr-essay', 'psg-natural-sciences': 'psg-kr-essay',
};
