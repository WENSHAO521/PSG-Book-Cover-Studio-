import { chapterEs, pageTypeOf, renderLayout } from '../interior/styles';
import { highRisk, rightsConflicts, rightsRecordsForPdf } from './rights';
import { activeLegacyRights, legacyRightsState, legacyRightsStrings } from './legacyRights';
import { usesMasterOpening } from '../interior/openingRule';
import { hasOpeningArt } from '../interior/masters';
import { chapterRole, rolesOf } from './structure';
import { parseChapter } from '../interior/markdown';
import { findImage, specialChapterRole, splitOwnNumber } from './interior';
import type { Colophon, Interior, PublicationLanguage } from './types';

/** 法律用語：只列有正式譯名的語言；其他語言用版權頁詞典的一般用語。 */
type Labels = Partial<Record<PublicationLanguage, string>>;

interface Source {
  name: string;
  provision: string;
  url: string;
  kind: 'law' | 'agency';
}

interface Jurisdiction {
  id: string;
  label: string;
  edition?: { terms: Labels; source: Source };
  reference?: Source;
  deposit?: { copies: number; months: number; agency: string; conditions: string; source: Source };
}

const reviewed = '2026-11-30';
export const PSG_PERMISSIONS = 'https://books.panorama-sg.com/policies/copyright/';

const typography: Labels = {
  'zh-Hans': '排印编排版权', 'zh-Hant': '排印編排版權', en: 'Typographical arrangement',
};

export const JURISDICTIONS = [
  {
    id: 'HK', label: '中國香港',
    edition: { terms: typography, source: {
      name: '香港《版權條例》（第528章）', provision: '第10、11、13、21條',
      url: 'https://www.elegislation.gov.hk/hk/cap528', kind: 'law',
    } },
    deposit: { copies: 5, months: 1, agency: '香港公共圖書館書刊註冊組',
      conditions: '適用於在香港出版、印刷、製作或以其他方式製成且須註冊的新書；依書刊註冊組說明核對豁免及交付形式。',
      source: { name: '香港《書刊註冊條例》（第142章）及書刊註冊組指引', provision: '第3條',
        url: 'https://www.hkpl.gov.hk/en/about-us/services/book-registration/register.html', kind: 'agency' },
    },
  },
  {
    id: 'CN', label: '中國內地',
    edition: { terms: { 'zh-Hans': '出版者版式设计权', 'zh-Hant': '出版者版式設計權', en: 'Publisher’s layout design right' },
      source: { name: '《中華人民共和國著作權法》', provision: '第37條',
        url: 'https://ipc.court.gov.cn/zh-cn/news/view-6244.html', kind: 'law' } },
  },
  {
    id: 'GB', label: '英國',
    edition: { terms: typography, source: { name: 'Copyright, Designs and Patents Act 1988', provision: 'ss. 8, 9, 11, 15',
      url: 'https://www.legislation.gov.uk/ukpga/1988/48/part/I', kind: 'law' } },
  },
  { id: 'US', label: '美國', reference: { name: 'Library of Congress CIP', provision: 'Eligibility',
    url: 'https://www.loc.gov/programs/cataloging-in-publication/eligibility/', kind: 'agency' } },
  { id: 'MO', label: '中國澳門' }, { id: 'TW', label: '中國台灣地區' }, { id: 'EU', label: '歐盟' },
  { id: 'DE', label: '德國' }, { id: 'FR', label: '法國' }, { id: 'KR', label: '韓國' }, { id: 'JP', label: '日本' },
  { id: 'SG', label: '新加坡' }, { id: 'AU', label: '澳大利亞' }, { id: 'CA', label: '加拿大' }, { id: 'other', label: '其他法域' },
] as const satisfies readonly Jurisdiction[];

export type PublishingJurisdiction = (typeof JURISDICTIONS)[number]['id'] | 'legacy';

export const JURISDICTION_CHOICES = [
  ...JURISDICTIONS, { id: 'legacy', label: '舊版相容（來源待確認）' },
] as const;

export function publicationRules(id: PublishingJurisdiction) {
  const profile: Jurisdiction | undefined = JURISDICTIONS.find((entry) => entry.id === id);
  const sources = [profile?.edition?.source, profile?.reference, profile?.deposit?.source]
    .flatMap((source) => source ? [{ ...source, reviewed, version: 1 }] : []);
  return { profile, sources };
}

