import { publicationOrder, publicationRecordLabels, printBinding, printRecord, type PublicationSection } from './publicationRecord';
import { activeLegacyRights } from './legacyRights';
import { electronicPrice, plainSetPrice } from './bookset';
import { colophonTerms, type ColophonTerms } from './colophonTerms';
import { creditLines, displayName, type ContributorRole, type CreditLine } from './contributors';
import { roleTerm, type RoleId } from './roles';
import { LANGUAGES, type LanguageTag } from './languages';
import { copyrightRecordReady, defaultCopyrightYear, effectiveCopyrightYear, JURISDICTIONS, officialCatalogReady, publicationRules, supplementalRightReady } from './publishingRules';
import { reservedSentence, rightsStatements, rightsRecordsForPdf } from './rights';
import { applyLegalVocabulary } from './jurisdictionLaw';
import { effectiveTypeStyle, orderCredits, TYPE_STYLE_RULES, type TypeStyleRule } from './colophonStyles';
import { validateIsbn } from './isbn';
import { COLOPHON_FIELD_KEYS, presentation, type ColophonFieldKey, type ColophonPresentation } from './colophonFields';
import { bibliographicTitle, bookLanguageOf, bookOf, colophonLang, volumeName } from './project';
import type { Colophon, CreativeCommons, Project } from './types';

