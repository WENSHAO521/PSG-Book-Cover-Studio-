import type { Chapter } from './types';

/**
 * 稿件結構辨識：一級標題（# ）可能是「編」也可能是「章」。
 * - 「編」「部」與 Part 有明確編號時判定為編。
 * - 「篇」要看上下文：篇之下還有章節才是編；各篇之間沒有下層章節（例如十七篇各自成章）就照章排。
 * - 說不準的（第一部分、第一卷、上卷、Book）回傳「待確認」，照章處理，交給稿件管理人工指定，不改原稿。
 * - 出版者可以為整本書設定映射規則（例如「篇 → 章」），手動指定的單章結構永遠優先。
 */
export type StructureRole = 'part' | 'chapter';
export interface DetectedRole {
  role: StructureRole | 'pending';
  /** 判定依據，顯示在稿件結構樹 */
  reason: string;
}

/** 標題的語義單位：原始標題裡寫的是「編、卷、篇、部、章、節……」，與排版層級（編首頁、章）分開記。 */
export const STRUCTURE_UNITS = ['編', '卷', '篇', '部', '部分', '章', '講', '節', 'Part', 'Book', 'Chapter'] as const;
export type StructureUnit = (typeof STRUCTURE_UNITS)[number];
/** 整本書的結構映射規則：語義單位 → 排版層級；沒寫的照自動判定。 */
export type StructureRules = Partial<Record<StructureUnit, StructureRole>>;

export const isStructureUnit = (v: unknown): v is StructureUnit => STRUCTURE_UNITS.includes(v as StructureUnit);

const NUM = '[一二三四五六七八九十百零〇两兩\\d]+';
const TAIL = '(?=$|[\\s\\u3000:：、．.—-])';
/** 各語言的「第 N 部分」：Part I、Teil 2、Часть 1、Μέρος 1、الجزء ١、भाग 1、ภาค 1…（序數字詞寫法只收法文） */
export const PART_WORD = 'part|teil|partie|livre|parte|część|часть|частина|μέρος|phần|bagian|bahagian|kısım|الجزء|بخش|חלק|भाग|ภาค|အပိုင်း|ភាគ';
export const PART_NUMERAL = '(?:[ivxlc]+|[\\d٠-٩۰-۹०-९๐-๙၀-၉០-៩]+)';
const PART_NUM = PART_NUMERAL + '(?=$|[\\s\\u3000:：.．,—–-])';
const WORLD_PART = new RegExp(`^(?:${PART_WORD})\\s+${PART_NUM}`, 'i');
const PART = new RegExp(`^(?:第\\s*${NUM}\\s*[編编]|第\\s*${NUM}\\s*部(?!分)|[上中下][編编]${TAIL}|part\\s+(?:[ivxlc]+|\\d+)\\b|(?:teil|partie|livre)\\s+(?:[ivxlc]+|\\d+)\\b|(?:première|deuxième|troisième|quatrième|cinquième|\\d+e)\\s+partie\\b|제\\s*\\d+\\s*부${TAIL})`, 'i');
/** 「篇」：可能是編（篇下有章），也可能是章（各篇獨立成章），要看上下文。 */
const PIAN = new RegExp(`^(?:第\\s*${NUM}\\s*篇|[上中下]篇${TAIL})`);
const AMBIGUOUS = new RegExp(`^(?:第\\s*${NUM}\\s*(?:部分|卷)|[上中下]卷${TAIL}|book\\s+(?:[ivxlc]+|\\d+)\\b)`, 'i');
const isWorldPart = (t: string) => WORLD_PART.test(t);
const CHAPTER = new RegExp(`^(?:第\\s*${NUM}\\s*[章講讲課课]|chapter\\s+(?:[ivxlc]+|\\d+)\\b)`, 'i');

const clean = (t: string) => t.trim().replace(/^[\s\u3000]+/, '');

/** A part introduction is not a numbered section. */
export const isPartIntroTitle = (title: string) => /^(?:編首語|编首语|編首言|编首言|編導言|编导言|part\s+(?:introduction|preface))(?=$|[\s\u3000:：、．。—–-])/i.test(clean(title));

