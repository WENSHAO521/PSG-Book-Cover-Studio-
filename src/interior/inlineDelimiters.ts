/**
 * 行內公式 $…$ 在 i 的結尾位置（結尾 $ 的索引），不是公式回傳 -1。
 * 開頭 $ 後不是空白、結尾 $ 前不是空白且後面不接數字（$100、US$5 不會被當成公式）。
 */
export function mathEnd(s: string, i: number): number {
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


export type EmphasisFlag = 'b' | 'i' | 'sup' | 'sub' | 'strike' | 'underline';
export interface EmphasisWrapper { inner: string; length: number; flag: EmphasisFlag }

/** Same delimiter rules for source-format commands and the publication parser. */
export function readMarkdownEmphasis(s: string, i: number): EmphasisWrapper | undefined {
  const c = s[i];
  if ((c === '*' || c === '_') && s[i+1] === c) {
    const end = findClose(s,i+2,c+c);
    if (end > 0 && !(c === '_' && WORD.test(s[i-1] ?? ''))) return {inner:s.slice(i+2,end),length:end+2-i,flag:'b'};
  }
  if (c === '*' || (c === '_' && !WORD.test(s[i-1] ?? ''))) {
    const end = findClose(s,i+1,c);
    if (end > 0 && s[i+1] !== ' ' && !(c === '_' && WORD.test(s[end+1] ?? ''))) return {inner:s.slice(i+1,end),length:end+1-i,flag:'i'};
  }
  if (c === '~' && s[i+1] === '~') {
    const end = s.indexOf('~~',i+2);
    if (end > 0) return {inner:s.slice(i+2,end),length:end+2-i,flag:'strike'};
  }
  if (c === '^' || c === '~') {
    const end = s.indexOf(c,i+1);
    if (end > i+1 && !/\s/.test(s.slice(i+1,end))) return {inner:s.slice(i+1,end),length:end+1-i,flag:c === '^' ? 'sup' : 'sub'};
  }
  return undefined;
}

const HTML_FLAGS: Record<string,EmphasisFlag> = {b:'b',strong:'b',i:'i',em:'i',sup:'sup',sub:'sub',u:'underline',s:'strike',del:'strike'};
/** Read balanced same-name HTML tags. Ignore escaped tags and inline code. */
export function readHtmlEmphasis(source: string): EmphasisWrapper | undefined {
  const open = /^<(sup|sub|b|strong|i|em|u|s|del)>/i.exec(source);
  if (!open) return undefined;
  const tag = open[1]!.toLowerCase();
  const tokens = /\\.|[\x60][^\x60]*[\x60]|<\/?(sup|sub|b|strong|i|em|u|s|del)>/gi;
  tokens.lastIndex = open[0].length;
  let depth = 1;
  for (let token = tokens.exec(source); token; token = tokens.exec(source)) {
    if (token[1]?.toLowerCase() !== tag) continue;
    if (token[0].startsWith('</')) {
      if (--depth === 0) return {inner:source.slice(open[0].length,token.index),length:tokens.lastIndex,flag:HTML_FLAGS[tag]!};
    } else depth++;
  }
  return undefined;
}
