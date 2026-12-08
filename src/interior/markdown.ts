import { parseResearchDiagram, type ResearchDiagram } from './researchDiagram';
/**
 * 內文用的 Markdown 解析：只做排書需要的子集，輸出排版引擎直接使用的區塊。
 *
 * 支援：# 章名、## ### #### 標題、段落、**粗體**、*強調*、`程式碼`、^上標^、~下標~、
 * 段落內按回車即換行、多空的行留空白，
 * 引文（>）、清單（- 1.）、表格（| |）、獨立一行的圖片 ![圖說](檔名){width=60%}、
 * 注釋 [^1] 與 [^1]: 內容、行內注 ^[內容]、分隔線（---）、分頁（<!-- pagebreak --> 或 \newpage）、程式碼區塊、
 * 索引標記 [[詞]]、[[顯示文字|索引詞]]、[[|只標記不顯示]]（索引詞可寫「主詞!子詞」或「別名→參見詞」）、
 * 對齊區塊 ::: right … :::（也可寫 ::: center、::: {.right}，與 Pandoc 的 fenced div 相容），用於署名、落款。
 * 學術區塊 ::: 定理 標題 … :::（定義、定理、命題、研究假設、證明、案例、編者按、說明、資料來源、課後練習、本章小結；
 * 也可寫 ::: {.theorem}）。區塊裡的段落各自帶著區塊資訊，照一般段落分頁，跨頁時兩邊都保留框線與底色。
 */

export interface Run {
  t: string;
  b?: boolean;
  i?: boolean;
  code?: boolean;
  sup?: boolean;
  sub?: boolean;
  /** 注釋引用：注釋 id，t 為空 */
  fn?: string;
  /** 強制換行 */
  br?: boolean;
  /** 索引標記：索引詞，t 為空；排版後依所在頁產生書末索引 */
  ix?: string;
  /** 行內公式：LaTeX 原文，t 為空；整個公式不拆行 */
  math?: string;
  /** 雙行夾注：注文，t 為空；短注排成一行高的兩行小字，整段不拆行 */
  wari?: string;
  /** 注音（ruby）：注音文字，t 為被注的字；整組不拆行 */
  ruby?: string;
}

export type Align = 'left' | 'center' | 'right' | '';
export type StructuredTableKind = 'policy-matrix' | 'timeline' | 'variants' | 'research-model' | 'artwork-record' | 'edition-record';
const STRUCTURED_TABLE_COLUMNS: Record<StructuredTableKind,number> = {'policy-matrix':4,timeline:3,variants:4,'research-model':4,'artwork-record':2,'edition-record':3};

export type BoxKind = 'definition' | 'theorem' | 'proposition' | 'hypothesis' | 'proof' | 'case' | 'editor' | 'note' | 'source' | 'exercise' | 'summary' | 'policy-brief' | 'legal-provision' | 'judgment' | 'historical-source' | 'apparatus' | 'learning-objective' | 'catalogue-entry' | 'plan-text' | 'thesis';

/** 學術區塊的名稱（稿件寫哪個詞就印哪個詞）。前四種依章編號。 */
export const BOX_WORDS: Record<BoxKind, string[]> = {
  definition: ['定義', '定义', 'Definition'],
  theorem: ['定理', 'Theorem'],
  proposition: ['命題', '命题', 'Proposition'],
  hypothesis: ['研究假設', '研究假设', '假設', '假设', 'Hypothesis'],
  proof: ['證明', '证明', 'Proof'],
  case: ['政策案例', '研究案例', '臨床案例', '临床案例', '案例', 'Case'],
  editor: ['編者按', '编者按', "Editor's note"],
  note: ['說明', '说明', 'Note'],
  source: ['資料來源', '资料来源', 'Source'],
  exercise: ['課後練習', '课后练习', '練習', '练习', '思考題', '思考题', 'Exercises', 'Exercise'],
  'policy-brief': ['政策摘要', 'Policy brief'],
  'legal-provision': ['法條', '法条', 'Legal provision'],
  judgment: ['判例', '裁判要旨', 'Judgment'],
  'historical-source': ['史料', 'Historical source'],
  apparatus: ['校勘記', '校勘记', 'Critical apparatus'],
  'learning-objective': ['學習目標', '学习目标', 'Learning objectives'],
  'catalogue-entry': ['作品著錄', '作品著录', 'Catalogue entry'],
  /** 照錄的規劃、法規原文：通常很長、會跨頁，版式宜輕 */
  'plan-text': ['規劃原文', '规划原文', '政策原文', 'Policy text'],
  /** 全書的論點句：短，版式宜醒目；不印名稱 */
  thesis: ['核心判斷', '核心判断', 'Thesis'],
  summary: ['章末總結', '章末总结', '本章小結', '本章小结', '本章總結', '本章总结', 'Summary'],
};
export const NUMBERED_BOXES: BoxKind[] = ['definition', 'theorem', 'proposition', 'hypothesis', 'catalogue-entry'];
/** ::: {.theorem} 寫法沒有寫出名稱時用的預設名稱（繁、簡、英） */
export const BOX_DEFAULT: Record<BoxKind, [string, string, string]> = {
  definition: ['定義', '定义', 'Definition'], theorem: ['定理', '定理', 'Theorem'], proposition: ['命題', '命题', 'Proposition'],
  hypothesis: ['研究假設', '研究假设', 'Hypothesis'], proof: ['證明', '证明', 'Proof'], case: ['案例', '案例', 'Case'],
  editor: ['編者按', '编者按', "Editor's note"], note: ['說明', '说明', 'Note'], source: ['資料來源', '资料来源', 'Source'],
  exercise: ['練習', '练习', 'Exercises'], summary: ['本章小結', '本章小结', 'Summary'],
  'policy-brief': ['政策摘要','政策摘要','Policy brief'],
  'legal-provision': ['法條','法条','Legal provision'],
  judgment: ['判例','判例','Judgment'],
  'historical-source': ['史料','史料','Historical source'],
  apparatus: ['校勘記','校勘记','Critical apparatus'],
  'learning-objective': ['學習目標','学习目标','Learning objectives'],
  'catalogue-entry': ['作品著錄','作品著录','Catalogue entry'],
  'plan-text': ['規劃原文','规划原文','Policy text'],
  thesis: ['','',''],
};

export interface BoxInfo {
  kind: BoxKind;
  /** 印出來的名稱，例如「政策案例」 */
  word: string;
  first?: boolean;
  last?: boolean;
  /** 方框裡夾著表、圖等：這段之後先收框（表圖照正文排、不加框） */
  pause?: boolean;
  /** 表、圖之後接回方框（不重印名稱） */
  resume?: boolean;
  /** 區塊標題（::: 案例 標題） */
  title?: Run[];
  /** The separator in an automatically recognised quote belongs to its author. */
  authoredGap?: boolean;
  /** 編號後的名稱，例如「定理 2.1」；排版時加上 */
  label?: string;
}

export interface PlateRecord { kind: 'artwork' | 'facsimile'; rows: [Run[],Run[]][] }

