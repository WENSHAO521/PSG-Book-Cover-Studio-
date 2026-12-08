import type { ColophonLayout, Project } from './types';

/**
 * 版權頁資訊輸出模式與欄位顯示（版權頁智能精簡）。
 *
 * 只決定「印出哪些欄位、怎樣合併」，不改動任何書目或權利資料：內部資料永遠完整保存，
 * 隱藏的欄位仍留在書稿、ONIX、EPUB 與品質檢查裡。版權聲明（notice）不在可隱藏之列。
 */

export type ColophonDetail = 'compact' | 'standard' | 'detailed';

export const COLOPHON_DETAILS: { id: ColophonDetail; label: string; note: string }[] = [
  { id: 'compact', label: '精簡版', note: '只印公開發行必需的項目；原版資訊合成一行，製作與物理規格收起（內部資料不刪除）。' },
  { id: 'standard', label: '標準版', note: '全部項目，重複資訊合併：原著初版一行、底本與版本一行、版次印次一行。' },
  { id: 'detailed', label: '詳細版', note: '每個項目獨立一行，不做合併（版權聲明的重複句仍會去除）。' },
];

/** 版權頁欄位（可獨立顯示或隱藏）。 */
export const COLOPHON_FIELD_GROUPS = [
  { id: 'head', label: '書名', fields: [['title', '書名'], ['series', '叢書']] },
  { id: 'credits', label: '署名與製作', fields: [['credits', '署名（著者、整理者…）'], ['editor', '責任編輯'], ['designer', '封面設計']] },
  { id: 'publishing', label: '出版', fields: [['publisher', '出版發行'], ['imprint', '出版品牌'], ['place', '出版地'], ['date', '出版年月'], ['publisherAddress', '出版者地址'], ['publisherEmail', '出版者電郵'], ['firstPublishedPlace', '首次出版地'], ['website', '網址'], ['printer', '印刷'], ['printingPlace', '印刷地']] },
  {
    id: 'original', label: '原版與版本', fields: [
      ['originalTitle', '原著書名'], ['originalAuthor', '原著作者'], ['originalLanguage', '原著語言'], ['originalPublished', '原著初版日期'],
      ['originalPlace', '原出版地'], ['originalPublisher', '原出版者'], ['originalEdition', '原著版次'],
      ['baseText', '整理底本'], ['collated', '參校版本'], ['history', '版本記錄'], ['editionType', '出版類型'], ['editionYear', '本版年份'],
    ],
  },
  {
    id: 'physical', label: '規格', fields: [
      ['size', '成品尺寸'], ['format', '開本'], ['pages', '頁數'], ['sheets', '印張'], ['setSheets', '全套印張'],
      ['words', '字數'], ['setWords', '全套字數'], ['binding', '裝幀形式'], ['edition', '版次'], ['printing', '印次'], ['printRun', '印數'],
    ],
  },
  { id: 'identifiers', label: '書號與定價', fields: [['isbn', '書號'], ['price', '定價'], ['setIsbn', '全套書號'], ['setPrice', '全套定價']] },
] as const;

export type ColophonFieldKey = (typeof COLOPHON_FIELD_GROUPS)[number]['fields'][number][0];
export const COLOPHON_FIELD_KEYS: ColophonFieldKey[] = COLOPHON_FIELD_GROUPS.flatMap((g) => g.fields.map(([k]) => k as ColophonFieldKey));
export const fieldLabel = (key: string): string => {
  for (const g of COLOPHON_FIELD_GROUPS) for (const [k, l] of g.fields) if (k === key) return l;
  return key;
};

export type FieldVisibility = 'show' | 'hide';

/** 任何模式都不自動收起的項目（出版者識別、責任者、版次、書號與定價）。 */
const ESSENTIAL: ColophonFieldKey[] = ['title', 'credits', 'publisher', 'date', 'edition', 'printing', 'isbn', 'price', 'setIsbn', 'setPrice', 'originalTitle', 'originalAuthor', 'originalPublished'];
/**
 * 中國內地出版：依 GB/T 12450《圖書書名頁》版本記錄常見項目，另加印刷者、開本、印張、字數。
 * 這是排版預設，不是法律意見；使用者手動隱藏時會提示。
 */
const ESSENTIAL_CN: ColophonFieldKey[] = ['printer', 'size', 'format', 'sheets', 'words', 'setWords'];

/** 精簡版自動收起的項目（使用者可逐項改為「顯示」）。 */
const COMPACT_HIDDEN: ColophonFieldKey[] = [
  'editor', 'designer', 'imprint', 'website', 'publisherAddress', 'publisherEmail', 'firstPublishedPlace', 'printer', 'printingPlace', 'printRun', 'binding', 'place', 'originalLanguage', 'collated', 'history', 'editionType', 'editionYear',
  'size', 'format', 'pages', 'sheets', 'setSheets', 'words', 'setWords',
];

export const essentialFields = (p: Project): Set<ColophonFieldKey> =>
  new Set([...ESSENTIAL, ...(p.content.colophon.jurisdiction === 'CN' ? ESSENTIAL_CN : [])]);

export const detailOf = (layout: ColophonLayout): ColophonDetail => layout.detail ?? 'standard';

export interface ColophonPresentation {
  detail: ColophonDetail;
  /** 合併重複資訊（標準版、精簡版；詳細版在溢出處理時才合併） */
  merge: boolean;
  visible: (key: ColophonFieldKey) => boolean;
}

/** 依輸出模式、逐欄設定與法域，決定哪些欄位印出。forceMerge：溢出處理的第一步。 */
export function presentation(p: Project, forceMerge = false): ColophonPresentation {
  const layout = p.content.colophon.layout;
  const detail = detailOf(layout);
  const essential = essentialFields(p);
  const own = layout.fields ?? {};
  return {
    detail,
    merge: forceMerge || detail !== 'detailed',
    visible: (key) => {
      const v = own[key];
      if (v === 'show') return true;
      if (v === 'hide') return false;
      return !(detail === 'compact' && COMPACT_HIDDEN.includes(key) && !essential.has(key));
    },
  };
}

/** 使用者手動隱藏的必要項目（提示，不阻擋）。 */
export function hiddenEssentials(p: Project): ColophonFieldKey[] {
  const own = p.content.colophon.layout.fields ?? {};
  return [...essentialFields(p)].filter((k) => own[k] === 'hide');
}

export const parseFieldVisibility = (v: unknown): Partial<Record<ColophonFieldKey, FieldVisibility>> | undefined => {
  if (!v || typeof v !== 'object') return undefined;
  const out: Partial<Record<ColophonFieldKey, FieldVisibility>> = {};
  for (const k of COLOPHON_FIELD_KEYS) {
    const x = (v as Record<string, unknown>)[k];
    if (x === 'show' || x === 'hide') out[k] = x;
  }
  return Object.keys(out).length ? out : undefined;
};

/** 自動版面適配的可讀性下限。 */
export const FIT_LIMITS = { minFontSize: 6.5, minLeading: 1.3, minGapScale: 0.4 } as const;