export const DEPOSIT_STATES = [
  { id: 'review', label: '待評估' }, { id: 'required', label: '適用，待交付' },
  { id: 'submitted', label: '已交付，待確認' }, { id: 'registered', label: '已確認註冊' },
  { id: 'exempt', label: '經核對可豁免' },
] as const;

export type DepositStatus = (typeof DEPOSIT_STATES)[number]['id'];

export interface LegalDepositRecord {
  status: DepositStatus;
  due: string;
  submitted: string;
  copies: number;
  receipt: string;
}
export const defaultLegalDeposit = (): LegalDepositRecord => ({
  status: 'review', due: '', submitted: '', copies: 0, receipt: '',
});

export function depositIssues(record: LegalDepositRecord, requiredCopies: number, today: string): string[] {
  const issues: string[] = [];
  if (record.status === 'required' && !record.due) issues.push('請核定法定送存期限。');
  if (record.status === 'required' && record.due && record.due < today) issues.push('已超過所記錄的送存期限。');
  if (record.status === 'submitted' || record.status === 'registered') {
    if (!record.submitted) issues.push('請記錄送存日期。');
    if (record.copies < requiredCopies) issues.push('記錄的送存份數低於目前配置的要求。');
  }
  if ((record.status === 'registered' || record.status === 'exempt') && !record.receipt.trim()) {
    issues.push('請記錄註冊確認或豁免依據。');
  }
  return issues;
}

export const SUPPLEMENTAL_RIGHTS = [
  { id: 'chapter', label: '分章版權' }, { id: 'third-party', label: '第三方材料' },
  { id: 'cover', label: '封面或插畫' }, { id: 'translation', label: '翻譯或衍生作品' },
  { id: 'compilation', label: '選編或彙編' }, { id: 'moral', label: '作者精神權利' },
  { id: 'licence', label: '出版或傳播許可' }, { id: 'assignment', label: '權利轉讓' },
] as const;
export const RIGHTS_MEDIA = [
  { id: 'all', label: '所有形式' }, { id: 'print', label: '印刷版' }, { id: 'epub', label: '電子版（PDF／EPUB）' },
] as const;

export interface SupplementalRight {
  id: string;
  type: (typeof SUPPLEMENTAL_RIGHTS)[number]['id'];
  medium: (typeof RIGHTS_MEDIA)[number]['id'];
  subject: string;
  holder: string;
  basis: string;
  territory: string;
  language: string;
  start: string;
  end: string;
  grant: 'unspecified' | 'non-exclusive' | 'exclusive';
  sublicense: boolean;
  publicText: string;
  target?: { kind: 'chapter' | 'image'; id: string };
  confirmed: boolean;
}

export const emptySupplementalRight = (id: string): SupplementalRight => ({
  id, type: 'third-party', medium: 'all', subject: '', holder: '', basis: '', territory: '', language: '',
  start: '', end: '', grant: 'unspecified', sublicense: false, publicText: '', confirmed: false,
});

export function supplementalRightReady(right: SupplementalRight): boolean {
  return Boolean(right.subject.trim() && right.holder.trim() && right.basis.trim())
    && !(right.start && right.end && right.end < right.start);
}

type PublicationMedium = 'print' | 'epub';

function appliesTo(right: SupplementalRight, medium: PublicationMedium): boolean {
  return right.medium === 'all' || right.medium === medium;
}

export function linkedRights(col: Colophon, medium: PublicationMedium) {
  const credits = { chapter: new Map<string, string[]>(), image: new Map<string, string[]>() };
  for (const right of col.rights.supplemental ?? []) {
    const text = right.publicText.trim();
    if (!right.target || !text || !right.confirmed || !supplementalRightReady(right) || !appliesTo(right, medium)) continue;
    const map = credits[right.target.kind];
    const existing = map.get(right.target.id) ?? [];
    if (!existing.includes(text)) map.set(right.target.id, [...existing, text]);
  }
  return credits;
}

/** Fixed-layout PDF retains the printed artwork and also carries digital-only
 * credits. A credit is not a grant of distribution rights: publishers must
 * still verify actual PDF permission under the existing electronic checks. */