export type Block = (
  | { type: 'diagram'; graph: ResearchDiagram; caption: Run[]; id?: string; label?: string }
  | { type: 'parallel'; left: Run[]; right: Run[]; facing?: boolean }
  | { type: 'heading'; level: 2 | 3 | 4; runs: Run[]; num?: string; authoredGap?: boolean; id?: string; /** 副語言標題（雙語目錄） */ alt?: string }
  | { type: 'para'; runs: Run[]; role?: 'quote' | 'li' | 'epigraph' | 'center' | 'right' | 'endnote' | 'ref' | 'blank'; marker?: string; depth?: number; box?: BoxInfo; id?: string }
  | { type: 'figure'; record?: PlateRecord; src: string; caption: Run[]; captionHasOwn?: boolean; credits?: string[]; width?: number; spread?: boolean; tracks?: { start: number; count: number }; /** 排法：page 單獨成頁、span 雙欄時跨兩欄（放在頁頂） */ place?: FigurePlace; /** 圖文繞排：圖在左（右），文字排在另一側，排完再回到通欄 */ wrap?: FigureWrap; label?: string; id?: string; /** 稿件自己寫的圖號 */ own?: string; /** 替代文字（給讀屏軟體）：![替代文字](圖 "圖說") 有圖說時取方括號裡的字，否則用圖說 */ alt?: string }
  | { type: 'table'; structured?: StructuredTableKind; head: Run[][] | null; rows: Run[][][]; align: Align[]; caption: Run[]; captionHasOwn?: boolean; /** 表注：表格後緊接的「注：」「資料來源：」段落，排在表下 */ note?: Run[][]; label?: string; id?: string; /** 稿件自己寫的表號 */ own?: string }
  | { type: 'code'; lines: string[] }
  /** 獨立公式 $$…$$；有 {#eq:名稱} 時依章編號並可交叉引用 */
  | { type: 'math'; tex: string; id?: string; label?: string }
  | { type: 'rule' }
  | { type: 'pagebreak'; /** 章首頁只有標題時也換頁（編首語另頁） */ force?: boolean }
) & { editorialGroup?: number; editorialKind?: BoxKind };

export interface ParsedChapter {
  title: Run[];
  titleText: string;
  /** 章名後的 {#錨點}，給交叉引用用 */
  titleId?: string;
  /** 章名後的 {= 副語言章名}，雙語目錄用 */
  titleAlt?: string;
  blocks: Block[];
  notes: Map<string, Run[]>;
}

// ---------- 行內 ----------

interface InlineCtx {
  notes: Map<string, Run[]>;
  inlineCount: { n: number };
  boxCount?: number;
}

type Flags = Omit<Run, 't' | 'fn' | 'br' | 'ix'>;

/**
 * 行內公式 $…$ 在 i 的結尾位置（結尾 $ 的索引），不是公式回傳 -1。
 * 開頭 $ 後不是空白、結尾 $ 前不是空白且後面不接數字（$100、US$5 不會被當成公式）。
 */
function mathEnd(s: string, i: number): number {
  if (s[i] !== '$' || !s[i + 1] || /[\s$]/.test(s[i + 1]!)) return -1;
  let j = i + 1;
  while (j < s.length && s[j] !== '$') j += s[j] === '\\' ? 2 : 1;
  return j < s.length && !/\s/.test(s[j - 1]!) && !/\d/.test(s[j + 1] ?? '') ? j : -1;
}

function findClose(s: string, from: number, marker: string): number {
  for (let i = from; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    // 行內程式碼裡的 $、* 和 _ 照原文，不是公式也不是強調的結尾
    if (s[i] === '`') {
      const end = s.indexOf('`', i + 1);
      if (end > i) {
        i = end;
        continue;
      }
    }
    // 公式裡的 * 和 _（$a*b$、$x_i$）不是強調的結尾
    const me = mathEnd(s, i);
    if (me > 0) {
      i = me;
      continue;
    }
    if (s.startsWith(marker, i)) {
      // 單一 * 不可匹配到 ** 的一半
      if (marker.length === 1 && s[i + 1] === marker && (marker === '*' || marker === '_')) {
        i++;
        continue;
      }
      if (i > from) return i;
    }
  }
  return -1;
}

const WORD = /[A-Za-z0-9]/;

/** 原書頁碼標記的前綴（與 interior/indexes.ts 的 ORIG_PREFIXES 相同） */
const ORIG_PREFIX = /^(?:原頁|原页|原書頁|原书页|原版頁|原版页|orig)$/i;