/** 標題開頭寫的語義單位，例如「第三篇 實證」→ 篇、「卷上」不算、「Chapter 2」→ Chapter。 */
export function unitOf(title: string): StructureUnit | undefined {
  const t = clean(title);
  const zh = new RegExp(`^(?:第\\s*${NUM}\\s*(部分|[編编卷篇部章講讲課课節节])|([上中下])([編编卷篇])${TAIL})`).exec(t);
  if (zh) {
    const w = zh[1] ?? zh[3]!;
    return ({ 编: '編', 讲: '講', 課: '講', 课: '講', 节: '節' } as Record<string, StructureUnit>)[w] ?? (w as StructureUnit);
  }
  if (isWorldPart(t) || /^제\s*\d+\s*부/i.test(t) || /^(?:première|deuxième|troisième|quatrième|cinquième|\d+e)\s+partie\b/i.test(t)) return 'Part';
  if (/^book\s+(?:[ivxlc]+|\d+)\b/i.test(t)) return 'Book';
  if (/^chapter\s+(?:[ivxlc]+|\d+)\b|^제\s*\d+\s*장/i.test(t)) return 'Chapter';
  return undefined;
}

/** 單看一個標題的判定（沒有上下文）。「篇」單看說不準，回傳待確認。 */
export function detectRole(title: string): DetectedRole {
  const t = clean(title);
  if (PART.test(t)) return { role: 'part', reason: `標題以「${PART.exec(t)![0]}」開頭` };
  if (isWorldPart(t)) return { role: 'part', reason: `標題以「${WORLD_PART.exec(t)![0]}」開頭` };
  if (CHAPTER.test(t)) return { role: 'chapter', reason: `標題以「${CHAPTER.exec(t)![0]}」開頭` };
  if (PIAN.test(t)) return { role: 'pending', reason: `「${PIAN.exec(t)![0]}」要看篇下有沒有章節` };
  if (AMBIGUOUS.test(t)) return { role: 'pending', reason: `「${AMBIGUOUS.exec(t)![0]}」可能是編，也可能是章` };
  return { role: 'chapter', reason: '一般章名' };
}

/** 章節第一行的標題文字（# 標題）。 */
export function firstTitle(md: string): string {
  const m = /^\s*#\s+(.+?)\s*(?:\{#[^}]*\})?\s*$/m.exec(md.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n(---|\.\.\.)\s*(\r?\n|$)/, ''));
  return m?.[1] ?? '';
}

/** 一章的結構判定結果。 */
export interface RoleInfo {
  role: StructureRole;
  /** manual 單章手動指定；rule 全書映射規則；context 依上下文判定；auto 依標題判定；pending 說不準，暫照章處理 */
  status: 'manual' | 'rule' | 'context' | 'auto' | 'pending';
  reason: string;
  unit?: StructureUnit;
  /** 待確認時依上下文給的建議（不自動套用） */
  suggest?: StructureRole;
}

type RoleSource = Pick<Chapter, 'id' | 'md' | 'kind' | 'role'> & { volume?: number };
const KIND_ORDER = { front: 0, body: 1, back: 2 } as const;
/** 書的實際次序：分冊 → 書前、正文、書後 → 原來的順序（與排版 volumeChapters 相同）。 */
const bookOrder = <T extends RoleSource>(list: T[]): T[] => list.map((c, i) => ({ c, i })).sort((a, b) => (a.c.volume ?? 0) - (b.c.volume ?? 0) || KIND_ORDER[a.c.kind] - KIND_ORDER[b.c.kind] || a.i - b.i).map(({ c }) => c);

/**
 * 依全書上下文判定每章的結構。手動指定（Chapter.role）永遠優先，其次是全書映射規則，再來才是自動判定。
 * 「篇」依上下文：篇之後、下一個篇（或編、書後資料）之前還有別的正文章節，篇就是編；否則照章排。
 * 卷、部分、Book 仍標待確認（不自動改變舊書稿的排法），但會附上依上下文的建議。
 */
