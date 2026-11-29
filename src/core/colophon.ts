import { plainSetPrice } from './bookset';
import { validateIsbn } from './isbn';
import { authorNames, bibliographicTitle, bookOf, volumeName } from './project';
import type { Colophon, CopyrightSettings, Project } from './types';

export interface ColophonText {
  cip: string[];
  rows: [string, string][];
  notice: string;
}

const LABELS = {
  'zh-Hans': {
    publisherCatalog: '出版者编目', official: '图书在版编目（CIP）数据', custom: '自订编目',
    title: '书名', author: '著者', publisher: '出版发行', website: '网址',
    editor: '责任编辑', designer: '封面设计', printer: '印刷', place: '出版地', date: '出版年月',
    size: '成品尺寸', format: '开本', pages: '页数', sheets: '印张', setSheets: '全套印张',
    words: '字数', volumeWords: '本册字数', setWords: '全套字数', edition: '版次', printing: '印次',
    isbn: '书号', setIsbn: '全套书号', price: '定价', setPrice: '全套定价', set: '全套',
    pending: 'ISBN（待填）', agency: '编目机构', control: 'CIP 核字号', source: '来源',
    subjects: '主题词', classification: '中图分类号', work: '作品著作权', typography: '版式设计版权', license: '版权与授权',
    reserved: '版权所有。除适用法律或相关许可另有规定外，未经相关权利人或其授权方书面许可，不得复制、发行、改编、翻译或传播本书的全部或部分内容。',
  },
  'zh-Hant': {
    publisherCatalog: '出版者編目', official: '圖書在版編目（CIP）資料', custom: '自訂編目',
    title: '書名', author: '著者', publisher: '出版發行', website: '網址',
    editor: '責任編輯', designer: '封面設計', printer: '印刷', place: '出版地', date: '出版年月',
    size: '成品尺寸', format: '開本', pages: '頁數', sheets: '印張', setSheets: '全套印張',
    words: '字數', volumeWords: '本冊字數', setWords: '全套字數', edition: '版次', printing: '印次',
    isbn: '書號', setIsbn: '全套書號', price: '定價', setPrice: '全套定價', set: '全套',
    pending: 'ISBN（待填）', agency: '編目機構', control: 'CIP 核字號', source: '來源',
    subjects: '主題詞', classification: '中圖分類號', work: '作品著作權', typography: '版式設計版權', license: '版權與授權',
    reserved: '版權所有。除適用法律或相關許可另有規定外，未經相關權利人或其授權方書面許可，不得複製、發行、改編、翻譯或傳播本書的全部或部分內容。',
  },
  en: {
    publisherCatalog: "Publisher's cataloging data", official: 'Cataloging-in-Publication Data', custom: 'Cataloging data',
    title: 'Title', author: 'Authors', publisher: 'Publisher', website: 'Website',
    editor: 'Editor', designer: 'Cover design', printer: 'Printer', place: 'Place', date: 'Publication date',
    size: 'Trim size', format: 'Format', pages: 'Pages', sheets: 'Print sheets', setSheets: 'Set print sheets',
    words: 'Word count', volumeWords: 'Volume word count', setWords: 'Set word count', edition: 'Edition', printing: 'Printing',
    isbn: 'ISBN', setIsbn: 'Set ISBN', price: 'Price', setPrice: 'Set price', set: 'Set',
    pending: 'ISBN pending', agency: 'Cataloging agency', control: 'CIP control number', source: 'Source',
    subjects: 'Subjects', classification: 'CLC classification', work: 'Copyright', typography: 'Typographical arrangement', license: 'Rights and permissions',
    reserved: 'All rights reserved. Except as permitted by applicable law or licence, no part of this publication may be reproduced, distributed, adapted, translated or transmitted without the prior written permission of the relevant rights holder or its authorised representative.',
  },
};

const SP = '\u3000';
const plainPrice = (price: string) => price.replace(/^\s*定\s*[价價]\s*[:：]?\s*/, '').trim();
const rounded = (n: number) => String(Math.round(n * 100) / 100);