export interface ColophonText {
  cip: string[];
  /** Shared section order, including when copying or exporting reflowable text. */
  sectionOrder?: PublicationSection[];
  rows: [string, string][];
  /** 每一欄的欄位鍵（與 rows 一一對應；合併欄如 originalImprint、textualBasis、editionPrinting） */
  keys?: string[];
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

/** Resolve the actual legacy edition-rights identity used by the printed notice.
 * The publisher fallback follows the primary colophon language, not the UI route. */
export function effectiveEditionRights(p: Project) {
  const col = p.content.colophon;
  const r = col.rights;
  const old = activeLegacyRights(r);
  return {
    holder: old.editionHolder.trim() || (col.jurisdiction === 'legacy' && old.editionUsesPublisher ? r.publisher.trim() || copyrightDefaults(p).publisher : ''),
    year: effectiveCopyrightYear(col, old.editionYear),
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

function copyrightNotice(p: Project, col: Colophon, lang: LanguageTag, auto: ReturnType<typeof copyrightDefaults>, medium: ColophonMedium, draftPreview: boolean, second: boolean): string {
  const terms = colophonTerms(lang);
  const label = terms.labels;
  const r = col.rights;
  const legacy = col.jurisdiction === 'legacy';
  const editionRule = publicationRules(col.jurisdiction).profile?.edition;
  const legalTypography = editionRule ? (editionRule.terms as Partial<Record<LanguageTag, string>>)[lang] : undefined;
  const colon = fullWidth(lang) ? '：' : ': ';
  const url = r.url.trim() || (legacy && r.mode !== 'custom' ? auto.url : '');
  const rightsMedium = medium === 'pdf' ? 'epub' : medium;
  const supplemental = (r.supplemental ?? [])
    .filter((right) => !right.target && right.confirmed && supplementalRightReady(right) && (right.medium === 'all' || right.medium === rightsMedium))
    .map((right) => right.publicText.trim());
  if (r.mode === 'records') {
    const statements = rightsStatements(medium === 'pdf' ? rightsRecordsForPdf(r.records ?? []) : r.records ?? [], {
      lang, medium: rightsMedium, draft: draftPreview, original: originalSubject(p, lang),
      reprint: !!r.publicationType && !['original', 'open-access', 'composite'].includes(r.publicationType),
      ...(legalTypography ? { typographyTerm: legalTypography } : {}),
      typographyTerms: typographyTerms(lang),
      ...(legacy ? {} : { jurisdiction: col.jurisdiction }),
    });
    return [...statements, ...(second ? [] : supplemental), url ? label.license + colon + url : ''].filter(Boolean).join('\n\n');
  }
  // 舊版權利欄位只經由 activeLegacyRights 取值：停用後不產生作品／版本權利行
  const old = activeLegacyRights(r);
  const workHolder = old.workHolder.trim();
  const { holder: editionHolder, year: editionYear } = effectiveEditionRights(p);
  const workYear = effectiveCopyrightYear(col, old.workYear);
  const workReady = copyrightRecordReady(workHolder, workYear);
  const editionReady = copyrightRecordReady(editionHolder, editionYear);
  const copyright = (kind: string, year: string, holder: string) =>
    holder ? [kind, '©', year, holder].filter(Boolean).join(' ') : '';
  const vocab = (text: string) => (legacy ? text : applyLegalVocabulary(text, lang, col.jurisdiction));
  const ownership = [
    workReady ? copyright(vocab(terms.headings.work), workYear, workHolder) : '',
    (medium === 'print' || (medium === 'pdf' && r.editionPdfConfirmed === true)) && editionReady && (legacy || editionRule)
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
function creditRows(p: Project, lang: LanguageTag, volumeId: string | undefined, rule: TypeStyleRule): { rows: KRow[]; productionRoles: Set<string> } {
  const lines = orderCredits(creditLines(p.content.contributors, { placement: 'colophon', lang, volumeId }).map((line) => ({ line })), rule).map((x) => x.line);
  const terms = colophonTerms(lang);
  const list = isCjkLang(lang) ? (lang === 'ko' ? ', ' : '，') : ', ';
  const productionRoles = new Set<string>();
  const rows = lines.flatMap((l: CreditLine): KRow[] => {
    l.roles.forEach((r) => productionRoles.add(r.role));
    const nouns = [...new Set(l.roles.map((r) => nounOf(r, lang)).filter(Boolean))];
    const key = nouns.join(terms.list) || terms.labels.author;
    // 只擔任責任編輯或封面設計的貢獻者：用該欄位的鍵，逐欄隱藏與精簡版同樣適用
    const only = (role: string) => l.roles.every((r) => r.role === role);
    const field = only('responsible-editor') ? 'editor' : only('cover-designer') ? 'designer' : 'credits';
    return [[field, key, l.names.join(list)]];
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

/** 帶欄位鍵的版權頁欄：[鍵, 欄目名, 內容]。鍵用於逐欄顯示／隱藏與分頁。 */
type KRow = [string, string, string];

/** 原版資訊與版本歷史：欄位依出版類型樣式；與書名、署名、本版年份重複的資訊不再排一次。合併時初版資訊與底本版本各合成一行。 */
function originalRows(p: Project, terms: ColophonTerms, lang: LanguageTag, rule: TypeStyleRule, credited: string[], pres: ColophonPresentation): KRow[] {
  const o = p.content.original;
  const col = p.content.colophon;
  const type = col.rights.publicationType;
  const label = terms.labels;
  if (!o) return type && pres.visible('editionType') ? [['editionType', label.editionType, terms.types[type] ?? '']] : [];
  const subject = originalSubject(p, lang);
  const cjk = isCjkLang(lang);
  const colon = fullWidth(lang) ? '：' : ': ';
  const bookTitle = bibliographicTitle(p.content, p.name).trim();
  // 本書書名與原著書名相同，或只是原著書名加上副題（例如「——2027年校勘整理本」）
  const sameTitle = !!o.title.trim() && (o.title.trim() === bookTitle || bookTitle.startsWith(o.title.trim()));
  const authorNames = (subject?.author ?? '').split(terms.list).map((x) => x.trim()).filter(Boolean);
  // 原著作者已在署名欄出現（例如「原著作者 王亞南」或「著者 王亞南」）就不再列一次
  const authorCredited = authorNames.length > 0 && authorNames.every((n) => credited.some((c) => c.includes(n)));
  const firstYear = /([12]\d{3})/.exec(o.firstPublished)?.[1] ?? '';
  const dateYear = /([12]\d{3})/.exec(col.date)?.[1] ?? '';
  const yearText = (y: string) => (cjk && /^\d{4}$/.test(y) ? y + (lang === 'ko' ? '년' : '年') : y);
  const historyItems = (o.history ?? [])
    .filter((e) => e.year.trim() || e.label.trim() || e.publisher.trim())
    // 初版已列在「原著初版」「原出版者」：同年同出版者的紀錄不重複
    .filter((e) => !(e.year.trim() === firstYear && (!e.publisher.trim() || e.publisher.trim() === o.publisher.trim()) && !e.label.trim()))
    .map((e) => ({
      year: e.year.trim(), publisher: e.publisher.trim(),
      text: cjk
        ? [e.year.trim() ? yearText(e.year.trim()) : '', e.publisher.trim(), e.label.trim()].join('')
        : [e.label.trim(), e.publisher.trim(), e.year.trim()].filter(Boolean).join(', '),
    }));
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
    history: historyItems.map((h) => h.text).join(cjk ? '；' : '; '),
    editionType: type ? terms.types[type] ?? '' : '',
    editionYear: o.editionYear.trim() && o.editionYear.trim() !== dateYear ? o.editionYear : '',
  };
  const labelOf: Record<OriginalFieldKey, string> = {
    originalTitle: label.originalTitle, originalAuthor: label.originalAuthor, originalLanguage: label.originalLanguage, originalPublished: label.originalPublished,
    originalPublisher: label.originalPublisher, originalPlace: label.originalPlace, originalEdition: label.originalEdition, baseText: label.baseText,
    collated: label.collated, history: label.editionHistory, editionType: label.editionType, editionYear: label.editionYear,
  };
  const fields = rule.original.filter((f) => pres.visible(f));
  if (!pres.merge) return fields.map((f): KRow => [f, labelOf[f], value[f]]);

  // 合併一：原著初版日期、出版地、出版者及版次合成一行（上海：時代文化出版社，1948年初版）
  const IMPRINT: OriginalFieldKey[] = ['originalPublished', 'originalPlace', 'originalPublisher', 'originalEdition'];
  const has = (f: OriginalFieldKey) => fields.includes(f) && !!value[f].trim();
  const place = has('originalPlace') ? value.originalPlace.trim() : '';
  const publisher = has('originalPublisher') ? value.originalPublisher.trim() : '';
  const date = has('originalPublished') ? value.originalPublished.trim() : '';
  const edition = has('originalEdition') ? value.originalEdition.trim() : '';
  const dateText = yearText(date);
  // 版次已含年份（「1948年修訂版」）時不再重複日期
  const when = edition && date && edition.startsWith(firstYear || date)
    ? edition
    : cjk ? dateText + edition : [dateText, edition].filter(Boolean).join(', ');
  const imprintValue = [[place, publisher].filter(Boolean).join(colon), when].filter(Boolean).join(cjk ? (lang === 'ko' ? ', ' : '，') : ', ');
  const imprintLabel = date || !publisher ? label.originalPublished : label.originalPublisher;

  // 合併二：底本、參校版本及版本記錄合成一行；與初版重複的底本、與底本或參校重複的版本記錄省略
  const TEXTUAL: OriginalFieldKey[] = ['baseText', 'collated', 'history'];
  const baseRaw = has('baseText') ? value.baseText.trim() : '';
  // 只有底本確定是原著初版（年份、出版者相同，其餘只剩「初版」之類的字樣）才改寫成「原著初版本」；第二版等保留原文
  const baseRest = baseRaw.replace(firstYear, '').replace(o.publisher.trim(), '').replace(/[\s,，、.。;；:：()（）]/g, '').replace(/^(年|년)/, '');
  const baseIsFirst = !!baseRaw && !!firstYear && !!o.publisher.trim() && baseRaw.includes(firstYear) && baseRaw.includes(o.publisher.trim())
    && !!imprintValue && /^(初版|初版本|第一版|第1版|首版|firstedition|1stedition|erstausgabe|éditionoriginale|초판|初版本)?$/i.test(baseRest);
  const base = baseIsFirst ? terms.merge.baseIsFirst : baseRaw;
  const collated = has('collated') ? value.collated.trim() : '';
  // 版本記錄與底本或某一個參校版本是同一版（同一筆來源裡同時有該年份與出版者）才省略
  const sources = [baseRaw, ...o.collated.split(/\r?\n/).map((x) => x.trim())].filter(Boolean);
  const history = fields.includes('history')
    ? historyItems.filter((h) => !(h.year && h.publisher && sources.some((src) => src.includes(h.year) && src.includes(h.publisher)))).map((h) => h.text).join(cjk ? '；' : '; ')
    : '';
  const textualParts: [string, string][] = ([[terms.merge.base, base], [terms.merge.collated, collated], [terms.merge.history, history]] as [string, string][]).filter(([, v]) => v);
  const textual: KRow | null = !textualParts.length ? null
    : textualParts.length === 1 && base ? ['baseText', label.baseText, baseIsFirst ? terms.merge.baseIsFirst : base]
      : ['textualBasis', label.textualBasis, textualParts.map(([k, v]) => k + colon + v).join(cjk ? '；' : '; ')];

  const out: KRow[] = [];
  let imprintDone = false;
  let textualDone = false;
  for (const f of fields) {
    if (IMPRINT.includes(f)) {
      if (!imprintDone && imprintValue) out.push(['originalImprint', imprintLabel, imprintValue]);
      imprintDone = true;
    } else if (TEXTUAL.includes(f)) {
      if (!textualDone && textual) out.push(textual);
      textualDone = true;
    } else out.push([f, labelOf[f], value[f]]);
  }
  return out;
}

type OriginalFieldKey = TypeStyleRule['original'][number];

export type ColophonMedium = 'print' | 'epub' | 'pdf';

function colophonFor(p: Project, volume: number, medium: ColophonMedium, draftPreview: boolean, lang: LanguageTag, second: boolean, forceMerge: boolean): ColophonText {
  const book = bookOf(p, volume);
  const { content: c, block: spec } = book;
  const recordLabels = publicationRecordLabels(lang);
  const paper = printRecord(p, book.volumeIndex);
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
  const electronicIsbn = (medium === 'pdf' ? p.volumes[book.volumeIndex]?.pdfIsbn : p.volumes[book.volumeIndex]?.epubIsbn) ?? '';
  const volumeIsbn = medium === 'print' ? (set?.usesSetIsbn ? '' : isbnLine(book.isbn, label.pending)) : validateIsbn(electronicIsbn).status === 'valid' ? 'ISBN ' + electronicIsbn.trim() : '';
  const setIsbn = medium === 'print' && set ? isbnLine(set.isbn, label.pending) : '';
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
  // All publication formats share the same bibliographic fields and presentation rules.
  const pres = presentation(p, forceMerge);
  const v = pres.visible;
  const { rows: creditList, productionRoles } = creditRows(p, lang, volumeId, rule);
  const credits: KRow[] = creditList.map(([field, k, val]) => [field, k, v(field as ColophonFieldKey) ? val : '']);
  // 責任編輯、封面設計：貢獻者有這個角色就用貢獻者資料，否則沿用版權頁的舊欄位（相容）
  const editorRow: KRow = ['editor', label.editor, productionRoles.has('responsible-editor') ? '' : col.editor];
  const designerRow: KRow = ['designer', label.designer, productionRoles.has('cover-designer') ? '' : col.designer];
  const credited = credits.map(([, , val]) => val).filter(val=>val.trim());
  const original = originalRows(p, terms, lang, rule, credited, pres);
  const print = volumePrintSpec(p, volume);
  const allSheets = p.volumes.map((_, i) => volumePrintSpec(p, i).sheets);
  const setSheets = multi && allSheets.every((n) => n !== null) ? allSheets.reduce<number>((sum, n) => sum + (n ?? 0), 0) : null;
  const head: KRow[] = [['title', label.title, titleWithVol], ['series', label.series, (c.seriesName ?? '').trim() ? series : '']];
  const publishing: KRow[] = [
    ['publisher', label.publisher, publisher], ['imprint', label.imprint, col.imprint ?? ''], ['place', label.place, col.place], ['date', label.date, col.date],
    ['publisherAddress', recordLabels.address, col.publisherAddress ?? ''], ['publisherEmail', recordLabels.email, col.publisherEmail ?? ''],
    ['firstPublishedPlace', recordLabels.firstPlace, col.firstPublishedPlace ?? ''], ['website', label.website, c.publisherUrl],
    ['printer', label.printer, medium === 'print' ? paper.printer : ''], ['printingPlace', recordLabels.printingPlace, medium === 'print' ? paper.printingPlace : ''],
  ];
  const digitalPrice = medium === 'print' ? '' : electronicPrice(p.volumes[book.volumeIndex]!, medium).text;
  const identifiers: KRow[] = medium === 'print'
    ? [['isbn', label.isbn, volumeIsbn], ['price', label.price, plainPrice(book.price)]]
    : [['isbn', medium === 'pdf' ? 'ISBN (PDF)' : 'ISBN (EPUB)', validateIsbn(electronicIsbn).status === 'valid' ? electronicIsbn.trim() : ''], ['price', label.price, plainPrice(digitalPrice)]];
  const setIdentifiers: KRow[] = medium === 'print' ? [['setIsbn', label.setIsbn, setIsbn], ['setPrice', label.setPrice, set ? plainSetPrice(set.price) : '']] : [];
  const sections: Record<import('./colophonStyles').ColophonSection, KRow[]> = {
    head,
    credits,
    production: [editorRow, designerRow],
    publishing,
    original,
    physical: medium !== 'print' ? [
      // PDF pagination is calculated after colophon composition. Do not reuse
      // the stored print page count or claim an incorrect total.
      ['size', label.size, medium === 'pdf' ? spec.trimWidth + ' mm × ' + spec.trimHeight + ' mm' : ''],
      ['words', multi ? label.volumeWords : label.words, volumeWords(p, volume)],
      ['setWords', label.setWords, multi ? col.wordCount : ''],
      ['edition', label.edition, col.edition],
      ['digitalFormat', ({'zh-Hans':'出版形式','zh-Hant':'出版形式',ja:'出版形式',ko:'출판 형식',de:'Publikationsformat',fr:'Format de publication'} as Partial<Record<LanguageTag,string>>)[lang] ?? 'Format', medium.toUpperCase()],
    ] : [
      ['size', label.size, spec.trimWidth + ' mm × ' + spec.trimHeight + ' mm'], ['format', label.format, '1/' + print.format],
      ['pages', label.pages, spec.pages > 0 ? String(spec.pages) : ''],
      ['sheets', label.sheets, print.sheets === null ? '' : rounded(print.sheets)],
      ['setSheets', label.setSheets, setSheets === null ? '' : rounded(setSheets)],
      ['words', multi ? label.volumeWords : label.words, volumeWords(p, volume)], ['setWords', label.setWords, multi ? col.wordCount : ''],
      ['binding', recordLabels.binding, printBinding(spec, lang)], ['edition', label.edition, col.edition], ['printing', label.printing, paper.printing], ['printRun', recordLabels.printRun, paper.printRun],
    ],
    identifiers: rule.setFirst ? [...setIdentifiers, ...identifiers] : [...identifiers, ...setIdentifiers],
  };
  // 逐欄顯示／隱藏（合併過的原版資訊已在 originalRows 裡處理）
  const visibleRow = ([key, , val]: KRow): boolean => !!val.trim() && (key === 'credits' || !isFieldKey(key) || v(key));
  let rows: KRow[] = rule.sections.flatMap((id) => sections[id]).filter(visibleRow);
  if (pres.merge) rows = mergeRows(rows, terms, lang);
  // 空白欄不顯示；完全相同的欄（例如原著作者同時出現在署名與原著資訊）只排一次
  const kept = rows.filter(([, key, value], i, all) => value.trim() && all.findIndex(([, k, val]) => k === key && val === value) === i);
  return {
    // Publisher-generated cataloging uses the PDF identifier above. Official
    // or custom catalog blocks are edition-specific and must not be copied blindly.
    cip: medium === 'print' || catalog.mode === 'publisher' ? cip : [],
    sectionOrder: publicationOrder(col),
    rows: kept.map(([, key, value]): [string, string] => [key, value]),
    keys: kept.map(([key]) => key),
    notice: dedupeNotice(copyrightNotice(p, col, lang, auto, medium, draftPreview, second), lang),
    lang,
    dir: LANGUAGES[lang].dir,
  };
}

const isFieldKey = (k: string): k is ColophonFieldKey => (COLOPHON_FIELD_KEYS as string[]).includes(k);

/** 只合併名稱類欄位（同一人或機構擔任多項工作）；定價、書號等數值不合併。 */
const NAME_KEYS = new Set(['editor', 'designer', 'publisher', 'imprint', 'printer']);

/** 合併重複資訊：版次與印次一行、成品尺寸與開本一行、同一人或機構擔任的多個職務一行。 */
function mergeRows(rows: KRow[], terms: ColophonTerms, lang: LanguageTag): KRow[] {
  const join = terms.merge.labelJoin;
  const sep = terms.merge.valueJoin;
  const pair = (list: KRow[], a: string, b: string, key: string): KRow[] => {
    const i = list.findIndex((r) => r[0] === a);
    const j = list.findIndex((r) => r[0] === b);
    if (i < 0 || j < 0) return list;
    const merged: KRow = [key, list[i]![1] + join + list[j]![1], list[i]![2].trim() + sep + list[j]![2].trim()];
    return list.flatMap((r, n) => (n === i ? [merged] : n === j ? [] : [r]));
  };
  let out = pair(rows, 'edition', 'printing', 'editionPrinting');
  out = pair(out, 'size', 'format', 'sizeFormat');
  // 同名合併：「責任編輯／封面設計 某某」
  const result: KRow[] = [];
  for (const r of out) {
    if (NAME_KEYS.has(r[0].split('+')[0]!)) {
      const at = result.findIndex((x) => NAME_KEYS.has(x[0].split('+')[0]!) && x[2].trim() === r[2].trim());
      if (at >= 0) {
        const x = result[at]!;
        result[at] = [x[0] + '+' + r[0], x[1] + join + r[1], x[2]];
        continue;
      }
    }
    result.push(r);
  }
  void lang;
  return result;
}

const normalizeNotice = (s: string) => s.replace(/[\s\u3000]+/g, '').replace(/[。．.，,；;：:！!]+$/u, '');
/** 不帶任何範圍、地區或限制的一般保留權利句（第 1 組是「版權所有」之類的核心語）。 */
// 只收真正一般的說法（「版權所有」「版權所有，侵權必究」等）；帶地區或限制的短句（「版權所有，僅限香港」）不算
const GENERIC_SENTENCE = /^(版[權权]所有|著作[權权]所有|All rights reserved|Tous droits réservés|Alle Rechte vorbehalten|無断転載を禁じます)(?:[，,、]\s*(?:侵[權权]必究|翻印必究|違者必究|不得翻印))?\s*[。.!！]?$/i;
const sentencesOf = (line: string) => line.match(/[^。.!！]+[。.!！]?/gu) ?? [line];
const genericOnly = (p: string) => p.split('\n').every((l) => sentencesOf(l).every((x) => !x.trim() || GENERIC_SENTENCE.test(x.trim())));

/**
 * 自動消除重複的版權聲明：
 * - 整段與另一段相同，或整段文字已完整包含在另一段裡 → 省略（資訊仍在另一段，不會遺失）；
 * - 一般保留權利短句（「版權所有，侵權必究。」）在另一段已有同樣的保留權利聲明 → 省略。
 * 帶權利範圍、地區、授權限制的句子永遠不刪，即使字面重複（其範圍依所在段落而定）。
 */
export function dedupeNotice(notice: string, lang: LanguageTag): string {
  void lang;
  const paras = notice.split(/\n{2,}/).map((p) => p.split('\n').filter((l, i, all) => all.findIndex((x) => normalizeNotice(x) === normalizeNotice(l)) === i).join('\n')).filter((p) => p.trim());
  const norm = paras.map(normalizeNotice);
  const kept = paras.filter((_, i) => !norm.some((n, j) => j !== i && (n === norm[i] ? j < i : n.includes(norm[i]!))));
  const out = kept.map((p, i) => {
    const others = kept.filter((q, j) => j !== i && !genericOnly(q)).map(normalizeNotice);
    return p.split('\n').map((line) => sentencesOf(line).filter((sen) => {
      const m = GENERIC_SENTENCE.exec(sen.trim());
      if (!m) return true;
      const head = normalizeNotice(m[1]!);
      return !others.some((x) => x.toLowerCase().includes(head.toLowerCase()));
    }).join('')).filter((l) => l.trim()).join('\n');
  });
  return out.filter((p) => p.trim()).join('\n\n');
}

/**
 * 版權頁文字（CIP、欄位、版權聲明）。語言：跟隨書籍語言或版權頁單獨指定；
 * 設定第二語言時附上第二語言段落（雙語版權頁）。
 */
export function colophonText(p: Project, volume = 0, medium: ColophonMedium = 'print', draftPreview = false, forceMerge = false): ColophonText {
  const lang = colophonLang(p);
  const main = colophonFor(p, volume, medium, draftPreview, lang, false, forceMerge);
  const lang2 = p.content.colophon.language2;
  if (!lang2 || lang2 === lang) return main;
  return { ...main, second: colophonFor(p, volume, medium, draftPreview, lang2, true, forceMerge) };
}

/** 書目語言：ONIX、EPUB 的內容語言來自書籍語言，不是版權頁語言。 */
export const metadataLanguages = (p: Project) => ({ book: bookLanguageOf(p), second: p.interior?.layout.language2, original: p.content.original?.language });

export function colophonPlain(t: ColophonText): string {
  const one = (x: ColophonText) => {
    const sections: Record<PublicationSection,string>={catalog:x.cip.join('\n'),rows:x.rows.map(([k,v])=>k+SP+v).join('\n'),rights:x.notice};
    return (x.sectionOrder ?? ['catalog','rows','rights']).map(k=>sections[k]).filter(Boolean).join('\n\n');
  };
  return [one(t), t.second ? one(t.second) : ''].filter(Boolean).join('\n\n');
}
