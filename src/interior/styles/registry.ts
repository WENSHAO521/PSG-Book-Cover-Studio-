import type { EditorialStylePreset, PropDef, StyleKind } from './types';
import { MASTER } from './types';

/**
 * 樣式註冊中心：所有內建子樣式的唯一清單。ID 一經發佈就不再改動；舊版設定經 legacy 對應到這裡。
 * 只登錄真的能排出來的樣式；後續階段的樣式在實作時才加入，不放佔位項目。
 */

export const KIND_LABEL: Record<StyleKind, string> = {
  part: '編首頁', chapter: '章首頁', section: '節標題', subhead: '次級標題', toc: '目錄', matter: '特殊頁面',
  running: '頁眉頁腳', numbering: '編號', paragraph: '段落樣式', character: '字元樣式', object: '圖表與物件',
};

/** 各類子樣式共有的屬性與系統預設值（最底層）。 */
export const KIND_PROPS: Partial<Record<StyleKind, Record<string, PropDef>>> = {
  part: {
    align: { type: 'enum', default: 'center', options: ['start', 'center', 'end'], label: '標題對齊' },
    top: { type: 'number', default: 33, min: 5, max: 80, unit: '%', label: '標題起始位置（版心高）' },
    rule: { type: 'bool', default: true, label: '分隔線' },
    folio: { type: 'bool', default: false, label: '印頁碼' },
  },
  chapter: {
    align: { type: 'enum', default: 'center', options: ['start', 'center', 'end'], label: '標題對齊' },
    top: { type: 'number', default: 28, min: 5, max: 85, unit: '%', label: '標題起始位置（頁高）' },
    rule: { type: 'bool', default: true, label: '分隔線' },
    image: { type: 'enum', default: 'top', options: ['top', 'bottom', 'side', 'background'], label: '圖片位置' },
  },
};

const P = (p: EditorialStylePreset) => p;

