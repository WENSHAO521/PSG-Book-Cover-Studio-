/**
 * 預覽與稿件互相定位。排版後的文字會經過標點整理、編號、注碼等處理，無法逐字對應原稿，
 * 所以只比對文字與數字（略過標點、空白與 Markdown 符號），在原稿或書頁裡找同一小段字。
 */

const KEEP = /[\p{L}\p{Nd}]/u;

/** 只留文字與數字，並記下每個字在原字串的位置。 */
export function letters(text: string): { chars: string; at: number[] } {
  let chars = '';
  const at: number[] = [];
  let i = 0;
  for (const ch of text) {
    if (KEEP.test(ch)) {
      chars += ch;
      at.push(i);
    }
    i += ch.length;
  }
  return { chars, at };
}

/** Keep original UTF-16 offsets while ignoring non-printing markup. */
function sourceLetters(source: string): { chars: string; at: number[] } {
  const spans = /<span data-psg-format="[^"<>\r\n]*">|<\/span>|<\/?(?:b|strong|i|em|u|s|del|sup|sub)>|\[\^[^\]\s]+\]/gi;
  let chars = '';
  const at: number[] = [];
  let offset = 0;
  const add = (end: number) => {
    const part = letters(source.slice(offset,end));
    chars += part.chars;
    for (const index of part.at) at.push(offset + index);
  };
  for (const match of source.matchAll(spans)) {
    add(match.index!);
    offset = match.index! + match[0].length;
  }
  add(source.length);
  return {chars,at};
}

/** Choose the occurrence nearest to the caller's manuscript position. */
function nearestOccurrence(chars: string, probe: string, at: number[], preferred?: number): number {
  if (preferred === undefined) return chars.indexOf(probe);
  // Binary-search the source offsets, then convert the target code-point
  // position into UTF-16 once. Searching nearest on both sides avoids
  // allocating a new prefix for every repeated occurrence in a long book.
  let lo = 0, hi = at.length;
  while (lo < hi) {
    const mid = (lo+hi) >>> 1;
    if (at[mid]! < preferred) lo = mid+1; else hi = mid;
  }
  let target = 0, n = 0;
  for (const ch of chars) {
    if (n++ >= lo) break;
    target += ch.length;
  }
  const left = chars.lastIndexOf(probe,target), right = chars.indexOf(probe,target);
  if (left < 0) return right;
  if (right < 0) return left;
  return target-left <= right-target ? left : right;
}

/** 依序嘗試幾段字：從頭開始的長段、往後錯開幾個字（避開章號、節號）、再縮短。 */
function probes(chars: string): string[] {
  const out: string[] = [];
  for (const len of [12, 8, 5]) {
    for (let s = 0; s <= 4; s++) {
      const p = chars.slice(s, s + len);
      if ([...p].length >= Math.min(len, 4) && !out.includes(p)) out.push(p);
    }
  }
  return out;
}

/**
 * 在原稿裡找預覽上點到的那段字，回傳原稿位置與長度（找不到回傳 null）。
 * clicked 是點選處之後的文字；太短（點在段尾）時改用 before，也就是點選處之前的文字。
 */
export function locateInSource(md: string, clicked: string, before = '', preferredOffset?: number): { offset: number; length: number } | null {
  const src = sourceLetters(md);
  const tryText = (text: string, fromEnd: boolean) => {
    const own = letters(text).chars;
    const list = fromEnd ? probes([...own].reverse().join('')).map((p) => [...p].reverse().join('')) : probes(own);
    for (const p of list) {
      const i = nearestOccurrence(src.chars,p,src.at,preferredOffset);
      if (i < 0) continue;
      // 找到的字串在 chars 裡的位置換回原稿位置（chars 以 UTF-16 長度計算，at 依字元排列）
      const startIdx = [...src.chars.slice(0, i)].length;
      const endIdx = startIdx + [...p].length - 1;
      const offset = src.at[startIdx]!;
      const lastChar = [...md.slice(src.at[endIdx]!)][0] ?? '';
      const end = src.at[endIdx]! + lastChar.length;
      return fromEnd ? { offset: end, length: 0 } : { offset, length: Math.max(1, end - offset) };
    }
    return null;
  };
  if ([...letters(clicked).chars].length >= 4) {
    const hit = tryText(clicked, false);
    if (hit) return hit;
  }
  return before ? tryText(before, true) : null;
}

/** 書頁 HTML 去掉標籤與注碼，只留文字。 */
export function pageText(html: string): string {
  return html
    .replace(/\u2060?<sup class="ip-fnref">[\s\S]*?<\/sup>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_m, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' })[e] ?? ' ');
}

/**
 * 稿件游標所在的那段字排在哪一頁。pages 是本章各頁（本冊位置與 HTML）；找不到回傳 -1。
 * 用游標之後的字比對，游標在段尾時改用之前的字。
 */
export function locateInPages(pages: { index: number; html: string }[], md: string, caret: number): number {
  const texts = pages.map((p) => ({ index: p.index, chars: letters(pageText(p.html)).chars }));
  const source = sourceLetters(md);
  // Find the visible character at the source caret, even inside a format tag.
  let low = 0, high = source.at.length;
  while (low < high) {
    const mid = Math.floor((low+high)/2);
    if (source.at[mid]! < caret) low = mid+1; else high = mid;
  }
  const visible = [...source.chars];
  const after = visible.slice(low,low+200).join('');
  const before = visible.slice(Math.max(0,low-200),low).join('');
  // Long books may repeat the same paragraph many times. Prefer the matching
  // page nearest the approximate visible-text progress rather than page one.
  const total = texts.reduce((n,t) => n+t.chars.length,0);
  const expected = total * low / Math.max(1,source.at.length);
  const candidates = [
    ...probes(after),
    ...probes([...before].reverse().join('')).map((p) => [...p].reverse().join('')),
  ];
  for (const p of candidates) {
    let offset = 0, best = -1, distance = Infinity;
    for (const t of texts) {
      for (let match = t.chars.indexOf(p); match >= 0; match = t.chars.indexOf(p,match+Math.max(1,p.length))) {
        const d = Math.abs(offset+match-expected);
        if (d < distance) { distance = d; best = t.index; }
      }
      offset += t.chars.length;
    }
    if (best >= 0) return best;
  }
  return -1;
}