export function volumeWords(p: Project, volume: number): string {
  const words = p.volumes[bookOf(p, volume).volumeIndex]?.wordCount?.trim() ?? '';
  return words || (p.volumes.length === 1 ? p.content.colophon.wordCount.trim() : '');
}

export function volumePrintSpec(p: Project, volume: number) {
  const book = bookOf(p, volume);
  const v = p.volumes[book.volumeIndex]!;
  const format = v.format ?? p.content.colophon.sheetsPerSheet;
  const pagesPerSheet = v.pagesPerSheet ?? format;
  return { format, pagesPerSheet, sheets: book.block.pages > 0 ? book.block.pages / pagesPerSheet : null };
}

const isbnLine = (value: string, pending: string) => {
  const { status } = validateIsbn(value);
  return status === 'valid' ? 'ISBN ' + value.trim() : status === 'empty' ? pending : '';
};

export function copyrightDefaults(p: Project) {
  const c = p.content;
  return {
    year: c.colophon.date.match(/\b[12]\d{3}\b/)?.[0] ?? '',
    publisher: (c.colophon.language === 'en' ? c.publisherEn.trim() || c.publisherZh.trim() : c.publisherZh.trim() || c.publisherEn.trim()),
    url: 'https://books.panorama-sg.com/',
  };
}

export const showEditionCopyright = (r: CopyrightSettings) =>
  r.showEdition ?? (r.editionUsesPublisher || !!r.editionHolder.trim());

export const copyrightHolders = (r: CopyrightSettings): string[] =>
  r.workHolders ?? (r.workHolder.trim() ? [r.workHolder] : []);

/** 已選定分冊的版權設定，與共用書目欄位分開。 */
export function copyrightOf(p: Project, volumeIndex: number): { rights: CopyrightSettings; notice: string } {
  const col = p.content.colophon;
  const { notice, ...override } = p.volumes[volumeIndex]?.copyright ?? {};
  const rights = { ...col.rights, ...override };
  if (override.workHolder !== undefined && override.workHolders === undefined) delete rights.workHolders;
  return { rights, notice: notice ?? col.notice };
}

function copyrightNotice(language: Colophon['language'], r: CopyrightSettings, custom: string, auto: ReturnType<typeof copyrightDefaults>): string {
  const label = LABELS[language];
  const editionHolder = showEditionCopyright(r) ? r.editionHolder.trim() || r.publisher.trim() || auto.publisher : '';
  const workHolders = copyrightHolders(r).map((holder) => holder.trim()).filter(Boolean).join(language === 'en' ? ', ' : '、');
  const copyright = (kind: string, year: string, holder: string) =>
    holder ? [kind, '©', year.trim() || auto.year, holder].filter(Boolean).join(' ') : '';
  const cc = r.cc === 'CC0' ? 'CC0 1.0' : 'CC ' + r.cc + ' 4.0';
  const ccUrl = r.cc === 'CC0' ? 'https://creativecommons.org/publicdomain/zero/1.0/' : 'https://creativecommons.org/licenses/' + r.cc.toLowerCase() + '/4.0/';
  const url = r.url.trim() || (r.mode === 'custom' ? '' : auto.url);
  const ccText = language === 'en' ? 'Work licence' : language === 'zh-Hant' ? '作品授權' : '作品许可';
  return [
    [copyright(label.work, r.workYear, workHolders), copyright(label.typography, r.editionYear, editionHolder)].filter(Boolean).join('\n'),
    r.mode === 'custom' ? custom.trim() : r.mode === 'cc' ? ccText + ' · ' + cc + '\n' + ccUrl : label.reserved,
    url ? label.license + (language === 'en' ? ': ' : '：') + url : '',
  ].filter(Boolean).join('\n\n');
}

