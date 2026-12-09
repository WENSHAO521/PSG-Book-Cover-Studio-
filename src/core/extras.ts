import { FIT_LIMITS, parseFieldVisibility } from './colophonFields';
import type { CatalogMode, Colophon, ColophonLayout, CopyrightSettings, CreativeCommons, PublicationLanguage, CoverArt, CoverImage, ImagePlacement, QrSettings, SpineArt, SpineArtSource, TextureId } from './types';

import { ALL_LANGUAGES, languageLabel } from './languages';
import { COLOPHON_TYPE_TEMPLATES } from './colophonTerms';
import { DEFAULT_COLOPHON_MASTER, colophonMasterOf } from './colophonMasters';
import { COLOPHON_ALIGNMENTS, colophonAlignmentOf } from './colophonAlignment';
import { normalizePublicationType, parseRightsRecords } from './rights';
import { parseIsbnAssignments } from './isbn';
import { parseLegacyBackup } from './legacyRights';
import { COLOPHON_TEMPLATES, emptySupplementalRight, JURISDICTION_CHOICES, RIGHTS_MEDIA, supplementalRightReady, SUPPLEMENTAL_RIGHTS } from './publishingRules';

/** 書稿的延伸設定：封面圖片與底紋、套書書脊連圖、封底 QR Code、版權頁。 */

export const TEXTURES: { id: TextureId; label: string }[] = [
  { id: 'none', label: '無' },
  { id: 'paper', label: '紙紋' },
  { id: 'linen', label: '布紋' },
  { id: 'kraft', label: '牛皮紙' },
  { id: 'grid', label: '細格' },
  { id: 'dots', label: '網點' },
  { id: 'hatch', label: '斜線' },
  { id: 'waves', label: '水波' },
  { id: 'cloud', label: '雲紋' },
];

export const PLACEMENTS: { id: ImagePlacement; label: string }[] = [
  { id: 'front', label: '封面滿版' },
  { id: 'frontTop', label: '封面上半' },
  { id: 'frontBottom', label: '封面下半' },
  { id: 'spread', label: '整張展開疊印' },
];

export const SPINE_SOURCES: { id: SpineArtSource; label: string }[] = [
  { id: 'none', label: '不使用' },
  { id: 'gradient', label: '漸層' },
  { id: 'mountains', label: '山巒' },
  { id: 'waves', label: '海浪' },
  { id: 'image', label: '上傳長圖' },
];

/** 上傳圖片的長邊上限：170 mm 封面在 300 ppi 約需 2000 px，展開圖約 6300 px。 */
export const MAX_IMAGE_EDGE = 7000;
/** 單張圖片 data URL 的大小上限（約 12 MB），避免瀏覽器儲存空間被吃滿。 */
export const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

export const defaultArt = (): CoverArt => ({ image: null, placement: 'front', opacity: 100, focusY: 50, texture: 'none', textureStrength: 50 });
export const defaultSpineArt = (): SpineArt => ({ source: 'none', image: null, opacity: 100 });
export const defaultQr = (url = ''): QrSettings => ({ show: false, url, caption: '掃碼瞭解本書' });

/** 版權頁可選語言：統一語言登記表（核心 7 種＋實驗性擴展語言）。 */
export const PUBLICATION_LANGUAGES: { id: PublicationLanguage; label: string }[] = ALL_LANGUAGES.map((id) => ({ id, label: languageLabel(id) }));

export const CATALOG_MODES = [
  { id: 'publisher', label: '出版者編目' }, { id: 'official', label: '官方 CIP' },
  { id: 'custom', label: '自訂編目' }, { id: 'none', label: '不顯示' },
] satisfies { id: CatalogMode; label: string }[];

export const CC_LICENSES: CreativeCommons[] = ['BY', 'BY-SA', 'BY-ND', 'BY-NC', 'BY-NC-SA', 'BY-NC-ND', 'CC0'];

