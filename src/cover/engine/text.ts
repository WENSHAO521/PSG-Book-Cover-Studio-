import { isbnDigits, validateIsbn } from '../../core/isbn';
import { authorNames, fullTitle, spineTitle } from '../../core/project';
import type { Book } from '../../core/types';
import type { CoverText } from '../masters/types';

/** 取第一句（到第一個句號、問號、驚嘆號為止），引言框沒有專屬欄位時使用。 */
export function firstSentence(s: string): string {
  const m = /^[\s\S]*?[。！？!?]/.exec(s.trim());
  return (m ? m[0] : s).trim();
}

/**
 * 正式書稿 → 母版文字。與文衡（Jacket）相同，封面上每一段出版文字都來自書稿，母版只決定位置與樣式：
 * - 主書名分第一行、連接字、第二行三段，另合成完整書名供自動縮字；
 * - titleEn 用書稿的拼音／外文行；
 * - 固定小標（內容提要、作者簡介、出版機構、著作簡介、研究價值、讀者對象）用書稿的 headings，跟著書稿繁簡；
 * - 叢書名取書稿 seriesName（沒填為空字串，B 系列色塊只留色）；沒有資料的欄位為空，母版據此隱藏，不填示例文字；
 * - 引言框沒有專屬欄位時，取內容提要第一句。
 */
export function coverTextFromBook(book: Book): CoverText {
  const c = book.content;
  const digits = isbnDigits(book.isbn);
  const authors = authorNames(c);
  // 封底條碼與定價：與文衡（Jacket）相同的全套規則
  const set = book.set;
  const label = (raw: string) => (/-/.test(raw) ? raw.trim() : isbnDigits(raw));
  const setOnlyIsbn = !book.isbn.trim() && !!set && validateIsbn(set.isbn).status === 'valid';
  const volCode = !setOnlyIsbn && (!set || set.backBarcode !== 'set');
  const setCode = !!set && (set.backBarcode !== 'volume' || setOnlyIsbn);
  const volTag = book.volumeLabel.trim() || (book.style.script === 'tc' ? '本冊' : '本册');
  const codes = [
    ...(volCode ? [{ isbn: digits, isbnLabel: label(book.isbn), ...(setCode ? { tag: volTag } : {}) }] : []),
    ...(setCode ? [{ isbn: isbnDigits(set!.isbn), isbnLabel: label(set!.isbn), tag: '全套' }] : []),
  ];
  const prices = [
    ...(!set || set.backPrice !== 'set' ? [book.price.trim()] : []),
    ...(set && set.backPrice !== 'volume' ? [set.price.trim()] : []),
  ].filter(Boolean);
  const nonEmpty = (xs: string[]) => xs.map((x) => x.trim()).filter(Boolean);
  const qrUrl = c.qr.show ? c.qr.url.trim() : '';
  const h = c.headings;
  return {
    title: fullTitle(c),
    title1: c.titleLine1.trim(),
    connector: c.titleConnector.trim(),
    title2: c.titleLine2.trim(),
    spineTitle: spineTitle(c),
    subtitle: c.subtitle.trim(),
    titleEn: c.pinyin.trim(),
    authors,
    role: c.authorRole.trim(),
    series: (c.seriesName ?? '').trim(),
    seriesNo: (c.seriesNo ?? '').trim(),
    publisher: c.publisherZh.trim(),
    publisherEn: c.publisherEn.trim(),
    abstract: nonEmpty(c.abstract),
    bios: c.authors.filter((a) => a.name.trim() || a.bio.trim()).map((a) => ({ name: a.name.trim(), bio: a.bio.trim() })),
    quote: firstSentence(c.abstract.find((p) => p.trim()) ?? ''),
    isbn: digits,
    isbnLabel: /-/.test(book.isbn) ? book.isbn.trim() : digits,
    price: book.price.trim(),
    codes,
    prices,
    volLabel: book.volumeLabel.trim(),
    years: [],
    watermark: c.watermark.trim(),
    keywords: nonEmpty(c.keywords),
    meta: nonEmpty(c.meta),
    heads: { abstract: h.abstract.trim(), authors: h.authors.trim(), publisher: h.publisher.trim(), intro: h.intro.trim(), values: h.values.trim(), readers: h.readers.trim() },
    intro: nonEmpty(c.intro),
    values: c.values.filter((v) => v.title.trim() || v.text.trim()).map((v) => ({ title: v.title.trim(), text: v.text.trim() })),
    readers: c.readers.trim(),
    publisherIntro: c.publisherIntro.trim(),
    publisherUrl: c.publisherUrl.trim(),
    ...(qrUrl ? { qr: { url: qrUrl, caption: c.qr.caption.trim() } } : {}),
    sc: book.style.script !== 'tc',
  };
}