export function parseInline(src: string, ctx: InlineCtx = { notes: new Map(), inlineCount: { n: 0 } }, flags: Flags = {}): Run[] {
  const out: Run[] = [];
  let buf = '';
  const flush = () => {
    if (buf) out.push({ t: buf, ...flags });
    buf = '';
  };
  const s = src;
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    const rest = s.slice(i);
    if (c === '\\' && i + 1 < s.length && /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/.test(s[i + 1]!)) {
      buf += s[i + 1];
      i += 2;
      continue;
    }
    // 行內公式 $…$
    if (c === '$') {
      const j = mathEnd(s, i);
      if (j > 0) {
        flush();
        out.push({ t: '', ...flags, math: s.slice(i + 1, j) });
        i = j + 1;
        continue;
      }
    }
    if (c === '{' && s[i + 1] === '{') {
      const m = /^\{\{[夾夹]注[:：]([^\n]*?)\}\}/.exec(rest);
      if (m && m[1]!.trim()) {
        flush();
        out.push({ t: '', wari: m[1]! });
        i += m[0].length;
        continue;
      }
    }
    // 注音 {漢字|かんじ}：被注的字 1–20 字、注音 1–40 字，都不能含括號與換行
    if (c === '{' && s[i + 1] !== '{') {
      const m = /^\{([^{}|\n]{1,20})\|([^{}|\n]{1,40})\}/.exec(rest);
      if (m && m[1]!.trim() && m[2]!.trim()) {
        flush();
        out.push({ t: m[1]!, ...flags, ruby: m[2]! });
        i += m[0].length;
        continue;
      }
    }
    if (c === '`') {
      const end = s.indexOf('`', i + 1);
      if (end > i) {
        flush();
        out.push({ t: s.slice(i + 1, end), ...flags, code: true });
        i = end + 1;
        continue;
      }
    }
    let m: RegExpExecArray | null;
    if ((m = /^\[\^([^\]\s]+)\]/.exec(rest))) {
      flush();
      out.push({ t: '', fn: m[1]! });
      i += m[0].length;
      continue;
    }
    if (c === '[' && s[i + 1] === '[') {
      const end = s.indexOf(']]', i + 2);
      const inner = end > i + 2 ? s.slice(i + 2, end) : '';
      if (inner && !inner.includes('\n')) {
        flush();
        const bar = inner.indexOf('|');
        // [[人名::孔子]]：指定索引（名稱、種類或 ID）；[[原頁::12]]：原書第 12 頁從這裡開始（不印字）
        const scoped = bar < 0 ? /^([^:|[\]]{1,24})::(.+)$/.exec(inner) : null;
        const orig = scoped && ORIG_PREFIX.test(scoped[1]!.trim());
        const shown = orig ? '' : scoped ? scoped[2]! : bar >= 0 ? inner.slice(0, bar) : inner;
        const shownRuns = shown ? parseInline(shown, ctx, flags) : [];
        const key = orig ? `__orig::${scoped![2]!.trim()}` : scoped ? `${scoped[1]!.trim()}::${runsText(shownRuns).replace(/\s+/g, ' ').trim()}` : (bar >= 0 ? inner.slice(bar + 1) : runsText(shownRuns)).replace(/\s+/g, ' ').trim();
        // 標記放在詞的前面：詞跨頁時算第一頁
        if (key) out.push({ t: '', ix: key });
        out.push(...shownRuns);
        i = end + 2;
        continue;
      }
    }
    if (c === '^' && s[i + 1] === '[') {
      const end = matchBracket(s, i + 1);
      if (end > 0) {
        flush();
        const id = `__inline${++ctx.inlineCount.n}`;
        ctx.notes.set(id, parseInline(s.slice(i + 2, end), ctx));
        out.push({ t: '', fn: id });
        i = end + 1;
        continue;
      }
    }
    if ((m = /^!\[([^\]]*)\]\(([^)]*)\)/.exec(rest))) {
      // 段落中的圖片只保留說明文字
      buf += m[1];
      i += m[0].length;
      continue;
    }
    if (c === '[') {
      const end = matchBracket(s, i);
      if (end > 0 && s[end + 1] === '(') {
        const close = s.indexOf(')', end + 2);
        if (close > 0) {
          flush();
          out.push(...parseInline(s.slice(i + 1, end), ctx, flags));
          i = close + 1;
          continue;
        }
      }
    }
    if ((m = /^<(https?:\/\/[^>\s]+)>/.exec(rest))) {
      buf += m[1];
      i += m[0].length;
      continue;
    }
    if ((m = /^<br\s*\/?>/i.exec(rest))) {
      flush();
      out.push({ t: '', br: true });
      i += m[0].length;
      continue;
    }
    if ((m = /^<(sup|sub|b|strong|i|em)>([\s\S]*?)<\/\1>/i.exec(rest))) {
      flush();
      const tag = m[1]!.toLowerCase();
      const f: Flags = tag === 'sup' ? { sup: true } : tag === 'sub' ? { sub: true } : tag === 'b' || tag === 'strong' ? { b: true } : { i: true };
      out.push(...parseInline(m[2]!, ctx, { ...flags, ...f }));
      i += m[0].length;
      continue;
    }
    if ((m = /^<\/?[a-z][^>]*>/i.exec(rest))) {
      i += m[0].length;
      continue;
    }
    if ((c === '*' || c === '_') && s[i + 1] === c) {
      const marker = c + c;
      const end = findClose(s, i + 2, marker);
      if (end > 0 && !(c === '_' && WORD.test(s[i - 1] ?? ''))) {
        flush();
        out.push(...parseInline(s.slice(i + 2, end), ctx, { ...flags, b: true }));
        i = end + 2;
        continue;
      }
    }
    if (c === '*' || (c === '_' && !WORD.test(s[i - 1] ?? ''))) {
      const end = findClose(s, i + 1, c);
      if (end > 0 && s[i + 1] !== ' ' && !(c === '_' && WORD.test(s[end + 1] ?? ''))) {
        flush();
        out.push(...parseInline(s.slice(i + 1, end), ctx, { ...flags, i: true }));
        i = end + 1;
        continue;
      }
    }
    if (c === '~' && s[i + 1] === '~') {
      const end = s.indexOf('~~', i + 2);
      if (end > 0) {
        buf += '';
        flush();
        out.push(...parseInline(s.slice(i + 2, end), ctx, flags));
        i = end + 2;
        continue;
      }
    }
    if (c === '^' || c === '~') {
      const end = s.indexOf(c, i + 1);
      if (end > i + 1 && !/\s/.test(s.slice(i + 1, end))) {
        flush();
        out.push(...parseInline(s.slice(i + 1, end), ctx, { ...flags, ...(c === '^' ? { sup: true } : { sub: true }) }));
        i = end + 1;
        continue;
      }
    }
    buf += c;
    i++;
  }
  flush();
  return mergeRuns(out);
}

function matchBracket(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (s[i] === '[') depth++;
    else if (s[i] === ']' && --depth === 0) return i;
  }
  return -1;
}

const sameFlags = (a: Run, b: Run) => !a.fn && !b.fn && !a.br && !b.br && !a.ix && !b.ix && !!a.b === !!b.b && !!a.i === !!b.i && !!a.code === !!b.code && !!a.sup === !!b.sup && !!a.sub === !!b.sub;

function mergeRuns(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    const last = out[out.length - 1];
    if (last && r.math === undefined && last.math === undefined && r.wari === undefined && last.wari === undefined && r.ruby === undefined && last.ruby === undefined && sameFlags(last, r)) last.t += r.t;
    else if (r.t || r.fn || r.br || r.ix || r.math !== undefined || r.wari !== undefined) out.push({ ...r });
  }
  return out;
}

/** 純文字：目錄、EPUB 標題、索引等用；公式取 LaTeX 原文，夾注取注文。 */
export const runsText = (runs: Run[]) => runs.map((r) => (r.br ? ' ' : r.math !== undefined ? r.math : r.wari !== undefined ? `（${r.wari}）` : r.t)).join('');

// ---------- 區塊 ----------


/**
 * 段落內換行：稿件裡按一次回車就是換行（排出來照樣換行），不必在行尾加兩個空格或反斜線（舊寫法仍然有效）。
 * 空一行才是另起一段。
 */
function joinLines(lines: string[]): string {
  let out = '';
  lines.forEach((raw, i) => {
    // 一個未跳脫的行尾反斜線是 Markdown 換行記號；其餘空白屬於原稿。
    const slashes = /\\+$/.exec(raw)?.[0].length ?? 0;
    const line = i < lines.length - 1 && slashes % 2 ? raw.slice(0, -1) : raw;
    if (i > 0 && !/<br\s*\/?>$/i.test(lines[i - 1]!)) out += '<br>';
    out += line;
  });
  return out;
}

