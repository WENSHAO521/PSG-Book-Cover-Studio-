/**
 * 書稿匯入計畫：匯入前預檢、標題結構映射、匯入後與原稿比對。
 *
 * 標題的「語義單位」（編、卷、篇、部、章、節……，寫在原始標題裡）與「排版層級」（編首頁、章、節、小節）分開：
 * 出版者按語義單位批量指定排版層級，例如「第一篇……第十七篇」一律排成章。原始標題文字一字不改，
 * 只調整 Markdown 標題的層級記號（# 的個數），並把指定為編或章的結構記在章節上（Chapter.role，屬手動指定）。
 */
import { chapterTitle, guessKind, specialChapterRole, splitMarkdown, type SpecialChapterRole } from './interior';
import { unitOf, type StructureRole, type StructureUnit } from './structure';
import type { ChapterKind } from './types';

export interface ImportSource {
  name: string;
  md: string;
}

/** 排版層級：keep 維持原層級（交給自動判定）；part 編首頁；chapter 章；section 節（##）；subsection 小節（###） */
export type ImportTarget = 'keep' | 'part' | 'chapter' | 'section' | 'subsection';
export const IMPORT_TARGETS: [ImportTarget, string][] = [['keep', '自動'], ['part', '編（編首頁）'], ['chapter', '章'], ['section', '節'], ['subsection', '小節']];

export interface HeadingPattern {
  /** level|unit，例如「1|篇」「2|其他」 */
  key: string;
  level: number;
  unit: StructureUnit | '其他';
  count: number;
  samples: string[];
}

export interface ScannedHeading { level: number; text: string; line: number }

const FRONT_MATTER = /^\uFEFF?---\r?\n[\s\S]*?\r?\n(---|\.\.\.)\s*(\r?\n|$)/;
const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const cleanTitle = (t: string) => t.replace(/\s*\{[#=][^}]*\}\s*$/, '').replace(/\s*\{#[^}]*\}\s*$/, '').trim();

/** 稿件裡的標題（略過 front matter 與程式碼區塊）。 */
export function scanHeadings(md: string): ScannedHeading[] {
  const out: ScannedHeading[] = [];
  let fence = false;
  md.replace(FRONT_MATTER, '').replace(/\r\n?/g, '\n').split('\n').forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; return; }
    if (fence) return;
    const m = HEADING.exec(line.trim());
    if (m) out.push({ level: m[1]!.length, text: cleanTitle(m[2]!), line: i + 1 });
  });
  return out;
}

const patternKey = (level: number, unit: StructureUnit | '其他') => `${level}|${unit}`;

/** 全部匯入檔的標題樣式：同一層級、同一語義單位歸成一組。 */
export function headingPatterns(sources: ImportSource[]): HeadingPattern[] {
  const map = new Map<string, HeadingPattern>();
  for (const s of sources) {
    for (const h of scanHeadings(s.md)) {
      if (h.level > 3) continue;
      const unit = unitOf(h.text) ?? '其他';
      const key = patternKey(h.level, unit);
      const p = map.get(key) ?? { key, level: h.level, unit, count: 0, samples: [] };
      p.count++;
      if (p.samples.length < 3) p.samples.push(h.text);
      map.set(key, p);
    }
  }
  return [...map.values()].sort((a, b) => a.level - b.level || (a.unit === '其他' ? 1 : 0) - (b.unit === '其他' ? 1 : 0) || b.count - a.count);
}

const LEVEL_OF: Record<Exclude<ImportTarget, 'keep'>, number> = { part: 1, chapter: 1, section: 2, subsection: 3 };

/** 依映射改寫標題層級記號（只改 # 的個數，標題文字原樣保留）。 */
export function applyTargets(md: string, targets: Record<string, ImportTarget>): string {
  if (!Object.values(targets).some((t) => t !== 'keep')) return md;
  let fence = false;
  const fm = FRONT_MATTER.exec(md)?.[0] ?? '';
  const body = md.slice(fm.length).replace(/\r\n?/g, '\n');
  return fm + body.split('\n').map((line) => {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; return line; }
    if (fence) return line;
    const m = HEADING.exec(line.trim());
    if (!m || m[1]!.length > 3) return line;
    const t = targets[patternKey(m[1]!.length, unitOf(cleanTitle(m[2]!)) ?? '其他')] ?? 'keep';
    if (t === 'keep') return line;
    return `${'#'.repeat(LEVEL_OF[t])} ${line.trim().slice(m[1]!.length).trim()}`;
  }).join('\n');
}

