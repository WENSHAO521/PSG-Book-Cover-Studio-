import { isChinese, isLanguageTag, LANGUAGES, type LanguageTag } from './languages';
import { isRoleId, ONIX_LIST_17, roleTerm, ROLES, type RoleId } from './roles';

/**
 * 出版貢獻者（Contributor System）：書稿裡唯一的作者與貢獻者資料來源。
 * 封面、書脊、扉頁、版權頁、ONIX、CSV、EPUB 與學術引用都由這裡的資料經署名引擎產生，母版不另存作者資料。
 * 貢獻者 ID 建立後不再改變（改姓名不重新產生 ID）。
 */

export type ContributorKind = 'person' | 'organization';

/** 某一語言的姓名版本。display 是使用者確認的完整顯示名稱；family／given 是結構化姓名。 */
export interface LocalName {
  display?: string;
  family?: string;
  given?: string;
}

export interface ContributorRole {
  role: RoleId | 'custom';
  /** 署名用語覆寫或自訂角色名稱（依語言）；空字串＝不印角色字樣 */
  labels?: Partial<Record<LanguageTag, string>>;
  /** 自訂角色的 ONIX 代碼（必須是 List 17 的代碼） */
  onix?: string;
  /** 舊資料遷移時的原始角色文字 */
  legacy?: string;
  /** 遷移無法對應，待使用者確認 */
  review?: boolean;
}

/** 出版位置。印刷位置的顯示設定不影響標準書目（onix、csv、epub、bibliography）是否收錄。 */
export type Placement = 'cover' | 'spine' | 'back' | 'frontFlap' | 'backFlap' | 'titlePage' | 'colophon' | 'bios' | 'onix' | 'csv' | 'epub' | 'bibliography';

export const PLACEMENTS: { id: Placement; label: string; print: boolean }[] = [
  { id: 'cover', label: '封面', print: true }, { id: 'spine', label: '書脊', print: true }, { id: 'back', label: '封底', print: true },
  { id: 'frontFlap', label: '前勒口', print: true }, { id: 'backFlap', label: '後勒口', print: true }, { id: 'titlePage', label: '扉頁', print: true },
  { id: 'colophon', label: '版權頁', print: true }, { id: 'bios', label: '作者與貢獻者簡介', print: true },
  { id: 'onix', label: 'ONIX', print: false }, { id: 'csv', label: 'CSV', print: false }, { id: 'epub', label: 'EPUB 元數據', print: false },
  { id: 'bibliography', label: '書目導出', print: false },
];

export interface Contributor {
  id: string;
  kind: ContributorKind;
  /** 原始姓名（作者本人或原書使用的寫法） */
  name: string;
  /** 原始姓名的語言 */
  nameLang?: LanguageTag;
  /** 原始姓名的姓、名（結構化，選填） */
  family?: string;
  given?: string;
  /** 羅馬字姓名（例如 Wang Yanan） */
  romanized?: string;
  /** 筆名或其他出版署名；usePseudonym 時印刷署名用這個 */
  pseudonym?: string;
  usePseudonym?: boolean;
  /** 各語言姓名版本（使用者輸入或確認，系統不自動覆寫） */
  names?: Partial<Record<LanguageTag, LocalName>>;
  /** 主要簡介（舊資料的 bio） */
  bio: string;
  /** 各語言簡介 */
  bios?: Partial<Record<LanguageTag, string>>;
  affiliation?: string;
  country?: string;
  born?: string;
  died?: string;
  orcid?: string;
  isni?: string;
  /** 角色（依角色排列順序）；同一位貢獻者可有多個角色 */
  roles: ContributorRole[];
  /** 主要角色在 roles 裡的位置；不填為第一個 */
  primary?: number;
  /** 自訂署名（依語言）；有值時這位貢獻者的署名直接用這段文字 */
  custom?: Partial<Record<LanguageTag, string>>;
  /** 各出版位置的顯示開關；不填依角色預設 */
  show?: Partial<Record<Placement, boolean>>;
  /** 分冊適用範圍（分冊 ID）；不填＝全部分冊 */
  volumes?: string[];
  /** 篇章責任者：只負責這些章（章 ID），不進入整書署名 */
  chapters?: string[];
  /** 署名分組：同角色的貢獻者可分成不同組（例如原著作者與今人合著分列）；不填＝依角色自動分組 */
  group?: string;
  /** 書脊上這位貢獻者姓名的縮放（0.6–1.4）；不填＝與同組一致 */
  spineScale?: number;
}

