import { colophonTerms, NEW_MATERIAL, PUBLICATION_TYPES, regionName, RIGHTS_SCOPES, type PublicationType, type RightsScope } from './colophonTerms';
import { isLanguageTag, type LanguageTag } from './languages';
import { legacyRightsStrings } from './legacyRights';
import { parseSmartAuto } from './smartRights';
import { applyLegalVocabulary, exceptionPhrase } from './jurisdictionLaw';
import { coversRegion, mediaOverlap, parseRegions, periodsOverlap, regionsOverlap, unrestricted, type RegionSet } from './rightsRegions';
import type { CreativeCommons } from './types';

/**
 * 作品、版本與新增內容的權利紀錄（可分範圍管理）。
 * 貢獻者不必然是權利人，出版者不必然擁有原著著作權；系統不依作者名單、出版者身份或年份自動確認任何權利。
 * 公有領域與 CC0 是不同狀態：公有領域必須記錄地區、依據並由人工確認。
 */

export type { PublicationType, RightsScope } from './colophonTerms';

export type RightsStatus =
  | 'copyright' | 'public-domain' | 'licensed' | 'cc' | 'cc0' | 'third-party-reserved' | 'pending' | 'not-applicable' | 'custom';

export const RIGHTS_STATUSES: { id: RightsStatus; label: string }[] = [
  { id: 'copyright', label: '受著作權保護' },
  { id: 'public-domain', label: '經確認的公有領域' },
  { id: 'licensed', label: '經授權使用' },
  { id: 'cc', label: 'Creative Commons 授權' },
  { id: 'cc0', label: 'CC0 聲明' },
  { id: 'third-party-reserved', label: '第三方保留權利' },
  { id: 'pending', label: '權利狀態待確認' },
  { id: 'not-applicable', label: '不適用' },
  { id: 'custom', label: '自訂權利狀態' },
];

export const SCOPE_LABELS: Record<RightsScope, string> = {
  'original-work': '原著作品', revision: '新版修訂內容', translation: '翻譯作品', editorial: '學術整理內容', annotation: '原創學術註釋',
  introduction: '原創學術導讀', preface: '序言及其他新增文章', illustration: '插畫及攝影作品', 'cover-art': '封面原創美術',
  typography: '版式設計', 'third-party': '第三方授權材料', other: '其他受保護的出版內容',
};

export const PUBLICATION_TYPE_LABELS: Record<PublicationType, string> = {
  original: '原創著作', translation: '翻譯著作', revised: '修訂增補版', reprint: '原著重刊', 'critical-edition': '文獻校勘整理本',
  annotated: '學術校註本', facsimile: '影印重刊本', composite: '多來源複合權利出版物', 'open-access': '開放獲取出版物',
};

export interface RightsRecord {
  id: string;
  scope: RightsScope;
  /** 範圍說明（例如「第三章插圖」「導讀」） */
  scopeNote: string;
  /** 相關貢獻者 ID（不代表他們是權利人） */
  contributorIds: string[];
  /** 獨立的權利人（個人或機構） */
  holder: string;
  status: RightsStatus;
  customStatus: string;
  /** 權利年份（首次發表或版權年份，四位數） */
  year: string;
  /** 出版版本（例如「2027 年整理版」） */
  edition: string;
  licence: CreativeCommons;
  grant: 'unspecified' | 'non-exclusive' | 'exclusive';
  /** 授權依據或公有領域依據（法條、合約、期限計算） */
  basis: string;
  /** 適用司法管轄區（JURISDICTIONS 的 ID 或文字） */
  jurisdiction: string;
  /** 適用發行地區 */
  territory: string;
  medium: 'all' | 'print' | 'epub';
  /** Explicitly extends a print typography record to the same fixed-layout PDF, not EPUB. */
  includePdf?: boolean;
  start: string;
  end: string;
  /** 權利核查日期 YYYY-MM-DD */
  verified: string;
  /** 證明文件（合約編號、檔案位置） */
  evidence: string;
  /** 公開版權聲明（自訂，依語言；系統不翻譯） */
  publicText: Partial<Record<LanguageTag, string>>;
  /** 公有領域的法律依據類別（文字依據寫在 basis） */
  pdBasis?: PdBasis;
  /** 人工確認 */
  confirmed: boolean;
  /** 智能配置建立或接手的紀錄：槽位與仍為自動值的欄位 */
  auto?: import('./smartRights').SmartAuto;
}