export interface PlannedChapter {
  /** 來源檔名 */
  file: string;
  md: string;
  title: string;
  /** 自動判斷的書前／正文／書後 */
  kind: ChapterKind;
  special?: SpecialChapterRole;
  /** 映射指定的結構（明確指定，等同手動） */
  role?: StructureRole;
}

/** 依映射切出各章，附上自動判斷的位置與特殊章節語義。 */
export function planImport(sources: ImportSource[], targets: Record<string, ImportTarget>): PlannedChapter[] {
  const out: PlannedChapter[] = [];
  for (const s of sources) {
    const base = s.name.replace(/\.[^.]+$/, '');
    for (const md of splitMarkdown(applyTargets(s.md, targets), base)) {
      const title = chapterTitle(md);
      const orig = scanHeadings(s.md).find((h) => cleanTitle(h.text).replace(/[*_`]/g, '') === title);
      const t = orig ? targets[patternKey(orig.level, unitOf(orig.text) ?? '其他')] : undefined;
      const special = specialChapterRole(title);
      out.push({ file: s.name, md, title, kind: guessKind(title), ...(special ? { special } : {}), ...(t === 'part' || t === 'chapter' ? { role: t } : {}) });
    }
  }
  return out;
}

// ---------- 預檢 ----------

export interface PreflightItem {
  severity: 'error' | 'warning' | 'info';
  title: string;
  detail: string;
  file?: string;
}

const CN_DIGIT: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** 中文數字（到千位）或阿拉伯數字轉成整數；認不得時回傳 NaN。 */
export function cnToInt(s: string): number {
  if (/^\d+$/.test(s)) return Number(s);
  let total = 0;
  let cur = 0;
  for (const ch of s) {
    if (ch in CN_DIGIT) cur = CN_DIGIT[ch]!;
    else if (ch === '十' || ch === '百' || ch === '千') {
      const unit = ch === '十' ? 10 : ch === '百' ? 100 : 1000;
      total += (cur || 1) * unit;
      cur = 0;
    } else return NaN;
  }
  return total + cur;
}

const NUMBERED = /^第\s*([一二三四五六七八九十百千零〇兩两\d]+)\s*(部分|[編编卷篇部章講讲節节])/;

/**
 * 匯入前預檢：不改稿，只列出出版者匯入前應該知道的問題。
 * images：圖片庫既有的檔名與這次一起匯入的檔名（小寫），用來找缺圖。
 */
export function preflightImport(sources: ImportSource[], images: string[] = [], warnings: string[] = []): PreflightItem[] {
  const out: PreflightItem[] = warnings.map((w) => ({ severity: 'warning' as const, title: 'Word 轉檔提示', detail: w }));
  const have = new Set(images.map((n) => n.toLowerCase()));
  const titles = new Map<string, number>();
  const seq = new Map<string, number[]>();
  for (const s of sources) {
    const heads = scanHeadings(s.md);
    const fences = (s.md.match(/^\s*(```|~~~)/gm) ?? []).length;
    if (fences % 2) out.push({ severity: 'error', title: '程式碼區塊沒有結束', detail: '``` 的個數是單數，後面的標題與正文會全部被當成程式碼。請補上結尾的 ```。', file: s.name });
    if (!heads.some((h) => h.level === 1) && heads.length) out.push({ severity: 'info', title: '沒有一級標題', detail: `整份當成一章（章名用檔名「${s.name.replace(/\.[^.]+$/, '')}」）；也可以在下面把二級標題對應成章。`, file: s.name });
    if (!heads.length && s.md.trim()) out.push({ severity: 'info', title: '沒有任何標題', detail: '整份當成一章，章名用檔名。', file: s.name });
    let prev = 0;
    let jumps = 0;
    for (const h of heads) {
      if (prev && h.level > prev + 1) jumps++;
      prev = h.level;
      if (h.level === 1) titles.set(h.text, (titles.get(h.text) ?? 0) + 1);
      const m = NUMBERED.exec(h.text);
      if (m) {
        const unit = `${h.level}|${unitOf(h.text) ?? m[2]}`;
        const n = cnToInt(m[1]!);
        if (Number.isFinite(n)) seq.set(unit, [...(seq.get(unit) ?? []), n]);
      }
    }
    if (jumps) out.push({ severity: 'warning', title: `標題跳級 ${jumps} 處`, detail: '例如一級標題下直接接三級標題。目錄會少一層，可以在下面調整對應的層級。', file: s.name });
    for (const m of s.md.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)>?[^)]*\)/g)) {
      const name = (m[1]!.split(/[\\/]/).pop() ?? '').split(/[?#]/)[0]!.toLowerCase();
      if (name && !/^(https?:|data:)/.test(m[1]!) && !have.has(name)) out.push({ severity: 'warning', title: `缺圖：${name}`, detail: '稿件引用了這張圖，但圖片庫與這次匯入的檔案裡都沒有。可以先匯入，之後在「圖片」補上同名檔。', file: s.name });
    }
    const refs = new Set([...s.md.matchAll(/\[\^([^\]\s]+)\](?!:)/g)].map((m) => m[1]!));
    const defs = new Set([...s.md.matchAll(/^\[\^([^\]\s]+)\]:/gm)].map((m) => m[1]!));
    const noDef = [...refs].filter((r) => !defs.has(r));
    const noRef = [...defs].filter((d) => !refs.has(d));
    if (noDef.length) out.push({ severity: 'warning', title: `${noDef.length} 個注號沒有注文`, detail: `例如 [^${noDef[0]}]。排版時注號照印，注文空白。`, file: s.name });
    if (noRef.length) out.push({ severity: 'info', title: `${noRef.length} 條注文沒有被引用`, detail: `例如 [^${noRef[0]}]:，不會印出。`, file: s.name });
  }
  for (const [t, n] of titles) if (n > 1) out.push({ severity: 'warning', title: `章名重複：${t}`, detail: `出現 ${n} 次。目錄會有重複的條目，請確認不是重複匯入。` });
  for (const [unit, list] of seq) {
    const u = unit.split('|')[1];
    const gaps: string[] = [];
    for (let i = 1; i < list.length; i++) {
      if (list[i] === list[i - 1]) gaps.push(`第${list[i]}${u}重複`);
      else if (list[i]! > list[i - 1]! + 1 && list[i - 1]! !== 0) gaps.push(`第${list[i - 1]}${u}之後是第${list[i]}${u}`);
    }
    if (gaps.length) out.push({ severity: 'warning', title: `「${u}」的編號不連續`, detail: `${gaps.slice(0, 3).join('；')}${gaps.length > 3 ? ' 等' : ''}。原文照錄，不會自動改號；請確認是不是漏了檔案。` });
  }
  return out;
}