/** 署名版面設定（整本書）。語言不填＝跟隨書籍語言。 */
export interface CreditSettings {
  coverLang?: LanguageTag;
  spineLang?: LanguageTag;
  titleLang?: LanguageTag;
  /** 封面並列的第二語言署名（例如中英並列） */
  coverLang2?: LanguageTag;
  /** grouped：相同角色合併；perPerson：每人一行 */
  layout?: 'grouped' | 'perPerson';
  /** 中日韓：姓名在前（王亞南 著）或角色在前（主編 王亞南） */
  order?: 'nameFirst' | 'roleFirst';
  hideRoles?: boolean;
  /** 封面只印主要署名（第一組），隱藏次要貢獻者 */
  hideSecondary?: boolean;
  /** 自訂整段署名（依位置），一行一組；清空即恢復自動署名 */
  custom?: Partial<Record<'cover' | 'spine' | 'titlePage', string>>;
  /** 書脊責任者署名版面；不填＝自動 */
  spine?: SpineCreditSettings;
}

/**
 * 書脊多人排列：
 * single 單列直排；columns 左右並列直排；stack 上下單列直排；stackH 上下橫排（姓名橫寫、逐行堆疊）；matrix 多列矩陣；auto 依書脊寬度自動選擇。
 */
export const SPINE_ARRANGEMENTS = ['auto', 'single', 'columns', 'stack', 'stackH', 'matrix'] as const;
export type SpineArrangement = (typeof SPINE_ARRANGEMENTS)[number];

/** 簡略署名：first＝第一位＋「等」；selected＝指定的人（多於一位時加「等」）；primary＝只印主要署名組；namesOnly＝只印姓名；custom＝自訂文字。 */
export const SPINE_ABBREV_MODES = ['first', 'selected', 'primary', 'namesOnly', 'custom'] as const;
export interface SpineAbbreviation {
  mode: (typeof SPINE_ABBREV_MODES)[number];
  /** selected：要保留的貢獻者 ID（依原順序） */
  ids?: string[];
  /** custom：書脊上要印的文字，一行一組 */
  text?: string;
}

export interface SpineCreditSettings {
  /** primary＝只印主要署名組（舊版行為）；all＝印全部書脊署名組（著、整理、導讀……） */
  scope?: 'primary' | 'all';
  arrangement?: SpineArrangement;
  /** 多組署名：stack＝上下接續；side＝左右並列 */
  groupFlow?: 'stack' | 'side';
  /** shared＝同組共用一個責任方式；each＝每人各自標示；hidden＝不印責任方式 */
  roleMode?: 'shared' | 'each' | 'hidden';
  /** 共用責任方式的位置 */
  rolePos?: 'below' | 'above' | 'after' | 'before';
  /** 左右並列的閱讀順序；傳統母版預設由右至左 */
  order?: 'rtl' | 'ltr';
  /** 姓名列的對齊（直排：上下；橫排：左右） */
  align?: 'start' | 'center' | 'end';
  /** 姓名字數不同時撐成等寬（例如兩字名撐開對齊三字名）；預設開 */
  justify?: boolean;
  /** 多列矩陣的列數；不填＝自動 */
  matrixCols?: number;
  /** 使用者選定的簡略署名；不填＝完整署名 */
  abbreviate?: SpineAbbreviation;
  /** 放不下時允許自動改為「第一位＋等」；預設不允許，只提示 */
  allowAutoAbbrev?: boolean;
  /** 姓名、責任方式字級比例 */
  nameScale?: number;
  roleScale?: number;
  /** 最小字級（pt）；不填＝6 */
  minPt?: number;
  /** 固定字級（pt）；有值時不自動縮放 */
  fixedPt?: number;
  /** 間距（以姓名字高為單位） */
  nameGap?: number;
  groupGap?: number;
  roleGap?: number;
  colGap?: number;
}

