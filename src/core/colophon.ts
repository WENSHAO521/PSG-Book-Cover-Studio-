import { activeLegacyRights } from './legacyRights';
import { plainSetPrice } from './bookset';
import { colophonTerms, type ColophonTerms } from './colophonTerms';
import { creditLines, displayName, type ContributorRole, type CreditLine } from './contributors';
import { roleTerm, type RoleId } from './roles';
import { LANGUAGES, type LanguageTag } from './languages';
import { copyrightRecordReady, defaultCopyrightYear, effectiveCopyrightYear, JURISDICTIONS, officialCatalogReady, publicationRules, supplementalRightReady } from './publishingRules';
import { reservedSentence, rightsStatements } from './rights';
import { applyLegalVocabulary } from './jurisdictionLaw';
import { effectiveTypeStyle, orderCredits, TYPE_STYLE_RULES, type TypeStyleRule } from './colophonStyles';
import { validateIsbn } from './isbn';
import { bibliographicTitle, bookLanguageOf, bookOf, colophonLang, volumeName } from './project';
import type { Colophon, CreativeCommons, Project } from './types';

export interface ColophonText {
  cip: string[];
  rows: [string, string][];
  notice: string;
  /** 本段的語言與文字方向 */
  lang: LanguageTag;
  dir: 'ltr' | 'rtl';
  /** 雙語版權頁的第二語言（只含自動產生的文字；自訂聲明不翻譯） */
  second?: ColophonText;
}

export { COLOPHON_TYPE_TEMPLATES, type ColophonTypeTemplate } from './colophonTerms';

const SP = '　';
const plainPrice = (price: string) => price.replace(/^\s*定\s*[价價]\s*[:：]?\s*/, '').trim();
const rounded = (n: number) => String(Math.round(n * 100) / 100);
const isCjkLang = (lang: LanguageTag) => ['Hans', 'Hant', 'Jpan', 'Kore'].includes(LANGUAGES[lang].script);
const fullWidth = (lang: LanguageTag) => lang === 'zh-Hans' || lang === 'zh-Hant' || lang === 'ja';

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
  const lang = colophonLang(p);
  return {
    year: defaultCopyrightYear(c.colophon),
    publisher: (LANGUAGES[lang].script === 'Latn' ? c.publisherEn.trim() || c.publisherZh.trim() : c.publisherZh.trim() || c.publisherEn.trim()),
    url: c.publisherUrl.trim(),
  };
}

/** 標準保留權利聲明：保留法律准許的使用例外；出版法域有正式條文時用該法域用語（香港稱「版權」）。 */
export const standardCopyrightStatement = (language: LanguageTag, jurisdiction?: string): string =>
  applyLegalVocabulary(reservedSentence(language, jurisdiction, false), language, jurisdiction ?? '');

/** 各法域「版式設計／排印編排」的正式用語（依語言）。 */
function typographyTerms(lang: LanguageTag): Partial<Record<string, string>> {
  const out: Partial<Record<string, string>> = {};
  for (const j of JURISDICTIONS) {
    const edition = 'edition' in j ? (j.edition.terms as Partial<Record<LanguageTag, string>>)[lang] : undefined;
    if (edition) out[j.id] = edition;
  }
  return out;
}

export function creativeCommonsStatement(language: LanguageTag, license: CreativeCommons): string {
  const s = colophonTerms(language).sentences;
  if (license === 'CC0') return s.cc0All + '\nhttps://creativecommons.org/publicdomain/zero/1.0/';
  return s.ccAll(license + ' 4.0') + '\nhttps://creativecommons.org/licenses/' + license.toLowerCase() + '/4.0/';
}

/** 原著資訊（公有領域聲明的主語）。 */
function originalSubject(p: Project, lang: LanguageTag) {
  const o = p.content.original;
  if (!o) return undefined;
  const authors = o.authorIds.map((id) => p.content.contributors.find((c) => c.id === id)).filter((c) => !!c).map((c) => displayName(c!, lang));
  const terms = colophonTerms(lang);
  const author = authors.length ? authors.join(terms.list) : o.authorText.trim();
  const year = /([12]\d{3})/.exec(o.firstPublished)?.[1] ?? '';
  return { title: o.title.trim(), author, year };
}

