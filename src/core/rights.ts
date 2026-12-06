import { colophonTerms, NEW_MATERIAL, PUBLICATION_TYPES, regionName, RIGHTS_SCOPES, type PublicationType, type RightsScope } from './colophonTerms';
import { isLanguageTag, type LanguageTag } from './languages';
import { legacyRightsStrings } from './legacyRights';
import { parseSmartAuto } from './smartRights';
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
  original: '標準原創著作', translation: '翻譯著作', revised: '修訂版', 'pd-reprint': '公有領域原著重刊', 'critical-edition': '校勘整理本',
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
  start: string;
  end: string;
  /** 權利核查日期 YYYY-MM-DD */
  verified: string;
  /** 證明文件（合約編號、檔案位置） */
  evidence: string;
  /** 公開版權聲明（自訂，依語言；系統不翻譯） */
  publicText: Partial<Record<LanguageTag, string>>;
  /** 人工確認 */
  confirmed: boolean;
  /** 智能配置建立或接手的紀錄：槽位與仍為自動值的欄位 */
  auto?: import('./smartRights').SmartAuto;
}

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
      start: str(r.start), end: str(r.end), verified: str(r.verified), evidence: str(r.evidence),
      publicText: text,
      confirmed: r.confirmed === true,
      ...(parseSmartAuto(r.auto) ? { auto: parseSmartAuto(r.auto)! } : {}),
    };
  });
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
  };
  return out;
}

export const isPublicationType = (v: unknown): v is PublicationType => PUBLICATION_TYPES.includes(v as PublicationType);

// ---------- 狀態判斷 ----------

const YEAR = /^[1-9]\d{3}$/;