/** 建立新貢獻者（預設為個人、作者）。 */
export const newContributor = (id: string, name = '', role: RoleId = 'author'): Contributor => ({ id, kind: 'person', name, bio: '', roles: [{ role }] });

// ---------- 姓名 ----------

const hasHan = (s: string) => /[㐀-鿿豈-﫿\u{20000}-\u{3134f}]/u.test(s);
const hasLatin = (s: string) => /[A-Za-zÀ-ɏ]/.test(s);

/** 依語言規則組合姓、名。 */
export function composeName(family: string, given: string, lang: LanguageTag): string {
  const f = family.trim();
  const g = given.trim();
  if (!f || !g) return f || g;
  const rules = LANGUAGES[lang].names;
  return rules.order === 'family' ? f + rules.join + g : g + rules.join + f;
}

/** 某語言的姓名是否已由使用者提供（不含回退）。 */
export function hasLocalName(c: Contributor, lang: LanguageTag): boolean {
  const n = c.names?.[lang];
  if (n && (n.display?.trim() || (n.family?.trim() && n.given?.trim()))) return true;
  if (c.nameLang === lang && c.name.trim()) return true;
  if (LANGUAGES[lang].script === 'Latn' && c.romanized?.trim()) return true;
  return false;
}

/**
 * 某語言要印的姓名。依序：該語言的確認姓名 → 原始姓名（同語言或同文字系統）→ 西文語言用羅馬字 → 原始姓名。
 * 不自動翻譯或轉寫；缺少的語言版本由品質檢查提示。
 */
export function displayName(c: Contributor, lang: LanguageTag): string {
  if (c.usePseudonym && c.pseudonym?.trim()) return c.pseudonym.trim();
  const n = c.names?.[lang];
  if (n?.display?.trim()) return n.display.trim();
  if (n?.family?.trim() || n?.given?.trim()) return composeName(n.family ?? '', n.given ?? '', lang);
  const original = c.name.trim() || composeName(c.family ?? '', c.given ?? '', c.nameLang ?? lang);
  const latinTarget = LANGUAGES[lang].script === 'Latn';
  if (latinTarget && c.romanized?.trim() && !hasLatin(original)) return c.romanized.trim();
  return original;
}

/** 這個姓名在目標語言是否需要另外提供版本（例如漢字姓名印在英文封面）。 */
export function needsLocalName(c: Contributor, lang: LanguageTag): boolean {
  if (hasLocalName(c, lang)) return false;
  const original = c.name.trim();
  if (!original) return false;
  const script = LANGUAGES[lang].script;
  if (!['Hans', 'Hant', 'Jpan', 'Kore'].includes(script)) return hasHan(original) || (script === 'Latn' && !hasLatin(original));
  // 中文簡繁之間可共用原始寫法，但日文、韓文需要各自確認的字形或韓文名
  if (lang === 'ko') return hasHan(original);
  if (lang === 'ja' && c.nameLang && isChinese(c.nameLang)) return true;
  return false;
}

/** 簡介：該語言的簡介，否則主要簡介。 */
export const bioOf = (c: Contributor, lang: LanguageTag) => c.bios?.[lang]?.trim() || c.bio.trim();

const roleDef = (r: ContributorRole) => (r.role === 'custom' ? null : ROLES[r.role]);
/** 署名排序權重（自訂角色排在學術增補之後）。 */
const rankOf = (r: ContributorRole) => roleDef(r)?.rank ?? 6.5;
export const isAcademicRole = (r: ContributorRole) => roleDef(r)?.academic ?? true;
export const isProductionRole = (r: ContributorRole) => roleDef(r)?.category === 'production';

/** 角色在某語言的署名用語。 */
export function roleLabel(r: ContributorRole, lang: LanguageTag, form: 'verb' | 'noun' = 'verb'): string {
  const own = r.labels?.[lang];
  if (own !== undefined) return own;
  if (r.role === 'custom') {
    // 自訂角色沒有這個語言的名稱：用中文名稱（簡繁互通）或任一已填名稱
    const sibling = lang === 'zh-Hans' ? r.labels?.['zh-Hant'] : lang === 'zh-Hant' ? r.labels?.['zh-Hans'] : undefined;
    return sibling ?? Object.values(r.labels ?? {}).find((x) => x?.trim()) ?? r.legacy ?? '';
  }
  const t = roleTerm(r.role, lang);
  return form === 'verb' ? t.verb : t.noun;
}

