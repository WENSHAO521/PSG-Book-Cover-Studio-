/**
 * 內文印刷用紙：依地區分組的常用紙種、克重與每張紙厚（兩頁）。
 * 紙厚只用於書脊試算。每個數值都有出處（source 欄，完整連結見 docs/paper-thickness.md），
 * 多半取自紙廠技術資料或印廠公布的紙厚表；同名紙各廠差 5–10% 是常態，交印前仍以印廠打樣為準。
 * 各地克重的寫法不同：中國大陸、韓國、歐洲用 g/m²；
 * 台灣用「磅」＝四六版全紙（31×43 吋）一令 500 張的磅數，約 ×1.055 換算成 g/m²（100 磅銅版 ≈ 105 g/m²）；
 * 日本用四六判（788×1091 mm）一千張的連量 kg，÷0.86 換算；北美用 text 紙 lb，約 ×1.48 換算，
 * 印廠常用 PPI（每英寸頁數，一張兩頁）：每張厚度 mm ＝ 25.4 × 2 ÷ PPI。
 */

/** 紙的表面：非塗布、輕型／高松厚、光面塗布、霧面塗布、薄頁、新聞紙。 */
export type PaperKind = 'uncoated' | 'bulky' | 'coated' | 'matte' | 'thin' | 'news';
/** 紙色：白、米白、米黃。 */
export type PaperShade = 'white' | 'natural' | 'cream';

export interface PaperStock {
  /** 存在書稿裡的代號，發布後不要改 */
  id: string;
  /** 當地慣用名稱 */
  label: string;
  /** 每張（兩頁）厚度，毫米 */
  thickness: number;
  /** 約合 g/m² */
  gsm: number;
  kind: PaperKind;
  shade: PaperShade;
  /** 用途或別名 */
  note?: string;
  /** 厚度數據的出處（簡稱；連結見 docs/paper-thickness.md） */
  source: string;
}

export interface PaperGroup {
  id: string;
  label: string;
  papers: PaperStock[];
}

export const PAPER_KIND_LABEL: Record<PaperKind, string> = {
  uncoated: '非塗布',
  bulky: '輕型高松厚',
  coated: '光面塗布',
  matte: '霧面塗布',
  thin: '薄頁',
  news: '新聞紙',
};

export const PAPER_SHADE_LABEL: Record<PaperShade, string> = {
  white: '白色',
  natural: '米白',
  cream: '米黃',
};

