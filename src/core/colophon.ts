import { plainSetPrice } from './bookset';
import { validateIsbn } from './isbn';
import { authorNames, bookOf, fullTitle } from './project';
import type { Project } from './types';

/** 版權頁與 CIP 資料的文字。書名、作者、ISBN、定價、開本與頁數一律取自書稿，不另外輸入。 */
export interface ColophonText {
  cip: string[];
  rows: [string, string][];
  notice: string;
}

const ROMAN = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ'];
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩';

/** 全形空格，版權頁項目與內容之間的間隔 */
const SP = '\u3000';

const plainPrice = (price: string) => price.replace(/^\s*定\s*[价價]\s*[:：]?\s*/, '').trim();

/** 版權頁的字數：分冊有各自的字數就用本冊的，否則用全書共用的。 */
export const volumeWords = (p: Project, volume: number) =>
  (p.volumes.length > 1 ? p.volumes[Math.min(Math.max(0, volume), p.volumes.length - 1)]?.wordCount?.trim() : '') || p.content.colophon.wordCount;

export function colophonText(p: Project, volume = 0): ColophonText {
  const book = bookOf(p, volume);
  const { content: c, block: spec } = book;
  const col = c.colophon;
  const title = fullTitle(c) || p.name;
  const titleWithVol = book.volumeLabel ? `${title}．${book.volumeLabel}` : title;
  const names = authorNames(c);
  const byline = names.length > 3 ? `${names[0]}等` : names.join('，');
  const role = c.authorRole.trim();
  const isbn = validateIsbn(book.isbn);
  const isbnText = isbn.status === 'valid' ? `ISBN ${book.isbn.trim()}` : book.isbn.trim() ? `ISBN ${book.isbn.trim()}` : 'ISBN（待填）';
  // 多卷本：版權頁另列全套書號與全套定價，CIP 的書號行標出本冊與全套
  const set = book.set?.colophon ? book.set : null;
  const setIsbnText = set ? (set.isbn.trim() ? `ISBN ${set.isbn.trim()}` : 'ISBN（待填）') : '';
  const volTag = book.volumeLabel ? `（${book.volumeLabel}）` : '';
  // 只用全套書號、分冊沒有各自書號時，不印分冊的「ISBN（待填）」
  const hideVolIsbn = !!set?.isbn.trim() && !book.isbn.trim();

  const parts: string[] = [];
  const first = (s: string) => ([...s.trim()][0] ?? '');
  if (title) parts.push(`${ROMAN[0]}.${CIRCLED[0]}${first(title)}…`);
  if (names[0]) parts.push(`${ROMAN[1]}.${CIRCLED[0]}${first(names[0])}…`);
  const subjects = col.subjects.map((x) => x.trim()).filter(Boolean);
  if (subjects.length) parts.push(`${ROMAN[2]}.${subjects.map((x, i) => `${CIRCLED[i] ?? ''}${x}`).join(' ')}`);
  if (col.clc.trim()) parts.push(`${ROMAN[3]}.${CIRCLED[0]}${col.clc.trim()}`);

  const imprint = [col.place.trim(), c.publisherZh.trim()].filter(Boolean).join('：');
  const cip = [
    '图书在版编目（CIP）数据',
    `${titleWithVol}／${byline}${role}.—${imprint}${col.date.trim() ? `，${col.date.trim()}` : ''}`,
    hideVolIsbn ? '' : set ? `${isbnText}${volTag}` : isbnText,
    set ? `${setIsbnText}（全套）` : '',
    parts.join('  '),
    col.cipNumber.trim() ? `中国版本图书馆 CIP 数据核字 ${col.cipNumber.trim()}` : '',
  ].filter(Boolean);

  const hasVolumeWords = p.volumes.length > 1 && !!p.volumes[Math.min(Math.max(0, volume), p.volumes.length - 1)]?.wordCount?.trim() && !!col.wordCount.trim();
  const sheets = col.sheetsPerSheet;
  const printSheets = spec.pages > 0 ? Math.round((spec.pages / sheets) * 100) / 100 : null;
  const volPages = p.volumes.map((_, i) => bookOf(p, i).block.pages);
  const setSheets = p.volumes.length > 1 && volPages.every((n) => n > 0) ? Math.round((volPages.reduce((a, n) => a + n, 0) / sheets) * 100) / 100 : null;
  const rows: [string, string][] = [
    ['书名', titleWithVol],
    ['著者', names.length ? `${names.join(SP)}${SP}${role}` : ''],
    ['责任编辑', col.editor],
    ['封面设计', col.designer],
    ['出版发行', c.publisherZh],
    ['网址', c.publisherUrl],
    ['印刷', col.printer],
    ['开本', `${spec.trimWidth} mm × ${spec.trimHeight} mm${SP}1/${sheets}`],
    ['印张', printSheets !== null ? String(printSheets) : ''],
    // 多冊：各冊頁數都有了才算全套印張
    ...(setSheets !== null ? ([['全套印张', String(setSheets)]] as [string, string][]) : []),
    ['字数', volumeWords(p, volume)],
    // 多冊且本冊有自己的字數時，另列全套字數
    ...(hasVolumeWords ? ([['全套字数', col.wordCount]] as [string, string][]) : []),
    ['版次', col.edition],
    ['印次', col.printing],
    ['书号', hideVolIsbn ? '' : isbnText],
    ['定价', plainPrice(book.price)],
    ...(set ? ([['全套书号', setIsbnText], ['全套定价', plainSetPrice(set.price)]] as [string, string][]) : []),
  ];
  return { cip, rows: rows.filter(([, v]) => v.trim()), notice: col.notice.trim() };
}

/** 純文字版，給「複製」用。 */
export function colophonPlain(t: ColophonText): string {
  return [...t.cip, '', ...t.rows.map(([k, v]) => `${k}${SP}${v}`), '', t.notice].join('\n').trim();
}