/** ONIX 代碼：登錄角色用核對過的代碼，自訂角色只接受 List 17 裡的代碼。 */
export function onixCodes(r: ContributorRole): string[] {
  if (r.role === 'custom') return r.onix && ONIX_LIST_17.has(r.onix) ? [r.onix] : [];
  return ROLES[r.role].onix;
}

/** 這位貢獻者在某出版位置要列出的角色。 */
export function rolesAt(c: Contributor, placement: Placement): ContributorRole[] {
  const explicit = c.show?.[placement];
  if (explicit === false) return [];
  const front = (r: ContributorRole) => roleDef(r)?.front ?? true;
  const filter: Record<Placement, (r: ContributorRole) => boolean> = {
    cover: front, titlePage: front, frontFlap: front, back: front, backFlap: front,
    spine: (r) => roleDef(r)?.spine ?? false,
    colophon: () => true,
    bios: () => true,
    onix: (r) => onixCodes(r).length > 0,
    csv: () => true,
    epub: (r) => isAcademicRole(r) || onixCodes(r).length > 0,
    bibliography: isAcademicRole,
  };
  // 篇章責任者不進入整書的印刷署名與書目（但可在版權頁與簡介列出）
  if (c.chapters?.length && explicit !== true && !['colophon', 'bios', 'csv'].includes(placement)) return [];
  const own = c.roles.filter(filter[placement]);
  // 使用者明確開啟這個位置：沒有預設角色時列出全部非製作角色
  if (explicit === true && !own.length) return c.roles.filter((r) => !isProductionRole(r) || placement === 'colophon');
  return own;
}

/** 書脊是否印出全部署名組（新書稿預設）；v3 以前的書稿遷移為只印主要署名。 */
export const spineShowsAll = (s?: CreditSettings) => (s?.spine?.scope ?? 'all') === 'all';

/**
 * 書脊「全部署名」時這位貢獻者要列出的角色：與封面相同（著、編、譯、整理、導讀……，不含製作人員），
 * 書脊的個別開關仍然優先。
 */
export function spineRolesAll(c: Contributor): ContributorRole[] {
  const show: Partial<Record<Placement, boolean>> = { ...c.show };
  delete show.cover;
  if (c.show?.spine !== undefined) show.cover = c.show.spine;
  return rolesAt({ ...c, show }, 'cover');
}

export const appliesToVolume = (c: Contributor, volumeId?: string) => !volumeId || !c.volumes?.length || c.volumes.includes(volumeId);

// ---------- 署名引擎 ----------

export interface CreditLine {
  /** 整行文字（依語言規則排好） */
  text: string;
  names: string[];
  /** 角色字樣（中日韓：整理、導讀；西文：Edited and introduced by） */
  role: string;
  /** 角色在前（西文）或在後（中日韓） */
  roleFirst: boolean;
  roles: ContributorRole[];
  contributorIds: string[];
  /** 第一組＝主要署名 */
  primary: boolean;
  lang: LanguageTag;
  dir: 'ltr' | 'rtl';
  /** 自訂署名 */
  custom?: true;
}

export interface CreditOptions {
  placement: Placement;
  lang: LanguageTag;
  volumeId?: string;
  settings?: CreditSettings;
}

const lowerFirst = (s: string, lang: LanguageTag) => (lang === 'de' || !s ? s : s[0]!.toLowerCase() + s.slice(1));

/**
 * 由姓名與責任方式組成一行署名文字（與 creditLines 的組法相同），
 * 供簡略署名後重組側轉、橫排書脊的整行文字。
 */
