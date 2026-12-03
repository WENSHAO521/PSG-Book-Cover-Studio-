import type { Chapter } from './types';

/**
 * 稿件結構辨識：一級標題（# ）可能是「編」也可能是「章」。
 * 只在有明確編號時判定為編；說不準的（第一部分、第一卷、上卷）回傳「待確認」，交給稿件管理人工指定，不改原稿。
 */
export type StructureRole = 'part' | 'chapter';
export interface DetectedRole {
  role: StructureRole | 'pending';
  /** 判定依據，顯示在稿件結構樹 */
  reason: string;
}

const NUM = '[一二三四五六七八九十百零〇两兩\\d]+';
const PART = new RegExp(`^(?:第\\s*${NUM}\\s*[編编篇]|第\\s*${NUM}\\s*部(?!分)|[上中下][編编篇](?=$|[\\s\\u3000:：、．.—-])|part\\s+(?:[ivxlc]+|\\d+)\\b|(?:teil|partie|livre)\\s+(?:[ivxlc]+|\\d+)\\b|(?:première|deuxième|troisième|quatrième|cinquième|\\d+e)\\s+partie\\b|제\\s*\\d+\\s*부(?=$|[\\s\\u3000:：.—-]))`, 'i');
const AMBIGUOUS = new RegExp(`^(?:第\\s*${NUM}\\s*(?:部分|卷)|[上中下]卷(?=$|[\\s\\u3000:：、．.—-])|book\\s+(?:[ivxlc]+|\\d+)\\b)`, 'i');
const CHAPTER = new RegExp(`^(?:第\\s*${NUM}\\s*[章講讲課课]|chapter\\s+(?:[ivxlc]+|\\d+)\\b)`, 'i');

const clean = (t: string) => t.trim().replace(/^[\s\u3000]+/, '');

/** A part introduction is not a numbered section. */
export const isPartIntroTitle = (title: string) => /^(?:編首語|编首语|編首言|编首言|編導言|编导言|part\s+(?:introduction|preface))(?=$|[\s\u3000:：、．。—–-])/i.test(clean(title));

export function detectRole(title: string): DetectedRole {
  const t = clean(title);
  if (PART.test(t)) return { role: 'part', reason: `標題以「${PART.exec(t)![0]}」開頭` };
  if (CHAPTER.test(t)) return { role: 'chapter', reason: `標題以「${CHAPTER.exec(t)![0]}」開頭` };
  if (AMBIGUOUS.test(t)) return { role: 'pending', reason: `「${AMBIGUOUS.exec(t)![0]}」可能是編，也可能是章` };
  return { role: 'chapter', reason: '一般章名' };
}

/** 章節第一行的標題文字（# 標題）。 */
export function firstTitle(md: string): string {
  const m = /^\s*#\s+(.+?)\s*(?:\{#[^}]*\})?\s*$/m.exec(md.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n(---|\.\.\.)\s*(\r?\n|$)/, ''));
  return m?.[1] ?? '';
}

/** 實際採用的結構：手動指定優先；自動判定只採用有把握的「編」，待確認的照章處理。 */
export function chapterRole(c: Pick<Chapter, 'md' | 'kind' | 'role'>): StructureRole {
  if (c.kind !== 'body') return 'chapter';
  if (c.role) return c.role;
  return detectRole(firstTitle(c.md)).role === 'part' ? 'part' : 'chapter';
}

/** 結構狀態：manual（手動指定）、auto（自動判定）、pending（待確認）。 */
export function roleStatus(c: Pick<Chapter, 'md' | 'kind' | 'role'>): 'manual' | 'auto' | 'pending' {
  if (c.kind !== 'body') return 'auto';
  if (c.role) return 'manual';
  return detectRole(firstTitle(c.md)).role === 'pending' ? 'pending' : 'auto';
}
