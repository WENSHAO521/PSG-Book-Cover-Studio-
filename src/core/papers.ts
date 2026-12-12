/**
 * 內文印刷用紙：依地區分組的常用紙種、克重與每張紙厚（兩頁）。
 * 紙厚只用於書脊試算，都是常見約值；實際以紙廠規格或印廠打樣為準。
 * 各地克重的寫法不同：中國大陸、韓國、歐洲用 g/m²；台灣用「磅」（約 ×1.31 換算成 g/m²）；
 * 日本用四六判連量 kg（÷0.86 換算）；北美用 lb（text 紙約 ×1.48 換算），印廠也常用 PPI（每英寸頁數）。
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
      // 前九種是舊版就有的紙，代號與厚度不變，舊書稿照常對得上
      { id: 'offset60', label: '60g 雙膠紙', thickness: 0.075, gsm: 60, kind: 'uncoated', shade: 'white' },
      { id: 'offset70', label: '70g 雙膠紙', thickness: 0.085, gsm: 70, kind: 'uncoated', shade: 'white', note: '學術書最常用' },
      { id: 'offset80', label: '80g 雙膠紙', thickness: 0.1, gsm: 80, kind: 'uncoated', shade: 'white' },
      { id: 'offset100', label: '100g 雙膠紙', thickness: 0.12, gsm: 100, kind: 'uncoated', shade: 'white' },
      { id: 'light60', label: '60g 輕型紙', thickness: 0.1, gsm: 60, kind: 'bulky', shade: 'cream' },
      { id: 'light70', label: '70g 輕型紙', thickness: 0.115, gsm: 70, kind: 'bulky', shade: 'cream' },
      { id: 'light80', label: '80g 輕型紙', thickness: 0.13, gsm: 80, kind: 'bulky', shade: 'cream' },
      { id: 'coated105', label: '105g 銅版紙', thickness: 0.09, gsm: 105, kind: 'coated', shade: 'white' },
      { id: 'coated128', label: '128g 銅版紙', thickness: 0.11, gsm: 128, kind: 'coated', shade: 'white' },
      { id: 'cn-cream70', label: '70g 米黃膠版紙', thickness: 0.09, gsm: 70, kind: 'uncoated', shade: 'cream', note: '人文社科書常用，護眼' },
      { id: 'cn-cream80', label: '80g 米黃膠版紙', thickness: 0.105, gsm: 80, kind: 'uncoated', shade: 'cream' },
      { id: 'cn-mengken70', label: '70g 蒙肯紙', thickness: 0.11, gsm: 70, kind: 'bulky', shade: 'cream', note: '進口高松厚書紙' },
      { id: 'cn-matte105', label: '105g 啞粉紙', thickness: 0.1, gsm: 105, kind: 'matte', shade: 'white', note: '圖文書' },
      { id: 'cn-matte128', label: '128g 啞粉紙', thickness: 0.12, gsm: 128, kind: 'matte', shade: 'white' },
      { id: 'cn-coated157', label: '157g 銅版紙', thickness: 0.135, gsm: 157, kind: 'coated', shade: 'white', note: '畫冊、彩頁' },
      { id: 'cn-news55', label: '55g 新聞紙', thickness: 0.08, gsm: 55, kind: 'news', shade: 'natural' },
      { id: 'cn-dict40', label: '40g 字典紙', thickness: 0.045, gsm: 40, kind: 'thin', shade: 'natural', note: '辭書、全集' },
    ],
  },
  {
    id: 'tw', label: '台灣、香港',
    papers: [
      { id: 'tw-wf60', label: '道林紙 60 磅', thickness: 0.1, gsm: 79, kind: 'uncoated', shade: 'white' },
      { id: 'tw-wf70', label: '道林紙 70 磅', thickness: 0.115, gsm: 92, kind: 'uncoated', shade: 'white', note: '一般書籍最常用' },
      { id: 'tw-wf80', label: '道林紙 80 磅', thickness: 0.13, gsm: 105, kind: 'uncoated', shade: 'white' },
      { id: 'tw-cream70', label: '米色道林紙 70 磅', thickness: 0.12, gsm: 92, kind: 'uncoated', shade: 'cream' },
      { id: 'tw-shuzhi70', label: '米色書紙 70 g', thickness: 0.12, gsm: 70, kind: 'bulky', shade: 'cream', note: '輕量書紙，文學、人文書常用' },
      { id: 'tw-huakan100', label: '畫刊紙 100 磅', thickness: 0.12, gsm: 131, kind: 'matte', shade: 'white' },
      { id: 'tw-xuetong120', label: '雪銅紙 120 磅', thickness: 0.14, gsm: 157, kind: 'matte', shade: 'white', note: '彩色圖文書' },
      { id: 'tw-tong100', label: '銅版紙 100 磅', thickness: 0.11, gsm: 131, kind: 'coated', shade: 'white' },
    ],
  },
  {
    id: 'jp', label: '日本（四六判連量）',
    papers: [
      { id: 'jp-joshitsu55', label: '上質紙 55kg', thickness: 0.08, gsm: 64, kind: 'uncoated', shade: 'white' },
      { id: 'jp-joshitsu70', label: '上質紙 70kg', thickness: 0.1, gsm: 81, kind: 'uncoated', shade: 'white' },
      { id: 'jp-joshitsu90', label: '上質紙 90kg', thickness: 0.125, gsm: 105, kind: 'uncoated', shade: 'white' },
      { id: 'jp-shoseki72', label: '書籍用紙 淡クリーム 72kg', thickness: 0.115, gsm: 84, kind: 'uncoated', shade: 'cream', note: '單行本最常用' },
      { id: 'jp-kasadaka68', label: '嵩高書籍用紙 68kg', thickness: 0.135, gsm: 79, kind: 'bulky', shade: 'cream', note: '書顯得厚、手感輕' },
      { id: 'jp-bunko52', label: '文庫用紙 52kg', thickness: 0.075, gsm: 60, kind: 'thin', shade: 'cream', note: '文庫本、新書' },
      { id: 'jp-coat110', label: 'コート紙 110kg', thickness: 0.11, gsm: 128, kind: 'coated', shade: 'white' },
      { id: 'jp-mat90', label: 'マットコート紙 90kg', thickness: 0.1, gsm: 105, kind: 'matte', shade: 'white' },
    ],
  },
  {
    id: 'kr', label: '韓國',
    papers: [
      { id: 'kr-mojo80', label: '모조지 80 g', thickness: 0.1, gsm: 80, kind: 'uncoated', shade: 'white', note: '白色道林' },
      { id: 'kr-mojo100', label: '모조지 100 g', thickness: 0.12, gsm: 100, kind: 'uncoated', shade: 'white' },
      { id: 'kr-mise80', label: '미색 모조지 80 g', thickness: 0.105, gsm: 80, kind: 'uncoated', shade: 'cream', note: '單行本最常用' },
      { id: 'kr-light70', label: '경량지 70 g', thickness: 0.12, gsm: 70, kind: 'bulky', shade: 'cream', note: '輕量書紙' },
      { id: 'kr-light80', label: '경량지 80 g', thickness: 0.135, gsm: 80, kind: 'bulky', shade: 'cream' },
      { id: 'kr-art120', label: '아트지 120 g', thickness: 0.1, gsm: 120, kind: 'coated', shade: 'white' },
      { id: 'kr-snow120', label: '스노우지 120 g', thickness: 0.11, gsm: 120, kind: 'matte', shade: 'white' },
    ],
  },
  {
    id: 'eu', label: '歐洲',
    papers: [
      { id: 'eu-wf80', label: 'Uncoated woodfree 80 g', thickness: 0.1, gsm: 80, kind: 'uncoated', shade: 'white' },
      { id: 'eu-wf90', label: 'Uncoated woodfree 90 g', thickness: 0.11, gsm: 90, kind: 'uncoated', shade: 'white' },
      { id: 'eu-wove80', label: 'Book wove cream 80 g', thickness: 0.12, gsm: 80, kind: 'uncoated', shade: 'cream', note: '學術專著常用（bulk 1.5）' },
      { id: 'eu-bulky70', label: 'High-bulk cream 70 g', thickness: 0.125, gsm: 70, kind: 'bulky', shade: 'cream', note: 'bulk 1.8' },
      { id: 'eu-bulky60', label: 'High-bulk 60 g', thickness: 0.12, gsm: 60, kind: 'bulky', shade: 'natural', note: '平裝小說（bulk 2.0）' },
      { id: 'eu-silk115', label: 'Silk coated 115 g', thickness: 0.105, gsm: 115, kind: 'matte', shade: 'white' },
      { id: 'eu-gloss115', label: 'Gloss coated 115 g', thickness: 0.095, gsm: 115, kind: 'coated', shade: 'white' },
      { id: 'eu-bible40', label: 'Bible paper 40 g', thickness: 0.045, gsm: 40, kind: 'thin', shade: 'natural', note: '聖經紙、全集' },
    ],
  },
  {
    id: 'na', label: '美國、加拿大',
    papers: [
      { id: 'us-offset50', label: '50 lb offset', thickness: 0.1, gsm: 74, kind: 'uncoated', shade: 'white', note: '約 512 PPI' },
      { id: 'us-offset60', label: '60 lb offset', thickness: 0.115, gsm: 89, kind: 'uncoated', shade: 'white', note: '約 444 PPI' },
      { id: 'us-natural50', label: '50 lb natural', thickness: 0.115, gsm: 74, kind: 'uncoated', shade: 'cream', note: '約 440 PPI' },
      { id: 'us-natural55', label: '55 lb natural hi-bulk', thickness: 0.14, gsm: 81, kind: 'bulky', shade: 'cream', note: '約 360 PPI，專著、小說常用' },
      { id: 'us-matte70', label: '70 lb matte text', thickness: 0.09, gsm: 104, kind: 'matte', shade: 'white' },
      { id: 'us-gloss80', label: '80 lb gloss text', thickness: 0.09, gsm: 118, kind: 'coated', shade: 'white', note: '彩色圖文書' },
    ],
  },
];

export const ALL_PAPERS: PaperStock[] = PAPER_GROUPS.flatMap((g) => g.papers);

export const paperById = (id: string | undefined) => (id ? ALL_PAPERS.find((p) => p.id === id) : undefined);

export const paperGroupOf = (id: string) => PAPER_GROUPS.find((g) => g.papers.some((p) => p.id === id));

const sameThickness = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/**
 * 書稿目前用的紙：先看存下的紙種代號（厚度要相符），
 * 舊書稿沒有代號時，依紙厚對到第一種相同厚度的紙；對不到就是自訂紙厚。
 */
export function paperOf(spec: { paper?: string; paperThickness: number }): PaperStock | undefined {
  const byId = paperById(spec.paper);
  if (byId && sameThickness(byId.thickness, spec.paperThickness)) return byId;
  return ALL_PAPERS.find((p) => sameThickness(p.thickness, spec.paperThickness));
}

/** 一行說明：紙面、紙色、克重、每張厚度與備註。 */
export function paperDetail(p: PaperStock): string {
  const parts = [PAPER_KIND_LABEL[p.kind], PAPER_SHADE_LABEL[p.shade], `約 ${p.gsm} g/m²`, `每張約 ${p.thickness} mm`];
  return parts.join('・') + (p.note ? `。${p.note}` : '');
}