export function creditLineText(names: string[], role: string, roleFirst: boolean, lang: LanguageTag): string {
  const info = LANGUAGES[lang];
  const nameText = joinNames(names, lang);
  if (!role) return nameText;
  const cjk = info.names.order === 'family' && info.names.join === '' && info.names.roleFirst === false && ['Hans', 'Hant', 'Jpan', 'Kore'].includes(info.script);
  if (cjk) return roleFirst ? role + info.names.gap + nameText : nameText + info.names.gap + role;
  // 西文：動詞片語（Edited by）在前；名詞片語（bare）不印
  return roleFirst ? role + ' ' + nameText : nameText;
}

function joinNames(names: string[], lang: LanguageTag, cjkSep?: string): string {
  const r = LANGUAGES[lang].names;
  if (r.order === 'family' && r.join === '') return names.join(cjkSep ?? r.list);
  if (names.length < 2) return names.join('');
  return names.slice(0, -1).join(r.list) + r.last + names[names.length - 1];
}

/** 西文角色片語：可合併的分詞（Edited and introduced by），名詞片語各自成段。 */
function latinPhrases(roles: ContributorRole[], lang: LanguageTag): { text: string; bare: boolean }[] {
  const rules = LANGUAGES[lang].names;
  const parts: { core: string; kind: 'v' | 'n'; by: string }[] = [];
  for (const r of roles) {
    const label = r.labels?.[lang];
    if (label !== undefined) {
      parts.push({ core: label, kind: 'n', by: '' });
      continue;
    }
    if (r.role === 'custom') {
      parts.push({ core: roleLabel(r, lang), kind: 'n', by: '' });
      continue;
    }
    const t = roleTerm(r.role, lang);
    parts.push({ core: t.verb, kind: t.kind, by: t.by ?? rules.by });
  }
  if (parts.every((p) => !p.core)) return [{ text: '', bare: true }];
  const merged: { cores: string[]; kind: 'v' | 'n'; by: string }[] = [];
  for (const p of parts.filter((x) => x.core)) {
    const last = merged[merged.length - 1];
    if (last && last.kind === p.kind && last.by === p.by && p.by !== '' && p.by !== ':') last.cores.push(p.core);
    else merged.push({ cores: [p.core], kind: p.kind, by: p.by });
  }
  return merged.map((m) => {
    const head = m.cores.length > 1
      ? m.cores.slice(0, -1).map((x, i) => (i ? lowerFirst(x, lang) : x)).join(', ') + rules.roles + lowerFirst(m.cores[m.cores.length - 1]!, lang)
      : m.cores[0]!;
    return { text: m.by === ':' ? head + ':' : m.by ? head + ' ' + m.by : head, bare: false };
  });
}

interface Entry { c: Contributor; index: number; roles: ContributorRole[]; name: string }

/**
 * 產生某一出版位置、某一語言的署名行。
 * 相同角色組合的貢獻者合併成一行；不同角色分行；同一人的多個角色合併（整理、導讀）。
 */