export const COLOPHON_LAYOUT_RANGE = {
  fontSize: [7, 16], leading: [1, 3], paragraphGap: [0, 10],
  marginTop: [0, 70], marginSide: [0, 70], marginBottom: [0, 70],
} as const;

export const defaultColophonLayout = (): ColophonLayout => ({
  master: DEFAULT_COLOPHON_MASTER, template: 'hong-kong', fontSize: 9, leading: 1.55, paragraphGap: 2, marginTop: 20,
  marginSide: 18, marginBottom: 24, rules: true, markTone: 'mono',
});

export const defaultRights = (): CopyrightSettings => ({
  mode: 'reserved', workConfirmed: false, editionConfirmed: false, licenseConfirmed: false, workYear: '', workHolder: '', editionYear: '', editionHolder: '',
  editionUsesPublisher: false, publisher: '', url: '', cc: 'BY-NC-ND',
});

export const defaultColophon = (sample = false): Colophon => ({
  jurisdiction: 'HK', imprint: '', publisherAddress: '', publisherEmail: '', firstPublishedPlace: '', printingPlace: '', distributionMarkets: '', contractLaw: '', isbnAgency: '',
  language: 'zh-Hans',
  catalog: { mode: 'publisher', confirmed: false, text: '', customText: '', customTitle: '', agency: '', source: '' },
  rights: defaultRights(),
  layout: { ...defaultColophonLayout(), autoJurisdictionTemplate: true },
  place: '香港',
  date: sample ? '2026.1' : '',
  clc: sample ? 'D601' : '',
  subjects: sample ? ['发展战略—研究—中国', '经济政策—研究—中国'] : [],
  cipNumber: '',
  editor: '',
  designer: sample ? '全景印務' : '',
  printer: '',
  mark: true,
  sheetsPerSheet: 16,
  wordCount: '',
  edition: sample ? '2026 年 1 月第 1 版' : '',
  printing: sample ? '2026 年 1 月第 1 次印刷' : '',
  notice: '',
});

// ---------- 讀檔驗證 ----------
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, fb = '') => (typeof v === 'string' ? v : fb);
const num = (v: unknown, fb: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fb);
const pick = <T extends string>(v: unknown, list: { id: T }[], fb: T): T => (list.some((x) => x.id === v) ? (v as T) : fb);

/** 只接受點陣圖 data URL，擋掉 SVG 與外部網址（避免載入外部資源或執行腳本）。 */
const IMAGE_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
export function parseImage(v: unknown): CoverImage | null {
  if (!isObj(v) || typeof v.src !== 'string' || !IMAGE_URL.test(v.src) || v.src.length > MAX_IMAGE_BYTES * 1.4) return null;
  const img: CoverImage = { src: v.src, width: num(v.width, 1, 1, 20000), height: num(v.height, 1, 1, 20000) };
  if (isObj(v.original) && typeof v.original.hash === 'string' && /^[a-f0-9]{64}$/.test(v.original.hash) && typeof v.original.name === 'string') {
    img.original = { hash: v.original.hash, name: v.original.name };
  }
  if (typeof v.bottomLuma === 'number' && v.bottomLuma >= 0 && v.bottomLuma <= 1) img.bottomLuma = v.bottomLuma;
  return img;
}

export function parseArt(v: unknown): CoverArt {
  const d = defaultArt();
  if (!isObj(v)) return d;
  return {
    image: parseImage(v.image),
    placement: pick(v.placement, PLACEMENTS, d.placement),
    opacity: num(v.opacity, d.opacity, 0, 100),
    focusY: num(v.focusY, d.focusY, 0, 100),
    texture: pick(v.texture, TEXTURES, d.texture),
    textureStrength: num(v.textureStrength, d.textureStrength, 0, 100),
  };
}

export function parseSpineArt(v: unknown): SpineArt {
  const d = defaultSpineArt();
  if (!isObj(v)) return d;
  const image = parseImage(v.image);
  const source = pick(v.source, SPINE_SOURCES, d.source);
  return { source: source === 'image' && !image ? 'none' : source, image, opacity: num(v.opacity, d.opacity, 0, 100) };
}