/** Phase 1：把既有的編首頁版式與通用章首構圖登錄成正式 ID（外觀不變，只是有了穩定 ID 與繼承）。 */
export const PRESETS: EditorialStylePreset[] = [
  P({ id: 'PART-01', kind: 'part', schema: 1, name: { 'zh-Hant': '典序', 'zh-Hans': '典序', en: 'Classic' }, design: '經典學術式：編名置中於版心三分之一處', suits: ['學術專著', '研究報告'], recommended: ['psg-cn-gb', 'psg-tw-wenku', 'psg-uk-penguin'], defaults: { align: 'center', top: 33 }, legacy: [{ field: 'partStyle', value: 'center' }] }),
  P({ id: 'PART-02', kind: 'part', schema: 1, name: { 'zh-Hant': '開卷', 'zh-Hans': '开卷', en: 'Open' }, design: '大留白獨立首頁：編名貼近天頭，其下整頁留白', suits: ['人文', '文學'], recommended: ['psg-fr-gallimard', 'psg-se-nordic'], defaults: { align: 'center', top: 8 }, legacy: [{ field: 'partStyle', value: 'top' }] }),
  P({ id: 'PART-03', kind: 'part', schema: 1, name: { 'zh-Hant': '經緯', 'zh-Hans': '经纬', en: 'Grid' }, design: '現代網格式：編名佔上半頁，以細線分隔，編首語接排在下半頁', suits: ['社會科學', '教材'], recommended: ['psg-ch-swiss', 'psg-us-chicago'], defaults: { align: 'center', top: 12 }, legacy: [{ field: 'partStyle', value: 'half' }] }),
  P({ id: 'PART-05', kind: 'part', schema: 1, name: { 'zh-Hant': '界域', 'zh-Hans': '界域', en: 'Numeral' }, design: '大型數字式：超大編號壓在編名之上，靠左', suits: ['教材', '知識讀本'], recommended: ['psg-de-bauhaus', 'psg-ch-swiss'], defaults: { align: 'start', top: 22, rule: false }, legacy: [{ field: 'partStyle', value: 'number' }] }),
  P({ id: 'PART-08', kind: 'part', schema: 1, name: { 'zh-Hant': '星序', 'zh-Hans': '星序', en: 'Offset' }, design: '現代非對稱式：編名靠左，下接通欄長線', suits: ['設計', '跨學科'], recommended: ['psg-us-chicago', 'psg-kr-essay'], defaults: { align: 'start', top: 32 }, legacy: [{ field: 'partStyle', value: 'left' }] }),

  P({ id: 'CH-01', kind: 'chapter', schema: 1, name: { 'zh-Hant': '文衡', 'zh-Hans': '文衡', en: 'Wenheng' }, design: '經典學術居中式', suits: ['學術專著'], recommended: ['psg-cn-gb', 'psg-tw-wenku'], defaults: { align: 'center', top: 30 }, limits: { vertical: '直排書沿用母版直排章首' }, legacy: [{ field: 'chapterStyle.kind', value: 'center' }] }),
  P({ id: 'CH-03', kind: 'chapter', schema: 1, name: { 'zh-Hant': '數章', 'zh-Hans': '数章', en: 'Numeral' }, design: '大型數字式', suits: ['教材', '知識讀本'], recommended: ['psg-de-bauhaus', 'psg-ch-swiss'], defaults: { align: 'start', top: 24, rule: false }, limits: { vertical: '直排書沿用母版直排章首' }, legacy: [{ field: 'chapterStyle.kind', value: 'number' }] }),
  P({ id: 'CH-04', kind: 'chapter', schema: 1, name: { 'zh-Hant': '分野', 'zh-Hans': '分野', en: 'Rule' }, design: '橫線分隔式：章名靠左，下接分隔線', suits: ['社會科學', '研究報告'], recommended: ['psg-us-chicago', 'psg-uk-penguin'], defaults: { align: 'start', top: 28 }, limits: { vertical: '直排書沿用母版直排章首' }, legacy: [{ field: 'chapterStyle.kind', value: 'left' }] }),
  P({ id: 'CH-07', kind: 'chapter', schema: 1, name: { 'zh-Hant': '界標', 'zh-Hans': '界标', en: 'Tab' }, design: '側邊標記式：切口色帶印章號，章首獨佔一頁', suits: ['教材', '工具書'], recommended: ['psg-se-nordic', 'psg-kr-essay'], defaults: { align: 'start', top: 34 }, limits: { vertical: '直排書沿用母版直排章首' }, legacy: [{ field: 'chapterStyle.kind', value: 'band' }] }),
  P({ id: 'CH-11', kind: 'chapter', schema: 1, name: { 'zh-Hant': '映章', 'zh-Hans': '映章', en: 'Image' }, design: '圖文融合式：章首圖片在上、下、側邊或滿版底圖', suits: ['圖文書', '藝術'], recommended: ['psg-kr-essay', 'psg-fr-gallimard'], defaults: { align: 'start', top: 50, image: 'top' }, limits: { vertical: '直排書沿用母版直排章首' },
    legacy: [{ field: 'chapterStyle.kind', value: 'image-top' }, { field: 'chapterStyle.kind', value: 'image-bottom' }, { field: 'chapterStyle.kind', value: 'image-side' }, { field: 'chapterStyle.kind', value: 'background' }] }),
];

const BY_ID = new Map(PRESETS.map((p) => [p.id, p]));
export const presetById = (id: string) => BY_ID.get(id);
export const presetsOf = (kind: StyleKind) => PRESETS.filter((p) => p.kind === kind);
export const isKnownPreset = (kind: StyleKind, id: string) => id === MASTER || BY_ID.get(id)?.kind === kind;

/** 舊版設定值 → 新樣式 ID。 */
export function legacyPreset(field: string, value: string): string | undefined {
  return PRESETS.find((p) => p.legacy?.some((l) => l.field === field && l.value === value))?.id;
}

/** 新樣式 ID → 舊版設定值（寫回舊欄位，讓舊程式路徑與舊版網站仍能讀）。 */
export function legacyValue(id: string, field: string): string | undefined {
  return presetById(id)?.legacy?.find((l) => l.field === field)?.value;
}
