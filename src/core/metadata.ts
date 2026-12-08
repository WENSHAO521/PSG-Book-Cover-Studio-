import { currencyOf, electronicPrice, parsePrice, resolvePricing, setInfoOf } from './bookset';
import { bookLanguageOf, fullTitle, volumeName } from './project';
import { copyrightDefaults } from './colophon';
import { mod112Ok } from './identifiers';
import { appliesToVolume, creditLines, displayName, onixCodes, rolesAt, roleLabel, type Contributor } from './contributors';
import { validateIsbn } from './isbn';
import { LANGUAGES, type LanguageTag } from './languages';
import type { PublicationType } from './rights';
import type { Project, PublicationLanguage } from './types';

/** 書目用的結構化貢獻者（依貢獻者順序）。 */
export interface BibContributor {
  id: string;
  kind: 'person' | 'organization';
  /** 書目語言的姓名 */
  name: string;
  /** 原始姓名 */
  original: string;
  family: string;
  given: string;
  romanized: string;
  /** ONIX List 17 代碼（已核對；沒有對應的角色不列） */
  onix: string[];
  /** 列入 CSV（CSV 出版位置開啟） */
  csv: boolean;
  /** 角色名稱（書目語言） */
  roles: string[];
  isni: string;
  orcid: string;
  bio: string;
}

/** 出版物類型 → ONIX List 21 版本類型（已核對 Issue 75；沒有對應的類型不輸出）。 */
export const EDITION_TYPES: Partial<Record<PublicationType, string[]>> = {
  revised: ['REV'], 'critical-edition': ['CRI'], annotated: ['ANN'], facsimile: ['FAC'],
};

/** 書目資料匯出：分冊與套書各有一筆。 */
export interface BibRecord {
  title: string;
  subtitle: string;
  volume: string;
  authors: string[];
  role: string;
  /** 結構化貢獻者（ONIX、EPUB、CSV 共用） */
  contributors: BibContributor[];
  /** 書目署名（責任者說明） */
  byline: string;
  /** 書籍內容語言（來自正文的書籍語言，不是版權頁語言） */
  bookLanguage: LanguageTag;
  secondLanguage?: LanguageTag;
  originalLanguage?: LanguageTag;
  originalTitle: string;
  publicationType?: PublicationType;
  series: string;
  seriesNo: string;
  /** 原版 ISBN（如有） */
  originalIsbn: string;
  isbn: string;
  price: string;
  currency: string;
  amount: number | null;
  publisher: string;
  imprint: string;
  edition: string;
  place: string;
  date: string;
  clc: string;
  subjects: string[];
  keywords: string[];
  width: number;
  height: number;
  pages: number;
  binding: string;
  spine: number;
  description: string;
  setIsbn: string;
  language: PublicationLanguage;
  epub?: true;
  pdf?: true;
  /** 分冊可列入書目及套書組件，但不一定是獨立發售的商品。 */
  sellable?: boolean;
  parts?: { isbn: string; form: 'BB' | 'BC' }[];
}

export { currencyOf } from './bookset';

const extractIsbn = (value: string) => {
  const isbn = validateIsbn(value);
  return isbn.status === 'valid' ? isbn.digits : '';
};

function bibContributors(list: Contributor[], lang: LanguageTag, volumeId: string): BibContributor[] {
  return list
    .filter((c) => appliesToVolume(c, volumeId))
    // CSV 與 ONIX 各自依出版位置篩選：關掉其中一個不影響另一個
    .map((c) => ({ c, roles: rolesAt(c, 'csv'), onix: [...new Set(rolesAt(c, 'onix').flatMap(onixCodes))] }))
    .filter((x) => (x.roles.length || x.onix.length) && (x.c.name.trim() || x.c.romanized?.trim()))
    .map(({ c, roles, onix }) => {
      const local = c.names?.[lang];
      return {
        id: c.id, kind: c.kind, name: displayName(c, lang), original: c.name.trim(),
        family: (local?.family ?? c.family ?? '').trim(), given: (local?.given ?? c.given ?? '').trim(), romanized: c.romanized?.trim() ?? '',
        // ONIX 只收印刷位置以外的 onix 設定；書目收錄不受封面顯示開關影響
        onix, csv: roles.length > 0,
        roles: roles.map((r) => roleLabel(r, lang, 'noun')).filter(Boolean),
        isni: c.isni?.replace(/\s/g, '') ?? '', orcid: c.orcid?.trim() ?? '', bio: (c.bios?.[lang] ?? c.bio).trim(),
      };
    });
}

