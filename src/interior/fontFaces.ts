import type { FontRole, InteriorLayout } from '../core/types';
import { bookLanguage, type BookLanguage } from './language';
import { customFamily, isCustomFontId, libraryFontByFamily } from '../core/fontLibrary';
import { REGISTRY_LATIN_ONLY } from '../core/fontRegistry.generated';
import {parsePinnedBookFamily} from '../core/onlineFontReference';

/**
 * 正文可選字體：只列本站已內建、可商用的開源字型（SIL OFL 1.1，經 Fontsource 依 unicode-range 切片載入）。
 * 使用者為「宋體、黑體、楷體」三個字體角色各自指定字族；模板的 CSS 仍只認角色（--f-body、--f-head、--f-sans…），
 * 所以換字體不會改壞任何母版的版式，量測與成品用同一個字族堆疊。
 */
export type FaceGroup = 'cjk' | 'latin';
/** Metadata classification is an eligibility hint, not proof of glyph coverage. */
export function pinnedFaceGroup(subsets:readonly string[]):FaceGroup{
  return subsets.some(s=>['chinese-hongkong','chinese-traditional','chinese-simplified','japanese','korean'].includes(s))?'cjk':'latin';
}
export interface FontFaceChoice {
  family: string;
  name: string;
  group: FaceGroup;
  /** 適合放在哪些角色 */
  roles: FontRole[];
  /** 這個字族真正涵蓋的語言（選單提示用） */
  langs: BookLanguage[];
}

const ZH: BookLanguage[] = ['zh-Hant', 'zh-Hans'];
export const FONT_FACES: FontFaceChoice[] = [
  { family: 'Noto Serif TC', name: '思源宋體（繁）', group: 'cjk', roles: ['serif'], langs: ZH },
  { family: 'Noto Serif SC', name: '思源宋体（简）', group: 'cjk', roles: ['serif'], langs: ZH },
  { family: 'Noto Sans TC', name: '思源黑體（繁）', group: 'cjk', roles: ['sans'], langs: ZH },
  { family: 'Noto Sans SC', name: '思源黑体（简）', group: 'cjk', roles: ['sans'], langs: ZH },
  { family: 'LXGW WenKai TC', name: '霞鶩文楷', group: 'cjk', roles: ['kai', 'serif'], langs: ZH },
  { family: 'Chiron Sung HK Variable', name: '昭源宋體（可變字重）', group: 'cjk', roles: ['serif'], langs: ['zh-Hant'] },
  { family: 'Chiron Hei HK Variable', name: '昭源黑體（可變字重）', group: 'cjk', roles: ['sans'], langs: ['zh-Hant'] },
  { family: 'QJ Chuanming', name: '傳承明體（一點明體派生）', group: 'cjk', roles: ['serif', 'kai'], langs: ZH },
  { family: 'Noto Serif JP', name: '源ノ明朝（日本語）', group: 'cjk', roles: ['serif'], langs: ['ja'] },
  { family: 'Noto Sans JP', name: '源ノ角ゴシック（日本語）', group: 'cjk', roles: ['sans'], langs: ['ja'] },
  { family: 'Noto Serif KR', name: '본명조（한국어）', group: 'cjk', roles: ['serif'], langs: ['ko'] },
  { family: 'Noto Sans KR', name: '본고딕（한국어）', group: 'cjk', roles: ['sans'], langs: ['ko'] },
  { family: 'IBM Plex Sans KR', name: 'IBM Plex Sans KR（한국어）', group: 'cjk', roles: ['sans'], langs: ['ko'] },
  { family: 'Noto Serif', name: 'Noto Serif', group: 'latin', roles: ['serif', 'kai'], langs: ['en', 'de', 'fr'] },
  { family: 'EB Garamond', name: 'EB Garamond', group: 'latin', roles: ['serif', 'kai'], langs: ['en', 'de', 'fr'] },
  { family: 'Source Serif 4', name: 'Source Serif 4', group: 'latin', roles: ['serif', 'kai'], langs: ['en', 'de', 'fr'] },
  { family: 'Literata Variable', name: 'Literata（可變字重、光學尺寸）', group: 'latin', roles: ['serif', 'kai'], langs: ['en', 'de', 'fr'] },
  { family: 'Crimson Pro Variable', name: 'Crimson Pro（可變字重）', group: 'latin', roles: ['serif', 'kai'], langs: ['en', 'de', 'fr'] },
  { family: 'Noto Sans', name: 'Noto Sans', group: 'latin', roles: ['sans'], langs: ['en', 'de', 'fr'] },
  { family: 'Source Sans 3', name: 'Source Sans 3', group: 'latin', roles: ['sans'], langs: ['en', 'de', 'fr'] },
];

const KNOWN = new Set(FONT_FACES.map((f) => f.family));
/** 內建字族，或自訂字體 ID（custom:…，兩欄都可選；本機沒有這款字時由「缺少字體」提示替換）。 */
export const isFontFace = (v: unknown, group?: FaceGroup): v is string =>
  isCustomFontId(v) || !!parsePinnedBookFamily(v) || (typeof v === 'string' && !!groupOf(v) && (!group || groupOf(v) === group));