export const PAPER_GROUPS: PaperGroup[] = [
  {
    id: 'cn', label: '中國大陸',
    papers: [
      // 前九種是舊版就有的紙，代號不變；厚度有更正的，舊值列在 PREVIOUS_THICKNESS
      { id: 'offset60', label: '60g 雙膠紙', thickness: 0.075, gsm: 60, kind: 'uncoated', shade: 'white', source: 'Arctic Paper Amber Graphic 60 g：76 µm' },
      { id: 'offset70', label: '70g 雙膠紙', thickness: 0.088, gsm: 70, kind: 'uncoated', shade: 'white', note: '學術書最常用', source: '站酷〈書脊厚度的計算方法〉膠版紙 70 g：0.088 mm；Amber Graphic 70 g：89 µm' },
      { id: 'offset80', label: '80g 雙膠紙', thickness: 0.1, gsm: 80, kind: 'uncoated', shade: 'white', source: '站酷〈書脊厚度的計算方法〉膠版紙 80 g：0.100 mm；Amber Graphic 80 g：99 µm' },
      { id: 'offset100', label: '100g 雙膠紙', thickness: 0.12, gsm: 100, kind: 'uncoated', shade: 'white', source: 'Amber Graphic 100 g：122 µm' },
      { id: 'light60', label: '60g 輕型紙', thickness: 0.105, gsm: 60, kind: 'bulky', shade: 'cream', note: '松厚度約 1.75', source: '輕型印刷紙標準：松厚度合格 ≥1.5、優等 ≥1.7，多數樣品 ≥1.7' },
      { id: 'light70', label: '70g 輕型紙', thickness: 0.122, gsm: 70, kind: 'bulky', shade: 'cream', note: '松厚度約 1.75', source: 'Holmen Book Cream 70 g（松厚度 1.8）：122 µm' },
      { id: 'light80', label: '80g 輕型紙', thickness: 0.14, gsm: 80, kind: 'bulky', shade: 'cream', note: '松厚度約 1.75', source: 'Holmen Book Cream 80 g（松厚度 1.8）：140 µm' },
      { id: 'coated105', label: '105g 銅版紙', thickness: 0.09, gsm: 105, kind: 'coated', shade: 'white', source: '印工廠 紙厚對照表 銅版 105 g：0.09–0.10 mm' },
      { id: 'coated128', label: '128g 銅版紙', thickness: 0.11, gsm: 128, kind: 'coated', shade: 'white', source: '印工廠 紙厚對照表 銅版 128 g：0.11–0.13 mm' },
      { id: 'cn-cream70', label: '70g 米黃膠版紙', thickness: 0.09, gsm: 70, kind: 'uncoated', shade: 'cream', note: '人文社科書常用，護眼', source: '米道林 80 g 0.10–0.105 mm（合印數位印刷）依克重換算' },
      { id: 'cn-cream80', label: '80g 米黃膠版紙', thickness: 0.105, gsm: 80, kind: 'uncoated', shade: 'cream', source: '合印數位印刷 米道林 80 g：0.10–0.105 mm' },
      { id: 'cn-mengken70', label: '70g 蒙肯紙', thickness: 0.105, gsm: 70, kind: 'bulky', shade: 'cream', note: '松厚度 1.5；1.8 規格每張約 0.124 mm', source: 'Arctic Paper Munken Print Cream 15，70 g：105 µm' },
      { id: 'cn-matte105', label: '105g 啞粉紙', thickness: 0.1, gsm: 105, kind: 'matte', shade: 'white', note: '圖文書', source: '印工廠 紙厚對照表 啞粉 105 g：0.09–0.11 mm' },
      { id: 'cn-matte128', label: '128g 啞粉紙', thickness: 0.12, gsm: 128, kind: 'matte', shade: 'white', source: '印工廠 紙厚對照表 啞粉 128 g：0.11–0.13 mm；Arctic Silk+ 130 g：125 µm' },
      { id: 'cn-coated157', label: '157g 銅版紙', thickness: 0.135, gsm: 157, kind: 'coated', shade: 'white', note: '畫冊、彩頁', source: '印工廠 紙厚對照表 銅版 157 g：0.13–0.15 mm' },
      { id: 'cn-news55', label: '55g 新聞紙', thickness: 0.075, gsm: 55, kind: 'news', shade: 'natural', source: 'Norske Skog Golbey Nornews：松厚度 1.35' },
      { id: 'cn-dict40', label: '40g 字典紙', thickness: 0.05, gsm: 40, kind: 'thin', shade: 'natural', note: '辭書、全集', source: '站酷〈書脊厚度的計算方法〉字典紙 40 g：0.050 mm' },
    ],
  },
  {
    id: 'tw', label: '台灣、香港',
    papers: [
      { id: 'tw-wf60', label: '道林紙 60 磅', thickness: 0.08, gsm: 63, kind: 'uncoated', shade: 'white', source: '道林 70 磅 9 條（房匠網）依克重換算；Amber Graphic 60 g：76 µm' },
      { id: 'tw-wf70', label: '道林紙 70 磅', thickness: 0.09, gsm: 74, kind: 'uncoated', shade: 'white', note: '一般書籍最常用', source: '房匠網 常見紙張條數表：道林 70 磅 9 條' },
      { id: 'tw-wf80', label: '道林紙 80 磅', thickness: 0.1, gsm: 84, kind: 'uncoated', shade: 'white', source: '房匠網 條數表：道林 80 磅 10 條；麥思印刷：80 g 道林約 10 條' },
      { id: 'tw-cream70', label: '米色道林紙 70 磅', thickness: 0.095, gsm: 74, kind: 'uncoated', shade: 'cream', source: '合印數位印刷 米道林 80 g 0.10–0.105 mm 依克重換算' },
      { id: 'tw-shuzhi70', label: '米色書紙 70 g', thickness: 0.12, gsm: 70, kind: 'bulky', shade: 'cream', note: '輕量書紙，文學、人文書常用', source: 'Holmen Book Cream 70 g（1.8）：122 µm；日本書籍用紙クリーム 62kg：0.120 mm' },
      { id: 'tw-huakan100', label: '畫刊紙 100 磅', thickness: 0.11, gsm: 105, kind: 'matte', shade: 'white', source: '合印數位印刷 劃刊紙 100 g：0.11 mm' },
      { id: 'tw-xuetong120', label: '雪銅紙 120 磅', thickness: 0.12, gsm: 127, kind: 'matte', shade: 'white', note: '彩色圖文書', source: '房匠網 條數表：雪銅 120 磅 12 條' },
      { id: 'tw-tong100', label: '銅版紙（雙銅）100 磅', thickness: 0.08, gsm: 105, kind: 'coated', shade: 'white', source: '房匠網 條數表：特銅 100 磅 8 條；合印數位印刷 雙銅 100 g：0.08 mm' },
    ],
  },
  {
    id: 'jp', label: '日本（四六判連量）',
    papers: [
      { id: 'jp-joshitsu55', label: '上質紙 55kg', thickness: 0.08, gsm: 64, kind: 'uncoated', shade: 'white', source: '上質 70kg 0.10 mm（太陽出版）依連量換算' },
      { id: 'jp-joshitsu70', label: '上質紙 70kg', thickness: 0.1, gsm: 81, kind: 'uncoated', shade: 'white', source: '太陽出版 背幅計算表：上質 70kg 0.10 mm' },
      { id: 'jp-joshitsu90', label: '上質紙 90kg', thickness: 0.12, gsm: 105, kind: 'uncoated', shade: 'white', source: '太陽出版 背幅計算表：上質 90kg 0.12 mm' },
      { id: 'jp-shoseki72', label: '書籍用紙 淡クリーム 72.5kg', thickness: 0.097, gsm: 84, kind: 'uncoated', shade: 'cream', note: '單行本最常用（淡クリームキンマリ等）', source: 'ガップリ 淡クリームキンマリ 72.5kg：84.3 g/m²、0.097 mm' },
      { id: 'jp-kasadaka68', label: '嵩高書籍用紙 73kg', thickness: 0.137, gsm: 85, kind: 'bulky', shade: 'cream', note: '書顯得厚、手感輕（b7バルキー等）', source: 'ガップリ b7バルキー 73kg：85 g/m²、0.137 mm' },
      { id: 'jp-bunko52', label: '文庫用紙 淡クリーム 57kg', thickness: 0.08, gsm: 66, kind: 'thin', shade: 'cream', note: '文庫本、新書', source: '淡クリームキンマリ 57kg：0.080 mm；ライト書籍用紙クリーム 50kg：0.080 mm' },
      { id: 'jp-coat110', label: 'コート紙 110kg', thickness: 0.11, gsm: 128, kind: 'coated', shade: 'white', source: '太陽出版 背幅計算表：コート 110kg 0.11 mm' },
      { id: 'jp-mat90', label: 'マットコート紙 90kg', thickness: 0.107, gsm: 105, kind: 'matte', shade: 'white', source: 'マットコート 110kg 0.13 mm（太陽出版）依連量換算' },
    ],
  },
  {
    id: 'kr', label: '韓國',
    papers: [
      { id: 'kr-mojo80', label: '모조지 80 g', thickness: 0.09, gsm: 80, kind: 'uncoated', shade: 'white', note: '白色道林', source: '프린트올데이 종이 상식・디북 작업가이드：백색 모조 80 g 0.090 mm' },
      { id: 'kr-mojo100', label: '모조지 100 g', thickness: 0.113, gsm: 100, kind: 'uncoated', shade: 'white', source: '프린트올데이：모조 100 g 0.113 mm；디북：0.114 mm' },
      { id: 'kr-mise80', label: '미색 모조지 80 g', thickness: 0.09, gsm: 80, kind: 'uncoated', shade: 'cream', note: '單行本最常用', source: '프린트올데이・디북：미색 모조 80 g 0.090 mm' },
      { id: 'kr-light70', label: '경량지（이라이트）70 g', thickness: 0.115, gsm: 70, kind: 'bulky', shade: 'cream', note: '輕量書紙', source: '프린트올데이：이라이트 70 g 0.115 mm' },
      { id: 'kr-light80', label: '경량지（이라이트）80 g', thickness: 0.13, gsm: 80, kind: 'bulky', shade: 'cream', source: '프린트올데이：이라이트 80 g 0.130 mm' },
      { id: 'kr-art120', label: '아트지 120 g', thickness: 0.097, gsm: 120, kind: 'coated', shade: 'white', source: '디북 작업가이드：아트지 120 g 0.097 mm' },
      { id: 'kr-snow120', label: '스노우지 120 g', thickness: 0.11, gsm: 120, kind: 'matte', shade: 'white', source: '프린트올데이：스노우 120 g 0.109 mm；디북：0.115 mm' },
    ],
  },
  {
    id: 'eu', label: '歐洲',
    papers: [
      { id: 'eu-wf80', label: 'Uncoated woodfree 80 g', thickness: 0.1, gsm: 80, kind: 'uncoated', shade: 'white', source: 'Arctic Paper Amber Graphic 80 g：99 µm' },
      { id: 'eu-wf90', label: 'Uncoated woodfree 90 g', thickness: 0.11, gsm: 90, kind: 'uncoated', shade: 'white', source: 'Arctic Paper Amber Graphic 90 g：110 µm' },
      { id: 'eu-wove80', label: 'Book wove cream 80 g', thickness: 0.12, gsm: 80, kind: 'uncoated', shade: 'cream', note: '學術專著常用（bulk 1.5）', source: 'Arctic Paper Munken Print Cream 15，80 g：120 µm' },
      { id: 'eu-bulky70', label: 'High-bulk cream 70 g', thickness: 0.124, gsm: 70, kind: 'bulky', shade: 'cream', note: 'bulk 1.8', source: 'Munken Print Cream 18，70 g：124 µm；Holmen Book Cream 70 g：122 µm' },
      { id: 'eu-bulky60', label: 'High-bulk 60 g', thickness: 0.116, gsm: 60, kind: 'bulky', shade: 'natural', note: '平裝小說（bulk 2.0）', source: 'Holmen Book Cream 60 g（2.0）：116 µm' },
      { id: 'eu-silk115', label: 'Silk coated 115 g', thickness: 0.107, gsm: 115, kind: 'matte', shade: 'white', source: 'Arctic Paper Arctic Silk+ 115 g：107 µm' },
      { id: 'eu-gloss115', label: 'Gloss coated 115 g', thickness: 0.085, gsm: 115, kind: 'coated', shade: 'white', source: 'Essential Coated Gloss 115 g：85 µm' },
      { id: 'eu-bible40', label: 'Bible paper 40 g', thickness: 0.05, gsm: 40, kind: 'thin', shade: 'natural', note: '聖經紙、全集', source: 'Burgo Opafine 40 g（bulk 1.22）：約 49 µm' },
    ],
  },
  {
    id: 'na', label: '美國、加拿大',
    papers: [
      { id: 'us-offset50', label: '50 lb offset', thickness: 0.1, gsm: 74, kind: 'uncoated', shade: 'white', note: '約 512 PPI', source: 'IngramSpark 紙張規格：50# white 512 PPI' },
      { id: 'us-offset60', label: '60 lb offset', thickness: 0.115, gsm: 89, kind: 'uncoated', shade: 'white', note: '約 444 PPI（同 KDP 白紙）', source: 'Finch 94 Smooth 60 lb：444 PPI；KDP 白紙每頁 0.002252 吋' },
      { id: 'us-natural50', label: '50 lb natural', thickness: 0.115, gsm: 74, kind: 'uncoated', shade: 'cream', note: '約 444 PPI', source: 'IngramSpark 紙張規格：Crème 50# 444 PPI' },
      { id: 'us-natural55', label: '55 lb natural hi-bulk', thickness: 0.14, gsm: 81, kind: 'bulky', shade: 'cream', note: '約 360 PPI，專著、小說常用', source: 'Finch Pub Book 55 lb Antique Natural：360 PPI' },
      { id: 'us-matte70', label: '70 lb matte text', thickness: 0.097, gsm: 104, kind: 'matte', shade: 'white', source: 'Sappi Flo Matte 70 lb text：0.0038 吋' },
      { id: 'us-gloss80', label: '80 lb gloss text', thickness: 0.09, gsm: 118, kind: 'coated', shade: 'white', note: '彩色圖文書', source: 'Sappi Flo Gloss 80 lb text：0.0035 吋' },
    ],
  },
];