const PAGEBREAK = /^(<!--\s*(pagebreak|newpage|page-break)\s*-->|\\newpage|\\pagebreak|\\clearpage|<div[^>]*page-break-(before|after)\s*:\s*always[^>]*>\s*(<\/div>)?)$/i;
const HR = /^(\*\s*){3,}$|^(-\s*){3,}$|^(_\s*){3,}$/;
const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const LIST = /^([ \t]*)([-*+]|\d{1,3}[.)])[ \t](.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const FIGURE = /^!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+["']([^"']*)["'])?\s*\)\s*(\{[^}]*\})?$/;
const HTML_IMG = /^<img\s[^>]*src=["']([^"']+)["'][^>]*>$/i;
/** 對齊區塊的開頭：::: right、::: {.right}、:::{.center} */
const DIV_OPEN = /^:{3,}\s*\{?\s*\.?(right|center|flushright|align-right|align-center)\s*\}?\s*$/i;
const DIV_CLOSE = /^:{3,}\s*$/;
const BOX_ALIASES = Object.entries(BOX_WORDS).flatMap(([k, ws]) => ws.map((w) => [w, k as BoxKind] as const)).sort((a, b) => b[0].length - a[0].length);
const BOX_CLASS = /^[ \t]*:{3,}[ \t]*\{[ \t]*\.([a-z-]+)[ \t]*\}[ \t]?(.*)$/i;
/** 引文寫成的區塊：粗體首行是區塊名稱（如「**規劃原文0-1 標題**」），或整段只有一段粗體（論點句）。 */
export function quoteAsBox(quote: string[]): string[] | null {
  const text = quote.filter((l) => l.trim());
  const head = /^\*\*(.+?)\*\*\s*$/.exec(text[0]?.trim() ?? '');
  const box = head ? boxOpen('::: ' + head[1]!) : null;
  if (box && box.kind === 'plan-text') {
    const rest = quote.slice(quote.findIndex((l) => l.trim()) + 1);
    while (rest.length && !rest[0]!.trim()) rest.shift();
    return ['::: ' + head![1]!.trim(), ...rest, ':::'];
  }
  if (text.length === 1 && head && !head[1]!.includes('**')) return ['::: {.thesis}', head[1]!.trim(), ':::'];
  return null;
}
/** 學術區塊的開頭：::: 定理 標題、::: {.theorem} 標題。回傳種類、印出的名稱與標題。 */
export function boxOpen(line: string): { kind: BoxKind; word: string; title: string } | null {
  const c = BOX_CLASS.exec(line);
  if (c) {
    const kind = c[1]!.toLowerCase() as BoxKind;
    if (!(kind in BOX_WORDS)) return null;
    return { kind, word: '', title: c[2]! };
  }
  const m = /^[ \t]*:{3,}[ \t]*(.+)$/.exec(line);
  if (!m) return null;
  const afterSeparator = (s: string) => s.replace(/^(?:[ \t]?[:：][ \t]?|[ \t])/, '');
  for (const [w, kind] of BOX_ALIASES) {
    if (m[1]!.toLowerCase().startsWith(w.toLowerCase())) {
      const rest = m[1]!.slice(w.length);
      // 不自動編號的區塊可帶作者自己的編號：「規劃原文0-1 標題」
      const own = NUMBERED_BOXES.includes(kind) ? null : /^[\s\u3000]*((?:\d+|[⺀-鿿])(?:[-－.．]\d+)+)(?=$|[\s\u3000:：])/.exec(rest);
      if (own) return { kind, word: m[1]!.slice(0, w.length) + own[0], title: afterSeparator(rest.slice(own[0].length)) };
      if (rest && !/^[\s\u3000:：]/.test(rest)) continue;
      return { kind, word: m[1]!.slice(0, w.length), title: afterSeparator(rest) };
    }
  }
  return null;
}
const FOOTDEF = /^\[\^([^\]\s]+)\]:[ \t]?(.*)$/;
const TABLE_CAPTION_BEFORE = /^(?:表|Table)\s*(?:[\d一二三四五六七八九十]+(?:[-－.．]\d+)?\s*[:：.．]?|[⺀-鿿][-－]\d+\s*[:：.．]?|[:：])\s*(.{1,80})$/i;
/** 稿件自己寫的圖表編號：「表0-1 標題」「图 2-3 标题」「表结-1 标题」「Table 1.2: Title」，排版時照用，不自動改號。 */
const OWN_NUMBER = /^((?:表|圖|图|Table|Figure|Fig\.)\s*(?:[\d一二三四五六七八九十〇]+(?:[-－.．·]\d+)*|[⺀-鿿](?:[-－.．·]\d+)+))[\s\u3000]*[:：.．]?[\s\u3000]*/i;
export const takeOwnNumber = (text: string): { text: string; own?: string } => {
  const m = OWN_NUMBER.exec(text.trim());
  return m && m[0].length < text.trim().length ? { text: text.trim().slice(m[0].length), own: m[1]!.replace(/\s+/g, ' ').trim() } : { text };
};
const TABLE_CAPTION_AFTER = /^(?:Table:|:)[ \t](.+)$/i;