export function parseQr(v: unknown, fbUrl: string): QrSettings {
  const d = defaultQr(fbUrl);
  if (!isObj(v)) return d;
  return { show: v.show === true, url: str(v.url, d.url).slice(0, 300), caption: str(v.caption, d.caption) };
}

function parseSupplementalRights(value: unknown) {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.filter(isObj).flatMap((record) => {
    const id = str(record.id).trim();
    if (!id || ids.has(id)) return [];
    ids.add(id);
    const right = emptySupplementalRight(id);
    right.type = pick(record.type, [...SUPPLEMENTAL_RIGHTS], right.type);
    right.medium = pick(record.medium, [...RIGHTS_MEDIA], right.medium);
    for (const key of ['subject', 'holder', 'basis', 'territory', 'language', 'start', 'end', 'publicText'] as const) right[key] = str(record[key]);
    right.grant = record.grant === 'non-exclusive' || record.grant === 'exclusive' ? record.grant : 'unspecified';
    right.sublicense = record.sublicense === true;
    const target = record.target;
    if (isObj(target) && (target.kind === 'chapter' || target.kind === 'image') && str(target.id).trim()) {
      right.target = { kind: target.kind, id: str(target.id).trim() };
    }
    right.confirmed = record.confirmed === true && supplementalRightReady(right);
    return [right];
  });
}