export function creditLines(contributors: Contributor[], o: CreditOptions): CreditLine[] {
  const s = o.settings ?? {};
  const lang = o.lang;
  const info = LANGUAGES[lang];
  const cjk = info.names.order === 'family' && info.names.join === '' && info.names.roleFirst === false && ['Hans', 'Hant', 'Jpan', 'Kore'].includes(info.script);
  const customKey = o.placement === 'cover' || o.placement === 'spine' || o.placement === 'titlePage' ? o.placement : null;
  const custom = customKey ? s.custom?.[customKey] : undefined;
  if (custom?.trim()) {
    return custom.split(/\r?\n/).map((t) => t.trim()).filter(Boolean).map((text, i) => ({
      text, names: [text], role: '', roleFirst: false, roles: [], contributorIds: [], primary: i === 0, lang, dir: info.dir, custom: true,
    }));
  }
  const at = (c: Contributor) => (o.placement === 'spine' && spineShowsAll(s) ? spineRolesAll(c) : rolesAt(c, o.placement));
  const entries: Entry[] = contributors
    .map((c, index) => ({ c, index, roles: at(c), name: displayName(c, lang) }))
    .filter((e) => e.name && e.roles.length && appliesToVolume(e.c, o.volumeId));
  // 每人一行，或依角色組合分組
  const key = (e: Entry) => (s.layout === 'perPerson' || e.c.custom?.[lang]?.trim() ? 'p:' + e.c.id : e.roles.map((r) => r.role + ':' + roleLabel(r, lang)).join('|') + (e.c.group ? '#' + e.c.group : ''));
  const groups = new Map<string, Entry[]>();
  for (const e of entries) groups.set(key(e), [...(groups.get(key(e)) ?? []), e]);
  const ordered = [...groups.values()].sort((a, b) => {
    const ra = Math.min(...a[0]!.roles.map(rankOf));
    const rb = Math.min(...b[0]!.roles.map(rankOf));
    return ra - rb || a[0]!.index - b[0]!.index;
  });
  const lines: CreditLine[] = [];
  ordered.forEach((g, gi) => {
    const names = g.map((e) => e.name);
    const roles = g[0]!.roles;
    const base = { names, roles, contributorIds: g.map((e) => e.c.id), primary: gi === 0, lang, dir: info.dir };
    const own = g.length === 1 ? g[0]!.c.custom?.[lang]?.trim() : undefined;
    if (own) {
      lines.push({ ...base, text: own, role: '', roleFirst: false, custom: true });
      return;
    }
    const nameText = joinNames(names, lang);
    if (s.hideRoles) {
      lines.push({ ...base, text: nameText, role: '', roleFirst: false });
      return;
    }
    if (cjk) {
      const role = roles.map((r) => roleLabel(r, lang)).filter(Boolean).join(info.names.roles);
      const roleFirst = s.order === 'roleFirst';
      const text = !role ? nameText : roleFirst ? role + info.names.gap + nameText : nameText + info.names.gap + role;
      lines.push({ ...base, text, role, roleFirst });
      return;
    }
    for (const p of latinPhrases(roles, lang)) {
      lines.push({ ...base, text: p.bare ? nameText : p.text + ' ' + nameText, role: p.text, roleFirst: !p.bare });
    }
  });
  if (s.hideSecondary && (o.placement === 'cover' || o.placement === 'spine')) return lines.filter((l) => l.primary);
  return lines;
}

/** 全部有姓名的貢獻者（舊 authorNames 的語意：簡介、搜尋、PDF 作者欄）。 */
export function allNames(contributors: Contributor[], lang?: LanguageTag): string[] {
  return contributors.map((c) => (lang ? displayName(c, lang) : c.name.trim())).filter(Boolean);
}

// ---------- 讀檔與舊資料遷移 ----------

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const optStr = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);

function langMap<T>(v: unknown, f: (x: unknown) => T | undefined): Partial<Record<LanguageTag, T>> | undefined {
  if (!isObj(v)) return undefined;
  const out: Partial<Record<LanguageTag, T>> = {};
  for (const [k, x] of Object.entries(v)) {
    if (!isLanguageTag(k)) continue;
    const val = f(x);
    if (val !== undefined) out[k] = val;
  }
  return Object.keys(out).length ? out : undefined;
}

const PLACEMENT_IDS = PLACEMENTS.map((p) => p.id);

function parseRole(v: unknown): ContributorRole | null {
  if (!isObj(v)) return null;
  const role = isRoleId(v.role) ? v.role : v.role === 'custom' ? 'custom' : null;
  if (!role) return null;
  const labels = langMap(v.labels, (x) => (typeof x === 'string' ? x : undefined));
  return {
    role,
    ...(labels ? { labels } : {}),
    ...(typeof v.onix === 'string' && ONIX_LIST_17.has(v.onix) ? { onix: v.onix } : {}),
    ...(optStr(v.legacy) ? { legacy: str(v.legacy) } : {}),
    ...(v.review === true ? { review: true } : {}),
  };
}

