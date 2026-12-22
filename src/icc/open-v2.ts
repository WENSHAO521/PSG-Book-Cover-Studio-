/**
 * PSG Open Color Profiles 2.0 — CMYK 描述檔由本專案以 ArgyllCMS 自行構建（scripts/icc-build/）。
 * 只用 Fogra 量測數據（Fogra 明文允許原樣再分發並署名）與公開發表的目標數值；全部以 CC0 1.0 發布。
 * 名稱一律為 PSG 自有條件，不冒用任何標準或協會的名稱；「verified」只代表數位擬合與墨量檢查通過，
 * 不代表 PDF/X 認證。內建描述檔另已經印廠實物打樣驗證（2026-12）。
 */
import manifest from './open-v2/manifest.json';
import report from './open-v2/verification-report.json';

export type PsgRegion = 'EU' | 'NA' | 'JP' | 'CN' | 'INTL';
export type PsgPaper = 'coated' | 'uncoated' | 'lwc' | 'screen';
export type PsgProfileStatus = 'verified' | 'isolated';

export const PSG_REGION_NAMES: Record<PsgRegion, string> = {
  EU: '歐洲', NA: '北美', JP: '日本', CN: '中國', INTL: '國際通用',
};
export const PSG_PAPER_NAMES: Record<PsgPaper, string> = {
  coated: '銅版紙（塗布）', uncoated: '膠版紙（非塗布）', lwc: '輕塗紙／雜誌紙', screen: '電子書／螢幕',
};

type Meta = {
  label: string;
  standard: string;
  regions: readonly PsgRegion[];
  /** PDF OutputConditionIdentifier：只有直接以 Fogra 數據構建者使用該參考數據的代碼。 */
  registeredCondition?: 'FOGRA39' | 'FOGRA51' | 'FOGRA52';
  basis: string;
};

const META = {
  'psg-v2-eu-coated': { label: 'PSG 歐洲銅版紙 2026', standard: 'ISO 12647-2', regions: ['EU', 'CN', 'INTL'], registeredCondition: 'FOGRA51', basis: 'FOGRA51 量測數據直接構建' },
  'psg-v2-eu-coated-classic': { label: 'PSG 歐洲銅版紙（經典）2026', standard: 'ISO 12647-2', regions: ['EU', 'CN', 'INTL'], registeredCondition: 'FOGRA39', basis: 'FOGRA39 量測數據直接構建' },
  'psg-v2-eu-uncoated': { label: 'PSG 歐洲膠版紙 2026', standard: 'ISO 12647-2', regions: ['EU', 'CN', 'INTL'], registeredCondition: 'FOGRA52', basis: 'FOGRA52 量測數據直接構建' },
  'psg-v2-na-coated': { label: 'PSG 北美銅版紙 2026', standard: 'ISO 15339', regions: ['NA'], basis: 'FOGRA51 為底，對齊 ISO/PAS 15339-2 公開目標值（高級塗布）' },
  'psg-v2-na-publication': { label: 'PSG 北美輕塗紙 2026', standard: 'ISO 15339', regions: ['NA'], basis: 'FOGRA39 為底，對齊 ISO/PAS 15339-2 公開目標值（出版塗布）' },
  'psg-v2-na-uncoated': { label: 'PSG 北美膠版紙 2026', standard: 'ISO 15339', regions: ['NA'], basis: 'FOGRA52 為底，對齊 ISO/PAS 15339-2 公開目標值（高級非塗布）' },
  'psg-v2-jp-coated': { label: 'PSG 日本銅版紙 2026', standard: 'ISO 12647-2', regions: ['JP'], basis: 'FOGRA39 為底，對齊日本公開發表的紙種 1 目標值' },
  'psg-v2-jp-uncoated': { label: 'PSG 日本膠版紙 2026', standard: 'ISO 12647-2', regions: ['JP'], basis: 'FOGRA52 為底，對齊日本公開發表的紙種 4 目標值' },
  'psg-v2-micro': { label: 'PSG 輕量 CMYK 2026', standard: 'ISO 12647-2', regions: ['INTL'], basis: 'FOGRA39 數據，小型查找表（< 20 KB），僅供電子書與螢幕預覽' },
} as const satisfies Record<string, Meta>;

export type PsgProfileId = keyof typeof META;

export type PsgProfileV2 = Meta & {
  id: PsgProfileId;
  file: string;
  /** ICC Description 標籤，亦是匯出時寫入 PDF 的名稱。 */
  name: string;
  paper: PsgPaper;
  size: number;
  sha256: string;
  tac: number;
  maxK: number;
  license: 'CC0-1.0';
  dataSource: { name: string; publisher: string; sha256: string };
  status: PsgProfileStatus;
  fit: { count: number; mean: number; p95: number; max: number };
  ink: { maxTac: number; maxK: number };
};

type ManifestEntry = (typeof manifest.profiles)[keyof typeof manifest.profiles];
type ReportEntry = (typeof report.profiles)[keyof typeof report.profiles];

const PAPERS: readonly PsgPaper[] = ['coated', 'uncoated', 'lwc', 'screen'];

function entry(id: PsgProfileId): PsgProfileV2 {
  const m = (manifest.profiles as Record<string, ManifestEntry | undefined>)[id];
  const r = (report.profiles as Record<string, ReportEntry | undefined>)[id];
  if (!m) throw Error('PSG ICC manifest 缺少 ' + id);
  if (!PAPERS.includes(m.paper as PsgPaper)) throw Error('PSG ICC 紙種不明：' + id);
  const ink = r ? Object.values(r.ink) : [];
  const verified = !!r && r.pass === true && r.fitPass === true && r.inkPass === true
    && r.fit.mean < manifest.deltaE00MeanMax && /^[a-f0-9]{64}$/.test(m.sha256)
    && ink.length === 3 && ink.every(x => x.maxTac <= m.tac + manifest.tacQuantisation && x.maxK <= m.maxK + manifest.tacQuantisation);
  return {
    ...(META[id] as Meta), id, file: m.file, name: m.description, paper: m.paper as PsgPaper,
    size: m.size, sha256: m.sha256, tac: m.tac, maxK: m.maxK, license: 'CC0-1.0',
    dataSource: { name: m.input.name, publisher: m.input.publisher, sha256: m.input.sha256 },
    status: verified ? 'verified' : 'isolated',
    fit: r ? { count: r.fit.count, mean: r.fit.mean, p95: r.fit.p95, max: r.fit.max } : { count: 0, mean: NaN, p95: NaN, max: NaN },
    ink: { maxTac: Math.max(...ink.map(x => x.maxTac)), maxK: Math.max(...ink.map(x => x.maxK)) },
  };
}

export const PSG_V2_PROFILES: readonly PsgProfileV2[] = (Object.keys(META) as PsgProfileId[]).map(entry);
/** 只有驗證通過的檔案才會被打包、出現在選單裡。 */
export const PSG_V2_BUNDLED = PSG_V2_PROFILES.filter(p => p.status === 'verified');
export const isPsgV2Id = (id: string): id is PsgProfileId => Object.hasOwn(META, id);
export const psgV2Profile = (id: string) => PSG_V2_PROFILES.find(p => p.id === id) ?? null;