export function bibRecords(p: Project): BibRecord[] {
  const c = p.content;
  const bookLanguage = bookLanguageOf(p);
  const secondLanguage = p.interior?.layout.language2;
  const original = c.original;
  const metaLang = c.colophon.metadataLanguage ?? bookLanguage;
  const multi = p.volumes.length > 1;
  const publisher = c.colophon.rights.publisher.trim() || copyrightDefaults(p).publisher;
  const set = setInfoOf(p);
  const setIsbn = extractIsbn(set?.isbn ?? '');
  const pricing = resolvePricing(p);
  const records: BibRecord[] = p.volumes.map((v, i) => {
    const priceText = resolvePricing(p, i).volume;
    const price = parsePrice(priceText);
    return {
      title: fullTitle(c) || p.name,
      subtitle: c.subtitle.trim(),
      volume: multi ? volumeName(p, i) : '',
      authors: creditLines(c.contributors, { placement: 'bibliography', lang: metaLang, volumeId: v.id }).flatMap((l) => l.names),
      role: creditLines(c.contributors, { placement: 'bibliography', lang: metaLang, volumeId: v.id })[0]?.role ?? '',
      contributors: bibContributors(c.contributors, metaLang, v.id),
      byline: creditLines(c.contributors, { placement: 'bibliography', lang: metaLang, volumeId: v.id }).map((l) => l.text).join('；'),
      bookLanguage,
      ...(secondLanguage && secondLanguage !== bookLanguage ? { secondLanguage } : {}),
      ...(original?.language ? { originalLanguage: original.language } : {}),
      originalTitle: original?.title.trim() ?? '',
      ...(c.colophon.rights.publicationType ? { publicationType: c.colophon.rights.publicationType } : {}),
      series: (c.seriesName ?? '').trim(),
      seriesNo: (c.seriesNo ?? '').trim(),
      originalIsbn: extractIsbn(original?.identifier ?? ''),
      isbn: extractIsbn(v.isbn),
      price: priceText,
      currency: priceText ? v.currency ?? currencyOf(priceText) : '',
      amount: price?.value ?? null,
      sellable: pricing.requiresVolume,
      publisher,
      imprint: c.colophon.imprint?.trim() ?? '',
      edition: c.colophon.edition.trim(),
      place: c.colophon.place.trim(),
      date: c.colophon.date.trim(),
      clc: c.colophon.clc.trim(),
      subjects: c.colophon.subjects.map((s) => s.trim()).filter(Boolean),
      keywords: c.keywords.map((s) => s.trim()).filter(Boolean),
      width: v.spec.trimWidth,
      height: v.spec.trimHeight,
      pages: v.spec.pages,
      binding: v.spec.hardcover?.enabled ? (v.spec.binding === 'flapped' ? '精裝（護封）' : '精裝') : v.spec.binding === 'flapped' ? '平裝（勒口）' : '平裝',
      spine: v.spec.spine,
      description: c.abstract.join('\n').trim(),
      setIsbn,
      language: c.colophon.language,
    };
  });
  const first = records[0];
  if (pricing.requiresSet && set && first && (!setIsbn || !records.some((r) => r.isbn === setIsbn))) {
    const pages = records.every((r) => r.pages > 0) ? records.reduce((sum, r) => sum + r.pages, 0) : 0;
    records.push({
      ...first, isbn: setIsbn, volume: '', width: 0, height: 0, spine: 0, pages, setIsbn: '',
      binding: '套書', price: set.price, amount: parsePrice(set.price)?.value ?? null, currency: currencyOf(set.price), sellable: true,
      parts: records.map((r) => ({ isbn: r.isbn, form: r.binding.startsWith('精裝') ? 'BB' : 'BC' })),
    });
  }
  const printIsbns = new Set(records.map((record) => record.isbn));
  if (setIsbn) printIsbns.add(setIsbn);
  const electronic = p.volumes.flatMap((volume, i): BibRecord[] => {
    const print = records[i];
    if (!print) return [];
    return (['epub','pdf'] as const).flatMap((format): BibRecord[] => {
      const isbn = extractIsbn(format==='epub' ? volume.epubIsbn ?? '' : volume.pdfIsbn ?? '');
      if (!isbn || printIsbns.has(isbn)) return [];
      const price=electronicPrice(volume,format);
      return [{
        ...print, isbn, ...(format==='epub' ? {epub:true as const} : {pdf:true as const}), sellable:true,
        binding:format==='epub' ? 'EPUB' : 'PDF', width:0,height:0,spine:0,pages:0,
        price:price.text,currency:price.currency,amount:price.amount,date:'',setIsbn:'',
      }];
    });
  });
  const duplicates = new Set(electronic.filter((record, i) => electronic.findIndex((other) => other.isbn === record.isbn) !== i).map((record) => record.isbn));
  return [...records, ...electronic.filter((record) => !duplicates.has(record.isbn))];
}

