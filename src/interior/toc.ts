import { isUnnumbered } from '../core/interior';
import type { ChapterKind, TocRole } from '../core/types';

const ORDINAL = '[一二三四五六七八九十百千零〇两兩\\d]+';
const part = new RegExp(`^(?:第\\s*${ORDINAL}\\s*[編编篇部卷]|part\\s+(?:[\\divxlc]+|one|two|three|four|five)\\b)`, 'i');
const chapter = new RegExp(`^(?:第\\s*${ORDINAL}\\s*[章講讲課课]|chapter\\s+[\\divxlc]+\\b)`, 'i');
const section = new RegExp(`^(?:第\\s*${ORDINAL}\\s*[節节]|section\\s+[\\divxlc]+\\b)`, 'i');
const partIntro = /^(?:編首語|编首语|編者按|编者按|本編導讀|本编导读)(?=$|[\s:：—-])/i;
const summary = /^(?:本章小結|本章小结|章節小結|章节小结)(?=$|[\s:：—-])/i;

/** 可辨認的明確標題優先於 Markdown 層級。 */
export function namedTocRole(title: string): TocRole | undefined {
  const t = title.trim();
  if (part.test(t)) return 'part';
  if (chapter.test(t)) return 'chapter';
  if (section.test(t) || summary.test(t)) return 'section';
  if (partIntro.test(t)) return 'partIntro';
  if (isUnnumbered(t)) return 'standalone';
  return undefined;
}

export interface RawTocEntry {
  level: 1 | 2 | 3;
  num: string;
  text: string;
  folio: string;
  page: number;
  chapter: string;
  key: string;
  kind: ChapterKind;
  override?: TocRole;
}

export interface TocEntry extends Omit<RawTocEntry, 'kind' | 'override'> {
  role: TocRole;
  inPart: boolean;
}

/** 依實際書稿順序建立語意層級，不按文字或章號重新排序。 */
export function structureToc(entries: RawTocEntry[]): TocEntry[] {
  let inPart = false;
  return entries.map(({ kind, override, ...entry }) => {
    const explicit = namedTocRole(entry.text) ?? namedTocRole(entry.num);
    const role = override ?? (entry.key === 'title' && kind !== 'body' ? 'standalone' : explicit)
      ?? (entry.level === 1 ? 'chapter' : entry.level === 2 ? 'section' : 'subsection');
    if (role === 'part') inPart = true;
    else if (role === 'standalone' && entry.level === 1) inPart = false;
    const level = (role === 'section' || role === 'partIntro' ? 2 : role === 'subsection' ? 3 : 1) as 1 | 2 | 3;
    return { ...entry, level, role, inPart: inPart && role !== 'part' };
  });
}
