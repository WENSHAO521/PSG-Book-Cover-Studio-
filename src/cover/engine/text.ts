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
 * 正式書稿 → 母版文字。書名、作者、ISBN、出版社、定價一律來自書稿，母版只決定位置與樣式。
 * - titleEn 用書稿的拼音／外文行；
 * - 書稿目前沒有叢書名欄位，series 為空字串（Cover-06 接入時再加欄位）；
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
  return {
    title: fullTitle(c),
    spineTitle: spineTitle(c),
    subtitle: c.subtitle.trim(),
    titleEn: c.pinyin.trim(),
    authors,
    role: c.authorRole.trim(),
    series: '',
    publisher: c.publisherZh.trim(),
    publisherEn: c.publisherEn.trim(),
    abstract: c.abstract.filter((p) => p.trim()),
    bios: c.authors.filter((a) => a.name.trim()).map((a) => ({ name: a.name.trim(), bio: a.bio.trim() })),
    quote: firstSentence(c.abstract.find((p) => p.trim()) ?? ''),
    isbn: digits,
    isbnLabel: /-/.test(book.isbn) ? book.isbn.trim() : digits,
    price: book.price.trim(),
    codes,
    prices,
    volLabel: book.volumeLabel.trim(),
    years: [],
  };
}