/**
 * 依紙廠資料更正前的每張厚度（只列有改的紙）。舊書稿存的是這些值時，
 * 仍認得原來選的紙，並提示改用新數據；不會自動改動書稿的書脊。
 */
export const PREVIOUS_THICKNESS: Readonly<Record<string, number>> = {
  offset70: 0.085, light60: 0.1, light70: 0.115, light80: 0.13,
  'cn-mengken70': 0.11, 'cn-news55': 0.08, 'cn-dict40': 0.045,
  'tw-wf60': 0.1, 'tw-wf70': 0.115, 'tw-wf80': 0.13, 'tw-cream70': 0.12, 'tw-huakan100': 0.12, 'tw-xuetong120': 0.14, 'tw-tong100': 0.11,
  'jp-joshitsu90': 0.125, 'jp-shoseki72': 0.115, 'jp-kasadaka68': 0.135, 'jp-bunko52': 0.075, 'jp-mat90': 0.1,
  'kr-mojo80': 0.1, 'kr-mojo100': 0.12, 'kr-mise80': 0.105, 'kr-light70': 0.12, 'kr-light80': 0.135, 'kr-art120': 0.1,
  'eu-bulky70': 0.125, 'eu-bulky60': 0.12, 'eu-silk115': 0.105, 'eu-gloss115': 0.095, 'eu-bible40': 0.045,
  'us-matte70': 0.09,
};

