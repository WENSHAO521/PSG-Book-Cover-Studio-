import { plainSetPrice } from './bookset';
import { copyrightRecordReady, defaultCopyrightYear, effectiveCopyrightYear, officialCatalogReady, publicationRules, supplementalRightReady } from './publishingRules';
import { validateIsbn } from './isbn';
import { authorNames, bibliographicTitle, bookOf, volumeName } from './project';
import type { Colophon, CreativeCommons, Project } from './types';

export interface ColophonText {
  cip: string[];
  rows: [string, string][];
  notice: string;
}

const LABELS = {
  'zh-Hans': {
    publisherCatalog: '出版者编目', official: '图书在版编目（CIP）数据', custom: '自订编目',
    title: '书名', series: '丛书', author: '著者', publisher: '出版发行', website: '网址',
    editor: '责任编辑', designer: '封面设计', printer: '印刷', place: '出版地', date: '出版年月',
    size: '成品尺寸', format: '开本', pages: '页数', sheets: '印张', setSheets: '全套印张',
    words: '字数', volumeWords: '本册字数', setWords: '全套字数', edition: '版次', printing: '印次',
    isbn: '书号', setIsbn: '全套书号', price: '定价', setPrice: '全套定价', set: '全套',
    pending: 'ISBN（待填）', agency: '编目机构', control: 'CIP 核字号', source: '来源',
    subjects: '主题词', classification: '中图分类号', work: '作品著作权', typography: '排印编排版权', license: '版权与授权',
    reserved: '版权所有。除适用法律允许或现有许可授权的使用外，未经相关权利人或其授权代表书面许可，不得复制、发行、改编、翻译或传播本书的全部或部分内容。',
  },
  'zh-Hant': {
    publisherCatalog: '出版者編目', official: '圖書在版編目（CIP）資料', custom: '自訂編目',
    title: '書名', series: '叢書', author: '著者', publisher: '出版發行', website: '網址',
    editor: '責任編輯', designer: '封面設計', printer: '印刷', place: '出版地', date: '出版年月',
    size: '成品尺寸', format: '開本', pages: '頁數', sheets: '印張', setSheets: '全套印張',
    words: '字數', volumeWords: '本冊字數', setWords: '全套字數', edition: '版次', printing: '印次',
    isbn: '書號', setIsbn: '全套書號', price: '定價', setPrice: '全套定價', set: '全套',
    pending: 'ISBN（待填）', agency: '編目機構', control: 'CIP 核字號', source: '來源',
    subjects: '主題詞', classification: '中圖分類號', work: '作品版權', typography: '排印編排版權', license: '版權與授權',
    reserved: '版權所有。除適用法律准許或現有許可授權的使用外，未經相關權利人或其獲授權代表書面許可，不得複製、發行、改編、翻譯或傳播本書的全部或部分內容。',
  },
  en: {
    publisherCatalog: "Publisher's cataloging data", official: 'Cataloging-in-Publication Data', custom: 'Cataloging data',
    title: 'Title', series: 'Series', author: 'Authors', publisher: 'Publisher', website: 'Website',
    editor: 'Editor', designer: 'Cover design', printer: 'Printer', place: 'Place', date: 'Publication date',
    size: 'Trim size', format: 'Format', pages: 'Pages', sheets: 'Print sheets', setSheets: 'Set print sheets',
    words: 'Word count', volumeWords: 'Volume word count', setWords: 'Set word count', edition: 'Edition', printing: 'Printing',
    isbn: 'ISBN', setIsbn: 'Set ISBN', price: 'Price', setPrice: 'Set price', set: 'Set',
    pending: 'ISBN pending', agency: 'Cataloging agency', control: 'CIP control number', source: 'Source',
    subjects: 'Subjects', classification: 'CLC classification', work: 'Copyright', typography: 'Typographical arrangement', license: 'Rights and permissions',
    reserved: 'All rights reserved. Except as permitted by applicable law or an existing licence, no part of this publication may be reproduced, distributed, adapted, translated or communicated to the public without the prior written permission of the relevant rights holder or their authorised representative.',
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
    year: defaultCopyrightYear(c.colophon),
    publisher: (c.colophon.language === 'en' ? c.publisherEn.trim() || c.publisherZh.trim() : c.publisherZh.trim() || c.publisherEn.trim()),
    url: c.publisherUrl.trim(),
  };
}