/** 字族屬於中日韓或西文欄：先看正文字體清單，其次看字體庫（字體瀏覽器可選任何非補字用的字族） */
function groupOf(fam: string): FaceGroup | undefined {
  if (KNOWN.has(fam)) return FONT_FACES.find((f) => f.family === fam)!.group;
  const lib = libraryFontByFamily(fam);
  if (!lib || lib.fallbackOnly) return undefined;
  return lib.scripts.some((x) => x === 'hant' || x === 'hans' || x === 'ja' || x === 'ko') ? 'cjk' : 'latin';
}
/** 存的值 → CSS 字族名稱（自訂字體 ID 換成它的字族名） */
const famOf = (v: string) => (isCustomFontId(v) ? customFamily(v) : v);

/** 每個角色可以分別指定中日韓字族與西文字族；不填＝依書籍語言的預設。 */
export type FontFaces = Partial<Record<`${FontRole}` | `${FontRole}Latin`, string>>;

/** 各語言、各角色的預設中日韓字族堆疊（第一個是主字族，其餘補缺字）。 */
const CJK: Record<FontRole, Partial<Record<BookLanguage, string[]>> & Record<'en', string[]>> = {
  serif: {
    'zh-Hant': ['Noto Serif TC', 'Noto Serif SC'], 'zh-Hans': ['Noto Serif SC', 'Noto Serif TC'],
    ja: ['Noto Serif JP', 'Noto Serif TC'], ko: ['Noto Serif KR', 'Noto Serif TC'],
    en: ['Noto Serif SC', 'Noto Serif TC'], de: ['Noto Serif SC', 'Noto Serif TC'], fr: ['Noto Serif SC', 'Noto Serif TC'],
  },
  sans: {
    'zh-Hant': ['Noto Sans TC', 'Noto Sans SC'], 'zh-Hans': ['Noto Sans SC', 'Noto Sans TC'],
    ja: ['Noto Sans JP', 'Noto Sans TC'], ko: ['Noto Sans KR', 'Noto Sans TC'],
    en: ['Noto Sans SC', 'Noto Sans TC'], de: ['Noto Sans SC', 'Noto Sans TC'], fr: ['Noto Sans SC', 'Noto Sans TC'],
  },
  kai: {
    'zh-Hant': ['LXGW WenKai TC', 'Noto Serif TC'], 'zh-Hans': ['LXGW WenKai TC', 'Noto Serif SC'],
    ja: ['Noto Serif JP', 'LXGW WenKai TC'], ko: ['Noto Serif KR', 'LXGW WenKai TC'],
    en: ['LXGW WenKai TC', 'Noto Serif SC'], de: ['LXGW WenKai TC', 'Noto Serif SC'], fr: ['LXGW WenKai TC', 'Noto Serif SC'],
  },
};
const LATIN: Record<FontRole, string> = { serif: 'Noto Serif', sans: 'Noto Sans', kai: 'Noto Serif' };

/** 中日韓字族（使用者指定的放第一個，其餘依語言預設補缺字）。 */
export function cjkFamilies(role: FontRole, layout: Pick<InteriorLayout, 'language' | 'script' | 'fontFaces'>): string[] {
  // 非中日韓的書：中日韓字族只補書中夾用的漢字，用英文書的預設
  const base = CJK[role][bookLanguage(layout)] ?? CJK[role].en;
  const pick = layout.fontFaces?.[role];
  return pick && isFontFace(pick, 'cjk') ? [famOf(pick), ...base.filter((f) => f !== pick)] : base;
}

/** 西文字族。 */
export function latinFamily(role: FontRole, layout: Pick<InteriorLayout, 'fontFaces'>): string {
  const pick = layout.fontFaces?.[`${role}Latin`];
  return pick && isFontFace(pick, 'latin') ? famOf(pick) : LATIN[role];
}

/** 有「QJ Latin <字族>」西文限定版的字族（fonts.css 與 src/fonts/library/*.css） */
export const LATIN_ONLY = new Set(['EB Garamond', 'Source Serif 4', 'Source Sans 3', 'Literata Variable', 'Crimson Pro Variable', ...REGISTRY_LATIN_ONLY]);

/** 中文書裡只負責西文字母與數字的字族（unicode-range 限定版，見 fonts.css「QJ Latin …」）。 */
export function latinOnlyFamily(role: FontRole, layout: Pick<InteriorLayout, 'fontFaces'>): string {
  const fam = latinFamily(role, layout);
  if (fam === 'Noto Serif') return 'QJ Latin Serif';
  if (fam === 'Noto Sans') return 'QJ Latin Sans';
  // 有西文限定版（fonts.css、字體庫樣式表）的才用；其他字族（自訂字體、展示字）整款排在前面
  return LATIN_ONLY.has(fam) ? `QJ Latin ${fam}` : fam;
}

/** 讀檔時清掉不認得或放錯群組的字族。 */
export function parseFontFaces(raw: unknown): FontFaces | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: FontFaces = {};
  for (const role of ['serif', 'sans', 'kai'] as const) {
    const r = raw as Record<string, unknown>;
    if (isFontFace(r[role], 'cjk')) out[role] = r[role] as string;
    if (isFontFace(r[`${role}Latin`], 'latin')) out[`${role}Latin`] = r[`${role}Latin`] as string;
  }
  return Object.keys(out).length ? out : undefined;
}
