import { migrateLegacyAuthors, parseContributor, parseSpineCredits, type Contributor, type CreditSettings } from './contributors';
import { isLanguageTag, normalizeLanguage, type LanguageTag } from './languages';

/**
 * 版本化資料遷移。每一步只做一件事、可重複執行（已遷移的資料再跑一次結果不變），
 * 不刪除可辨識的舊資料，也不把未確認的權利改為已確認。
 *
 * v1（貢獻者與版權系統 1.0）：
 * - content.authors（id、name、bio）＋全書 authorRole → content.contributors（保留 ID、姓名、簡介、順序）；
 * - 可辨識的著作方式對應到個別角色；「等著」等變體保留原文作為署名用語，印出結果不變；
 * - 認不出的著作方式存成自訂角色並標為待確認；
 * - 書籍語言不是中文的舊書稿：封面、書脊、扉頁署名固定為原來的中文寫法（不擅自改成西文署名）。
 *
 * v2（智能版權頁 2.0 多法域權利）：
 * - 出版類型「公有領域原著重刊」(pd-reprint) → 「原著重刊」(reprint)：權利狀態不再寫進出版類型，
 *   公有領域只由權利紀錄逐法域記錄（rights.normalizePublicationType，讀檔時套用）；
 * - 權利紀錄的適用地區可列多個法域；舊資料的單一地區原樣有效，已確認的紀錄保持已確認；
 * - ISBN 獲配紀錄（colophon.isbnRecords）為新增資料；舊書稿沒有紀錄＝書號「格式有效、未確認獲配」，
 *   印刷版、EPUB 與全套書號的值都不更動。
 */
export const CURRENT_DATA_VERSION = 3;

/**
 * v3（書脊責任者署名系統）：
 * - 新增書脊署名設定 credits.spine（多人排列、責任方式共用、簡略署名、字級與間距）與貢獻者的 group、spineScale；
 * - v3 以前的書稿書脊只印主要署名組；遷移時寫入 credits.spine.scope = 'primary'，書脊外觀與舊版相同；
 *   使用者改為「全部署名」後才會印出整理、導讀等其他組；
 * - 新建書稿預設印出全部書脊署名組。貢獻者資料本身不更動，重複遷移結果不變。
 */
export const SPINE_CREDITS_VERSION = 3;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export interface ContributorMigration {
  contributors: Contributor[];
  credits?: CreditSettings;
  /** 遷移紀錄（資料完整性比對用） */
  report: MigrationReport;
}

export interface MigrationReport {
  fromVersion: number;
  toVersion: number;
  authors: { id: string; name: string; bio: string; role: string }[];
  /** 無法對應、待確認的原始著作方式 */
  unmapped: string[];
}

/** 舊書稿的署名語言：依封面用字（簡／繁）；著作方式是西文時用英文。 */
function legacyLanguage(rawRole: unknown, script: unknown, colophonLanguage: unknown): LanguageTag {
  if (typeof rawRole === 'string' && /[A-Za-z]/.test(rawRole) && !/[㐀-鿿]/.test(rawRole)) return 'en';
  const col = normalizeLanguage(colophonLanguage);
  if (col === 'zh-Hant' || script === 'tc') return 'zh-Hant';
  return 'zh-Hans';
}

/**
 * 讀檔時的貢獻者資料：新資料直接讀；舊資料（沒有 contributors）由 authors＋authorRole 遷移。
 * bookLanguage：正文版式的書籍語言（舊書稿可能沒有）。
 */
export function migrateContributors(c: Record<string, unknown>, ctx: { script: unknown; bookLanguage: unknown; makeId: () => string; dataVersion?: unknown }): ContributorMigration {
  const legacySpine = !(typeof ctx.dataVersion === 'number' && ctx.dataVersion >= SPINE_CREDITS_VERSION);
  const m = migrateContributorData(c, ctx);
  if (!legacySpine || m.credits?.spine?.scope) return m;
  const credits: CreditSettings = { ...(m.credits ?? {}), spine: { ...(m.credits?.spine ?? {}), scope: 'primary' } };
  return { ...m, credits };
}

function migrateContributorData(c: Record<string, unknown>, ctx: { script: unknown; bookLanguage: unknown; makeId: () => string }): ContributorMigration {
  if (Array.isArray(c.contributors)) {
    const seen = new Set<string>();
    const contributors = c.contributors.filter(isObj).map((x) => {
      let id = typeof x.id === 'string' && x.id ? x.id : ctx.makeId();
      if (seen.has(id)) id = ctx.makeId();
      seen.add(id);
      return parseContributor(x, id);
    });
    return { contributors, ...(isObj(c.credits) ? { credits: parseCredits(c.credits) } : {}), report: { fromVersion: CURRENT_DATA_VERSION, toVersion: CURRENT_DATA_VERSION, authors: [], unmapped: [] } };
  }
  const colophon = isObj(c.colophon) ? c.colophon : {};
  const lang = legacyLanguage(c.authorRole, ctx.script, colophon.language);
  const contributors = migrateLegacyAuthors(c.authors, c.authorRole, lang, ctx.makeId);
  const roleText = typeof c.authorRole === 'string' ? c.authorRole : '著';
  const book = normalizeLanguage(ctx.bookLanguage);
  // 舊封面的署名是中文寫法；書籍語言不是中文時，固定署名語言，避免遷移後封面變成西文署名
  const credits: CreditSettings | undefined = book && book !== lang ? { coverLang: lang, spineLang: lang, titleLang: lang } : undefined;
  const unmapped = contributors.some((x) => x.roles.some((r) => r.review)) ? [roleText] : [];
  return {
    contributors,
    ...(credits ? { credits } : {}),
    report: {
      fromVersion: 0, toVersion: CURRENT_DATA_VERSION,
      authors: (Array.isArray(c.authors) ? c.authors : []).filter(isObj).map((a, i) => ({
        id: contributors[i]?.id ?? '', name: typeof a.name === 'string' ? a.name : '', bio: typeof a.bio === 'string' ? a.bio : '', role: roleText,
      })),
      unmapped,
    },
  };
}

export function parseCredits(v: Record<string, unknown>): CreditSettings {
  const lang = (x: unknown) => (isLanguageTag(x) ? x : undefined);
  const out: CreditSettings = {};
  const coverLang = lang(v.coverLang); if (coverLang) out.coverLang = coverLang;
  const spineLang = lang(v.spineLang); if (spineLang) out.spineLang = spineLang;
  const titleLang = lang(v.titleLang); if (titleLang) out.titleLang = titleLang;
  const coverLang2 = lang(v.coverLang2); if (coverLang2) out.coverLang2 = coverLang2;
  if (v.layout === 'perPerson') out.layout = 'perPerson';
  if (v.order === 'roleFirst') out.order = 'roleFirst';
  if (v.hideRoles === true) out.hideRoles = true;
  if (v.hideSecondary === true) out.hideSecondary = true;
  if (isObj(v.custom)) {
    const custom: NonNullable<CreditSettings['custom']> = {};
    for (const k of ['cover', 'spine', 'titlePage'] as const) if (typeof v.custom[k] === 'string' && (v.custom[k] as string).trim()) custom[k] = v.custom[k] as string;
    if (Object.keys(custom).length) out.custom = custom;
  }
  const spine = parseSpineCredits(v.spine);
  if (spine) out.spine = spine;
  return out;
}