/** 最早九種紙當時的順序與厚度：沒有紙種代號的舊書稿依此對應原來選的紙。 */
const ORIGINAL_NINE: readonly [string, number][] = [
  ['offset60', 0.075], ['offset70', 0.085], ['offset80', 0.1], ['offset100', 0.12],
  ['light60', 0.1], ['light70', 0.115], ['light80', 0.13], ['coated105', 0.09], ['coated128', 0.11],
];

export const ALL_PAPERS: PaperStock[] = PAPER_GROUPS.flatMap((g) => g.papers);

/** 使用者手動填了紙厚（不是選紙帶入）時存的紙種代號；有這個標記就不當成舊書稿去推測紙種。 */
export const CUSTOM_PAPER = 'custom';

export const paperById = (id: string | undefined) => (id ? ALL_PAPERS.find((p) => p.id === id) : undefined);

export const paperGroupOf = (id: string) => PAPER_GROUPS.find((g) => g.papers.some((p) => p.id === id));

const sameThickness = (a: number, b: number) => Math.abs(a - b) < 1e-6;

export interface PaperMatch {
  paper: PaperStock;
  /** 書稿存的是更正前的舊厚度 */
  outdated: boolean;
}

/**
 * 書稿目前用的紙：先看存下的紙種代號（厚度要相符，或是更正前的舊厚度），
 * 舊書稿沒有代號時，先依最早九種紙當時的厚度對應，再依現行紙厚對到第一種相同厚度的紙；
 * 手動填的紙厚（CUSTOM_PAPER）一律是自訂紙厚，不會被當成舊數據；都對不到也是自訂紙厚。
 */
