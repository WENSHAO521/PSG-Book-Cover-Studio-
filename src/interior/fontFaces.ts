import type { FontRole, InteriorLayout } from '../core/types';
import { bookLanguage, type BookLanguage } from './language';

/**
 * 正文可選字體：只列本站已內建、可商用的開源字型（SIL OFL 1.1，經 Fontsource 依 unicode-range 切片載入）。
 * 使用者為「宋體、黑體、楷體」三個字體角色各自指定字族；模板的 CSS 仍只認角色（--f-body、--f-head、--f-sans…），
 * 所以換字體不會改壞任何母版的版式，量測與成品用同一個字族堆疊。
 */
export type FaceGroup = 'cjk' | 'latin';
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
  { family: 'Noto Serif JP', name: '源ノ明朝（日本語）', group: 'cjk', roles: ['serif'], langs: ['ja'] },
  { family: 'Noto Sans JP', name: '源ノ角ゴシック（日本語）', group: 'cjk', roles: ['sans'], langs: ['ja'] },
  { family: 'Noto Serif KR', name: '본명조（한국어）', group: 'cjk', roles: ['serif'], langs: ['ko'] },
  { family: 'Noto Sans KR', name: '본고딕（한국어）', group: 'cjk', roles: ['sans'], langs: ['ko'] },
  { family: 'Noto Serif', name: 'Noto Serif', group: 'latin', roles: ['serif', 'kai'], langs: ['en', 'de', 'fr'] },
  { family: 'EB Garamond', name: 'EB Garamond', group: 'latin', roles: ['serif', 'kai'], langs: ['en', 'de', 'fr'] },
  { family: 'Source Serif 4', name: 'Source Serif 4', group: 'latin', roles: ['serif', 'kai'], langs: ['en', 'de', 'fr'] },
  { family: 'Noto Sans', name: 'Noto Sans', group: 'latin', roles: ['sans'], langs: ['en', 'de', 'fr'] },
  { family: 'Source Sans 3', name: 'Source Sans 3', group: 'latin', roles: ['sans'], langs: ['en', 'de', 'fr'] },
];

const KNOWN = new Set(FONT_FACES.map((f) => f.family));
export const isFontFace = (v: unknown, group?: FaceGroup): v is string =>
  typeof v === 'string' && KNOWN.has(v) && (!group || FONT_FACES.find((f) => f.family === v)!.group === group);

/** 每個角色可以分別指定中日韓字族與西文字族；不填＝依書籍語言的預設。 */
export type FontFaces = Partial<Record<`${FontRole}` | `${FontRole}Latin`, string>>;

/** 各語言、各角色的預設中日韓字族堆疊（第一個是主字族，其餘補缺字）。 */
const CJK: Record<FontRole, Record<BookLanguage, string[]>> = {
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
  const base = CJK[role][bookLanguage(layout)];
  const pick = layout.fontFaces?.[role];
  return pick && isFontFace(pick, 'cjk') ? [pick, ...base.filter((f) => f !== pick)] : base;
}

/** 西文字族。 */
export function latinFamily(role: FontRole, layout: Pick<InteriorLayout, 'fontFaces'>): string {
  const pick = layout.fontFaces?.[`${role}Latin`];
  return pick && isFontFace(pick, 'latin') ? pick : LATIN[role];
}

/** 中文書裡只負責西文字母與數字的字族（unicode-range 限定版，見 fonts.css「QJ Latin …」）。 */
export function latinOnlyFamily(role: FontRole, layout: Pick<InteriorLayout, 'fontFaces'>): string {
  const fam = latinFamily(role, layout);
  if (fam === 'Noto Serif') return 'QJ Latin Serif';
  if (fam === 'Noto Sans') return 'QJ Latin Sans';
  return `QJ Latin ${fam}`;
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