/** 公有領域的法律依據類別。系統不據此判定，只要求使用者明確記錄。 */
export type PdBasis = 'term-expired' | 'not-protected' | 'dedicated' | 'other';
export const PD_BASES: { id: PdBasis; label: string }[] = [
  { id: 'term-expired', label: '保護期已屆滿（請寫明條文與期限計算）' },
  { id: 'not-protected', label: '不受著作權保護的客體（例如法律、法規及官方文件）' },
  { id: 'dedicated', label: '權利人已依法放棄或貢獻至公有領域' },
  { id: 'other', label: '其他法定依據' },
];

export const emptyRightsRecord = (id: string, scope: RightsScope = 'original-work'): RightsRecord => ({
  id, scope, scopeNote: '', contributorIds: [], holder: '', status: 'pending', customStatus: '', year: '', edition: '',
  licence: 'BY', grant: 'unspecified', basis: '', jurisdiction: '', territory: '', medium: 'all', start: '', end: '',
  verified: '', evidence: '', publicText: {}, confirmed: false,
});

/** 原著及版本歷史（選填）。歷史年份由使用者填寫，跨年度打開不會自動改。 */
export interface OriginalWork {
  title: string;
  /** 原著作者（貢獻者 ID）；沒有建立貢獻者時用 authorText */
  authorIds: string[];
  authorText: string;
  language?: LanguageTag;
  /** 原著首次出版日期（例如 1948 或 1948-01） */
  firstPublished: string;
  /** 首次出版年份已核對原始文獻 */
  firstPublishedConfirmed: boolean;
  publisher: string;
  place: string;
  edition: string;
  /** 整理底本 */
  baseText: string;
  /** 參校版本，一行一個 */
  collated: string;
  /** 本版出版年份 */
  editionYear: string;
  /** 整理說明 */
  notes: string;
  /** 文獻來源 */
  sources: string;
  /** 原版 ISBN 或其他識別碼 */
  identifier: string;
  /** 版本歷史（初版之後的重要版本，依年份排列；初版寫在 firstPublished，不必重複） */
  history?: EditionEvent[];
}

export interface EditionEvent {
  year: string;
  /** 版本說明，例如「修訂版」「增訂本」 */
  label: string;
  publisher: string;
}

export const emptyOriginalWork = (): OriginalWork => ({
  title: '', authorIds: [], authorText: '', firstPublished: '', firstPublishedConfirmed: false, publisher: '', place: '', edition: '',
  baseText: '', collated: '', editionYear: '', notes: '', sources: '', identifier: '',
});

// ---------- 讀檔 ----------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const CC: CreativeCommons[] = ['BY', 'BY-SA', 'BY-ND', 'BY-NC', 'BY-NC-SA', 'BY-NC-ND', 'CC0'];

export function parseRightsRecords(v: unknown): RightsRecord[] {
  if (!Array.isArray(v)) return [];
  return v.filter(isObj).slice(0, 200).map((r, i) => {
    const d = emptyRightsRecord(str(r.id) || `right-${i + 1}`);
    const text: Partial<Record<LanguageTag, string>> = {};
    if (isObj(r.publicText)) for (const [k, x] of Object.entries(r.publicText)) if (isLanguageTag(k) && typeof x === 'string' && x.trim()) text[k] = x;
    return {
      ...d,
      scope: RIGHTS_SCOPES.find((s) => s === r.scope) ?? 'other',
      scopeNote: str(r.scopeNote),
      contributorIds: Array.isArray(r.contributorIds) ? r.contributorIds.filter((x): x is string => typeof x === 'string') : [],
      holder: str(r.holder),
      status: RIGHTS_STATUSES.find((s) => s.id === r.status)?.id ?? 'pending',
      customStatus: str(r.customStatus),
      year: str(r.year), edition: str(r.edition),
      licence: CC.find((c) => c === r.licence) ?? 'BY',
      grant: r.grant === 'exclusive' || r.grant === 'non-exclusive' ? r.grant : 'unspecified',
      basis: str(r.basis), jurisdiction: str(r.jurisdiction), territory: str(r.territory),
      medium: r.medium === 'print' || r.medium === 'epub' ? r.medium : 'all',
      ...(r.scope === 'typography' && r.medium === 'print' && r.includePdf === true ? { includePdf: true } : {}),
      start: str(r.start), end: str(r.end), verified: str(r.verified), evidence: str(r.evidence),
      publicText: text,
      confirmed: r.confirmed === true,
      ...(PD_BASES.some((b) => b.id === r.pdBasis) ? { pdBasis: r.pdBasis as PdBasis } : {}),
      ...(parseSmartAuto(r.auto) ? { auto: parseSmartAuto(r.auto)! } : {}),
    };
  });
}