/** 這筆紀錄的必要欄位齊全（確認前的檢查）。 */
export function recordIssues(r: RightsRecord): string[] {
  const out: string[] = [];
  const name = SCOPE_LABELS[r.scope] + (r.scopeNote.trim() ? `（${r.scopeNote.trim()}）` : '');
  if (r.status === 'pending') out.push(`${name}：權利狀態待確認。`);
  if (r.status === 'public-domain') {
    if (!r.jurisdiction.trim()) out.push(`${name}：公有領域須註明適用地區。`);
    if (!r.basis.trim()) out.push(`${name}：公有領域須記錄認定依據。`);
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

/** 互相矛盾或重複主張的權利紀錄。 */
export function rightsConflicts(records: RightsRecord[], legacy?: { workHolder: string; mode: string; legacyDisabled?: boolean }): string[] {
  const out: string[] = [];
  const pdOriginal = records.some((r) => r.scope === 'original-work' && (r.status === 'public-domain'));
  const claimedOriginal = records.filter((r) => r.scope === 'original-work' && (r.status === 'copyright' || r.status === 'cc' || r.status === 'third-party-reserved'));
  if (pdOriginal && claimedOriginal.length) out.push('原著同時被標為公有領域與受著作權保護，請刪除其中一筆。');
  // 舊欄位停用、清除或遷移後即不再衝突（資料已處理，不是隱藏警告）
  if (pdOriginal && legacy?.workHolder.trim() && !legacy.legacyDisabled) out.push(legacyRightsStrings().pdConflict);
  const byScope = new Map<string, Set<string>>();
  for (const r of records) {
    if (r.status === 'not-applicable' || r.status === 'pending') continue;
    const key = r.scope + '|' + r.scopeNote.trim() + '|' + r.medium;
    byScope.set(key, (byScope.get(key) ?? new Set()).add(r.status === 'cc' ? 'cc:' + r.licence : r.status));
  }
  for (const [key, statuses] of byScope) {
    if (statuses.size > 1) out.push(`「${SCOPE_LABELS[key.split('|')[0] as RightsScope]}」有互相矛盾的權利狀態。`);
  }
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
  /** 重刊、翻譯、修訂、校勘等有「原著」的出版類型 */
  reprint?: boolean;
}

const ccName = (l: CreativeCommons) => (l === 'CC0' ? 'CC0 1.0' : l + ' 4.0');
const ccUrl = (l: CreativeCommons) => (l === 'CC0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://creativecommons.org/licenses/' + l.toLowerCase() + '/4.0/');

/**
 * 依權利紀錄產生版權聲明段落（每段一個字串）。
 * - 同一權利人、同一年份的新增原創內容合併成一行；
 * - CC 授權只寫明適用範圍，不擴及整部著作；
 * - 原著為公有領域時加上「出版者不主張原著權利」，保留權利聲明改為限定範圍的版本；
 * - 未確認的紀錄只在草稿預覽出現。
 */
export function rightsStatements(records: RightsRecord[], ctx: StatementContext): string[] {
  const t = colophonTerms(ctx.lang);
  const s = t.sentences;
  const colon = ctx.lang === 'en' || ctx.lang === 'de' ? ': ' : ctx.lang === 'fr' ? ' : ' : t.list === ', ' ? ': ' : '：';
  // 原著為公有領域時，任何對原著的著作權／授權主張都不產生聲明（衝突另由 rightsConflicts 阻擋輸出）
  const originalIsPd = records.some((r) => r.scope === 'original-work' && r.status === 'public-domain');
  const claimsOriginal = (r: RightsRecord) => originalIsPd && r.scope === 'original-work' && ['copyright', 'cc', 'third-party-reserved', 'licensed'].includes(r.status);
  const usable = records.filter((r) => r.status !== 'not-applicable' && !claimsOriginal(r) && (r.medium === 'all' || r.medium === ctx.medium) && (ctx.draft || (r.confirmed && recordReady(r))));
  const flag = (r: RightsRecord, text: string) => (ctx.draft && !(r.confirmed && recordReady(r)) ? `${text} ［${t.labels.draft}］` : text);
  const scopeName = (r: RightsRecord) => (r.scope === 'original-work' && !ctx.original && !ctx.reprint ? t.ownWork : t.scopes[r.scope]);
  const scopeText = (r: RightsRecord) => scopeName(r) + (r.scopeNote.trim() ? (t.list === '、' ? '（' + r.scopeNote.trim() + '）' : ' (' + r.scopeNote.trim() + ')') : '');
  const out: string[] = [];
  const heading = (r: RightsRecord) => {
    if (r.scope === 'original-work') return t.headings.work;
    if (r.scope === 'typography') return ctx.typographyTerm || t.headings.typography;
    if (r.scope === 'translation') return t.headings.translation;
    if (r.scope === 'illustration') return t.headings.illustration;
    if (r.scope === 'cover-art') return t.headings.coverArt;
    if (r.scope === 'third-party') return t.headings.thirdParty;
    return t.headings.newMaterial;
  };
  const copyrightLine = (head: string, year: string, holder: string, note?: string) =>
    [head + (note ? (t.list === '、' ? '（' + note + '）' : ' (' + note + ')') : ''), '©', year.trim(), holder.trim()].filter(Boolean).join(' ');

  // 受著作權保護（含 CC 授權者的 © 行）：新增原創內容依權利人與年份合併
  const merged = new Map<string, RightsRecord[]>();
  for (const r of usable) {
    if (r.status !== 'copyright' && r.status !== 'cc') continue;
    if (r.publicText[ctx.lang]?.trim()) continue; // 已填自訂公開文字者不合併，下面原樣輸出
    // 只有權利人、年份、狀態、授權條件、適用地區、發行地區、媒介與核查狀態全部相同才合併
    const ready = r.confirmed && recordReady(r);
    const key = [NEW_MATERIAL.includes(r.scope) ? 'new' : r.scope + '|' + r.id, r.holder.trim(), r.year.trim(), r.status, r.status === 'cc' ? r.licence : '',
      r.jurisdiction.trim().toUpperCase(), r.territory.trim(), r.medium, ready ? 'ok' : 'draft'].join('|');
    merged.set(key, [...(merged.get(key) ?? []), r]);
  }
  for (const group of merged.values()) {
    const r = group[0]!;
    const isNew = NEW_MATERIAL.includes(r.scope);
    const note = isNew ? group.map((x) => t.scopes[x.scope].replace(/^(the |les |la |l’|die |das )/, '')).join(t.list) : r.scopeNote.trim();
    out.push(flag(r, copyrightLine(heading(r), r.year, r.holder, note || undefined)));
    if (r.status === 'cc') {
      const scope = isNew ? group.map(scopeText).join(t.list) : scopeText(r);
      out.push(flag(r, s.ccScoped(scope, ccName(r.licence)) + '\n' + ccUrl(r.licence)));
    }
  }
  for (const r of usable) {
    const own = r.publicText[ctx.lang]?.trim();
    if (r.status === 'custom') { if (own) out.push(flag(r, own)); continue; }
    if (own) { out.push(flag(r, own)); continue; }
    if (r.status === 'public-domain') {
      const region = regionName(t, r.jurisdiction);
      const subject = r.scope === 'original-work' && ctx.original
        ? s.original(ctx.original.title, ctx.original.author, ctx.original.year)
        : scopeText(r);
      out.push(flag(r, t.headings.originalStatus + colon + s.pd(subject, region || '—')));
    } else if (r.status === 'cc0') {
      out.push(flag(r, s.cc0Scoped(scopeText(r)) + '\n' + ccUrl('CC0')));
    } else if (r.status === 'licensed') {
      out.push(flag(r, s.licensed(scopeText(r), r.holder.trim())));
    } else if (r.status === 'third-party-reserved') {
      out.push(flag(r, copyrightLine(heading(r), r.year, r.holder, r.scopeNote.trim() || undefined) + '\n' + s.thirdParty(scopeText(r), r.holder.trim())));
    } else if (r.status === 'pending' && ctx.draft) {
      out.push(s.pending(scopeText(r)));
    }
  }
  const pdOriginal = usable.some((r) => r.scope === 'original-work' && r.status === 'public-domain');
  // 第三方保留權利已有專屬聲明；整體保留權利聲明只在有受著作權保護（未開放授權）的內容時加上
  const reserved = usable.some((r) => r.status === 'copyright');
  const mixed = usable.some((r) => ['public-domain', 'cc', 'cc0', 'licensed'].includes(r.status));
  if (pdOriginal) out.push(s.pdNoClaim);
  if (reserved) out.push(mixed ? s.reservedScoped : s.reserved);
  return out;
}