export function paperMatchOf(spec: { paper?: string; paperThickness: number }): PaperMatch | undefined {
  const t = spec.paperThickness;
  const byId = paperById(spec.paper);
  if (byId) {
    if (sameThickness(byId.thickness, t)) return { paper: byId, outdated: false };
    const prev = PREVIOUS_THICKNESS[byId.id];
    if (prev !== undefined && sameThickness(prev, t)) return { paper: byId, outdated: true };
  }
  // 使用者自己填的紙厚：照實當自訂，不猜紙種、不提示舊數據
  if (spec.paper === CUSTOM_PAPER) return undefined;
  if (!spec.paper) {
    const legacy = ORIGINAL_NINE.find(([, old]) => sameThickness(old, t));
    const p = legacy && paperById(legacy[0]);
    if (p) return { paper: p, outdated: !sameThickness(p.thickness, t) };
  }
  const cur = ALL_PAPERS.find((p) => sameThickness(p.thickness, t));
  return cur ? { paper: cur, outdated: false } : undefined;
}

export const paperOf = (spec: { paper?: string; paperThickness: number }): PaperStock | undefined => paperMatchOf(spec)?.paper;

/** 書稿的紙厚是舊數據時，回傳紙種與新舊厚度；否則 null。 */
export function outdatedPaper(spec: { paper?: string; paperThickness: number }): { paper: PaperStock; old: number; current: number } | null {
  const m = paperMatchOf(spec);
  return m?.outdated ? { paper: m.paper, old: spec.paperThickness, current: m.paper.thickness } : null;
}

/** 一行說明：紙面、紙色、克重、每張厚度、備註與數據出處。 */
export function paperDetail(p: PaperStock): string {
  const parts = [PAPER_KIND_LABEL[p.kind], PAPER_SHADE_LABEL[p.shade], `約 ${p.gsm} g/m²`, `每張約 ${p.thickness} mm`];
  return parts.join('・') + (p.note ? `。${p.note}` : '') + `。數據：${p.source}`;
}