/** 讀入一位貢獻者；不合法的欄位丟掉，ID 保留。 */
export function parseContributor(v: Record<string, unknown>, id: string): Contributor {
  const roles = (Array.isArray(v.roles) ? v.roles : []).map(parseRole).filter((r): r is ContributorRole => r !== null);
  const names = langMap(v.names, (x) => {
    if (!isObj(x)) return undefined;
    const n: LocalName = {};
    for (const k of ['display', 'family', 'given'] as const) if (typeof x[k] === 'string' && x[k]) n[k] = x[k] as string;
    return Object.keys(n).length ? n : undefined;
  });
  const show = isObj(v.show) ? Object.fromEntries(PLACEMENT_IDS.filter((p) => typeof (v.show as Record<string, unknown>)[p] === 'boolean').map((p) => [p, (v.show as Record<string, boolean>)[p]])) : undefined;
  const ids = (x: unknown) => (Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string' && !!y) : []);
  const opt = <K extends keyof Contributor>(k: K, val: Contributor[K] | undefined) => (val === undefined ? {} : { [k]: val });
  return {
    id,
    kind: v.kind === 'organization' ? 'organization' : 'person',
    name: str(v.name),
    ...opt('nameLang', isLanguageTag(v.nameLang) ? v.nameLang : undefined),
    ...opt('family', optStr(v.family)), ...opt('given', optStr(v.given)), ...opt('romanized', optStr(v.romanized)),
    ...opt('pseudonym', optStr(v.pseudonym)), ...(v.usePseudonym === true ? { usePseudonym: true } : {}),
    ...opt('names', names),
    bio: str(v.bio),
    ...opt('bios', langMap(v.bios, (x) => (typeof x === 'string' && x ? x : undefined))),
    ...opt('affiliation', optStr(v.affiliation)), ...opt('country', optStr(v.country)),
    ...opt('born', optStr(v.born)), ...opt('died', optStr(v.died)),
    ...opt('orcid', optStr(v.orcid)), ...opt('isni', optStr(v.isni)),
    roles: roles.length ? roles : [{ role: 'author' }],
    ...(typeof v.primary === 'number' && Number.isInteger(v.primary) && v.primary > 0 && v.primary < roles.length ? { primary: v.primary } : {}),
    ...opt('custom', langMap(v.custom, (x) => (typeof x === 'string' && x.trim() ? x : undefined))),
    ...(show && Object.keys(show).length ? { show } : {}),
    ...(ids(v.volumes).length ? { volumes: ids(v.volumes) } : {}),
    ...(ids(v.chapters).length ? { chapters: ids(v.chapters) } : {}),
    ...opt('group', optStr(v.group)?.trim()),
    ...(typeof v.spineScale === 'number' && Number.isFinite(v.spineScale) && v.spineScale !== 1 ? { spineScale: Math.min(1.4, Math.max(0.6, v.spineScale)) } : {}),
  };
}

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined => (typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : undefined);
const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined);

/** 讀取書脊署名設定；不認得的值丟棄。 */
export function parseSpineCredits(v: unknown): SpineCreditSettings | undefined {
  if (!isObj(v)) return undefined;
  const out: SpineCreditSettings = {};
  const set = <K extends keyof SpineCreditSettings>(k: K, val: SpineCreditSettings[K] | undefined) => { if (val !== undefined) out[k] = val; };
  set('scope', oneOf(['primary', 'all'] as const, v.scope));
  set('arrangement', oneOf(SPINE_ARRANGEMENTS, v.arrangement));
  set('groupFlow', oneOf(['stack', 'side'] as const, v.groupFlow));
  set('roleMode', oneOf(['shared', 'each', 'hidden'] as const, v.roleMode));
  set('rolePos', oneOf(['below', 'above', 'after', 'before'] as const, v.rolePos));
  set('order', oneOf(['rtl', 'ltr'] as const, v.order));
  set('align', oneOf(['start', 'center', 'end'] as const, v.align));
  if (typeof v.justify === 'boolean') out.justify = v.justify;
  const cols = num(v.matrixCols, 1, 8); if (cols !== undefined) out.matrixCols = Math.round(cols);
  if (isObj(v.abbreviate)) {
    const mode = oneOf(SPINE_ABBREV_MODES, v.abbreviate.mode);
    if (mode) {
      const a: SpineAbbreviation = { mode };
      const ids = Array.isArray(v.abbreviate.ids) ? v.abbreviate.ids.filter((x): x is string => typeof x === 'string' && !!x) : [];
      if (ids.length) a.ids = ids;
      if (typeof v.abbreviate.text === 'string' && v.abbreviate.text.trim()) a.text = v.abbreviate.text;
      out.abbreviate = a;
    }
  }
  if (v.allowAutoAbbrev === true) out.allowAutoAbbrev = true;
  set('nameScale', num(v.nameScale, 0.5, 2));
  set('roleScale', num(v.roleScale, 0.5, 2));
  set('minPt', num(v.minPt, 4, 24));
  set('fixedPt', num(v.fixedPt, 4, 72));
  set('nameGap', num(v.nameGap, 0, 3));
  set('groupGap', num(v.groupGap, 0, 4));
  set('roleGap', num(v.roleGap, 0, 3));
  set('colGap', num(v.colGap, 0, 4));
  return Object.keys(out).length ? out : undefined;
}

