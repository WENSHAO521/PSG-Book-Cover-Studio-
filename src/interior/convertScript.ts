import type { Project } from '../core/types';

/** 轉成哪一種用字：臺灣字形（tw）、臺灣用字含常用詞（twp，軟件→軟體）、香港字形（hk），或簡體（cn）。 */
export type ScriptTarget = 'tw' | 'twp' | 'hk' | 'cn';
export type Convert = (s: string) => string;

/** OpenCC 字典約 1 MB，只在按下轉換時才下載；轉簡體只需要較小的繁→簡字典。 */
export async function loadConverter(target: ScriptTarget): Promise<Convert> {
  if (target === 'cn') {
    const { Converter } = await import('opencc-js/t2cn');
    // 從臺灣用詞轉回：軟體→软件、記憶體→内存
    return Converter({ from: 'twp', to: 'cn' });
  }
  const { Converter } = await import('opencc-js/cn2t');
  return Converter({ from: 'cn', to: target });
}

const QUOTES_TC: [RegExp, string][] = [[/“/g, '「'], [/”/g, '」'], [/‘/g, '『'], [/’/g, '』']];
const QUOTES_SC: [RegExp, string][] = [[/「/g, '“'], [/」/g, '”'], [/『/g, '‘'], [/』/g, '’']];
/** 中文前後的彎引號才換成直角引號，英文句子裡的 “...” 與撇號 don’t 不動。 */
const HAN = '[\\u3400-\\u9fff\\uf900-\\ufaff\\u3000-\\u303f\\uff00-\\uffef]';

export function convertQuotes(s: string, toTc: boolean): string {
  if (!toTc) return QUOTES_SC.reduce((t, [re, to]) => t.replace(re, to), s);
  return s.replace(new RegExp(`[“”‘’](?=${HAN})|(?<=${HAN})[“”‘’]`, 'g'), (q) => QUOTES_TC.find(([re]) => { re.lastIndex = 0; return re.test(q); })![1]);
}

/**
 * 轉換 Markdown 稿件：程式碼區塊（``` 或 ~~~）、行內程式碼與連結／圖片的網址或檔名不轉，
 * 免得 ![圖說](图1.png) 轉成 圖1.png 對不到圖片。
 */
export function convertMarkdown(md: string, conv: Convert, quotes: boolean, toTc: boolean): string {
  const keep = /```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|\]\([^)\n]*\)|https?:\/\/\S+/g;
  let out = '';
  let last = 0;
  const text = (s: string) => { const t = conv(s); return quotes ? convertQuotes(t, toTc) : t; };
  for (const m of md.matchAll(keep)) {
    out += text(md.slice(last, m.index)) + m[0];
    last = m.index! + m[0].length;
  }
  return out + text(md.slice(last));
}

/** 逐一轉換物件裡的字串（書目資料、版權頁欄位等），網址與圖片資料不轉。 */
function deepConvert<T>(v: T, f: (s: string) => string, skip: (key: string) => boolean = () => false): T {
  if (typeof v === 'string') return f(v) as T;
  if (Array.isArray(v)) return v.map((x) => deepConvert(x, f, skip)) as T;
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = skip(k) ? x : deepConvert(x, f, skip);
    return o as T;
  }
  return v;
}

const SKIP_KEYS = new Set(['src', 'url', 'publisherUrl', 'publisherEn', 'pinyin', 'qr', 'id', 'template', 'layout', 'mode', 'kind', 'cc', 'language', 'jurisdiction', 'status', 'font', 'fonts', 'color']);

export interface ConvertOptions {
  quotes: boolean;
  /** 一併轉換書名、作者、簡介、版權頁等出版資訊 */
  meta: boolean;
}

/** 給 immer 的 edit 用：轉換全書稿件（所有分冊），並把用字設定、版權頁語言一起改過來。 */
export function convertProjectScript(p: Project, conv: Convert, target: ScriptTarget, opt: ConvertOptions): { chapters: number } {
  const toTc = target !== 'cn';
  const plain = (s: string) => { const t = conv(s); return opt.quotes ? convertQuotes(t, toTc) : t; };
  let chapters = 0;
  if (p.interior) {
    for (const c of p.interior.chapters) {
      const md = convertMarkdown(c.md, conv, opt.quotes, toTc);
      if (md !== c.md) { c.md = md; chapters++; }
    }
    p.interior.front = deepConvert(p.interior.front, plain);
    p.interior.index = { ...p.interior.index, title: plain(p.interior.index.title), terms: plain(p.interior.index.terms) };
    if (p.interior.indexes) p.interior.indexes = p.interior.indexes.map((x) => ({ ...x, title: plain(x.title), terms: plain(x.terms), ...(x.entries !== undefined ? { entries: plain(x.entries) } : {}) }));
    if (p.interior.bib) p.interior.bib = { ...p.interior.bib, title: plain(p.interior.bib.title) };
    p.interior.layout.script = toTc ? 'tc' : 'sc';
    // 書籍語言是中文時跟著字形改；其他語言（日、韓、西文）只改正文漢字字形
    if (p.interior.layout.language === 'zh-Hans' || p.interior.layout.language === 'zh-Hant') p.interior.layout.language = toTc ? 'zh-Hant' : 'zh-Hans';
  }
  if (opt.meta) {
    p.content = deepConvert(p.content, plain, (k) => SKIP_KEYS.has(k));
    for (const v of p.volumes) {
      if (v.label) v.label = plain(v.label);
      if (v.price) v.price = plain(v.price);
    }
    p.name = plain(p.name);
  }
  p.style.script = toTc ? 'tc' : 'sc';
  p.content.colophon.language = toTc ? 'zh-Hant' : 'zh-Hans';
  return { chapters };
}