export function colophonText(p: Project, volume = 0): ColophonText {
  const book = bookOf(p, volume);
  const { content: c, block: spec } = book;
  const col = c.colophon;
  const label = LABELS[col.language];
  const en = col.language === 'en';
  const multi = p.volumes.length > 1;
  const title = bibliographicTitle(c, p.name);
  const vol = multi ? volumeName(p, book.volumeIndex) : book.volumeLabel;
  const titleWithVol = vol ? title + (en ? ' · ' : '．') + vol : title;
  const names = authorNames(c);
  const role = c.authorRole.trim();
  const byline = [names.join(en ? ', ' : '，'), role].filter(Boolean).join(en ? ' · ' : SP);
  const set = book.set?.colophon ? book.set : null;
  const volumeIsbn = !book.isbn.trim() && set?.isbn.trim() ? '' : isbnLine(book.isbn, label.pending);
  const setIsbn = set ? isbnLine(set.isbn, label.pending) : '';
  const isbnTag = (text: string, tag: string) => text && tag ? text + (en ? ' (' + tag + ')' : '（' + tag + '）') : text;
  const auto = copyrightDefaults(p);
  const publisher = col.rights.publisher.trim() || auto.publisher;
  const catalog = col.catalog;
  const field = (key: string, value: string) => value.trim() ? key + (en ? ': ' : '：') + value.trim() : '';
  const imprint = [col.place.trim(), publisher].filter(Boolean).join(en ? ': ' : '：');
  const officialLines = catalog.text.trim() ? catalog.text.trim().split(/\r?\n/) : [];
  const cip = ({
    none: [],
    publisher: [
      label.publisherCatalog,
      [titleWithVol, byline].filter(Boolean).join(en ? ' / ' : '／'),
      [imprint, col.date.trim()].filter(Boolean).join(en ? ', ' : '，'),
      isbnTag(volumeIsbn, vol), isbnTag(setIsbn, label.set),
      field(label.subjects, col.subjects.map((s) => s.trim()).filter(Boolean).join(en ? '; ' : '；')),
      field(label.classification, col.clc),
    ].filter(Boolean),
    official: catalog.text.trim() || col.cipNumber.trim() ? [
      ...(officialLines[0] === label.official ? [] : [label.official]), ...officialLines,
      ...[field(label.agency, catalog.agency), field(label.control, col.cipNumber), field(label.source, catalog.source)].filter(Boolean),
    ] : [],
    custom: catalog.customText.trim() ? [catalog.customTitle.trim() || label.custom, ...catalog.customText.trim().split(/\r?\n/)] : [],
  }[catalog.mode]);

  const print = volumePrintSpec(p, volume);
  const allSheets = p.volumes.map((_, i) => volumePrintSpec(p, i).sheets);
  const setSheets = multi && allSheets.every((n) => n !== null) ? allSheets.reduce<number>((sum, n) => sum + (n ?? 0), 0) : null;
  const rows: [string, string][] = [
    [label.title, titleWithVol], [label.author, byline], [label.editor, col.editor], [label.designer, col.designer],
    [label.publisher, publisher], [label.place, col.place], [label.date, col.date], [label.website, c.publisherUrl], [label.printer, col.printer],
    [label.size, spec.trimWidth + ' mm × ' + spec.trimHeight + ' mm'], [label.format, '1/' + print.format],
    [label.pages, spec.pages > 0 ? String(spec.pages) : ''],
    [label.sheets, print.sheets === null ? '' : rounded(print.sheets)],
    [label.setSheets, setSheets === null ? '' : rounded(setSheets)],
    [multi ? label.volumeWords : label.words, volumeWords(p, volume)], [label.setWords, multi ? col.wordCount : ''],
    [label.edition, col.edition], [label.printing, col.printing],
    [label.isbn, volumeIsbn], [label.price, plainPrice(book.price)],
    [label.setIsbn, setIsbn], [label.setPrice, set ? plainSetPrice(set.price) : ''],
  ];
  const { rights, notice } = copyrightOf(p, book.volumeIndex);
  return { cip, rows: rows.filter(([, v]) => v.trim()), notice: copyrightNotice(col.language, rights, notice, auto) };
}

export function colophonPlain(t: ColophonText): string {
  return [t.cip.join('\n'), t.rows.map(([k, v]) => k + SP + v).join('\n'), t.notice].filter(Boolean).join('\n\n');
}
