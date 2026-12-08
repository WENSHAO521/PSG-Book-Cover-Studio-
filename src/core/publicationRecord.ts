import type { Colophon, Project, Spec } from './types';
import type { ColophonTemplate } from './publishingRules';
import type { LanguageTag } from './languages';

/** Presentation presets only. They do not decide legal requirements or rights. */
export function publicationTemplate(col: Colophon): ColophonTemplate {
  if (!col.layout.autoJurisdictionTemplate) return col.layout.template ?? 'hong-kong';
  if (col.jurisdiction === 'HK') return 'hong-kong';
  if (col.jurisdiction === 'CN') return 'chinese';
  if (col.jurisdiction === 'legacy') return col.layout.template ?? 'hong-kong';
  return 'international';
}

const labels = {
  'zh-Hant': ['出版者地址','出版者電郵','首次出版地','印刷地','裝幀形式','印數','平裝','平裝帶勒口','精裝','精裝附護封'],
  'zh-Hans': ['出版者地址','出版者邮箱','首次出版地','印刷地','装帧形式','印数','平装','平装带勒口','精装','精装附护封'],
  en: ['Publisher address','Publisher email','Place of first publication','Printed in','Binding','Print run','Paperback','Paperback with flaps','Hardback','Hardback with dust jacket'],
  ja: ['出版社住所','出版社メール','初版刊行地','印刷地','製本形式','印刷部数','並製','袖付き並製','上製','カバー付き上製'],
  ko: ['출판사 주소','출판사 이메일','초판 발행지','인쇄지','제본 형식','인쇄 부수','반양장','날개형 반양장','양장','재킷 양장'],
  de: ['Verlagsanschrift','Verlags-E-Mail','Ersterscheinungsort','Druckort','Einband','Druckauflage','Taschenbuch','Klappenbroschur','Gebunden','Gebunden mit Schutzumschlag'],
  fr: ['Adresse de l’éditeur','Courriel de l’éditeur','Lieu de première publication','Lieu d’impression','Reliure','Tirage','Broché','Broché à rabats','Relié','Relié sous jaquette'],
} as const;
export function publicationRecordLabels(lang: LanguageTag) {
  const a=labels[lang as keyof typeof labels] ?? labels.en;
  return {address:a[0],email:a[1],firstPlace:a[2],printingPlace:a[3],binding:a[4],printRun:a[5],paperback:a[6],flapped:a[7],hardback:a[8],jacket:a[9]};
}
export function printBinding(spec: Spec, lang: LanguageTag) {
  const l=publicationRecordLabels(lang);
  return spec.hardcover?.enabled ? (spec.binding==='flapped'?l.jacket:l.hardback) : spec.binding==='flapped'?l.flapped:l.paperback;
}
/** Do not infer printer, date or print run from the design or another volume. */
export function printRecord(p: Project, volume: number) {
  const c=p.content.colophon, v=p.volumes[volume];
  return {printer:v?.printerOverride?.trim() || c.printer,
    printingPlace:v?.printingPlaceOverride?.trim() || c.printingPlace || '',
    printing:v?.printingOverride?.trim() || c.printing,
    printRun:v?.printRun?.trim() || ''};
}

/** Explicitly selected old templates retain their historical section order. */
export function publicationSectionOrder(col: Colophon): ('catalog'|'rows'|'rights')[] | undefined {
  if (!col.layout.autoJurisdictionTemplate || col.jurisdiction==='legacy') return undefined;
  return col.jurisdiction==='CN' ? ['catalog','rights','rows'] : col.jurisdiction==='HK' ? ['rights','catalog','rows'] : ['rights','rows','catalog'];
}

/** One section-order contract for plain text, fixed layout and reflowable output. */
export type PublicationSection = 'catalog'|'rows'|'rights';
const MANUAL_ORDER: Record<ColophonTemplate, PublicationSection[]> = {
  'hong-kong':['catalog','rows','rights'], international:['rights','rows','catalog'], chinese:['catalog','rows','rights'],
  'open-access':['rights','catalog','rows'], edited:['catalog','rights','rows'], minimal:['rows','rights','catalog'],
};
export function publicationOrder(col: Colophon): PublicationSection[] {
  return publicationSectionOrder(col) ?? [...MANUAL_ORDER[publicationTemplate(col)]];
}
