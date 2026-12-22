/**
 * 正文標點與中英混排的自動整理。排版前對每個段落（標題、表格、圖說、注釋）執行，稿件本身不改。
 *
 * - 全形英數（ＡＢＣ１２３）改半形。
 * - 中文語境的半形標點（, . ; : ! ? ( )）改全形；中文之間的全形標點若兩邊都是英文詞，改回半形。
 * - 引號配對：直引號 "" '' 依前後文改成彎引號或直角引號，前後顛倒的彎引號重新配對；可選一律用「」或“”。
 * - 刪節號、破折號：... 。。。 … ⋯ 改成兩個「……」；-- — 改成「——」。
 * - 可選的空白規範化與標點整理分開控制；忠實原稿模式不執行這些變換。
 * - 特殊 Unicode 排印空白由排版規則保護；視覺上的中英間距不改原稿字元。
 *
 * 程式碼、注號、索引標記原樣保留，只當作前後文參考。
 */
import type { QuoteStyle } from '../core/types';
import type { Run } from './markdown';

export type { QuoteStyle };

export interface PunctOptions {
  /** 引號樣式；auto 依中文字形：繁體「」、簡體“” */
  quotes: Exclude<QuoteStyle, 'auto'>;
  /** 中英文之間的視覺間距設定。 */
  autospace: boolean;
  /** 可獨立停用標點變換或空白整理；未指定時保留舊呼叫的行為。 */
  punct?: boolean;
  normalizeWhitespace?: boolean;
}

// 漢字、假名、注音、諺文
const HAN = /[⺀-⿟々-〇〡-〩぀-ヿ㄀-ㄯ㆐-ㇿ㐀-䶿一-鿿豈-﫿가-힯]|[\ud840-\ud87f][\udc00-\udfff]/;
// 全形標點（不含引號，引號另外判斷）
const CJKP = /[、-〄〈-】〔-〟！-／：-＠［-｀｛-･—…·‧]/;
const LAT = /[A-Za-zÀ-ÖØ-öø-ɏḀ-ỿ]/;
const DIG = /[0-9]/;
const SPACE = /[ \t\u00a0]/;

export type Kind = 'han' | 'cjkp' | 'lat' | 'dig' | 'space' | 'quote' | 'other' | 'none';