/** Project only explicitly scoped typography records into the existing electronic
 * rights pipeline for PDF. Pending records stay pending; no grant is inferred. */
export function rightsRecordsForPdf(records: RightsRecord[]): RightsRecord[] {
  return records.map(r=>r.scope === 'typography' && r.medium === 'print' && r.includePdf === true ? {...r,medium:'epub'} : r);
}

export function parseOriginalWork(v: unknown): OriginalWork | undefined {
  if (!isObj(v)) return undefined;
  const d = emptyOriginalWork();
  const out: OriginalWork = {
    ...d,
    title: str(v.title), authorText: str(v.authorText),
    authorIds: Array.isArray(v.authorIds) ? v.authorIds.filter((x): x is string => typeof x === 'string') : [],
    ...(isLanguageTag(v.language) ? { language: v.language } : {}),
    firstPublished: str(v.firstPublished), firstPublishedConfirmed: v.firstPublishedConfirmed === true,
    publisher: str(v.publisher), place: str(v.place), edition: str(v.edition), baseText: str(v.baseText), collated: str(v.collated),
    editionYear: str(v.editionYear), notes: str(v.notes), sources: str(v.sources), identifier: str(v.identifier),
    ...(Array.isArray(v.history) ? { history: v.history.filter(isObj).slice(0, 50).map((e) => ({ year: str(e.year), label: str(e.label), publisher: str(e.publisher) })) } : {}),
  };
  return out;
}

export const isPublicationType = (v: unknown): v is PublicationType => PUBLICATION_TYPES.includes(v as PublicationType);

/**
 * 讀檔時的出版類型。舊版「公有領域原著重刊」(pd-reprint) 把權利狀態混進了出版類型，
 * 2.0 改為出版類型「原著重刊」；公有領域與否只由權利紀錄（逐法域）決定。
 */
export function normalizePublicationType(v: unknown): PublicationType | undefined {
  if (v === 'pd-reprint') return 'reprint';
  return isPublicationType(v) ? v : undefined;
}

/** 紀錄的適用地區（可列多個法域；空白＝未限定）。 */
export const recordRegions = (r: Pick<RightsRecord, 'jurisdiction'>): RegionSet => parseRegions(r.jurisdiction);
/** 授權紀錄的涵蓋地區：有填授權地區（發行地區）就以它為準，否則用適用地區。 */
export const grantRegions = (r: Pick<RightsRecord, 'jurisdiction' | 'territory' | 'status'>): RegionSet =>
  r.status === 'licensed' && r.territory.trim() ? parseRegions(r.territory) : parseRegions(r.jurisdiction);
export const recordCovers = (r: RightsRecord, region: string) => coversRegion(grantRegions(r), region);

// ---------- 狀態判斷 ----------

const YEAR = /^[1-9]\d{3}$/;

/** 這筆紀錄的必要欄位齊全（確認前的檢查）。 */
export function recordIssues(r: RightsRecord): string[] {
  const out: string[] = [];
  const name = SCOPE_LABELS[r.scope] + (r.scopeNote.trim() ? `（${r.scopeNote.trim()}）` : '');
  if (r.status === 'pending') out.push(`${name}：權利狀態待確認。`);
  if (r.status === 'public-domain') {
    const regions = recordRegions(r);
    if (!r.jurisdiction.trim()) out.push(`${name}：公有領域須註明適用地區。`);
    else if (regions.worldwide) out.push(`${name}：公有領域須逐一列明法域，不能寫「全球」。`);
    if (!r.basis.trim()) out.push(`${name}：公有領域須記錄法律依據（條文與期限計算）。`);
  }
  if (['copyright', 'cc', 'third-party-reserved', 'licensed'].includes(r.status) && !r.holder.trim()) out.push(`${name}：請填寫權利人。`);
  if ((r.status === 'copyright' || r.status === 'cc' || r.status === 'third-party-reserved') && !YEAR.test(r.year.trim())) out.push(`${name}：請填寫有效的四位數權利年份。`);
  if (r.status === 'licensed' && !r.basis.trim()) out.push(`${name}：請記錄授權依據。`);
  if (r.status === 'custom' && !Object.values(r.publicText).some((t) => t?.trim())) out.push(`${name}：自訂權利狀態須有公開聲明。`);
  if (r.start && r.end && r.end < r.start) out.push(`${name}：授權終止日期早於起始日期。`);
  return out;
}