export const standardCopyrightStatement = (language: Colophon['language']): string => LABELS[language].reserved;

const CC_STATEMENTS = {
  'zh-Hans': {
    license: (name: string) => `本书内容采用知识共享 ${name} 许可协议授权，另有标示的材料依其所列条款使用。`,
    zero: '本书内容依据知识共享 CC0 1.0 通用公共领域贡献声明，在法律允许的范围内贡献至公共领域。另有标示的材料依其所列条款使用。',
  },
  'zh-Hant': {
    license: (name: string) => `本書內容採用 Creative Commons ${name} 授權，另有標示的材料依其所列條款使用。`,
    zero: '本書內容依 Creative Commons CC0 1.0 通用公眾領域貢獻聲明，在法律准許的範圍內貢獻至公眾領域。另有標示的材料依其所列條款使用。',
  },
  en: {
    license: (name: string) => `The contents of this book are licensed under a Creative Commons ${name} licence. Material credited separately is subject to the terms stated in its credit line.`,
    zero: 'The contents of this book are dedicated to the public domain under Creative Commons CC0 1.0 Universal to the extent permitted by law. Material credited separately is subject to the terms stated in its credit line.',
  },
};

export function creativeCommonsStatement(language: Colophon['language'], license: CreativeCommons): string {
  const messages = CC_STATEMENTS[language];
  if (license === 'CC0') return messages.zero + '\nhttps://creativecommons.org/publicdomain/zero/1.0/';
  return messages.license(license + ' 4.0') + '\nhttps://creativecommons.org/licenses/' + license.toLowerCase() + '/4.0/';
}

function copyrightNotice(col: Colophon, auto: ReturnType<typeof copyrightDefaults>, medium: 'print' | 'epub', draftPreview: boolean): string {
  const label = LABELS[col.language];
  const r = col.rights;
  const legacy = col.jurisdiction === 'legacy';
  const editionRule = publicationRules(col.jurisdiction).profile?.edition;
  const workHolder = r.workHolder.trim();
  const editionHolder = r.editionHolder.trim() || (legacy && r.editionUsesPublisher ? r.publisher.trim() || auto.publisher : '');
  const workYear = effectiveCopyrightYear(col, r.workYear);
  const editionYear = effectiveCopyrightYear(col, r.editionYear);
  const workReady = copyrightRecordReady(workHolder, workYear);
  const editionReady = copyrightRecordReady(editionHolder, editionYear);
  const copyright = (kind: string, year: string, holder: string) =>
    holder ? [kind, '©', year, holder].filter(Boolean).join(' ') : '';
  const url = r.url.trim() || (legacy && r.mode !== 'custom' ? auto.url : '');
  const ownership = [
    workReady ? copyright(label.work, workYear, workHolder) : '',
    medium === 'print' && editionReady && (legacy || editionRule)
      ? copyright(editionRule?.terms[col.language] ?? label.typography, editionYear, editionHolder) : '',
  ].filter(Boolean).join('\n');
  return [
    ownership,
    r.mode === 'custom' ? col.notice.trim() : r.mode === 'cc'
      ? (legacy || r.licenseConfirmed || draftPreview ? creativeCommonsStatement(col.language, r.cc) : '')
      : standardCopyrightStatement(col.language),
    ...(r.supplemental ?? [])
      .filter((right) => !right.target && right.confirmed && supplementalRightReady(right) && (right.medium === 'all' || right.medium === medium))
      .map((right) => right.publicText.trim()),
    url ? label.license + (col.language === 'en' ? ': ' : '：') + url : '',
  ].filter(Boolean).join('\n\n');
}