// ---------- 匯入後比對 ----------

export interface ImportCompare {
  /** 匯入後的章數、字元數 */
  chapters: number;
  /** 原稿去掉標題層級記號後的文字與匯入後全部章節文字是否一字不差 */
  identical: boolean;
  /** 原稿與匯入後的字元數差（不含 # 記號與空白） */
  delta: number;
  /** 層級改了的標題數 */
  relevelled: number;
}

const textOnly = (md: string) => md.replace(FRONT_MATTER, '').replace(/^#{1,6}\s+/gm, '').replace(/\s+/g, '');

const tally = (s: string) => {
  const m = new Map<string, number>();
  for (const ch of s) m.set(ch, (m.get(ch) ?? 0) + 1);
  return m;
};

/**
 * 匯入後比對：確認切章與層級映射沒有掉字、加字（標題層級記號與空白不算；
 * 第一個標題前的零星文字會併進第一章，所以比的是字的總量而不是次序）。沒有標題時補上的檔名章名不算加字。
 */
export function compareImport(sources: ImportSource[], planned: Pick<PlannedChapter, 'md'>[]): ImportCompare {
  const srcHeads = new Set(sources.flatMap((s) => scanHeadings(s.md).map((h) => h.text)));
  const before = sources.map((s) => textOnly(s.md)).join('');
  const after = planned.map((p) => {
    const t = chapterTitle(p.md);
    // 補上的檔名章名（原稿沒有這個標題）不算
    return srcHeads.has(t) ? textOnly(p.md) : textOnly(p.md.replace(/^#\s+.+\n?/, ''));
  }).join('');
  const a = tally(before);
  const b = tally(after);
  const identical = a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
  const relevelled = sources.reduce((n, s) => {
    const heads = planned.flatMap((p) => scanHeadings(p.md));
    return n + scanHeadings(s.md).filter((h) => !heads.some((x) => x.text === h.text && x.level === h.level)).length;
  }, 0);
  return { chapters: planned.length, identical, delta: [...after].length - [...before].length, relevelled };
}