export function kindOf(ch: string | undefined): Kind {
  if (!ch) return 'none';
  if (SPACE.test(ch)) return 'space';
  if (HAN.test(ch)) return 'han';
  if (LAT.test(ch)) return 'lat';
  if (DIG.test(ch)) return 'dig';
  if (/[“”‘’「」『』"']/.test(ch)) return 'quote';
  if (CJKP.test(ch)) return 'cjkp';
  return 'other';
}

export const isHan = (ch: string | undefined) => !!ch && HAN.test(ch);
export const isLatinWord = (ch: string | undefined) => !!ch && (LAT.test(ch) || DIG.test(ch));
const cjkSide = (k: Kind) => k === 'han' || k === 'cjkp';

const FULL: Record<string, string> = { ',': '，', ';': '；', ':': '：', '!': '！', '?': '？', '.': '。', '(': '（', ')': '）' };
const HALF: Record<string, string> = { '，': ',', '；': ';', '：': ':', '！': '!', '？': '?', '。': '.', '．': '.' };

/**
 * 整理一串字元。chars 是逐字的陣列，locked 為 true 的位置（程式碼、注號）不改，只作前後文。
 * 回傳與輸入等長的陣列：每格是該字的替換（可為空字串或多個字）。
 */
export function fixChars(chars: string[], locked: boolean[], opt: PunctOptions): string[] {
  const n = chars.length;
  const out = chars.slice();
  const lock = (i: number) => locked[i] === true;
  /** 目前第 i 格的字（已刪除的格回傳 ''） */
  const at = (i: number) => out[i] ?? '';
  const lastOf = (i: number) => [...at(i)].pop();
  const firstOf = (i: number) => [...at(i)][0];
  /** 往前找第一個非空白的字 */
  const prevSig = (i: number, skipSpace = true): string | undefined => {
    for (let j = i - 1; j >= 0; j--) {
      const c = lastOf(j);
      // 注號與索引標記不算前後文
      if (c === undefined || c === '\uFFFC') continue;
      if (skipSpace && SPACE.test(c)) continue;
      return c;
    }
    return undefined;
  };
  const nextSig = (i: number, skipSpace = true): string | undefined => {
    for (let j = i + 1; j < n; j++) {
      const c = firstOf(j);
      // 注號與索引標記不算前後文
      if (c === undefined || c === '\uFFFC') continue;
      if (skipSpace && SPACE.test(c)) continue;
      return c;
    }
    return undefined;
  };
  const free = (i: number) => !lock(i);

  // 1. 全形英數改半形
  for (let i = 0; i < n; i++) {
    if (!free(i)) continue;
    const c = chars[i]!.charCodeAt(0);
    if ((c >= 0xff10 && c <= 0xff19) || (c >= 0xff21 && c <= 0xff3a) || (c >= 0xff41 && c <= 0xff5a)) out[i] = String.fromCharCode(c - 0xfee0);
  }

  // 2. 刪節號：... 。。。 …… ⋯⋯ 改「……」
  for (let i = 0; i < n; i++) {
    if (!free(i)) continue;
    const c = out[i]!;
    if (c !== '.' && c !== '。' && c !== '…' && c !== '⋯' && c !== '・') continue;
    let j = i;
    while (j < n && free(j) && out[j] === c) j++;
    const len = j - i;
    const cjk = cjkSide(kindOf(prevSig(i))) || kindOf(nextSig(j - 1)) === 'han' || cjkSide(kindOf(nextSig(j - 1)));
    const isDots = (c === '.' && len >= 3) || (c === '。' && len >= 3) || (c === '・' && len >= 3) || c === '…' || c === '⋯';
    if (isDots && (cjk || c === '⋯' || c === '。' || c === '・')) {
      out[i] = '……';
      for (let k = i + 1; k < j; k++) out[k] = '';
    }
    i = j - 1;
  }

  // 3. 破折號：中文語境的 -- — －－ ── 改「——」
  for (let i = 0; i < n; i++) {
    if (!free(i)) continue;
    const c = out[i]!;
    if (c !== '-' && c !== '—' && c !== '－' && c !== '─' && c !== '―') continue;
    let j = i;
    while (j < n && free(j) && out[j] === c) j++;
    const len = j - i;
    const cjk = cjkSide(kindOf(prevSig(i))) || cjkSide(kindOf(nextSig(j - 1)));
    if (cjk && (c !== '-' || len >= 2)) {
      out[i] = '——';
      for (let k = i + 1; k < j; k++) out[k] = '';
      // 破折號前後的空格刪除
      for (let k = i - 1; k >= 0 && free(k) && SPACE.test(at(k) || 'x'); k--) out[k] = '';
      for (let k = j; k < n && free(k) && SPACE.test(at(k) || 'x'); k++) out[k] = '';
    }
    i = j - 1;
  }

  // 4. 括號配對（先於其他標點，句號才看得到前面的全形括號）：中文語境用全形（），純英文語境用半形 ()
  const stack: number[] = [];
  const pairs: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (!free(i)) continue;
    const c = out[i];
    if (c === '(' || c === '（') stack.push(i);
    else if ((c === ')' || c === '）') && stack.length) pairs.push([stack.pop()!, i]);
  }
  for (const [o, cl] of pairs) {
    let hasHan = false;
    for (let k = o + 1; k < cl; k++) if (HAN.test(at(k))) { hasHan = true; break; }
    const cjk = hasHan || cjkSide(kindOf(prevSig(o))) || kindOf(nextSig(cl)) === 'han';
    if (cjk) {
      out[o] = '（';
      out[cl] = '）';
      // 全形括號內外的空格刪除
      for (let k = o - 1; k >= 0 && free(k) && SPACE.test(at(k) || 'x'); k--) out[k] = '';
      for (let k = o + 1; k < cl && free(k) && SPACE.test(at(k) || 'x'); k++) out[k] = '';
      for (let k = cl - 1; k > o && free(k) && SPACE.test(at(k) || 'x'); k--) out[k] = '';
      for (let k = cl + 1; k < n && free(k) && SPACE.test(at(k) || 'x'); k++) out[k] = '';
    } else if (out[o] === '（') {
      out[o] = opt.normalizeWhitespace !== false && isLatinWord(lastOf(o - 1)) ? ' (' : '(';
      out[cl] = opt.normalizeWhitespace !== false && isLatinWord(firstOf(cl + 1)) ? ') ' : ')';
    }
  }

  // 5. 引號（先於其他標點，句號才看得到前面的引號）
  if (opt.quotes !== 'keep') fixQuotes(out, locked, opt.quotes);

  // 6. 中文語境的半形標點改全形
  for (let i = 0; i < n; i++) {
    if (!free(i)) continue;
    const c = out[i]!;
    if (!',;:!?.'.includes(c) || c === '') continue;
    const pr = prevSig(i);
    const nx = nextSig(i);
    const pk = kindOf(pr);
    const nk = kindOf(nx);
    const rawPrev = kindOf(prevSig(i, false));
    const rawNext = kindOf(nextSig(i, false));
    // 數字中的 , . : 不動（3,000、3.14、12:30）
    if ((c === ',' || c === '.' || c === ':') && rawPrev === 'dig' && rawNext === 'dig') continue;
    let full: boolean;
    if (c === '.') full = (pk === 'han' || /[）」』》〉】〕]/.test(pr ?? '') || (/[”’]/.test(pr ?? '') && isHan(prevSig(i - 1)))) && nk !== 'lat' && nk !== 'dig';
    else full = cjkSide(pk) || nk === 'han' || (pk === 'quote' && /[」』”’]/.test(pr ?? '') && nk !== 'lat');
    if (!full) continue;
    out[i] = FULL[c]!;
    // 全形標點後面的空格刪除
    for (let k = i + 1; k < n && free(k) && SPACE.test(at(k) || 'x'); k++) out[k] = '';
  }

  // 7. 兩個英文詞之間的全形標點改半形：Hello，world → Hello, world
  const wordBefore = (i: number) => {
    let len = 0;
    for (let j = i - 1; j >= 0 && LAT.test(at(j)); j--) len++;
    return len;
  };
  const wordAfter = (i: number) => {
    let j = i + 1;
    while (j < n && SPACE.test(at(j) || '')) j++;
    let len = 0;
    for (; j < n && LAT.test(at(j)); j++) len++;
    return len;
  };
  for (let i = 0; i < n; i++) {
    if (!free(i) || !(out[i]! in HALF)) continue;
    if (wordBefore(i) >= 2 && wordAfter(i) >= 2) {
      out[i] = HALF[out[i]!]!;
      if (opt.normalizeWhitespace !== false && !SPACE.test(chars[i + 1] ?? '')) out[i] += ' ';
    }
  }


  // 8. 空格：全形標點旁的空格、中英文之間手打的空格
  for (let i = 0; i < n; i++) {
    if (!free(i) || !SPACE.test(at(i) || 'x')) continue;
    const pr = prevSig(i, false);
    let j = i;
    while (j < n && free(j) && (at(j) === '' || SPACE.test(at(j)))) j++;
    const nx = firstOf(j) ?? (j < n ? undefined : undefined);
    const pk = kindOf(pr);
    const nk = kindOf(nx);
    const nearPunct = pk === 'cjkp' || nk === 'cjkp' || /[「」『』]/.test(pr ?? '') || /[「」『』]/.test(nx ?? '');
    const hanLatin = opt.autospace && ((pk === 'han' && (nk === 'lat' || nk === 'dig')) || ((pk === 'lat' || pk === 'dig') && nk === 'han'));
    if (pr !== undefined && nx !== undefined && (nearPunct || hanLatin)) for (let k = i; k < j; k++) if (free(k)) out[k] = '';
    i = j - 1;
  }

  // 9. 重複的 ，， 。。 、、 合併
  for (let i = 1; i < n; i++) {
    if (!free(i)) continue;
    const c = at(i);
    if (c !== '，' && c !== '。' && c !== '、' && c !== '；' && c !== '：') continue;
    if (prevSig(i, false) === c) out[i] = '';
  }

  return out;
}

const OPEN_D = new Set(['“', '「', '〝']);
const CLOSE_D = new Set(['”', '」', '〞']);
const OPEN_S = new Set(['‘', '『']);
const CLOSE_S = new Set(['’', '』']);

function fixQuotes(out: string[], locked: boolean[], style: 'corner' | 'curly') {
  const n = out.length;
  const at = (i: number) => out[i] ?? '';
  const sig = (i: number, dir: -1 | 1) => {
    for (let j = i + dir; j >= 0 && j < n; j += dir) {
      const s = at(j);
      if (!s) continue;
      const c = dir < 0 ? [...s].pop()! : [...s][0]!;
      if (SPACE.test(c)) continue;
      return c;
    }
    return undefined;
  };
  const raw = (i: number, dir: -1 | 1) => {
    for (let j = i + dir; j >= 0 && j < n; j += dir) {
      const s = at(j);
      if (s) return dir < 0 ? [...s].pop()! : [...s][0]!;
    }
    return undefined;
  };
  // 撇號：夾在字母之間（it’s），或接在字母後面、前面沒有未收尾的單引號（students’、James’）
  const apostrophes = new Set<number>();
  {
    let openSingle = false;
    for (let i = 0; i < n; i++) {
      const c = at(i);
      if (locked[i] || !(c === "'" || c === '’' || c === '‘' || OPEN_S.has(c) || CLOSE_S.has(c))) continue;
      const p = raw(i, -1) ?? '';
      const q = raw(i, 1) ?? '';
      if ((c === "'" || c === '’') && LAT.test(p) && (LAT.test(q) || !openSingle)) {
        apostrophes.add(i);
        continue;
      }
      openSingle = c === '‘' || OPEN_S.has(c) ? true : CLOSE_S.has(c) || c === '’' ? false : !openSingle;
    }
  }
  const apostrophe = (i: number) => apostrophes.has(i);

  const run = (isQuote: (c: string, i: number) => boolean, isOpen: (c: string) => boolean | null, set: (i: number, open: boolean, cjk: boolean) => void) => {
    const idx: number[] = [];
    for (let i = 0; i < n; i++) if (!locked[i] && isQuote(at(i), i)) idx.push(i);
    if (!idx.length) return;
    // 作者寫明方向的引號（沒有直引號）且開合交替、沒有連續兩個同向時照用：
    // 跨段落的引文（上一段開、這一段合）不會被翻轉。否則依序交替配對，修正前後顛倒的引號。
    const declared = idx.map((i) => isOpen(at(i)));
    const trusted = declared.every((d) => d !== null) && declared.every((d, k) => k === 0 || d !== declared[k - 1]);
    const roles = trusted ? declared.map((d) => d!) : idx.map((_, k) => k % 2 === 0);
    // 落單的最後一個：作者寫明方向就照用，直引號則看前後文（前面空白或開頭 → 開引號）
    if (!trusted && idx.length % 2 === 1) {
      const last = idx[idx.length - 1]!;
      const declared = isOpen(at(last));
      const p = raw(last, -1);
      roles[roles.length - 1] = declared ?? (!p || SPACE.test(p) || cjkSide(kindOf(p)));
    }
    for (let k = 0; k < idx.length; k++) {
      const i = idx[k]!;
      const isOpenQ = roles[k]!;
      // 這一對引號的範圍
      const mate = isOpenQ ? idx[k + 1] : idx[k - 1];
      const [a, b] = mate === undefined ? [i, i] : isOpenQ ? [i, mate] : [mate, i];
      let hasHan = false;
      for (let j = a + 1; j < b; j++) if (HAN.test(at(j))) { hasHan = true; break; }
      const cjk = hasHan || cjkSide(kindOf(sig(a, -1))) || kindOf(sig(b, 1)) === 'han' || cjkSide(kindOf(sig(b, 1)));
      set(i, isOpenQ, cjk);
    }
  };

  // 雙引號
  run(
    (c) => c === '"' || OPEN_D.has(c) || CLOSE_D.has(c),
    (c) => (OPEN_D.has(c) ? true : CLOSE_D.has(c) ? false : null),
    (i, open, cjk) => {
      if (cjk && style === 'corner') out[i] = open ? '「' : '」';
      else out[i] = open ? '“' : '”';
    },
  );
  // 單引號（夾在英文字母之間的 ' ’ 是撇號，不算）
  run(
    (c, i) => (c === "'" || c === '’' ? !apostrophe(i) : OPEN_S.has(c) || CLOSE_S.has(c)),
    (c) => (OPEN_S.has(c) ? true : CLOSE_S.has(c) ? false : null),
    (i, open, cjk) => {
      if (cjk && style === 'corner') out[i] = open ? '『' : '』';
      else out[i] = open ? '‘' : '’';
    },
  );
  // 撇號：直的 ' 改成 ’
  for (let i = 0; i < n; i++) if (!locked[i] && at(i) === "'" && apostrophe(i)) out[i] = '’';
}

/** 整理一段文字（不含程式碼），回傳整理後的字串。 */
export function fixText(text: string, opt: PunctOptions): string {
  const chars = [...text];
  return fixChars(chars, chars.map(() => false), opt).join('');
}

/**
 * 整理一個段落的 runs，回傳新的 runs 與修改處數。段首 = true 時刪掉開頭用來縮排的空白。
 * 程式碼、注號、換行、索引標記不改。
 */
export function fixRuns(runs: Run[], opt: PunctOptions, paraStart = true): { runs: Run[]; fixes: number } {
  const chars: string[] = [];
  const locked: boolean[] = [];
  const owner: number[] = [];
  runs.forEach((r, k) => {
    if (r.fn || r.ix || r.math !== undefined || r.wari !== undefined || r.ruby !== undefined) {
      chars.push('￼');
      locked.push(true);
      owner.push(k);
    } else if (r.br) {
      chars.push('\n');
      locked.push(true);
      owner.push(k);
    } else {
      for (const ch of r.t) {
        chars.push(ch);
        const preserveSpace = opt.normalizeWhitespace === false && /\s/u.test(ch);
        const specialSpace = opt.normalizeWhitespace !== undefined && /[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/u.test(ch);
        locked.push(!!r.code || preserveSpace || specialSpace);
        owner.push(k);
      }
    }
  });
  if (!chars.length) return { runs, fixes: 0 };
  // 網址原樣保留（? & = 等分隔符改成全形就成了另一個網址）
  const joined = chars.join('');
  // 逗號後面緊接漢字時視為正文的逗號，不算網址
  const URL_RE = /(?:https?:\/\/|ftp:\/\/|www\.)(?:[^\s\u3000，。、；：！？「」『』（）《》<>",]|,(?![\u3400-\u9fff]))+/g;
  for (const m of joined.matchAll(URL_RE)) {
    const url = m[0].replace(/[.,;:!?)\]'"]+$/, '');
    // matchAll 的 index 是 UTF-16 位置，換算成逐字陣列的位置
    const start = [...joined.slice(0, m.index)].length;
    const len = [...url].length;
    for (let k = start; k < start + len; k++) locked[k] = true;
  }
  const out = opt.punct === false ? chars.slice() : fixChars(chars, locked, opt);
  if (opt.normalizeWhitespace === true) {
    let previousSpace = false;
    for (let i = 0; i < out.length; i++) {
      if (locked[i]) { previousSpace = false; continue; }
      if (out[i] === ' ' || out[i] === '\t') {
        out[i] = previousSpace ? '' : ' ';
        previousSpace = true;
      } else if (out[i] !== '') previousSpace = false;
    }
  }
  if (paraStart && opt.normalizeWhitespace !== false) {
    for (let i = 0; i < out.length && !locked[i] && /^[\s\u3000]*$/.test(out[i]!); i++) out[i] = '';
  }
  // 修改處：連續改動算一處
  let fixes = 0;
  let inFix = false;
  for (let i = 0; i < chars.length; i++) {
    const changed = out[i] !== chars[i];
    if (changed && !inFix) fixes++;
    inFix = changed;
  }
  if (!fixes) return { runs, fixes: 0 };
  const texts = runs.map(() => '');
  for (let i = 0; i < chars.length; i++) {
    const k = owner[i]!;
    const r = runs[k]!;
    if (!(r.fn || r.ix || r.br || r.math !== undefined || r.wari !== undefined || r.ruby !== undefined)) texts[k] = texts[k]! + out[i]!;
  }
  const next: Run[] = [];
  runs.forEach((r, k) => {
    if (r.fn || r.ix || r.br || r.math !== undefined || r.wari !== undefined || r.ruby !== undefined) next.push(r);
    else if (texts[k]) next.push({ ...r, t: texts[k]! });
  });
  return { runs: next, fixes };
}

/** 版式設定裡的引號樣式落到實際使用的樣式。 */
export const quoteStyleFor = (q: QuoteStyle, script: 'sc' | 'tc'): PunctOptions['quotes'] => (q === 'auto' ? (script === 'tc' ? 'corner' : 'curly') : q);