function copyrightNotice(p: Project, col: Colophon, lang: LanguageTag, auto: ReturnType<typeof copyrightDefaults>, medium: 'print' | 'epub', draftPreview: boolean, second: boolean): string {
  const terms = colophonTerms(lang);
  const label = terms.labels;
  const r = col.rights;
  const legacy = col.jurisdiction === 'legacy';
  const editionRule = publicationRules(col.jurisdiction).profile?.edition;
  const legalTypography = editionRule ? (editionRule.terms as Partial<Record<LanguageTag, string>>)[lang] : undefined;
  const colon = fullWidth(lang) ? '：' : ': ';
  const url = r.url.trim() || (legacy && r.mode !== 'custom' ? auto.url : '');
  const supplemental = (r.supplemental ?? [])
    .filter((right) => !right.target && right.confirmed && supplementalRightReady(right) && (right.medium === 'all' || right.medium === medium))
    .map((right) => right.publicText.trim());
  if (r.mode === 'records') {
    const statements = rightsStatements(r.records ?? [], {
      lang, medium, draft: draftPreview, original: originalSubject(p, lang),
      reprint: !!r.publicationType && !['original', 'open-access', 'composite'].includes(r.publicationType),
      ...(medium === 'print' && legalTypography ? { typographyTerm: legalTypography } : {}),
      typographyTerms: typographyTerms(lang),
      ...(legacy ? {} : { jurisdiction: col.jurisdiction }),
    });
    return [...statements, ...(second ? [] : supplemental), url ? label.license + colon + url : ''].filter(Boolean).join('\n\n');
  }
  // 舊版權利欄位只經由 activeLegacyRights 取值：停用後不產生作品／版本權利行
  const old = activeLegacyRights(r);
  const workHolder = old.workHolder.trim();
  const editionHolder = old.editionHolder.trim() || (legacy && old.editionUsesPublisher ? r.publisher.trim() || auto.publisher : '');
  const workYear = effectiveCopyrightYear(col, old.workYear);
  const editionYear = effectiveCopyrightYear(col, old.editionYear);
  const workReady = copyrightRecordReady(workHolder, workYear);
  const editionReady = copyrightRecordReady(editionHolder, editionYear);
  const copyright = (kind: string, year: string, holder: string) =>
    holder ? [kind, '©', year, holder].filter(Boolean).join(' ') : '';
  const vocab = (text: string) => (legacy ? text : applyLegalVocabulary(text, lang, col.jurisdiction));
  const ownership = [
    workReady ? copyright(vocab(terms.headings.work), workYear, workHolder) : '',
    medium === 'print' && editionReady && (legacy || editionRule)
      ? copyright(legalTypography ?? terms.headings.typography, editionYear, editionHolder) : '',
  ].filter(Boolean).join('\n');
  return [
    ownership,
    // 自訂聲明具法律效力，不自動翻譯：第二語言段落不重複
    r.mode === 'custom' ? (second ? '' : col.notice.trim()) : r.mode === 'cc'
      ? (legacy || r.licenseConfirmed || draftPreview ? creativeCommonsStatement(lang, r.cc) : '')
      : standardCopyrightStatement(lang, legacy ? undefined : col.jurisdiction),
    ...(second ? [] : supplemental),
    url ? label.license + colon + url : '',
  ].filter(Boolean).join('\n\n');
}

