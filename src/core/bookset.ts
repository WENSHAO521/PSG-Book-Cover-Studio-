import { validateIsbn } from './isbn';
import type { Book, BookSet, BookSetInfo, ChineseScript, Project, SetDistribution, SetShow } from './types';

/** 多卷本的全套書號與全套定價。 */

export const defaultBookSet = (): BookSet => ({
  enabled: true,
  distribution: 'set',
  isbn: '',
  autoPrice: false,
  price: '',
  countNote: true,
  backPrice: 'set',
  backBarcode: 'set',
  barcodeManual: false,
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
    ...(raw.distribution === 'set' || raw.distribution === 'volume' || raw.distribution === 'both' ? { distribution: raw.distribution } : {}),
    isbn: str(raw.isbn),
    autoPrice: raw.autoPrice !== false,
    price: str(raw.price),
    ...(typeof raw.currency === 'string' && /^[A-Z]{3}$/.test(raw.currency) ? { currency: raw.currency } : {}),
    countNote: raw.countNote !== false,
    backPrice: show(raw.backPrice, raw.distribution ? d.backPrice : 'both'),
    backBarcode: show(raw.backBarcode, raw.distribution ? d.backBarcode : 'volume'),
    ...(typeof raw.barcodeManual === 'boolean' ? { barcodeManual: raw.barcodeManual } : {}),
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
  if (!m || /[-−]\s*$/.test(t.slice(0, m.index))) return null;
  const value = Number(`${m[1]!.replace(/,/g, '')}${m[2] ? `.${m[2]}` : ''}`);
  if (!Number.isFinite(value)) return null;
  return { before: t.slice(0, m.index), value, decimals: m[2]?.length ?? 0, after: t.slice(m.index + m[0].length) };
}

/** 裸寫「元」、「¥」或「$」時不推斷幣別。 */
export function currencyOf(price: string): string {
  const code = /\b([A-Z]{3})\s*(?:\p{Sc}\s*)?(?=\d)|\d\s*([A-Z]{3})\b/iu.exec(price);
  if (code) {
    const currency = (code[1] ?? code[2] ?? '').toUpperCase();
    return currency === 'RMB' ? 'CNY' : currency;
  }
  if (/HK\$|港[幣币元]/i.test(price)) return 'HKD';
  if (/NT\$|新[臺台][幣币]/i.test(price)) return 'TWD';
  if (/US\$|美元/i.test(price)) return 'USD';
  if (/€|[歐欧]元/.test(price)) return 'EUR';
  if (/£|英鎊|英镑/.test(price)) return 'GBP';
  if (/人民[幣币]/.test(price)) return 'CNY';
  return '';
}

export function priceWithCurrency(price: string, currency?: string): string {
  if (!price.trim() || !currency || currencyOf(price) === currency) return price;
  const amount = parsePrice(price);
  if (!amount) return price;
  const label = /^\s*(?:全套\s*)?定\s*[价價]\s*[:：]?\s*/.exec(price)?.[0] ?? '';
  const trimmed = price.trim();
  const number = trimmed.slice(amount.before.length, trimmed.length - amount.after.length);
  return `${label}${currency} ${number}${amount.after.match(/（全[^）]+）$/)?.[0] ?? ''}`.trim();
}

/** Digital prices never inherit print/set values, even for set-only paper distribution. */
export function electronicPrice(volume: import('./types').Volume, format: 'pdf' | 'epub') {
  const raw = (format === 'pdf' ? volume.pdfPrice : volume.epubPrice) ?? '';
  const override = format === 'pdf' ? volume.pdfCurrency : volume.epubCurrency;
  const text = priceWithCurrency(raw, override).trim();
  return { text, currency: text ? override ?? currencyOf(text) : '', amount: parsePrice(text)?.value ?? null };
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
  const currencies = prices.map(currencyOf);
  const mixed = new Set(ok.map(unit)).size > 1 && !(currencies[0] && currencies.every((code) => code === currencies[0]));
  if (missing.length || !ok.length || mixed) return { total: null, missing, mixed, text: '' };
  const decimals = Math.max(...ok.map((x) => x.decimals));
  if (decimals > 6) return { total: null, missing: prices.map((_, i) => i), mixed: false, text: '' };
  const scale = 10 ** decimals;
  const units = ok.reduce((n, x) => n + Math.round(x.value * scale), 0);
  if (!Number.isSafeInteger(units)) return { total: null, missing: prices.map((_, i) => i), mixed: false, text: '' };
  const total = units / scale;
  const first = ok[0]!;
  const word = script === 'tc' ? '全套定價' : '全套定价';
  const before = /定\s*[价價]/.test(first.before) ? first.before.replace(/定(\s*)([价價])/, '全套定$1$2') : `${word} ${first.before}`;
  const note = countNote ? `（全${cnCount(prices.length)}${script === 'tc' ? '冊' : '册'}）` : '';
  const text = `${before}${total.toFixed(decimals)}${first.after}${note}`.replace(/\s+/g, ' ').trim();
  return { total, missing, mixed, text };
}

/** 舊專案沿用原有設定；已有手填全套價且未填各冊時視為整套發行。 */
export function distributionOf(p: Project): SetDistribution {
  if (!setActive(p)) return 'volume';
  const s = p.set!;
  if (s.distribution) return s.distribution;
  if (!s.autoPrice && !!s.price.trim() && (s.backPrice === 'set' || p.volumes.every((v) => !v.price.trim()))) return 'set';
  return s.backPrice === 'volume' && !s.colophon ? 'volume' : 'both';
}

/** 所有輸出與驗證共用的售價結果。原始欄位永不因切換模式而修改。 */
export interface ResolvedPricing {
  mode: SetDistribution;
  requiresVolume: boolean;
  requiresSet: boolean;
  autoSet: boolean;
  volume: string;
  set: string;
  sum: PriceSum;
  backPrice: SetShow;
}

const setLabel = (p: Project, text: string) => {
  if (!text.trim()) return '';
  const value = plainSetPrice(text).replace(/^\s*定\s*[价價]\s*[:：]?\s*/, '').replace(/\s*[（(]全[〇一二三四五六七八九十两兩\d]+[冊册][）)]\s*$/, '').trim();
  const label = p.style.script === 'tc' ? '全套定價' : '全套定价';
  const count = p.volumes.length === 2 ? (p.style.script === 'tc' ? '兩' : '两') : cnCount(p.volumes.length);
  return `${label}：${value}（全${count}${p.style.script === 'tc' ? '冊' : '册'}）`;
};

export function resolvePricing(p: Project, volume = 0): ResolvedPricing {
  const s = bookSetOf(p);
  const mode = distributionOf(p);
  const requiresVolume = mode !== 'set';
  const requiresSet = mode !== 'volume';
  const autoSet = requiresSet && mode === 'both' && s.autoPrice;
  const values = p.volumes.map((v) => priceWithCurrency(v.price, v.currency).trim());
  const sum = sumPrices(values, p.style.script, true);
  const rawSet = autoSet ? sum.text : priceWithCurrency(s.price.trim(), s.currency);
  const backPrice = s.distribution ? mode : mode === 'set' ? 'set' : mode === 'volume' ? 'volume' : s.backPrice;
  return {
    mode, requiresVolume, requiresSet, autoSet, sum, backPrice,
    volume: requiresVolume ? values[volume] ?? '' : '',
    set: requiresSet ? setLabel(p, rawSet) : '',
  };
}

/** 封底與版權頁實際使用的全套定價。 */
export const setPriceText = (p: Project): string => resolvePricing(p).set;

/** 條碼與售價獨立設定；未指定時使用對應發行模式的預設。 */
export function resolvedBarcode(p: Project): SetShow {
  const s = bookSetOf(p);
  const mode = distributionOf(p);
  if (mode === 'volume') return 'volume';
  return !s.distribution || s.barcodeManual ? s.backBarcode : mode;
}

/** 舊母版與新母版使用同一份已解析的封底價格。 */
export function coverPriceItems(book: Pick<Book, 'price' | 'set'>): { field: 'price' | 'set.price'; text: string }[] {
  const set = book.set;
  return [
    ...(!set || set.backPrice !== 'set' ? [{ field: 'price' as const, text: book.price.trim() }] : []),
    ...(set && set.backPrice !== 'volume' ? [{ field: 'set.price' as const, text: set.price.trim() }] : []),
  ].filter((item) => !!item.text);
}

/** 某一冊排版用的全套資料；單冊或未啟用時為 null。 */
export function setInfoOf(p: Project, volume = 0): BookSetInfo | null {
  const pricing = resolvePricing(p, volume);
  if (!setActive(p)) return null;
  const s = p.set!;
  return { isbn: s.isbn, price: pricing.set, backPrice: pricing.backPrice, backBarcode: resolvedBarcode(p), colophon: s.distribution ? true : s.colophon, usesSetIsbn: volumeUsesSetIsbn(p, volume) };
}

/** 多卷本已填有效的全套書號：未填書號的分冊沿用全套書號與條碼，不必另申請單冊書號。 */
export const setIsbnCovers = (p: Project) => setActive(p) && (distributionOf(p) === 'set' || !p.set!.distribution) && validateIsbn(p.set!.isbn).status === 'valid';

/** 這一冊沒有單冊書號，由全套書號涵蓋（封底印全套條碼，版權頁只列全套書號）。 */
export const volumeUsesSetIsbn = (p: Project, volume: number) => setIsbnCovers(p) && !(p.volumes[volume]?.isbn ?? '').trim();

/** 這一冊的書號是否已解決：有單冊書號，或由全套書號涵蓋。 */
export const volumeIsbnSettled = (p: Project, volume: number) => !!(p.volumes[volume]?.isbn ?? '').trim() || volumeUsesSetIsbn(p, volume);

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
