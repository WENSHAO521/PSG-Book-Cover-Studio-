import { ARTWORKS } from './artworks';

/**
 * 母版圖像的署名（圖片來源、作者與授權），與母版版面分開管理。
 *
 * 母版定義只登記用了哪些素材（MasterDef.art），署名文字由這裡依書稿繁簡產生，
 * 印在後勒口（無勒口時在封底）的「圖片來源」元素，使用者可以移動或隱藏，但預設保留。
 * 館藏作品為大都會藝術博物館開放資料（CC0），完整來源見 art/provenance.json；
 * 資料圖形（亮星表、陸地點陣）的授權見 template/masters/assets.ts。
 */

/** 作品的中文簡稱：[繁體, 簡體]。 */
const NAMES: Record<string, [string, string]> = {
  'met-45780': ['文徵明書陸機《文賦》（1544、1547）', '文徵明书陆机《文赋》（1544、1547）'],
  'met-36089': ['項聖謨〈秋景〉冊頁（1654）', '项圣谟〈秋景〉册页（1654）'],
  'met-36070': ['董其昌《仿米芾山水》（1611—1612）', '董其昌《仿米芾山水》（1611—1612）'],
  'met-64022': ['《嶧山刻石》徐鉉摹本拓本', '《峄山刻石》徐铉摹本拓本'],
  'met-36019': ['文伯仁〈山水〉手卷（1558）', '文伯仁〈山水〉手卷（1558）'],
  'met-61239': ['青銅鼎（公元前 12—11 世紀）', '青铜鼎（公元前 12—11 世纪）'],
  'met-49393': ['青銅鼎（公元前 11 世紀）', '青铜鼎（公元前 11 世纪）'],
  'met-48932': ['馬守真〈蘭石圖〉（1572）', '马守真〈兰石图〉（1572）'],
  'met-45070': ['狩野元信〈山水〉（16 世紀）', '狩野元信〈山水〉（16 世纪）'],
  'met-288555': ['〈河山風景〉攝影（1870 年代）', '〈河山风景〉摄影（1870 年代）'],
  'met-49134': ['劉宇〈山水〉（1680）', '刘宇〈山水〉（1680）'],
  'met-36090': ['葉欣〈白鶴山〉冊頁', '叶欣〈白鹤山〉册页'],
  'met-36091': ['施霖〈山居〉冊頁', '施霖〈山居〉册页'],
  'met-45797': ['陳淳〈花卉〉（1540）', '陈淳〈花卉〉（1540）'],
  'met-53597': ['佚名花卉冊頁（19 世紀）', '佚名花卉册页（19 世纪）'],
  'met-36445': ['東漢《史晨碑》拓本', '东汉《史晨碑》拓本'],
  'met-62500': ['吳哥浮雕拓片', '吴哥浮雕拓片'],
  'met-39654': ['文徵明《拙政園圖》冊頁（1551）', '文徵明《拙政园图》册页（1551）'],
  'met-348799': ['皮拉奈西〈萬神殿〉版畫', '皮拉奈西〈万神殿〉版画'],
  'met-423841': ['德布勒因〈正義〉版畫', '德布勒因〈正义〉版画'],
  'met-716834': ['沃爾帕托〈雅典學院〉版畫（約 1781）', '沃尔帕托〈雅典学院〉版画（约 1781）'],
};

/** 資料圖形的來源：[繁體, 簡體]。 */
const DATA: Record<string, [string, string]> = {
  'data-bright-stars': ['星表：Hipparcos 亮星（d3-celestial，BSD-3-Clause）', '星表：Hipparcos 亮星（d3-celestial，BSD-3-Clause）'],
  'data-natural-earth-land': ['地圖：Natural Earth 陸地資料（公有領域）', '地图：Natural Earth 陆地资料（公有领域）'],
};

/** 這款母版圖像的署名行；沒有外部素材時回傳空陣列。 */
export function creditLines(art: string[] | undefined, sc: boolean): string[] {
  if (!art?.length) return [];
  const pick = (x: [string, string]) => x[sc ? 1 : 0];
  const met = [...new Set(art)].filter((id) => ARTWORKS.some((a) => a.id === id));
  const out: string[] = [];
  if (met.length) {
    const names = met.map((id) => pick(NAMES[id] ?? [ARTWORKS.find((a) => a.id === id)!.title, ARTWORKS.find((a) => a.id === id)!.title]));
    out.push(sc ? `封面图：${names.join('、')}，大都会艺术博物馆藏，公有领域（CC0）` : `封面圖：${names.join('、')}，大都會藝術博物館藏，公有領域（CC0）`);
  }
  for (const id of art) if (DATA[id]) out.push(pick(DATA[id]!));
  return out;
}

/** 測試用：所有登記的署名名稱。 */
export const CREDIT_IDS = [...Object.keys(NAMES), ...Object.keys(DATA)];