export const recordReady = (r: RightsRecord) => recordIssues(r).length === 0;

/** 高風險：未確認就不可正式輸出的紀錄（狀態會出現在公開聲明裡）。 */
export const highRisk = (r: RightsRecord) => r.status !== 'not-applicable' && (!r.confirmed || !recordReady(r));

/** 兩筆紀錄的權利主張是否相同（相同的才可並存於重疊的地區、媒介與期限）。 */
const claim = (r: RightsRecord) => (r.status === 'cc' ? 'cc:' + r.licence : r.status === 'licensed' && r.grant === 'exclusive' ? 'licensed-exclusive:' + r.holder.trim() : r.status);
const CLAIMED: RightsStatus[] = ['copyright', 'cc', 'third-party-reserved', 'licensed'];
const regionText = (a: RegionSet, b: RegionSet) => {
  if (unrestricted(a) && unrestricted(b)) return '未限定地區';
  const ids = unrestricted(a) ? b.ids : unrestricted(b) ? a.ids : a.ids.filter((x) => b.ids.includes(x));
  const other = unrestricted(a) ? b.other : unrestricted(b) ? a.other : a.other.filter((x) => b.other.includes(x));
  return [...ids, ...other].join('、') || '未限定地區';
};

/**
 * 互相矛盾的權利紀錄。同一範圍可以在不同法域、不同媒介或不同期間有不同狀態；
 * 只有適用地區、媒介與期限三者都重疊而主張不同時，才算矛盾（例如原著在香港同時標為公有領域與受保護）。
 */
export function rightsConflicts(records: RightsRecord[], legacy?: { workHolder: string; mode: string; legacyDisabled?: boolean }): string[] {
  const out: string[] = [];
  const active = records.filter((r) => r.status !== 'not-applicable' && r.status !== 'pending');
  const seen = new Set<string>();
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i]!, b = active[j]!;
      if (a.scope !== b.scope || a.scopeNote.trim() !== b.scopeNote.trim()) continue;
      if (claim(a) === claim(b)) continue;
      // 第三方材料各有權利人，不同權利人並存不構成矛盾
      if (a.scope === 'third-party' && a.holder.trim() !== b.holder.trim() && a.status !== 'public-domain' && b.status !== 'public-domain') continue;
      // 授權紀錄以授權地區為實際範圍（香港、內地各自獨家授權不算矛盾）
      const ra = grantRegions(a), rb = grantRegions(b);
      if (!regionsOverlap(ra, rb) || !mediaOverlap(a.medium, b.medium) || !periodsOverlap(a, b)) continue;
      const name = SCOPE_LABELS[a.scope] + (a.scopeNote.trim() ? `（${a.scopeNote.trim()}）` : '');
      const label = (r: RightsRecord) => RIGHTS_STATUSES.find((x) => x.id === r.status)?.label ?? r.status;
      const pd = a.status === 'public-domain' || b.status === 'public-domain';
      const msg = pd && a.scope === 'original-work' && (CLAIMED.includes(a.status) || CLAIMED.includes(b.status)) && a.status !== 'licensed' && b.status !== 'licensed'
        ? `原著在${regionText(ra, rb)}同時被標為公有領域與受著作權保護，請核對適用地區或刪除其中一筆。`
        : `「${name}」在${regionText(ra, rb)}的權利狀態互相矛盾（${label(a)}／${label(b)}），請核對適用地區、媒介或期限。`;
      if (!seen.has(msg)) { seen.add(msg); out.push(msg); }
    }
  }
  // 舊欄位停用、清除或遷移後即不再衝突（資料已處理，不是隱藏警告）
  const pdOriginal = records.some((r) => r.scope === 'original-work' && r.status === 'public-domain');
  if (pdOriginal && legacy?.workHolder.trim() && !legacy.legacyDisabled) out.push(legacyRightsStrings().pdConflict);
  return out;
}