export function linkedPdfRights(col: Colophon) {
  const print = linkedRights(col,'print');
  const electronic = linkedRights(col,'epub');
  for (const kind of ['chapter','image'] as const) {
    for (const [id, texts] of electronic[kind]) print[kind].set(id,[...new Set([...(print[kind].get(id) ?? []),...texts])]);
  }
  return print;
}

export function linkedRightsErrors(col: Colophon, interior: Interior, medium: PublicationMedium, volume: number, volumeId?: string): string[] {
  const errors: string[] = [];
  let usedImages: Set<string> | undefined;
  for (const right of col.rights.supplemental ?? []) {
    const target = right.target;
    if (!target || !right.publicText.trim() || !appliesTo(right, medium)) continue;
    const chapter = target.kind === 'chapter' ? interior.chapters.find(({ id }) => id === target.id) : undefined;
    const exists = target.kind === 'chapter' ? Boolean(chapter) : interior.images.some(({ id }) => id === target.id);
    const subject = right.subject.trim() || '未命名紀錄';
    if (!exists) {
      errors.push('找不到權利聲明的章節或插圖：' + subject);
      continue;
    }
    if (right.confirmed && supplementalRightReady(right)) continue;
    if (target.kind === 'image' && !usedImages) {
      usedImages = new Set();
      const layout = renderLayout(interior);
      const art = layout.art;
      const openingImageId = medium === 'print' && art?.mode === 'custom'
        && layout.chapterOpening !== 'inline' && usesMasterOpening(layout) && hasOpeningArt(layout.template) ? art.imageId : undefined;
      for (const source of interior.chapters) {
        if (source.volume !== volume) continue;
        const parsed = parseChapter(source.md);
        if (openingImageId && source.kind === 'body' && chapterRole(source, rolesOf(interior)) !== 'part' && (splitOwnNumber(parsed.titleText) || !specialChapterRole(parsed.titleText))) usedImages.add(openingImageId);
        const part = chapterRole(source, rolesOf(interior)) === 'part';
        const special = !splitOwnNumber(parsed.titleText) ? specialChapterRole(parsed.titleText) : undefined;
        const scopes = volumeId ? [volumeId] : [undefined, ...Object.keys(interior.styles?.volumes ?? {})];
        for (const scope of scopes) {
          const es = chapterEs(layout, { chapterId: source.id, pageType: pageTypeOf(source.kind, special === 'appendix'), volumeId: scope }, part, source.kind !== 'body' || !!special);
          const id = es.verticalImage ? source.opts?.art || es.verticalImage.imageId : undefined;
          if (id) usedImages.add(id);
        }
        for (const block of parsed.blocks) {
          if (block.type !== 'figure') continue;
          const image = findImage(interior.images, block.src);
          if (image) usedImages.add(image.id);
        }
      }
    }
    if (chapter?.volume === volume || (target.kind === 'image' && usedImages?.has(target.id))) {
      errors.push('請確認章節或插圖的權利聲明：' + subject);
    }
  }
  return errors;
}

export const COPYRIGHT_YEAR = /^[1-9]\d{3}$/;

/** Empty year overrides follow publication metadata, then the current calendar year.
 * Explicit historical years are never overwritten. Invalid manual values remain
 * invalid so that the preflight check can report them. */
export function defaultCopyrightYear(col: Colophon, now = new Date()): string {
  return col.date.match(/(?:^|\D)([12]\d{3})(?!\d)/)?.[1] ?? String(now.getFullYear());
}

export function effectiveCopyrightYear(col: Colophon, manual: string): string {
  return manual.trim() || defaultCopyrightYear(col);
}

export const copyrightRecordReady = (holder: string, year: string): boolean =>
  Boolean(holder.trim()) && COPYRIGHT_YEAR.test(year.trim());

export function officialCatalogReady(col: Colophon): boolean {
  return [col.catalog.text, col.catalog.agency, col.catalog.source].every((part) => part.trim().length > 0);
}