/** 版權頁的貢獻者欄位：依角色分組（著者、整理者、導讀作者、責任編輯……），資料只來自貢獻者模組。 */
function creditRows(p: Project, lang: LanguageTag, volumeId: string | undefined, medium: 'print' | 'epub', rule: TypeStyleRule): { rows: [string, string][]; productionRoles: Set<string> } {
  const lines = orderCredits(creditLines(p.content.contributors, { placement: 'colophon', lang, volumeId }).map((line) => ({ line })), rule).map((x) => x.line);
  const terms = colophonTerms(lang);
  const list = isCjkLang(lang) ? (lang === 'ko' ? ', ' : '，') : ', ';
  const productionRoles = new Set<string>();
  const rows = lines.flatMap((l: CreditLine): [string, string][] => {
    if (medium === 'epub' && l.roles.every((r) => r.role !== 'custom' && ['responsible-editor', 'copy-editor', 'art-editor', 'layout-designer'].includes(r.role))) return [];
    l.roles.forEach((r) => productionRoles.add(r.role));
    const nouns = [...new Set(l.roles.map((r) => nounOf(r, lang)).filter(Boolean))];
    const key = nouns.join(terms.list) || terms.labels.author;
    return [[key, l.names.join(list)]];
  });
  return { rows, productionRoles };
}

function nounOf(r: ContributorRole, lang: LanguageTag): string {
  if (r.role === 'custom') return r.labels?.[lang] ?? Object.values(r.labels ?? {}).find(Boolean) ?? r.legacy ?? '';
  return roleNoun(r.role, lang);
}

const roleNoun = (id: RoleId, lang: LanguageTag) => roleTerm(id, lang).noun;

/** CIP 責任者說明：學術貢獻者，依角色分組；中日韓「王亞南著；宋成文整理、導讀」。 */
function responsibility(p: Project, lang: LanguageTag, volumeId?: string): string {
  const lines = creditLines(p.content.contributors, { placement: 'bibliography', lang, volumeId });
  if (!isCjkLang(lang)) return lines.map((l) => l.text).join('; ');
  const sep = lang === 'ko' ? ', ' : '，';
  return lines.map((l) => [l.names.join(sep), l.role].filter(Boolean).join(SP)).join('；');
}

/** 原版資訊與版本歷史：欄位依出版類型樣式；與書名、署名、本版年份重複的資訊不再排一次。 */
function originalRows(p: Project, terms: ColophonTerms, lang: LanguageTag, rule: TypeStyleRule, credited: string[]): [string, string][] {
  const o = p.content.original;
  const col = p.content.colophon;
  const type = col.rights.publicationType;
  const label = terms.labels;
  if (!o) return type ? [[label.editionType, terms.types[type] ?? '']] : [];
  const subject = originalSubject(p, lang);
  const cjk = isCjkLang(lang);
  const bookTitle = bibliographicTitle(p.content, p.name).trim();
  // 本書書名與原著書名相同，或只是原著書名加上副題（例如「——2027年校勘整理本」）
  const sameTitle = !!o.title.trim() && (o.title.trim() === bookTitle || bookTitle.startsWith(o.title.trim()));
  const authorNames = (subject?.author ?? '').split(terms.list).map((x) => x.trim()).filter(Boolean);
  // 原著作者已在署名欄出現（例如「原著作者 王亞南」或「著者 王亞南」）就不再列一次
  const authorCredited = authorNames.length > 0 && authorNames.every((n) => credited.some((c) => c.includes(n)));
  const firstYear = /([12]\d{3})/.exec(o.firstPublished)?.[1] ?? '';
  const dateYear = /([12]\d{3})/.exec(col.date)?.[1] ?? '';
  const history = (o.history ?? [])
    .filter((e) => e.year.trim() || e.label.trim() || e.publisher.trim())
    // 初版已列在「原著初版」「原出版者」：同年同出版者的紀錄不重複
    .filter((e) => !(e.year.trim() === firstYear && (!e.publisher.trim() || e.publisher.trim() === o.publisher.trim()) && !e.label.trim()))
    .map((e) => cjk
      ? [e.year.trim() ? e.year.trim() + (/^\d{4}$/.test(e.year.trim()) && lang !== 'ko' ? '年' : '') : '', e.publisher.trim(), e.label.trim()].join('')
      : [e.label.trim(), e.publisher.trim(), e.year.trim()].filter(Boolean).join(', '))
    .join(cjk ? '；' : '; ');
  const value: Record<OriginalFieldKey, string> = {
    originalTitle: sameTitle ? '' : o.title,
    originalAuthor: authorCredited ? '' : subject?.author ?? '',
    originalLanguage: o.language && (rule.keepSameLanguage || o.language !== lang) ? LANGUAGES[o.language].native : '',
    originalPublished: o.firstPublished,
    originalPublisher: o.publisher,
    originalPlace: o.place,
    // 只寫「1948年初版」之類、與原著初版年份重複的版次不再列
    originalEdition: firstYear && new RegExp('^(' + firstYear + '\\s*年?\\s*)?(初版|第一版|第\\s*1\\s*版|first edition|1st edition)$', 'i').test(o.edition.trim()) ? '' : o.edition,
    baseText: o.baseText.trim() && o.baseText.trim() !== o.edition.trim() ? o.baseText : '',
    collated: o.collated.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).join(terms.list),
    history,
    editionType: type ? terms.types[type] ?? '' : '',
    editionYear: o.editionYear.trim() && o.editionYear.trim() !== dateYear ? o.editionYear : '',
  };
  const labelOf: Record<OriginalFieldKey, string> = {
    originalTitle: label.originalTitle, originalAuthor: label.originalAuthor, originalLanguage: label.originalLanguage, originalPublished: label.originalPublished,
    originalPublisher: label.originalPublisher, originalPlace: label.originalPlace, originalEdition: label.originalEdition, baseText: label.baseText,
    collated: label.collated, history: label.editionHistory, editionType: label.editionType, editionYear: label.editionYear,
  };
  return rule.original.map((f): [string, string] => [labelOf[f], value[f]]);
}