export function resolveRoles(chapters: RoleSource[], rules: StructureRules = {}): Map<string, RoleInfo> {
  const out = new Map<string, RoleInfo>();
  const titles = chapters.map((c) => firstTitle(c.md));
  const units = titles.map(unitOf);
  /** 從第 i 章往後找：在同一單位（或更高的編）、書前書後資料出現之前，有沒有下層章節 */
  const hasChildren = (i: number) => {
    const u = units[i];
    for (let j = i + 1; j < chapters.length; j++) {
      const c = chapters[j]!;
      if (c.kind !== 'body') return false;
      if (isPartIntroTitle(titles[j]!)) continue;
      const v = units[j];
      if (v === u || PART.test(clean(titles[j]!))) return false;
      return true;
    }
    return false;
  };
  chapters.forEach((c, i) => {
    const unit = units[i];
    const base = unit ? { unit } : {};
    if (c.kind !== 'body') { out.set(c.id, { role: 'chapter', status: 'auto', reason: '書前、書後資料照章排', ...base }); return; }
    if (c.role) { out.set(c.id, { role: c.role, status: 'manual', reason: '手動指定', ...base }); return; }
    const ruled = unit ? rules[unit] : undefined;
    if (ruled) { out.set(c.id, { role: ruled, status: 'rule', reason: `全書規則：「${unit}」排成${ruled === 'part' ? '編' : '章'}`, ...base }); return; }
    const t = titles[i]!;
    if (PIAN.test(clean(t))) {
      const kids = hasChildren(i);
      out.set(c.id, { role: kids ? 'part' : 'chapter', status: 'context', reason: kids ? '「篇」之下還有章節，排成編' : '各篇之間沒有下層章節，照章排', ...base });
      return;
    }
    const d = detectRole(t);
    if (d.role === 'pending') out.set(c.id, { role: 'chapter', status: 'pending', reason: d.reason, suggest: hasChildren(i) ? 'part' : 'chapter', ...base });
    else out.set(c.id, { role: d.role, status: 'auto', reason: d.reason, ...base });
  });
  return out;
}

// 排版、章序、目錄每次都要問一次結構：同一份章節陣列與規則只算一次。
const cache = new WeakMap<object, { rules: string; roles: Map<string, RoleInfo> }>();
/** 全書結構判定（依 interior.chapters 陣列快取）。 */
export function rolesOf(interior: { chapters: RoleSource[]; structure?: { rules?: StructureRules } }): Map<string, RoleInfo> {
  const rules = interior.structure?.rules ?? {};
  const key = JSON.stringify(rules);
  const hit = cache.get(interior.chapters);
  if (hit && hit.rules === key) return hit.roles;
  const roles = resolveRoles(bookOrder(interior.chapters), rules);
  cache.set(interior.chapters, { rules: key, roles });
  return roles;
}

/**
 * 實際採用的結構：手動指定優先；有全書判定結果（rolesOf）就照它；
 * 沒有時只看本章標題，自動判定只採用有把握的「編」，待確認的照章處理。
 */
export function chapterRole(c: Pick<Chapter, 'md' | 'kind' | 'role'> & { id?: string }, roles?: Map<string, RoleInfo>): StructureRole {
  if (c.kind !== 'body') return 'chapter';
  if (c.role) return c.role;
  const r = c.id !== undefined ? roles?.get(c.id) : undefined;
  if (r) return r.role;
  return detectRole(firstTitle(c.md)).role === 'part' ? 'part' : 'chapter';
}

/** 結構狀態：manual（手動指定）、auto（自動判定）、pending（待確認）。 */
export function roleStatus(c: Pick<Chapter, 'md' | 'kind' | 'role'>): 'manual' | 'auto' | 'pending' {
  if (c.kind !== 'body') return 'auto';
  if (c.role) return 'manual';
  return detectRole(firstTitle(c.md)).role === 'pending' ? 'pending' : 'auto';
}

/** 排版用：把全書判定的結構寫進章節副本（不改原稿、不存檔），讓只看單章的排版引擎拿到上下文結果。 */
export function withRole<T extends Pick<Chapter, 'id' | 'md' | 'kind' | 'role'>>(c: T, roles: Map<string, RoleInfo>): T {
  if (c.kind !== 'body' || c.role) return c;
  const r = roles.get(c.id);
  if (!r) return c;
  const single = detectRole(firstTitle(c.md)).role === 'part' ? 'part' : 'chapter';
  return r.role === single ? c : { ...c, role: r.role };
}