// ---------- 版權聲明生成 ----------

export interface StatementContext {
  lang: LanguageTag;
  medium: 'print' | 'epub';
  /** 預覽草稿：未確認的紀錄也顯示，並加「待確認」標記 */
  draft: boolean;
  /** 原著資訊（公有領域聲明用） */
  original?: { title: string; author: string; year: string };
  /** 特定法域的「版式設計」正式法律用語（例如香港《版權條例》的「排印編排」） */
  typographyTerm?: string;
  /** 依紀錄的適用法域選用的「版式設計」法律用語（法域 ID → 用語） */
  typographyTerms?: Partial<Record<string, string>>;
  /** 重刊、翻譯、修訂、校勘等有「原著」的出版類型 */
  reprint?: boolean;
  /** 版權頁的出版法域：決定保留權利聲明的法律例外用語與中文「版權／著作權」用語 */
  jurisdiction?: string;
}

const ccName = (l: CreativeCommons) => (l === 'CC0' ? 'CC0 1.0' : l + ' 4.0');
const ccUrl = (l: CreativeCommons) => (l === 'CC0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://creativecommons.org/licenses/' + l.toLowerCase() + '/4.0/');

/** 保留權利聲明：一律保留法律准許的使用例外；出版法域有正式條文時改用該法域用語。 */
export function reservedSentence(lang: LanguageTag, jurisdiction: string | undefined, scoped: boolean): string {
  const s = colophonTerms(lang).sentences;
  const base = scoped ? s.reservedScoped : s.reserved;
  const law = jurisdiction ? exceptionPhrase(jurisdiction, lang) : undefined;
  return law && base.includes(s.lawPhrase) ? base.replace(s.lawPhrase, law) : base;
}

/** 聲明排列次序：原著狀態 → 翻譯 → 新增內容 → 插圖 → 封面 → 其他 → 排印編排 → 第三方 → 不主張聲明 → 保留權利。 */
const RANK: Record<RightsScope, number> = {
  'original-work': 0, translation: 1, revision: 2, editorial: 2, annotation: 2, introduction: 2, preface: 2,
  illustration: 3, 'cover-art': 4, other: 5, typography: 6, 'third-party': 7,
};

/**
 * 依權利紀錄產生版權聲明段落（每段一個字串）。
 * - 同一權利人、同一年份的新增原創內容合併成一行；
 * - 同一範圍在不同法域狀態不同時，各行加註適用地區；原著在多個法域屬公有領域時合併成一句；
 * - CC 授權只寫明適用範圍，不擴及整部著作；
 * - 原著為公有領域時加上「出版者不主張原著權利」，新增內容著作權限定於具獨創性的新增內容，保留權利聲明改為限定範圍的版本；
 * - 保留權利聲明一律保留法律准許的使用例外；
 * - 未確認的紀錄只在草稿預覽出現。
 */