const csvCell = (v: string | number | null) => {
  const s = v === null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const HEAD: [string, (r: BibRecord) => string | number | null][] = [
  ['ISBN', (r) => r.isbn], ['書名', (r) => r.title], ['副書名', (r) => r.subtitle], ['冊次', (r) => r.volume],
  ['作者', (r) => r.authors.join('；')], ['著作方式', (r) => r.role], ['出版者', (r) => r.publisher], ['出版地', (r) => r.place],
  ['出版年月', (r) => r.date], ['定價', (r) => r.price], ['幣別', (r) => r.currency], ['金額', (r) => r.amount],
  ['開本寬（mm）', (r) => r.width || null], ['開本高（mm）', (r) => r.height || null], ['頁數', (r) => r.pages || null], ['裝訂', (r) => r.binding],
  ['書脊（mm）', (r) => r.parts || r.epub || r.pdf ? null : r.spine], ['中圖分類號', (r) => r.clc], ['主題詞', (r) => r.subjects.join('；')], ['關鍵詞', (r) => r.keywords.join('；')],
  ['全套 ISBN', (r) => r.setIsbn], ['內容簡介', (r) => r.description], ['產品類型', (r) => r.pdf ? 'PDF' : r.epub ? 'EPUB' : r.parts ? '全套' : r.volume ? '分冊' : '單冊'],
  ['出版品牌', (r) => r.imprint], ['版次', (r) => r.edition],
  // 以下為貢獻者與版權系統 1.0 新增欄位（舊欄位與順序不變）
  ['書目署名', (r) => r.byline],
  ['貢獻者（結構化）', (r) => r.contributors.filter((x) => x.csv).map((x) => `${x.name}${x.original && x.original !== x.name ? `（${x.original}）` : ''}［${x.roles.join('、')}${x.onix.length ? '／ONIX ' + x.onix.join(' ') : ''}］`).join('；')],
  ['貢獻者 ISNI', (r) => r.contributors.filter((x) => x.csv).map((x) => x.isni).filter(Boolean).join('；')],
  ['貢獻者 ORCID', (r) => r.contributors.filter((x) => x.csv).map((x) => x.orcid).filter(Boolean).join('；')],
  ['書籍語言', (r) => r.bookLanguage],
  ['書籍語言（ONIX）', (r) => LANGUAGES[r.bookLanguage].onix],
  ['第二語言', (r) => r.secondLanguage ?? ''],
  ['原著語言', (r) => r.originalLanguage ?? ''],
  ['原著書名', (r) => r.originalTitle],
  ['出版類型', (r) => r.publicationType ?? ''],
  ['叢書', (r) => r.series], ['叢書編號', (r) => r.seriesNo],
];

/** CSV，開頭加 BOM，Excel 直接打開不會亂碼。 */
export function bibCsv(projects: Project[]): string {
  const rows = projects.flatMap(bibRecords).map((r) => HEAD.map(([, f]) => csvCell(f(r))).join(','));
  return `\uFEFF${[HEAD.map(([h]) => csvCell(h)).join(','), ...rows].join('\r\n')}\r\n`;
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * ONIX 貢獻者：角色依 Code List 17（Issue 75）核對過的對應輸出，同一人多個角色在同一個 Contributor 裡重複 ContributorRole；
 * 機構用 CorporateName；ISNI（List 44 代碼 16）、ORCID（21）放 NameIdentifier。沒有 ONIX 對應角色的貢獻者不輸出。
 */
function onixContributors(r: BibRecord): string {
  return r.contributors.filter((x) => x.onix.length && x.name).map((x, i) => {
    const ids = [
      /^\d{15}[\dX]$/i.test(x.isni) && mod112Ok(x.isni) ? `<NameIdentifier><NameIDType>16</NameIDType><IDValue>${x.isni}</IDValue></NameIdentifier>` : '',
      /^(https:\/\/orcid\.org\/)?\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i.test(x.orcid) && mod112Ok(x.orcid) ? `<NameIdentifier><NameIDType>21</NameIDType><IDValue>${xml(x.orcid.replace(/^https:\/\/orcid\.org\//, ''))}</IDValue></NameIdentifier>` : '',
    ].join('');
    const name = x.kind === 'organization'
      ? `<CorporateName>${xml(x.name)}</CorporateName>`
      : `<PersonName>${xml(x.name)}</PersonName>${x.family && x.given ? `<NamesBeforeKey>${xml(x.given)}</NamesBeforeKey><KeyNames>${xml(x.family)}</KeyNames>` : ''}`;
    const bio = x.bio ? `<BiographicalNote>${xml(x.bio)}</BiographicalNote>` : '';
    return `      <Contributor><SequenceNumber>${i + 1}</SequenceNumber>${x.onix.map((code) => `<ContributorRole>${code}</ContributorRole>`).join('')}${ids}${name}${bio}</Contributor>`;
  }).join('\n');
}

/** 版本類型（List 21）與版次。 */
function onixEdition(r: BibRecord): string {
  const types = r.publicationType ? EDITION_TYPES[r.publicationType] ?? [] : [];
  const multi = r.secondLanguage ? ['BLL'] : [];
  const number = /^\s*(?:第\s*)?(\d{1,3})\s*(?:版|st|nd|rd|th|\.|$)/i.exec(r.edition)?.[1];
  const parts = [
    ...[...types, ...multi].map((t) => `<EditionType>${t}</EditionType>`),
    number && Number(number) > 0 ? `<EditionNumber>${Number(number)}</EditionNumber>` : '',
    r.edition && !number ? `<EditionStatement>${xml(r.edition)}</EditionStatement>` : '',
  ].filter(Boolean);
  return parts.length ? '\n      ' + parts.join('\n      ') : '';
}

/** 語言：書籍內容語言（List 22 代碼 01），翻譯作品的原著語言（02）；代碼依 List 74。 */
function onixLanguages(r: BibRecord): string {
  const out = [`      <Language><LanguageRole>01</LanguageRole><LanguageCode>${LANGUAGES[r.bookLanguage].onix}</LanguageCode></Language>`];
  if (r.secondLanguage && LANGUAGES[r.secondLanguage].onix !== LANGUAGES[r.bookLanguage].onix) out.push(`      <Language><LanguageRole>01</LanguageRole><LanguageCode>${LANGUAGES[r.secondLanguage].onix}</LanguageCode></Language>`);
  if (r.originalLanguage && LANGUAGES[r.originalLanguage].onix !== LANGUAGES[r.bookLanguage].onix) out.push(`      <Language><LanguageRole>02</LanguageRole><LanguageCode>${LANGUAGES[r.originalLanguage].onix}</LanguageCode></Language>`);
  return out.join('\n');
}

/** ONIX 3.0（Reference tags）書目：書號、書名、叢書、貢獻者、版本、語言、出版者、出版日、頁數、尺寸、定價。 */
export function onix(projects: Project[], sender: string, now = new Date()): string {
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const products = projects.flatMap(bibRecords).filter((r) => r.isbn.length === 13 && r.sellable !== false).map((r) => {
    const date = /(\d{4})\D*(\d{1,2})?/.exec(r.date);
    const pub = date ? `${date[1]}${date[2] ? date[2].padStart(2, '0') : ''}` : '';
    const unnamed = new Map<string, number>();
    const parts = r.parts?.flatMap((part) => {
      if (part.isbn) return ['<ProductPart><ProductIdentifier><ProductIDType>15</ProductIDType><IDValue>' + part.isbn + '</IDValue></ProductIdentifier><ProductForm>' + part.form + '</ProductForm><NumberOfCopies>1</NumberOfCopies></ProductPart>'];
      unnamed.set(part.form, (unnamed.get(part.form) ?? 0) + 1);
      return [];
    }) ?? [];
    for (const [form, count] of unnamed) parts.push('<ProductPart><ProductForm>' + form + '</ProductForm><NumberOfItemsOfThisForm>' + count + '</NumberOfItemsOfThisForm></ProductPart>');
    return `  <Product>
    <RecordReference>${xml(r.isbn)}</RecordReference>
    <NotificationType>03</NotificationType>
    <ProductIdentifier><ProductIDType>15</ProductIDType><IDValue>${r.isbn}</IDValue></ProductIdentifier>
    <DescriptiveDetail>
      <ProductComposition>${r.parts ? '10' : '00'}</ProductComposition>
      <ProductForm>${r.parts ? 'SA' : r.epub || r.pdf ? 'ED' : r.binding.startsWith('精裝') ? 'BB' : 'BC'}</ProductForm>${r.epub || r.pdf ? `
      <ProductFormDetail>${r.pdf?'E107':'E101'}</ProductFormDetail>` : r.parts ? `
      ${parts.join('\n      ')}` : `
      <Measure><MeasureType>01</MeasureType><Measurement>${r.height}</Measurement><MeasureUnitCode>mm</MeasureUnitCode></Measure>
      <Measure><MeasureType>02</MeasureType><Measurement>${r.width}</Measurement><MeasureUnitCode>mm</MeasureUnitCode></Measure>
      <Measure><MeasureType>03</MeasureType><Measurement>${r.spine}</Measurement><MeasureUnitCode>mm</MeasureUnitCode></Measure>`}${r.setIsbn.length === 13 ? `
      <Collection><CollectionType>10</CollectionType><TitleDetail><TitleType>01</TitleType><TitleElement><TitleElementLevel>02</TitleElementLevel><TitleText>${xml(r.title)}</TitleText></TitleElement></TitleDetail></Collection>` : ''}${r.series ? `
      <Collection><CollectionType>10</CollectionType><TitleDetail><TitleType>01</TitleType><TitleElement><TitleElementLevel>02</TitleElementLevel>${/^\d+$/.test(r.seriesNo) ? `<PartNumber>${r.seriesNo}</PartNumber>` : ''}<TitleText>${xml(r.series)}</TitleText></TitleElement></TitleDetail></Collection>` : ''}
      <TitleDetail>
        <TitleType>01</TitleType>
        <TitleElement>
          <TitleElementLevel>01</TitleElementLevel>
          <TitleText>${xml(r.title)}${r.volume ? xml(`．${r.volume}`) : ''}</TitleText>${r.subtitle ? `
          <Subtitle>${xml(r.subtitle)}</Subtitle>` : ''}
        </TitleElement>
      </TitleDetail>${r.originalTitle && r.originalLanguage && r.originalLanguage !== r.bookLanguage ? `
      <TitleDetail><TitleType>03</TitleType><TitleElement><TitleElementLevel>01</TitleElementLevel><TitleText language="${LANGUAGES[r.originalLanguage].onix}">${xml(r.originalTitle)}</TitleText></TitleElement></TitleDetail>` : ''}
${onixContributors(r)}${onixEdition(r)}
${onixLanguages(r)}${r.pages ? `
      <Extent><ExtentType>00</ExtentType><ExtentValue>${r.pages}</ExtentValue><ExtentUnit>03</ExtentUnit></Extent>` : ''}${r.keywords.length ? `
      <Subject><SubjectSchemeIdentifier>20</SubjectSchemeIdentifier><SubjectHeadingText>${xml(r.keywords.join(';'))}</SubjectHeadingText></Subject>` : ''}
    </DescriptiveDetail>${r.description ? `
    <CollateralDetail><TextContent><TextType>03</TextType><ContentAudience>00</ContentAudience><Text>${xml(r.description)}</Text></TextContent></CollateralDetail>` : ''}
    <PublishingDetail>
      ${r.imprint ? `<Imprint><ImprintName>${xml(r.imprint)}</ImprintName></Imprint>\n      ` : ''}<Publisher><PublishingRole>01</PublishingRole><PublisherName>${xml(r.publisher)}</PublisherName></Publisher>${r.place ? `
      <CityOfPublication>${xml(r.place)}</CityOfPublication>` : ''}
      <PublishingStatus>00</PublishingStatus>${pub ? `
      <PublishingDate><PublishingDateRole>01</PublishingDateRole><Date dateformat="${pub.length === 6 ? '01' : '05'}">${pub}</Date></PublishingDate>` : ''}
    </PublishingDetail>${r.originalIsbn.length === 13 && r.originalIsbn !== r.isbn ? `
    <RelatedMaterial><RelatedProduct><ProductRelationCode>03</ProductRelationCode><ProductIdentifier><ProductIDType>15</ProductIDType><IDValue>${r.originalIsbn}</IDValue></ProductIdentifier></RelatedProduct></RelatedMaterial>` : ''}${r.amount !== null && r.currency ? `
    <ProductSupply>
      <SupplyDetail>
        <Supplier><SupplierRole>01</SupplierRole><SupplierName>${xml(r.publisher)}</SupplierName></Supplier>
        <ProductAvailability>99</ProductAvailability>
        <Price><PriceType>01</PriceType><PriceAmount>${r.amount.toFixed(2)}</PriceAmount><CurrencyCode>${r.currency}</CurrencyCode></Price>
      </SupplyDetail>
    </ProductSupply>` : ''}
  </Product>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<ONIXMessage release="3.0" xmlns="http://ns.editeur.org/onix/3.0/reference">
  <Header>
    <Sender><SenderName>${xml(sender || '全景印務')}</SenderName></Sender>
    <SentDateTime>${stamp}</SentDateTime>
  </Header>
${products.join('\n')}
</ONIXMessage>
`;
}