export function colophonText(p: Project, volume = 0, medium: 'print' | 'epub' = 'print', draftPreview = false): ColophonText {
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
  // 叢書項：叢書名；編號（出版資訊・書目）
  const series = [(c.seriesName ?? '').trim(), (c.seriesNo ?? '').trim()].filter(Boolean).join(en ? '; ' : '；');
  const seriesTag = (c.seriesName ?? '').trim() ? (en ? ' (' + series + ')' : '（' + series + '）') : '';
  const set = book.set?.colophon ? book.set : null;
  const volumeIsbn = !book.isbn.trim() && set?.isbn.trim() ? '' : isbnLine(book.isbn, label.pending);
  const setIsbn = set ? isbnLine(set.isbn, label.pending) : '';
  const isbnTag = (text: string, tag: string) => text && tag ? text + (en ? ' (' + tag + ')' : '（' + tag + '）') : text;
  const auto = copyrightDefaults(p);
  const publisher = col.rights.publisher.trim() || auto.publisher;
  const catalog = col.catalog;
  const field = (key: string, value: string) => value.trim() ? key + (en ? ': ' : '：') + value.trim() : '';
  const imprint = [col.place.trim(), publisher].filter(Boolean).join(en ? ': ' : '：');
  const legacy = col.jurisdiction === 'legacy';
  const officialLines = catalog.text.trim() ? catalog.text.split(/\r?\n/) : [];
  const officialConfirmed = catalog.confirmed && officialCatalogReady(col);
  const unconfirmedHeading = en ? 'Cataloging data pending verification' : col.language === 'zh-Hant' ? '編目資料待確認' : '编目资料待确认';
  const cip = ({
    none: [],
    publisher: [
      label.publisherCatalog,
      [titleWithVol, byline].filter(Boolean).join(en ? ' / ' : '／'),
      [imprint, col.date.trim()].filter(Boolean).join(en ? ', ' : '，') + seriesTag,
      isbnTag(volumeIsbn, vol), isbnTag(setIsbn, label.set),
      field(label.subjects, col.subjects.map((s) => s.trim()).filter(Boolean).join(en ? '; ' : '；')),
      field(label.classification, col.clc),
    ].filter(Boolean),
    official: officialConfirmed && !legacy ? officialLines : legacy && (officialLines.length || col.cipNumber.trim()) ? [
      unconfirmedHeading, ...officialLines,
      ...[field(label.agency, catalog.agency), field(label.control, col.cipNumber), field(label.source, catalog.source)].filter(Boolean),
    ] : [],
    custom: catalog.customText.trim() ? [catalog.customTitle.trim() || label.custom, ...catalog.customText.trim().split(/\r?\n/)] : [],
  }[catalog.mode]);

  const print = volumePrintSpec(p, volume);
  const allSheets = p.volumes.map((_, i) => volumePrintSpec(p, i).sheets);
  const setSheets = multi && allSheets.every((n) => n !== null) ? allSheets.reduce<number>((sum, n) => sum + (n ?? 0), 0) : null;
  const rows: [string, string][] = [
    [label.title, titleWithVol], [label.series, (c.seriesName ?? '').trim() ? series : ''], [label.author, byline], [label.editor, col.editor], [label.designer, col.designer],
    [label.publisher, publisher], [en ? 'Imprint' : '出版品牌', col.imprint ?? ''], [label.place, col.place], [label.date, col.date], [label.website, c.publisherUrl], [label.printer, col.printer],
    [label.size, spec.trimWidth + ' mm × ' + spec.trimHeight + ' mm'], [label.format, '1/' + print.format],
    [label.pages, spec.pages > 0 ? String(spec.pages) : ''],
    [label.sheets, print.sheets === null ? '' : rounded(print.sheets)],
    [label.setSheets, setSheets === null ? '' : rounded(setSheets)],
    [multi ? label.volumeWords : label.words, volumeWords(p, volume)], [label.setWords, multi ? col.wordCount : ''],
    [label.edition, col.edition], [label.printing, col.printing],
    [label.isbn, volumeIsbn], [label.price, plainPrice(book.price)],
    [label.setIsbn, setIsbn], [label.setPrice, set ? plainSetPrice(set.price) : ''],
  ];
  const epubIsbn = p.volumes[book.volumeIndex]?.epubIsbn ?? '';
  const electronicRows: [string, string][] = [
    [label.title, titleWithVol], [label.author, byline], [label.publisher, publisher], [en ? 'Imprint' : '出版品牌', col.imprint ?? ''],
    [label.place, col.place], [label.date, col.date], [label.website, c.publisherUrl], [label.edition, col.edition],
    ['ISBN', validateIsbn(epubIsbn).status === 'valid' ? epubIsbn.trim() : ''],
  ];
  return {
    cip: medium === 'print' ? cip : [],
    rows: (medium === 'print' ? rows : electronicRows).filter(([, value]) => value.trim()),
    notice: copyrightNotice(col, auto, medium, draftPreview),
  };
}

export function colophonPlain(t: ColophonText): string {
  return [t.cip.join('\n'), t.rows.map(([k, v]) => k + SP + v).join('\n'), t.notice].filter(Boolean).join('\n\n');
}