export function parseColophon(v: unknown, legacyLanguage: PublicationLanguage = 'zh-Hans'): Colophon {
  const d = defaultColophon();
  if (!isObj(v)) return d;
  const catalog = isObj(v.catalog) ? v.catalog : {};
  const rights = isObj(v.rights) ? v.rights : {};
  const layout = isObj(v.layout) ? v.layout : {};
  const cipNumber = str(v.cipNumber);
  const notice = str(v.notice);
  const number = (key: keyof typeof COLOPHON_LAYOUT_RANGE) => {
    const [min, max] = COLOPHON_LAYOUT_RANGE[key];
    return num(layout[key], d.layout[key], min, max);
  };
  return {
    jurisdiction: pick(v.jurisdiction, [...JURISDICTION_CHOICES], 'legacy'),
    imprint: str(v.imprint),
    publisherAddress: str(v.publisherAddress),
    publisherEmail: str(v.publisherEmail),
    firstPublishedPlace: str(v.firstPublishedPlace),
    printingPlace: str(v.printingPlace),
    distributionMarkets: str(v.distributionMarkets),
    contractLaw: str(v.contractLaw),
    isbnAgency: str(v.isbnAgency),
    ...(parseIsbnAssignments(v.isbnRecords) ? { isbnRecords: parseIsbnAssignments(v.isbnRecords)! } : {}),
    language: pick(v.language, PUBLICATION_LANGUAGES, legacyLanguage),
    ...(typeof v.followBook === 'boolean' ? { followBook: v.followBook } : {}),
    ...(PUBLICATION_LANGUAGES.some((l) => l.id === v.language2) ? { language2: v.language2 as PublicationLanguage } : {}),
    ...(v.bilingual === 'stack' || v.bilingual === 'columns' || v.bilingual === 'pages' ? { bilingual: v.bilingual } : {}),
    ...(PUBLICATION_LANGUAGES.some((l) => l.id === v.metadataLanguage) ? { metadataLanguage: v.metadataLanguage as PublicationLanguage } : {}),
    catalog: {
      mode: pick(catalog.mode, CATALOG_MODES, cipNumber.trim() ? 'official' : d.catalog.mode),
      confirmed: catalog.confirmed === true,
      text: str(catalog.text),
      customText: str(catalog.customText, catalog.mode === 'custom' ? str(catalog.text) : ''),
      customTitle: str(catalog.customTitle),
      agency: str(catalog.agency),
      source: str(catalog.source),
    },
    rights: {
      ...(Array.isArray(rights.supplemental) ? { supplemental: parseSupplementalRights(rights.supplemental) } : {}),
      ...(Array.isArray(rights.records) ? { records: parseRightsRecords(rights.records) } : {}),
      ...(normalizePublicationType(rights.publicationType) ? { publicationType: normalizePublicationType(rights.publicationType)! } : {}),
      mode: rights.mode === 'records' || rights.mode === 'cc' || rights.mode === 'reserved' || rights.mode === 'custom' ? rights.mode : typeof v.notice === 'string' ? 'custom' : d.rights.mode,
      workConfirmed: rights.workConfirmed === true,
      editionConfirmed: rights.editionConfirmed === true,
      licenseConfirmed: rights.licenseConfirmed === true,
      workYear: str(rights.workYear),
      workHolder: str(rights.workHolder),
      editionYear: str(rights.editionYear),
      editionHolder: str(rights.editionHolder),
      editionUsesPublisher: rights.editionUsesPublisher === true,
      ...(rights.editionPdfConfirmed === true ? { editionPdfConfirmed: true } : {}),
      ...(rights.legacyDisabled === true ? { legacyDisabled: true } : {}),
      ...(parseLegacyBackup(rights.legacyBackup) ? { legacyBackup: parseLegacyBackup(rights.legacyBackup)! } : {}),
      publisher: str(rights.publisher),
      url: str(rights.url),
      cc: CC_LICENSES.find((id) => id === rights.cc) ?? d.rights.cc,
    },
    layout: {
      master: colophonMasterOf(layout.master).id,
      ...(COLOPHON_ALIGNMENTS.some(a => a.id === layout.alignment) ? { alignment: colophonAlignmentOf(layout.alignment) } : {}),
      template: COLOPHON_TEMPLATES.find(({ id }) => id === layout.template)?.id ?? d.layout.template,
      ...(typeof layout.autoJurisdictionTemplate === 'boolean' ? { autoJurisdictionTemplate: layout.autoJurisdictionTemplate } : {}),
      fontSize: number('fontSize'), leading: number('leading'), paragraphGap: number('paragraphGap'),
      marginTop: number('marginTop'), marginSide: number('marginSide'), marginBottom: number('marginBottom'),
      rules: layout.rules !== false, markTone: layout.markTone === 'color' ? 'color' : 'mono',
      ...(COLOPHON_TYPE_TEMPLATES.some((t) => t.id === layout.typeTemplate) ? { typeTemplate: layout.typeTemplate as Colophon['layout']['typeTemplate'] } : {}),
      ...(layout.detail === 'compact' || layout.detail === 'standard' || layout.detail === 'detailed' ? { detail: layout.detail } : {}),
      ...(parseFieldVisibility(layout.fields) ? { fields: parseFieldVisibility(layout.fields)! } : {}),
      ...(typeof layout.blockGap === 'number' && Number.isFinite(layout.blockGap) ? { blockGap: Math.min(10, Math.max(0, layout.blockGap)) } : {}),
      ...(typeof layout.fieldGap === 'number' && Number.isFinite(layout.fieldGap) ? { fieldGap: Math.min(5, Math.max(0, layout.fieldGap)) } : {}),
      ...(layout.autoFit === false ? { autoFit: false } : {}),
      ...(typeof layout.minFontSize === 'number' && Number.isFinite(layout.minFontSize) ? { minFontSize: Math.min(16, Math.max(FIT_LIMITS.minFontSize, layout.minFontSize)) } : {}),
      ...(layout.allowSplit === false ? { allowSplit: false } : {}),
    },
    place: str(v.place, d.place),
    date: str(v.date),
    clc: str(v.clc),
    subjects: Array.isArray(v.subjects) ? v.subjects.filter((x): x is string => typeof x === 'string') : [],
    cipNumber,
    editor: str(v.editor),
    designer: str(v.designer),
    printer: str(v.printer),
    mark: v.mark !== false,
    sheetsPerSheet: num(v.sheetsPerSheet, d.sheetsPerSheet, 1, 128),
    wordCount: str(v.wordCount),
    edition: str(v.edition),
    printing: str(v.printing),
    notice,
  };
}