export function publishingIssues(col: Colophon): string[] {
  if (col.jurisdiction === 'legacy') return ['舊版資料的編目與權利來源待確認。選擇出版法域可啟用確認流程。'];
  const { rights, catalog } = col;
  const { profile, sources } = publicationRules(col.jurisdiction);
  const issues: string[] = [];
  if (!sources.length) issues.push('此法域的出版規則待核查。');
  if (catalog.mode === 'official' && !(catalog.confirmed && officialCatalogReady(col))) issues.push('官方編目原文、機構及來源待確認。');
  // 依權利紀錄生成或已停用時，舊欄位不參與檢查（activeLegacyRights 回傳空值）
  const old = activeLegacyRights(rights);
  if (((rights.mode === 'reserved' && !rights.legacyDisabled) || old.workHolder.trim())
      && !copyrightRecordReady(old.workHolder, effectiveCopyrightYear(col, old.workYear))) {
    issues.push('請填寫作品權利人及有效的四位數版權年份。');
  }
  if (profile?.edition && (old.editionHolder.trim() || old.editionYear.trim())
      && !copyrightRecordReady(old.editionHolder, effectiveCopyrightYear(col, old.editionYear))) {
    issues.push('請填寫出版版本權利人及有效的四位數首次出版年份。');
  }
  if (legacyRightsState(rights) === 'pending' && rights.mode === 'records') issues.push(legacyRightsStrings().pending);
  if (rights.mode === 'cc' && !rights.licenseConfirmed) issues.push('Creative Commons 授權待確認。');
  if (col.rights.supplemental?.some((right) => !right.confirmed || !supplementalRightReady(right))) {
    issues.push('有補充權利紀錄待確認。');
  }
  return issues;
}

export function publishingOutputErrors(col: Colophon, medium: 'print' | 'epub' | 'pdf' = 'print'): string[] {
  const rightsMedium = medium === 'pdf' ? 'epub' : medium;
  const { catalog, rights } = col;
  if (col.jurisdiction === 'legacy') {
    return medium === 'print' && catalog.mode === 'official' && (catalog.text.trim() || col.cipNumber.trim())
      ? ['舊版編目來源待確認。請選擇出版法域並確認官方來源，或切換編目模式。'] : [];
  }
  const errors: string[] = [];
  if (medium === 'print' && catalog.mode === 'official' && !(catalog.confirmed && officialCatalogReady(col))) {
    errors.push('列印前請確認官方編目來源，或切換編目模式。');
  }
  if (rights.mode === 'cc' && !rights.licenseConfirmed) errors.push('輸出前請確認選定的 Creative Commons 授權。');
  const old = activeLegacyRights(rights);
  if ((old.workHolder.trim() || old.workYear.trim())
      && !copyrightRecordReady(old.workHolder, effectiveCopyrightYear(col, old.workYear))) {
    errors.push('輸出前請補齊作品權利人及有效的四位數版權年份。');
  }
  if ((medium === 'print' || (medium === 'pdf' && rights.editionPdfConfirmed === true)) && publicationRules(col.jurisdiction).profile?.edition && (old.editionHolder.trim() || old.editionYear.trim())
      && !copyrightRecordReady(old.editionHolder, effectiveCopyrightYear(col, old.editionYear))) {
    errors.push('輸出前請補齊出版版本權利人及有效的四位數首次出版年份。');
  }
  if (rights.mode === 'records') {
    const source = rights.records ?? [];
    const records = (medium === 'pdf' ? rightsRecordsForPdf(source) : source).filter((r) => r.medium === 'all' || r.medium === rightsMedium);
    if (!records.length) errors.push('輸出前請建立權利紀錄，或改用其他版權聲明方式。');
    if (records.some(highRisk)) errors.push('輸出前請逐筆確認權利紀錄（未確認的紀錄只會以「待核查」草稿顯示）。');
    if (rightsConflicts(records, rights).length) errors.push('權利紀錄互相矛盾，請先處理衝突。');
  }
  if (rights.supplemental?.some((right) => !right.target && appliesTo(right, rightsMedium) && right.publicText.trim()
      && !(right.confirmed && supplementalRightReady(right)))) {
    errors.push('輸出前請確認需要列入版權頁的補充權利聲明。');
  }
  return errors;
}

export const COLOPHON_TEMPLATES = [
  { id: 'hong-kong', label: '香港學術出版' }, { id: 'international', label: '國際學術出版' },
  { id: 'chinese', label: '中文學術出版' }, { id: 'open-access', label: '開放獲取' },
  { id: 'edited', label: '校勘與編著作品' }, { id: 'minimal', label: '精簡出版資訊' },
] as const;

export type ColophonTemplate = (typeof COLOPHON_TEMPLATES)[number]['id'];