export function rightsStatements(records: RightsRecord[], ctx: StatementContext): string[] {
  const t = colophonTerms(ctx.lang);
  const s = t.sentences;
  const colon = ctx.lang === 'en' || ctx.lang === 'de' ? ': ' : ctx.lang === 'fr' ? ' : ' : t.list === ', ' ? ': ' : '：';
  const paren = (x: string) => (t.list === '、' ? '（' + x + '）' : ' (' + x + ')');
  // 原著為公有領域的地區：該地區對原著的著作權／授權主張不產生聲明（重疊衝突另由 rightsConflicts 阻擋輸出）
  const pdOriginalRegions = records.filter((r) => r.scope === 'original-work' && r.status === 'public-domain').map(recordRegions);
  const claimsOriginal = (r: RightsRecord) => r.scope === 'original-work' && CLAIMED.includes(r.status)
    && pdOriginalRegions.some((pd) => regionsOverlap(pd, recordRegions(r)) && (unrestricted(recordRegions(r)) || recordRegions(r).ids.every((id) => coversRegion(pd, id))));
  const usable = records.filter((r) => r.status !== 'not-applicable' && !claimsOriginal(r) && (r.medium === 'all' || r.medium === ctx.medium) && (ctx.draft || (r.confirmed && recordReady(r))));
  const ready = (r: RightsRecord) => r.confirmed && recordReady(r);
  // 使用者填寫的名稱：套用法域用語時原樣保留
  const userText = [...records.flatMap((r) => [r.holder, r.scopeNote, r.territory]), ctx.original?.title ?? '', ctx.original?.author ?? ''];
  const flag = (r: RightsRecord, text: string) => (ctx.draft && !ready(r) ? `${text} ［${t.labels.draft}］` : text);
  const scopeName = (r: RightsRecord) => (r.scope === 'original-work' && !ctx.original && !ctx.reprint ? t.ownWork : t.scopes[r.scope]);
  const scopeText = (r: RightsRecord) => scopeName(r) + (r.scopeNote.trim() ? paren(r.scopeNote.trim()) : '');
  const regionList = (r: RightsRecord) => { const g = recordRegions(r); return [...g.ids.map((id) => regionName(t, id)), ...g.other].join(t.list); };
  // 同一範圍有多筆、適用地區不同：每行加註地區
  const keyOf = (r: RightsRecord) => r.scope + '|' + r.scopeNote.trim();
  const regionalKeys = new Set<string>();
  const byKey = new Map<string, Set<string>>();
  for (const r of usable) byKey.set(keyOf(r), (byKey.get(keyOf(r)) ?? new Set()).add(r.jurisdiction.trim().toUpperCase()));
  for (const [k, v] of byKey) if (v.size > 1) regionalKeys.add(k);
  const suffix = (r: RightsRecord) => (regionalKeys.has(keyOf(r)) && regionList(r) ? s.inRegions(regionList(r)) : '');
  // 地區後綴放在句末標點之前：「……授權使用（適用於美國）。」
  const withSuffix = (text: string, r: RightsRecord) => {
    const x = suffix(r);
    if (!x) return text;
    const m = /([。．.！!])$/.exec(text);
    return m ? text.slice(0, -1) + x + m[1] : text + x;
  };

  const out: { rank: number; text: string; custom?: boolean }[] = [];
  const push = (r: RightsRecord, text: string, custom = false) => out.push({ rank: RANK[r.scope], text: flag(r, text), custom });
  const heading = (r: RightsRecord) => {
    if (r.scope === 'original-work') return t.headings.work;
    if (r.scope === 'typography') {
      const region = recordRegions(r).ids[0];
      return (region && ctx.typographyTerms?.[region]) || ctx.typographyTerm || t.headings.typography;
    }
    if (r.scope === 'translation') return t.headings.translation;
    if (r.scope === 'illustration') return t.headings.illustration;
    if (r.scope === 'cover-art') return t.headings.coverArt;
    if (r.scope === 'third-party') return t.headings.thirdParty;
    return t.headings.newMaterial;
  };
  const copyrightLine = (head: string, year: string, holder: string, note?: string) =>
    [head + (note ? paren(note) : ''), '©', year.trim(), holder.trim()].filter(Boolean).join(' ');

  // 受著作權保護（含 CC 授權者的 © 行）：新增原創內容依權利人與年份合併
  const merged = new Map<string, RightsRecord[]>();
  for (const r of usable) {
    if (r.status !== 'copyright' && r.status !== 'cc') continue;
    if (r.publicText[ctx.lang]?.trim()) continue; // 已填自訂公開文字者不合併，下面原樣輸出
    // 只有權利人、年份、狀態、授權條件、適用地區、發行地區、媒介與核查狀態全部相同才合併
    const key = [NEW_MATERIAL.includes(r.scope) ? 'new' : r.scope + '|' + r.id, r.holder.trim(), r.year.trim(), r.status, r.status === 'cc' ? r.licence : '',
      r.jurisdiction.trim().toUpperCase(), r.territory.trim(), r.medium, ready(r) ? 'ok' : 'draft', suffix(r)].join('|');
    merged.set(key, [...(merged.get(key) ?? []), r]);
  }
  for (const group of merged.values()) {
    const r = group[0]!;
    const isNew = NEW_MATERIAL.includes(r.scope);
    const note = isNew ? group.map((x) => t.scopes[x.scope].replace(/^(the |les |la |l’|die |das )/, '')).join(t.list) : r.scopeNote.trim();
    push(r, copyrightLine(heading(r), r.year, r.holder, note || undefined) + suffix(r));
    if (r.status === 'cc') {
      const scope = isNew ? group.map(scopeText).join(t.list) : scopeText(r);
      push(r, withSuffix(s.ccScoped(scope, ccName(r.licence)), r) + '\n' + ccUrl(r.licence));
    }
  }
  // 原著在多個法域屬公有領域：合併成一句（同為已確認或同為草稿）
  const pdGroups = new Map<string, RightsRecord[]>();
  for (const r of usable) {
    if (r.status !== 'public-domain' || r.publicText[ctx.lang]?.trim()) continue;
    const k = keyOf(r) + '|' + (ready(r) ? 'ok' : 'draft');
    pdGroups.set(k, [...(pdGroups.get(k) ?? []), r]);
  }
  for (const group of pdGroups.values()) {
    const r = group[0]!;
    const ids: string[] = [], other: string[] = [];
    for (const g of group.map(recordRegions)) {
      for (const id of g.ids) if (!ids.includes(id)) ids.push(id);
      for (const o of g.other) if (!other.includes(o)) other.push(o);
    }
    const region = [...ids.map((id) => regionName(t, id)), ...other].join(t.list);
    const subject = r.scope === 'original-work' && ctx.original ? s.original(ctx.original.title, ctx.original.author, ctx.original.year) : scopeText(r);
    push(r, t.headings.originalStatus + colon + s.pd(subject, region || '—'));
  }
  for (const r of usable) {
    const own = r.publicText[ctx.lang]?.trim();
    if (r.status === 'custom') { if (own) push(r, own, true); continue; }
    if (own) { push(r, own, true); continue; }
    if (r.status === 'cc0') push(r, withSuffix(s.cc0Scoped(scopeText(r)), r) + '\n' + ccUrl('CC0'));
    else if (r.status === 'licensed') push(r, withSuffix(s.licensed(scopeText(r), r.holder.trim()), r));
    else if (r.status === 'third-party-reserved') push(r, copyrightLine(heading(r), r.year, r.holder, r.scopeNote.trim() || undefined) + '\n' + s.thirdParty(scopeText(r), r.holder.trim()));
    else if (r.status === 'pending' && ctx.draft) out.push({ rank: RANK[r.scope], text: s.pending(scopeText(r)) });
  }
  const pdOriginal = usable.some((r) => r.scope === 'original-work' && r.status === 'public-domain');
  // 原著為公有領域：新增內容的著作權只及於依法受保護、具獨創性的新增內容
  const newClaims = usable.filter((r) => NEW_MATERIAL.includes(r.scope) && (r.status === 'copyright' || r.status === 'cc') && !r.publicText[ctx.lang]?.trim());
  if (pdOriginal && newClaims.length) out.push({ rank: 2.5, text: s.editorialOriginality });
  // 第三方保留權利已有專屬聲明；整體保留權利聲明只在有受著作權保護（未開放授權）的內容時加上
  const reserved = usable.some((r) => r.status === 'copyright');
  const mixed = usable.some((r) => ['public-domain', 'cc', 'cc0', 'licensed'].includes(r.status));
  if (pdOriginal) out.push({ rank: 8, text: s.pdNoClaim });
  if (reserved) out.push({ rank: 9, text: reservedSentence(ctx.lang, ctx.jurisdiction, mixed) });
  return out
    .map((x, i) => ({ ...x, i }))
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map((x) => (x.custom || !ctx.jurisdiction ? x.text : vocabularyKeeping(x.text, ctx.lang, ctx.jurisdiction, userText)));
}

/**
 * 套用法域用語（香港「版權」），但不改使用者填寫的名稱：權利人、原著書名與作者、範圍說明等原樣保留
 * （例如權利人「中華著作權協會」不會被改成「中華版權協會」）。
 */
export function vocabularyKeeping(text: string, lang: LanguageTag, region: string, keep: string[]): string {
  const list = [...new Set(keep.map((k) => k.trim()).filter((k) => k && applyLegalVocabulary(k, lang, region) !== k))].sort((a, b) => b.length - a.length);
  if (!list.length) return applyLegalVocabulary(text, lang, region);
  let masked = text;
  list.forEach((k, i) => { masked = masked.split(k).join(`\uE000${i}\uE001`); });
  return applyLegalVocabulary(masked, lang, region).replace(/\uE000(\d+)\uE001/g, (_, i) => list[Number(i)]!);
}