type OriginalFieldKey = TypeStyleRule['original'][number];

function colophonFor(p: Project, volume: number, medium: 'print' | 'epub', draftPreview: boolean, lang: LanguageTag, second: boolean): ColophonText {
  const book = bookOf(p, volume);
  const { content: c, block: spec } = book;
  const col = c.colophon;
  const terms = colophonTerms(lang);
  const label = terms.labels;
  const en = !fullWidth(lang);
  const multi = p.volumes.length > 1;
  const title = bibliographicTitle(c, p.name);
  const vol = multi ? volumeName(p, book.volumeIndex) : book.volumeLabel;
  const titleWithVol = vol ? title + (en ? ' · ' : '．') + vol : title;
  const volumeId = p.volumes[book.volumeIndex]?.id;
  const byline = responsibility(p, lang, volumeId);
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
  const cip = second ? [] : ({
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
      label.unconfirmedCatalog, ...officialLines,
      ...[field(label.agency, catalog.agency), field(label.control, col.cipNumber), field(label.source, catalog.source)].filter(Boolean),
    ] : [],
    custom: catalog.customText.trim() ? [catalog.customTitle.trim() || label.custom, ...catalog.customText.trim().split(/\r?\n/)] : [],
  }[catalog.mode]);

  const rule = TYPE_STYLE_RULES[effectiveTypeStyle(p).id];
  const { rows: credits, productionRoles } = creditRows(p, lang, volumeId, medium, rule);
  // 責任編輯、封面設計：貢獻者有這個角色就用貢獻者資料，否則沿用版權頁的舊欄位（相容）
  const editorRow: [string, string] = [label.editor, productionRoles.has('responsible-editor') ? '' : col.editor];
  const designerRow: [string, string] = [label.designer, productionRoles.has('cover-designer') ? '' : col.designer];
  const original = originalRows(p, terms, lang, rule, credits.map(([, v]) => v));
  const print = volumePrintSpec(p, volume);
  const allSheets = p.volumes.map((_, i) => volumePrintSpec(p, i).sheets);
  const setSheets = multi && allSheets.every((n) => n !== null) ? allSheets.reduce<number>((sum, n) => sum + (n ?? 0), 0) : null;
  const head: [string, string][] = [[label.title, titleWithVol], [label.series, (c.seriesName ?? '').trim() ? series : '']];
  const publishing: [string, string][] = [
    [label.publisher, publisher], [label.imprint, col.imprint ?? ''], [label.place, col.place], [label.date, col.date], [label.website, c.publisherUrl], [label.printer, col.printer],
  ];
  const identifiers: [string, string][] = [[label.isbn, volumeIsbn], [label.price, plainPrice(book.price)]];
  const setIdentifiers: [string, string][] = [[label.setIsbn, setIsbn], [label.setPrice, set ? plainSetPrice(set.price) : '']];
  const sections: Record<import('./colophonStyles').ColophonSection, [string, string][]> = {
    head,
    credits,
    production: [editorRow, designerRow],
    publishing,
    original,
    physical: [
      [label.size, spec.trimWidth + ' mm × ' + spec.trimHeight + ' mm'], [label.format, '1/' + print.format],
      [label.pages, spec.pages > 0 ? String(spec.pages) : ''],
      [label.sheets, print.sheets === null ? '' : rounded(print.sheets)],
      [label.setSheets, setSheets === null ? '' : rounded(setSheets)],
      [multi ? label.volumeWords : label.words, volumeWords(p, volume)], [label.setWords, multi ? col.wordCount : ''],
      [label.edition, col.edition], [label.printing, col.printing],
    ],
    identifiers: rule.setFirst ? [...setIdentifiers, ...identifiers] : [...identifiers, ...setIdentifiers],
  };
  const rows: [string, string][] = rule.sections.flatMap((id) => sections[id]);
  const epubIsbn = p.volumes[book.volumeIndex]?.epubIsbn ?? '';
  const electronicRows: [string, string][] = [
    [label.title, titleWithVol], ...credits, [label.publisher, publisher], [label.imprint, col.imprint ?? ''],
    [label.place, col.place], [label.date, col.date], [label.website, c.publisherUrl], [label.edition, col.edition],
    ...original,
    ['ISBN', validateIsbn(epubIsbn).status === 'valid' ? epubIsbn.trim() : ''],
  ];
  return {
    cip: medium === 'print' ? cip : [],
    // 空白欄不顯示；完全相同的欄（例如原著作者同時出現在署名與原著資訊）只排一次
    rows: (medium === 'print' ? rows : electronicRows).filter(([key, value], i, all) => value.trim() && all.findIndex(([k, v]) => k === key && v === value) === i),
    notice: copyrightNotice(p, col, lang, auto, medium, draftPreview, second),
    lang,
    dir: LANGUAGES[lang].dir,
  };
}

/**
 * 版權頁文字（CIP、欄位、版權聲明）。語言：跟隨書籍語言或版權頁單獨指定；
 * 設定第二語言時附上第二語言段落（雙語版權頁）。
 */
export function colophonText(p: Project, volume = 0, medium: 'print' | 'epub' = 'print', draftPreview = false): ColophonText {
  const lang = colophonLang(p);
  const main = colophonFor(p, volume, medium, draftPreview, lang, false);
  const lang2 = p.content.colophon.language2;
  if (!lang2 || lang2 === lang) return main;
  return { ...main, second: colophonFor(p, volume, medium, draftPreview, lang2, true) };
}

/** 書目語言：ONIX、EPUB 的內容語言來自書籍語言，不是版權頁語言。 */
export const metadataLanguages = (p: Project) => ({ book: bookLanguageOf(p), second: p.interior?.layout.language2, original: p.content.original?.language });

export function colophonPlain(t: ColophonText): string {
  const one = (x: ColophonText) => [x.cip.join('\n'), x.rows.map(([k, v]) => k + SP + v).join('\n'), x.notice].filter(Boolean).join('\n\n');
  return [one(t), t.second ? one(t.second) : ''].filter(Boolean).join('\n\n');
}