/** 舊版全書著作方式 → 角色 ID。只收明確的寫法；認不出的保留原文、標為待確認。 */
const LEGACY_ROLES: [RegExp, RoleId][] = [
  [/^(著|撰|著者|作|撰著|written by|by|author)$/i, 'author'],
  [/^(原著)$/, 'original-author'],
  [/^(合著)$/, 'co-author'],
  [/^(编著|編著)$/, 'compiler-author'],
  [/^(主编|主編|editor-in-chief)$/i, 'chief-editor'],
  [/^(副主编|副主編)$/, 'deputy-editor'],
  [/^(执行主编|執行主編)$/, 'executive-editor'],
  [/^(编|編|编者|編者|edited by|editor|editors|ed\.|eds\.)$/i, 'editor'],
  [/^(编纂|編纂)$/, 'compiler'],
  [/^(编选|編選|选编|選編)$/, 'selector'],
  [/^(译|譯|翻译|翻譯|translated by|translator)$/i, 'translator'],
  [/^(编译|編譯)$/, 'translator-editor'],
  [/^(译注|譯註|譯注)$/, 'translator-annotator'],
  [/^(整理)$/, 'collator'],
  [/^(校勘)$/, 'textual-critic'],
  [/^(点校|點校)$/, 'punctuator'],
  [/^(校注|校註)$/, 'annotating-editor'],
  [/^(注|注释|注釋)$/, 'annotator'],
  [/^(修订|修訂)$/, 'reviser'],
  [/^(改编|改編)$/, 'adapter'],
  [/^(监修|監修)$/, 'supervisor'],
];

export interface LegacyRoleResult {
  role: ContributorRole;
  /** 認出的角色 */
  mapped: boolean;
}

/**
 * 舊版 authorRole（全書單一著作方式）→ 個別角色。
 * 「等著」「等编著」去掉「等」後對應，原文另存為該語言的署名用語，印出結果不變。
 * 空白＝舊封面不印角色：對應為作者並把該語言用語設為空字串。
 */
export function mapLegacyRole(raw: string, lang: LanguageTag): LegacyRoleResult {
  const text = raw.trim();
  if (!text) return { role: { role: 'author', labels: { [lang]: '' } }, mapped: true };
  const core = text.replace(/^等\s*/, '');
  const hit = LEGACY_ROLES.find(([re]) => re.test(core));
  if (!hit) return { role: { role: 'custom', labels: { [lang]: text }, legacy: text, review: true }, mapped: false };
  const id = hit[1];
  const role: ContributorRole = { role: id, legacy: text };
  if (roleLabel({ role: id }, lang) !== text) role.labels = { [lang]: text };
  return { role, mapped: true };
}

/** 舊版作者（id、name、bio）＋全書 authorRole → 貢獻者。保留 ID、姓名、簡介與順序。 */
export function migrateLegacyAuthors(authors: unknown, authorRole: unknown, lang: LanguageTag, makeId: () => string): Contributor[] {
  const list = (Array.isArray(authors) ? authors : []).filter(isObj);
  const role = typeof authorRole === 'string' ? authorRole : '著';
  return list.map((a) => {
    const { role: r } = mapLegacyRole(role, lang);
    const name = str(a.name);
    return {
      id: str(a.id) || makeId(),
      kind: 'person' as const,
      name,
      ...(name.trim() ? { nameLang: lang } : {}),
      bio: str(a.bio),
      roles: [{ ...r, ...(r.labels ? { labels: { ...r.labels } } : {}) }],
    };
  });
}
