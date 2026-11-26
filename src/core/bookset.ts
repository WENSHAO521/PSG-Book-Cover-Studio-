import { validateIsbn } from './isbn';
import type { BookSet, BookSetInfo, ChineseScript, Project, SetShow } from './types';

/** 多卷本的全套書號與全套定價。 */

export const defaultBookSet = (): BookSet => ({
  enabled: true,
  isbn: '',
  autoPrice: true,
  price: '',
  countNote: true,
  backPrice: 'both',
  backBarcode: 'volume',
  colophon: true,
});

export const SET_SHOW: { id: SetShow; label: string }[] = [
  { id: 'volume', label: '只有本冊' },
  { id: 'set', label: '只有全套' },
  { id: 'both', label: '本冊與全套' },
];

/** 讀出專案的全套設定；沒有設定時回傳預設值（尚未寫入專案）。 */
export const bookSetOf = (p: Project): BookSet => p.set ?? defaultBookSet();

/** 兩冊以上且啟用時，全套資料才會出現在封底與版權頁。 */
export const setActive = (p: Project) => p.volumes.length > 1 && !!p.set?.enabled;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, fb = '') => (typeof v === 'string' ? v : fb);
const show = (v: unknown, fb: SetShow): SetShow => (v === 'volume' || v === 'set' || v === 'both' ? v : fb);

export function parseBookSet(raw: unknown): BookSet | undefined {
  if (!isObj(raw)) return undefined;
  const d = defaultBookSet();
  return {
    enabled: raw.enabled !== false,
    isbn: str(raw.isbn),
    autoPrice: raw.autoPrice !== false,
    price: str(raw.price),
    countNote: raw.countNote !== false,
    backPrice: show(raw.backPrice, d.backPrice),
    backBarcode: show(raw.backBarcode, d.backBarcode),
    colophon: raw.colophon !== false,
  };
}

// ---------- 定價加總 ----------

export interface ParsedPrice {
  /** 數字前的文字，例如「定价 」「HK$」 */
  before: string;
  value: number;
  /** 小數位數 */
  decimals: number;
  /** 數字後的文字，例如「 元」 */
  after: string;
}

/** 從「定价 128.00 元」之類的文字取出第一個金額。 */
export function parsePrice(text: string): ParsedPrice | null {
  const t = text.trim();
  const m = /(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?/.exec(t);
  if (!m) return null;
  const value = Number(`${m[1]!.replace(/,/g, '')}${m[2] ? `.${m[2]}` : ''}`);
  if (!Number.isFinite(value)) return null;
  return { before: t.slice(0, m.index), value, decimals: m[2]?.length ?? 0, after: t.slice(m.index + m[0].length) };
}

const CN_DIGITS = '〇一二三四五六七八九';
/** 冊數的中文寫法：三、十二、二十四。 */
export function cnCount(n: number): string {
  if (n < 10) return CN_DIGITS[n]!;
  if (n < 20) return `十${n % 10 ? CN_DIGITS[n % 10] : ''}`;
  return `${CN_DIGITS[Math.floor(n / 10)]}十${n % 10 ? CN_DIGITS[n % 10] : ''}`;
}

export interface PriceSum {
  /** 各冊都填了可辨識的金額才有合計 */
  total: number | null;
  /** 沒填或看不出金額的分冊（從 0 起算） */
  missing: number[];
  /** 各冊幣別寫法不一致，例如有的寫「元」、有的寫「HK$」 */
  mixed: boolean;
  /** 依第一冊的寫法排好的全套定價 */
  text: string;
}

/** 依各冊定價加總出全套定價，沿用第一冊的寫法，把「定价」換成「全套定价」。 */
export function sumPrices(prices: string[], script: ChineseScript, countNote: boolean): PriceSum {
  const parsed = prices.map(parsePrice);
  const missing = parsed.flatMap((x, i) => (x ? [] : [i]));
  const ok = parsed.filter((x): x is ParsedPrice => !!x);
  const unit = (x: ParsedPrice) => `${x.before.replace(/定\s*[价價]\s*[:：]?/g, '').trim()}|${x.after.trim()}`;
  const mixed = new Set(ok.map(unit)).size > 1;
  if (missing.length || !ok.length) return { total: null, missing, mixed, text: '' };
  const decimals = Math.max(...ok.map((x) => x.decimals));
  const cents = ok.reduce((n, x) => n + Math.round(x.value * 100), 0);
  const total = cents / 100;
  const first = ok[0]!;
  const word = script === 'tc' ? '全套定價' : '全套定价';
  const before = /定\s*[价價]/.test(first.before) ? first.before.replace(/定(\s*)([价價])/, '全套定$1$2') : `${word} ${first.before}`;
  const note = countNote ? `（全${cnCount(prices.length)}${script === 'tc' ? '冊' : '册'}）` : '';
  const text = `${before}${total.toFixed(decimals)}${first.after}${note}`.replace(/\s+/g, ' ').trim();
  return { total, missing, mixed, text };
}

/** 封底與版權頁實際使用的全套定價。 */
export function setPriceText(p: Project): string {
  const s = bookSetOf(p);
  if (!s.autoPrice) return s.price.trim();
  return sumPrices(p.volumes.map((v) => v.price), p.style.script, s.countNote).text;
}

/** 某一冊排版用的全套資料；單冊或未啟用時為 null。 */
export function setInfoOf(p: Project): BookSetInfo | null {
  if (!setActive(p)) return null;
  const s = p.set!;
  return { isbn: s.isbn, price: setPriceText(p), backPrice: s.backPrice, backBarcode: s.backBarcode, colophon: s.colophon };
}

/** 全套書號與各冊書號重複的分冊（從 0 起算）。 */
export function setIsbnClashes(p: Project): number[] {
  const mine = validateIsbn(bookSetOf(p).isbn);
  if (mine.status !== 'valid') return [];
  return p.volumes.flatMap((v, i) => {
    const x = validateIsbn(v.isbn);
    return x.status === 'valid' && x.digits === mine.digits ? [i] : [];
  });
}

/** 去掉「全套定价」字樣，給版權頁的「全套定价」欄用。 */
export const plainSetPrice = (price: string) => price.replace(/^\s*全套\s*定\s*[价價]\s*[:：]?\s*/, '').trim();