/** 交叉引用的錨點：標題、表題行尾的 {#名稱}，或圖片屬性裡的 {#名稱 width=60%}。 */
const ANCHOR_TAIL = /\s*\{#([^\s{}#]+)\}\s*$/;
export const takeAnchor = (text: string): { text: string; id?: string } => {
  const m = ANCHOR_TAIL.exec(text);
  return m ? { text: text.slice(0, m.index), id: m[1] } : { text };
};
/** 標題行尾的 {= 副語言標題}，可以和 {#錨點} 任意先後。 */
const ALT_TAIL = /\s*\{=\s*([^{}]*?)\s*\}\s*$/;
export const takeHeadingTail = (text: string): { text: string; id?: string; alt?: string } => {
  let t = text;
  let id: string | undefined;
  let alt: string | undefined;
  for (let k = 0; k < 2; k++) {
    const a = ANCHOR_TAIL.exec(t);
    if (a && !id) { id = a[1]; t = t.slice(0, a.index); continue; }
    const b = ALT_TAIL.exec(t);
    if (b && alt === undefined) { alt = b[1]!.trim(); t = t.slice(0, b.index); continue; }
  }
  return { text: t, ...(id ? { id } : {}), ...(alt ? { alt } : {}) };
};
const attrAnchor = (attrs: string | undefined) => (attrs ? /(?:^|[\s{])#([^\s{}#]+)/.exec(attrs)?.[1] : undefined);

function splitRow(line: string): string[] {
  let t = line.replace(/^[ \t]+|[ \t]+$/g, '');
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '\\' && t[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (t[i] === '|') {
      cells.push(cur.replace(/^ /, '').replace(/ $/, ''));
      cur = '';
    } else cur += t[i];
  }
  cells.push(cur.replace(/^ /, '').replace(/ $/, ''));
  return cells;
}

/** Author-facing syntax is one-based: tracks=3:8 means tracks 3 through 10. */
export function figureSpread(attrs: string | undefined): boolean {
  return /(?:^|[\s{])spread\s*=\s*["']?true(?:["']|[\s}]|$)/i.test(attrs ?? '');
}

export type FigurePlace = 'page' | 'span';
/** 圖片排法：{place=page}（單獨成頁）、{place=span}（跨欄）；中文也可寫 {單獨成頁}、{跨欄}。 */
export type FigureWrap = 'left' | 'right';
/** {wrap=left}（圖左文右）、{wrap=right}（圖右文左），也接受中文「圖左文右」「圖右文左」 */
export function figureWrap(attrs: string | undefined): FigureWrap | undefined {
  if (!attrs) return undefined;
  if (/(?:^|[\s{])wrap\s*=\s*["']?left\b|圖左文右|图左文右/i.test(attrs)) return 'left';
  if (/(?:^|[\s{])wrap\s*=\s*["']?right\b|圖右文左|图右文左/i.test(attrs)) return 'right';
  return undefined;
}

export function figurePlace(attrs: string | undefined): FigurePlace | undefined {
  if (!attrs) return undefined;
  if (/(?:^|[\s{])place\s*=\s*["']?page\b|單獨成頁|单独成页|獨立成頁|独立成页/i.test(attrs)) return 'page';
  if (/(?:^|[\s{])place\s*=\s*["']?span\b|跨欄|跨栏/i.test(attrs)) return 'span';
  return undefined;
}

export function figureTrackSpan(attrs: string | undefined): { start: number; count: number } | undefined {
  const match = attrs && /(?:^|[\s{])tracks\s*=\s*["']?(\d{1,3}):(\d{1,3})(?:["']|[\s}]|$)/i.exec(attrs);
  return match ? { start: Number(match[1]) - 1, count: Number(match[2]) } : undefined;
}

function figureWidth(attrs: string | undefined): number | undefined {
  const m = attrs && /width\s*=\s*["']?(\d{1,3})%/.exec(attrs);
  if (!m) return undefined;
  const w = Number(m[1]);
  return w >= 10 && w <= 100 ? w : undefined;
}

/** 表注的開頭：注、說明、資料來源、Note、Source 等，後接冒號 */
const TABLE_NOTE = /^(?:注|註|附注|附註|说明|說明|资料来源|資料來源|数据来源|數據來源|来源|來源|Notes?|Sources?)\s*\d*\s*[:：]/i;

/** 表格後緊接的「注：」「資料來源：」段落併入表格，排成表注（一律在表下、比正文小、靠左）。 */
function attachTableNotes(blocks: Block[]) {
  for (let i = 0; i < blocks.length; i++) {
    const t = blocks[i]!;
    if (t.type !== 'table') continue;
    while (true) {
      const next = blocks[i + 1];
      if (next?.type !== 'para' || next.role || !TABLE_NOTE.test(runsText(next.runs).trim())) break;
      (t.note ??= []).push(next.runs);
      blocks.splice(i + 1, 1);
    }
  }
}

export function parseChapter(md: string): ParsedChapter {
  const ctx: InlineCtx = { notes: new Map(), inlineCount: { n: 0 } };
  const lines = md.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '').split('\n');
  // split 的最後一格只是檔案結尾的換行，不是一個額外空白行。
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  // 先收集注釋定義（可以寫在任何地方）
  const body: string[] = [];
  let fence: string | null = null;
  let trailingNote = false;
  for (let i = 0; i < lines.length; i++) {
    // 程式碼區塊裡的內容原樣保留，不當注釋定義
    const f = /^\s*(`{3,}|~{3,})/.exec(lines[i]!);
    if (f && (!fence || f[1]!.startsWith(fence))) fence = fence ? null : f[1]!;
    const m = fence || f ? null : FOOTDEF.exec(lines[i]!);
    if (!m) {
      body.push(lines[i]!);
      if (lines[i]!.trim()) trailingNote = false;
      continue;
    }
    trailingNote = true;
    const parts = [m[2]!];
    while (i + 1 < lines.length && /^( {2,}|\t)\S/.test(lines[i + 1]!)) parts.push(lines[++i]!.replace(/^(?: {2}|\t)/, ''));
    ctx.notes.set(m[1]!, parseInline(joinLines(parts), ctx));
  }
  if (trailingNote && body[body.length - 1] === '') body.pop();
  let title: Run[] = [];
  let titleText = '';
  let titleId: string | undefined;
  let titleAlt: string | undefined;
  const blocks = parseBlocks(body, ctx, (runs, id, alt) => {
    if (titleText) return false;
    title = runs;
    titleText = runsText(runs).trim();
    titleId = id;
    titleAlt = alt;
    return true;
  });
  // 章名後緊接的引文當作題詞
  const first = blocks[0];
  if (first?.type === 'para' && first.role === 'quote') {
    let j = 0;
    // 題詞裡多空的行（blank）不打斷題詞
    while (blocks[j]?.type === 'para' && ['quote', 'blank'].includes((blocks[j] as { role?: string }).role ?? '')) {
      if ((blocks[j] as { role?: string }).role === 'quote') (blocks[j] as { role?: string }).role = 'epigraph';
      j++;
    }
  }
  attachTableNotes(blocks);
  // 稿件自己給表格編號時，沒有表題的表格（例如專欄、引文裡的表）不再自動編號，以免和稿件的編號混在一起
  if (blocks.some((b) => b.type === 'table' && b.own)) for (const b of blocks) if (b.type === 'table' && !b.own && !b.caption.length) b.own = '';
  return { title, titleText, titleId, ...(titleAlt ? { titleAlt } : {}), blocks, notes: ctx.notes };
}

function parseBlocks(lines: string[], ctx: InlineCtx, onTitle?: (runs: Run[], id?: string, alt?: string) => boolean, nested = false): Block[] {
  lines = lines.slice();
  const blocks: Block[] = [];
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) {
      const text = joinLines(para);
      if (text.length) blocks.push({ type: 'para', runs: parseInline(text, ctx) });
    }
    para = [];
  };
  // 連續的空行：空一行是分段，多空的每一行都在排版上留一行空白（署名與日期之間的空行等）
  let blank: string[] = [];
  const addBlank = (raw: string) => blocks.push({ type: 'para', role: 'blank', runs: raw ? parseInline(raw, ctx) : [] });
  let i = 0;
  // 首行的 YAML front matter（只看整份稿件開頭，不看引文、對齊區塊裡面）
  if (!nested && lines[0]?.trim() === '---') {
    const end = lines.findIndex((l, j) => j > 0 && (l.trim() === '---' || l.trim() === '...'));
    if (end > 0 && lines.slice(1, end).every((l) => /^\s*[\w-]+\s*:|^\s*$|^\s+-/.test(l))) i = end + 1;
  }
  for (; i < lines.length; i++) {
    const raw = lines[i]!;
    const line = raw.trim();
    if (/^[ \t]*$/.test(raw)) {
      flushPara();
      blank.push(raw);
      continue;
    }
    // 一個空行是 Markdown 分段；額外空行及含空格的空白行保留。
    blank.forEach((value, k) => { if (k > 0 || value.length > 0) addBlank(value); });
    blank = [];
    if (!line) { para.push(raw); continue; }
    // 程式碼區塊
    const fence = /^(```|~~~)/.exec(line);
    if (fence) {
      flushPara();
      const code: string[] = [];
      while (++i < lines.length && !lines[i]!.trim().startsWith(fence[1]!)) code.push(lines[i]!);
      blocks.push({ type: 'code', lines: code.length ? code : [''] });
      continue;
    }
    // 獨立公式：$$ … $$（可跨行），後面可加 {#eq:名稱}
    if (line.startsWith('$$')) {
      const tex: string[] = [];
      let rest = line.slice(2);
      let j = i;
      let end = rest.indexOf('$$');
      while (end < 0 && j + 1 < lines.length) {
        tex.push(rest);
        rest = lines[++j]!.trim();
        end = rest.indexOf('$$');
      }
      if (end >= 0) {
        flushPara();
        tex.push(rest.slice(0, end));
        const after = rest.slice(end + 2);
        const id = /^\s*\{#([^}\s]+)\}\s*$/.exec(after)?.[1];
        blocks.push({ type: 'math', tex: tex.join('\n').trim(), ...(id ? { id } : {}) });
        // 公式後面同一行還有字（例如「$$x$$，因此成立。」）：接著排成一段，不丟字
        if (!id && after.trim()) blocks.push({ type: 'para', runs: parseInline(after.trim(), ctx) });
        i = j;
        continue;
      }
    }
    if (PAGEBREAK.test(line)) {
      flushPara();
      blocks.push({ type: 'pagebreak' });
      continue;
    }
    if (/^<!--[\s\S]*-->$/.test(line)) continue;
    if (line.startsWith('<!--')) {
      while (i < lines.length && !lines[i]!.includes('-->')) i++;
      continue;
    }
    // Setext 標題：上一行是段落、這一行是 === 或 ---
    if (para.length === 1 && /^(=+|-+)$/.test(line)) {
      const text = para[0]!;
      para = [];
      const runs = parseInline(text, ctx);
      if (line.startsWith('=')) {
        if (!(onTitle?.(runs))) blocks.push({ type: 'heading', level: 2, runs });
      } else blocks.push({ type: 'heading', level: 2, runs });
      continue;
    }
    const h = /^[ \t]*(#{1,6})[ \t](.*)$/.exec(raw);
    if (h) {
      flushPara();
      const a = takeHeadingTail(h[2]!.replace(/[ \t]+#+[ \t]*$/, ''));
      const runs = parseInline(a.text, ctx);
      const level = h[1]!.length;
      if (level === 1 && onTitle?.(runs, a.id, a.alt)) continue;
      blocks.push({ type: 'heading', level: Math.min(4, Math.max(2, level)) as 2 | 3 | 4, runs, ...(a.id ? { id: a.id } : {}), ...(a.alt ? { alt: a.alt } : {}) });
      continue;
    }
    if (HR.test(line) && para.length === 0) {
      blocks.push({ type: 'rule' });
      continue;
    }
    const fig = FIGURE.exec(line) ?? null;
    const htmlImg = fig ? null : HTML_IMG.exec(line);
    if (fig || htmlImg) {
      flushPara();
      if (fig) {
        const rawCaption = fig[3] || fig[1] || '';
        const { text: caption, own: figOwn } = takeOwnNumber(rawCaption);
        const captionRuns = parseInline(figOwn ? rawCaption : caption, ctx);
        const alt = fig[3] ? fig[1]! : runsText(captionRuns);
        const id = attrAnchor(fig[4]);
        const tracks = figureTrackSpan(fig[4]);
        blocks.push({ type: 'figure', src: fig[2]!, caption: captionRuns, width: figureWidth(fig[4]), ...(tracks ? { tracks } : {}), ...(figureSpread(fig[4]) ? { spread: true } : {}), ...(figurePlace(fig[4]) ? { place: figurePlace(fig[4]) } : {}), ...(figureWrap(fig[4]) ? { wrap: figureWrap(fig[4]) } : {}), alt, ...(id ? { id } : {}), ...(figOwn ? { own: figOwn, captionHasOwn: true } : {}) });
      } else {
        const alt = /alt=["']([^"']*)["']/i.exec(line)?.[1] ?? '';
        const w = /width=["']?(\d{1,3})%/i.exec(line)?.[1];
        blocks.push({ type: 'figure', src: htmlImg![1]!, caption: parseInline(alt, ctx), width: w ? figureWidth(`width=${w}%`) : undefined, alt });
      }
      continue;
    }
    // 表格
    if (line.includes('|') && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]!) && lines[i + 1]!.includes('-') && (lines[i + 1]!.includes('|') || line.trim().startsWith('|'))) {
      // 表格前一段若是「表 1 標題」就當表題
      let caption: Run[] = [];
      let tableId: string | undefined;
      let tableOwn: string | undefined;
      let captionHasOwn = false;
      const cap = (text: string) => {
        const a = takeAnchor(text);
        tableId ??= a.id;
        return a.text;
      };
      // 表題前若寫了表號（表0-1），記下來照用
      const own = (whole: string, rest: string) => {
        const o = takeOwnNumber(whole);
        if (o.own) { tableOwn ??= o.own; captionHasOwn = true; return whole; }
        return rest;
      };
      if (para.length === 1 && TABLE_CAPTION_BEFORE.test(para[0]!.trim())) {
        caption = parseInline(cap(own(para[0]!, TABLE_CAPTION_BEFORE.exec(para[0]!.trim())![1]!)), ctx);
        para = [];
      } else {
        flushPara();
        // 表題與表格之間隔一個空行也算
        const prev = blocks[blocks.length - 1];
        const m = prev?.type === 'para' && !prev.role ? TABLE_CAPTION_BEFORE.exec(runsText(prev.runs).trim()) : null;
        if (m && prev?.type === 'para') {
          blocks.pop();
          const rest = own(runsText(prev.runs), m[1]!);
          caption = prev.runs.length === 1 ? parseInline(cap(rest), ctx) : [{ t: cap(rest) }];
        }
      }
      const head = splitRow(line);
      const align: Align[] = splitRow(lines[i + 1]!).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : ''));
      i += 2;
      const rows: Run[][][] = [];
      while (i < lines.length && lines[i]!.trim() && lines[i]!.includes('|')) {
        const cells = splitRow(lines[i]!);
        rows.push(head.map((_, k) => parseInline(cells[k] ?? '', ctx)));
        i++;
      }
      // 表格後的「Table: 標題」或「: 標題」
      let j = i;
      while (j < lines.length && !lines[j]!.trim()) j++;
      const after = j < lines.length ? TABLE_CAPTION_AFTER.exec(lines[j]!.replace(/^[ \t]*/, '')) : null;
      if (after && !caption.length) {
        const o = takeOwnNumber(after[1]!);
        if (o.own) { tableOwn ??= o.own; captionHasOwn = true; }
        caption = parseInline(cap(o.own ? after[1]! : o.text), ctx);
        i = j;
      } else i--;
      const headRuns = head.every((c) => !c) ? null : head.map((c) => parseInline(c, ctx));
      blocks.push({ type: 'table', head: headRuns, rows, align: head.map((_, k) => align[k] ?? ''), caption, ...(tableId ? { id: tableId } : {}), ...(tableOwn ? { own: tableOwn } : {}), ...(captionHasOwn ? { captionHasOwn: true } : {}) });
      continue;
    }
    // 對齊區塊：::: right … :::，裡面的段落靠右（或置中）、不縮排
    const div = DIV_OPEN.exec(line);
    if (div) {
      flushPara();
      const inner: string[] = [];
      // 區塊裡的程式碼可以有字面上的 :::，不當結尾
      let code: string | null = null;
      let comment = false;
      while (++i < lines.length && (code || comment || !DIV_CLOSE.test(lines[i]!.trim()))) {
        const t = lines[i]!.trim();
        // 與下面的區塊解析一致：多行 HTML 注釋裡的內容不算程式碼圍欄
        if (comment) comment = !t.includes('-->');
        else if (!code && t.startsWith('<!--')) comment = !t.includes('-->');
        else {
          const f = /^(`{3,}|~{3,})/.exec(t);
          if (f && (!code || f[1]!.startsWith(code))) code = code ? null : f[1]!;
        }
        inner.push(lines[i]!);
      }
      const role = /center/i.test(div[1]!) ? 'center' : 'right';
      for (const b of parseBlocks(inner, ctx, undefined, true)) blocks.push(b.type === 'para' && !b.role ? { ...b, role } : b);
      continue;
    }
    // Explicit parallel pair: two non-empty plain-text paragraphs separated by ::: translation.
    // Invalid/mixed syntax is left to ordinary parsing, not silently discarded.
    if (/^:::\s*(?:parallel|對照|对照|facing|對頁|对页)\s*$/i.test(line)) {
      const end = lines.findIndex((l, j) => j > i && DIV_CLOSE.test(l.trim()));
      const inner = end > i ? lines.slice(i + 1, end) : [];
      const split = inner.findIndex(l => /^:::\s*(?:translation|譯文|译文)\s*$/i.test(l.trim()));
      const left = joinLines(inner.slice(0, split));
      const right = joinLines(inner.slice(split + 1));
      const plainSide = (part: string[]) => part.every(l => !/^\s*(?:#{1,6}\s|:::|!\[|\||```|~~~|\$\$|>|[-*+]\s|\d+[.)]\s|\[\^[^\]]+\]:)/.test(l));
      if (split > 0 && left && right && plainSide(inner.slice(0, split)) && plainSide(inner.slice(split + 1))) {
        flushPara();
        blocks.push({ type: 'parallel', left: parseInline(left, ctx), right: parseInline(right, ctx), ...(/^:::\s*(?:facing|對頁|对页)\s*$/i.test(line) ? { facing: true } : {}) });
        i = end;
        continue;
      }
    }
    // One explicitly associated figure and two-column descriptive records.
    const plate = /^:::\s*(artwork-plate|facsimile-plate|藝術圖版|艺术图版|史料圖版|史料图版)(?:\s+(.*))?$/i.exec(line);
    if (plate) {
      const end=lines.findIndex((l,j)=>j>i&&DIV_CLOSE.test(l.trim()));
      const inner=lines.slice(i+1,end<0?lines.length:end).filter(l=>l.trim());
      const fig=FIGURE.exec(inner[0]?.trim()??'');
      const rows=inner.slice(1).map(splitRow);
      const valid=end>=0&&!!fig&&rows.length>0&&inner.slice(1).every(l=>l.trim().startsWith('|'))&&rows.every(row=>row.length===2&&row[0]&&!TABLE_SEP.test(row.join('|')));
      flushPara();
      if(valid&&fig){
        const title=takeAnchor(plate[2]??'');
        const kind=/^(?:artwork-plate|藝術圖版|艺术图版)$/i.test(plate[1]!)?'artwork':'facsimile';
        const alt=fig[1]??'';
        const caption=parseInline(title.text ? [title.text,fig[3]].filter(Boolean).join(' — ') : fig[3]||alt,ctx);
        const id=title.id??attrAnchor(fig[4]);
        blocks.push({type:'figure',src:fig[2]!,caption,alt,width:figureWidth(fig[4]),...(id?{id}:{}),record:{kind,rows:rows.map(row=>[parseInline(row[0]!,ctx),parseInline(row[1]!,ctx)])}});
      }else{
        for(const source of [raw,...inner])if(source.trim())blocks.push({type:'para',runs:[{t:source}]});
      }
      i=end<0?lines.length:end;
      continue;
    }
    const model = /^:::\s*(?:model-diagram|研究路徑圖|研究路径图)(?:\s+(.*))?$/i.exec(line);
    if (model) {
      const end=lines.findIndex((l,j)=>j>i&&DIV_CLOSE.test(l.trim()));
      const inner=lines.slice(i+1,end<0?lines.length:end);
      const graph=end>=0?parseResearchDiagram(inner):undefined;
      flushPara();
      if(graph){
        const title=takeAnchor(model[1]??'');
        blocks.push({type:'diagram',graph,caption:parseInline(title.text,ctx),...(title.id?{id:title.id}:{})});
      }else{
        for(const source of [raw,...inner])if(source.trim())blocks.push({type:'para',runs:[{t:source}]});
      }
      i=end<0?lines.length:end;
      continue;
    }
    // Explicit structured data tables: exact row arity, author-provided
    // labels and source order. Malformed data stays visible rather than
    // being truncated by the ordinary Markdown table parser.
    const structured = /^:::\s*(policy-matrix|timeline|variants|research-model|artwork-record|edition-record|政策矩陣|政策矩阵|歷史年表|历史年表|異文表|异文表|研究模型|作品資料|作品资料|版本資料|版本资料)(?:\s+(.*))?$/i.exec(line);
    if (structured) {
      const aliases: Record<string,StructuredTableKind> = {'政策矩陣':'policy-matrix','政策矩阵':'policy-matrix','歷史年表':'timeline','历史年表':'timeline','異文表':'variants','异文表':'variants','研究模型':'research-model','作品資料':'artwork-record','作品资料':'artwork-record','版本資料':'edition-record','版本资料':'edition-record'};
      const word=structured[1]!.toLowerCase();
      const kind=aliases[word]??word as StructuredTableKind;
      const end=lines.findIndex((l,j)=>j>i&&DIV_CLOSE.test(l.trim()));
      const inner=lines.slice(i+1,end<0?lines.length:end).filter(l=>l.trim());
      const count=STRUCTURED_TABLE_COLUMNS[kind];
      const cells=inner.map(splitRow);
      const valid=end>=0 && inner.length>=3 && inner.every(l=>l.includes('|')) && TABLE_SEP.test(inner[1]!) &&
        cells.every(row=>row.length===count) && cells[0]!.every(Boolean);
      flushPara();
      if(valid){
        const title=takeAnchor(structured[2]??'');
        blocks.push({type:'table',structured:kind,head:cells[0]!.map(c=>parseInline(c,ctx)),rows:cells.slice(2).map(row=>row.map(c=>parseInline(c,ctx))),align:Array<Align>(count).fill('left'),caption:parseInline(title.text,ctx),...(title.id?{id:title.id}:{})});
      }else{
        // Explicitly show invalid input line by line, preserving every cell.
        for(const source of [raw,...lines.slice(i+1,end<0?lines.length:end)]) {
          if(source.trim())blocks.push({type:'para',runs:[{t:source}]});
        }
      }
      i=end<0?lines.length:end;
      continue;
    }
    // 學術區塊：::: 定理 … :::，段落帶上區塊資訊，照一般段落分頁
    const box = !DIV_CLOSE.test(line) ? boxOpen(raw) : null;
    if (box) {
      flushPara();
      const inner: string[] = [];
      let code: string | null = null;
      while (++i < lines.length && (code || !DIV_CLOSE.test(lines[i]!.trim()))) {
        const f = /^(`{3,}|~{3,})/.exec(lines[i]!.trim());
        if (f && (!code || f[1]!.startsWith(code))) code = code ? null : f[1]!;
        inner.push(lines[i]!);
      }
      const isBlank = (b: Block) => b.type === 'para' && b.role === 'blank';
      // 額外空行也是稿件的一部分，標題仍跟著第一段有內容的段落。
      const parsed = parseBlocks(inner, ctx, undefined, true);
      const mixed=parsed.some(b=>b.type!=='para');
      const firstContent = parsed.find((b) => !isBlank(b));
      if (!firstContent || firstContent.type!=='para') parsed.unshift({ type: 'para', runs: [] });
      const group = mixed ? (ctx.boxCount=(ctx.boxCount??0)+1) : undefined;
      const membership = group===undefined?{}:{editorialGroup:group,editorialKind:box.kind};
      const info = { kind: box.kind, word: box.word };
      const id = ANCHOR_TAIL.exec(box.title)?.[1];
      const titleText = box.title.replace(ANCHOR_TAIL,'');
      const title = titleText ? parseInline(titleText, ctx) : undefined;
      let seen = 0;
      const total = parsed.filter((b) => b.type === 'para' && !isBlank(b)).length;
      // 前後最近一個非空行的區塊是不是表、圖等（方框在它前後收口、接回）
      const neighbour = (from: number, step: 1 | -1) => { for (let j = from + step; j >= 0 && j < parsed.length; j += step) if (!isBlank(parsed[j]!)) return parsed[j]!; return undefined; };
      for (const [position,b] of parsed.entries()) {
        if (b.type !== 'para') { blocks.push({ ...b,...membership }); continue; }
        if (isBlank(b)) { blocks.push({ ...b,...membership, box: { ...info } }); continue; }
        seen++;
        const seam = mixed ? { ...(neighbour(position, 1) && neighbour(position, 1)!.type !== 'para' ? { pause: true } : {}), ...(seen > 1 && neighbour(position, -1) && neighbour(position, -1)!.type !== 'para' ? { resume: true } : {}) } : {};
        blocks.push({ ...b,...membership, ...(seen === 1 && id ? { id } : {}), box: { ...info, ...seam, ...(seen === 1 ? { first: true, ...(title ? { title, ...(/^[\p{White_Space}]/u.test(titleText) ? { authoredGap: true } : {}) } : {}) } : {}), ...(seen === total && (!mixed||position===parsed.length-1) ? { last: true } : {}) } });
      }
      continue;
    }
    // 落單的 ::: 不排出來
    if (DIV_CLOSE.test(line)) {
      flushPara();
      continue;
    }
    // 引文
    if (line.startsWith('>')) {
      flushPara();
      const quote: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('>')) {
        quote.push(lines[i]!.replace(/^[ \t]*>[ \t]?/, ''));
        i++;
      }
      // 引文其實是區塊：第一行是粗體的「規劃原文0-1 標題」，或整段粗體的論點句。
      // 改寫成 ::: 區塊重新解析，作者不必改稿。
      const sensitive = quote.some((value, k) => value ? value !== value.trim() || /[ \t]{2,}/.test(value)
        : k === 0 || k === quote.length - 1 || quote[k - 1] === '');
      const asBox = sensitive ? null : quoteAsBox(quote);
      if (asBox && !nested) {
        const converted = parseBlocks(asBox, ctx, undefined, true);
        const heading = /^\*\*(.*?)\*\*$/.exec(quote[0] ?? '')?.[1];
        const info = heading ? boxOpen(`::: ${heading}`) : null;
        const first = converted.find((b) => b.type === 'para' && b.box?.first);
        if (heading && info?.title && heading.startsWith(info.word) && heading.endsWith(info.title) && first?.type === 'para' && first.box) {
          const gap = heading.slice(info.word.length, heading.length - info.title.length);
          if (gap) first.box = { ...first.box, authoredGap: true, title: [{ t: gap }, ...(first.box.title ?? [])] };
        }
        blocks.push(...converted);
        i--;
        continue;
      }
      i--;
      for (const b of parseBlocks(quote, ctx, undefined, true)) {
        if (b.type === 'para') blocks.push({ ...b, role: b.role ?? 'quote' });
        else blocks.push(b);
      }
      continue;
    }
    // 清單
    const li = LIST.exec(raw);
    if (li && (para.length === 0 || /^\s*([-*+]|1[.)])\s/.test(raw))) {
      flushPara();
      const items: { depth: number; marker: string; lines: string[]; trailingBlank?: string }[] = [];
      const counters: number[] = [];
      const indents: number[] = [];
      while (i < lines.length) {
        const cur = lines[i]!;
        const m = LIST.exec(cur);
        if (m) {
          const indent = m[1]!.replace(/\t/g, '    ').length;
          while (indents.length && indent < indents[indents.length - 1]!) {
            indents.pop();
            counters.pop();
          }
          if (!indents.length || indent > indents[indents.length - 1]!) {
            indents.push(indent);
            counters.push(0);
          }
          const depth = indents.length - 1;
          const ordered = /\d/.test(m[2]!);
          counters[depth] = ordered ? (counters[depth] || Number.parseInt(m[2]!, 10) - 1) + 1 : 0;
          const marker = ordered ? m[2]! : depth % 2 ? '◦' : '•';
          items.push({ depth, marker, lines: [m[3]!] });
          i++;
        } else if (cur.trim() && (/^\s{2,}/.test(cur) || (items.length && !/^\s*$/.test(cur) && !HEADING.test(cur.trim()) && !cur.trim().startsWith('>') && !cur.includes('|') && !/^\s*$/.test(lines[i - 1] ?? '')))) {
          items[items.length - 1]!.lines.push(cur);
          i++;
        } else if (/^[ \t]*$/.test(cur) && LIST.test(lines[i + 1] ?? '')) {
          if (cur.length && items.length) items[items.length - 1]!.trailingBlank = cur;
          i++;
        } else break;
      }
      i--;
      for (const it of items) {
        blocks.push({ type: 'para', role: 'li', marker: it.marker, depth: it.depth, runs: parseInline(joinLines(it.lines), ctx) });
        if (it.trailingBlank !== undefined) addBlank(it.trailingBlank);
      }
      continue;
    }
    para.push(raw);
  }
  flushPara();
  blank.forEach(addBlank);
  return blocks;
}
