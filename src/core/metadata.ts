import { parsePrice } from './bookset';
import { authorNames, fullTitle, volumeName } from './project';
import type { Project } from './types';

/** 書目資料匯出：每一冊一筆，給發行通路、圖書館與自家書目系統。 */
export interface BibRecord {
  title: string;
  subtitle: string;
  volume: string;
  authors: string[];
  role: string;
  isbn: string;
  price: string;
  currency: string;
  amount: number | null;
  publisher: string;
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
}

/** 由定價文字猜幣別：元／RMB → CNY，HK$ → HKD，NT$ → TWD，US$ → USD。 */
export function currencyOf(price: string): string {
  if (/HK\$|港/.test(price)) return 'HKD';
  if (/NT\$|新臺幣|新台幣/.test(price)) return 'TWD';
  if (/US\$|美元|USD|^\s*\$/.test(price)) return 'USD';
  if (/€|EUR|歐元|欧元/.test(price)) return 'EUR';
  if (/£|GBP/.test(price)) return 'GBP';
  if (/元|RMB|CNY|¥|￥/.test(price)) return 'CNY';
  return '';
}

export function bibRecords(p: Project): BibRecord[] {
  const c = p.content;
  const multi = p.volumes.length > 1;
  return p.volumes.map((v, i) => {
    const price = parsePrice(v.price);
    return {
      title: fullTitle(c) || p.name,
      subtitle: c.subtitle.trim(),
      volume: multi ? volumeName(p, i) : '',
      authors: authorNames(c),
      role: c.authorRole.trim(),
      isbn: v.isbn.replace(/[^\dX]/gi, ''),
      price: v.price.trim(),
      currency: currencyOf(v.price),
      amount: price?.value ?? null,
      publisher: c.publisherZh.trim(),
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
      setIsbn: multi && p.set?.enabled ? p.set.isbn.replace(/[^\dX]/gi, '') : '',
    };
  });
}

const csvCell = (v: string | number | null) => {
  const s = v === null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const HEAD: [string, (r: BibRecord) => string | number | null][] = [
  ['ISBN', (r) => r.isbn], ['書名', (r) => r.title], ['副書名', (r) => r.subtitle], ['冊次', (r) => r.volume],
  ['作者', (r) => r.authors.join('；')], ['著作方式', (r) => r.role], ['出版者', (r) => r.publisher], ['出版地', (r) => r.place],
  ['出版年月', (r) => r.date], ['定價', (r) => r.price], ['幣別', (r) => r.currency], ['金額', (r) => r.amount],
  ['開本寬（mm）', (r) => r.width], ['開本高（mm）', (r) => r.height], ['頁數', (r) => r.pages || null], ['裝訂', (r) => r.binding],
  ['書脊（mm）', (r) => r.spine], ['中圖分類號', (r) => r.clc], ['主題詞', (r) => r.subjects.join('；')], ['關鍵詞', (r) => r.keywords.join('；')],
  ['全套 ISBN', (r) => r.setIsbn], ['內容簡介', (r) => r.description],
];

/** CSV，開頭加 BOM，Excel 直接打開不會亂碼。 */
export function bibCsv(projects: Project[]): string {
  const rows = projects.flatMap(bibRecords).map((r) => HEAD.map(([, f]) => csvCell(f(r))).join(','));
  return `\uFEFF${[HEAD.map(([h]) => csvCell(h)).join(','), ...rows].join('\r\n')}\r\n`;
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** ONIX 3.0（Reference tags）最小書目：書號、書名、作者、出版者、出版日、頁數、尺寸、定價。 */
export function onix(projects: Project[], sender: string, now = new Date()): string {
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const products = projects.flatMap(bibRecords).filter((r) => r.isbn.length === 13).map((r) => {
    const date = /(\d{4})\D*(\d{1,2})?/.exec(r.date);
    const pub = date ? `${date[1]}${date[2] ? date[2].padStart(2, '0') : ''}` : '';
    return `  <Product>
    <RecordReference>${xml(r.isbn)}</RecordReference>
    <NotificationType>03</NotificationType>
    <ProductIdentifier><ProductIDType>15</ProductIDType><IDValue>${r.isbn}</IDValue></ProductIdentifier>
    <DescriptiveDetail>
      <ProductComposition>00</ProductComposition>
      <ProductForm>${r.binding.startsWith('精裝') ? 'BB' : 'BC'}</ProductForm>
      <Measure><MeasureType>01</MeasureType><Measurement>${r.height}</Measurement><MeasureUnitCode>mm</MeasureUnitCode></Measure>
      <Measure><MeasureType>02</MeasureType><Measurement>${r.width}</Measurement><MeasureUnitCode>mm</MeasureUnitCode></Measure>
      <Measure><MeasureType>03</MeasureType><Measurement>${r.spine}</Measurement><MeasureUnitCode>mm</MeasureUnitCode></Measure>${r.setIsbn.length === 13 ? `
      <Collection><CollectionType>10</CollectionType><TitleDetail><TitleType>01</TitleType><TitleElement><TitleElementLevel>02</TitleElementLevel><TitleText>${xml(r.title)}</TitleText></TitleElement></TitleDetail></Collection>` : ''}
      <TitleDetail>
        <TitleType>01</TitleType>
        <TitleElement>
          <TitleElementLevel>01</TitleElementLevel>
          <TitleText>${xml(r.title)}${r.volume ? xml(`．${r.volume}`) : ''}</TitleText>${r.subtitle ? `
          <Subtitle>${xml(r.subtitle)}</Subtitle>` : ''}
        </TitleElement>
      </TitleDetail>
${r.authors.map((a, i) => `      <Contributor><SequenceNumber>${i + 1}</SequenceNumber><ContributorRole>A01</ContributorRole><PersonName>${xml(a)}</PersonName></Contributor>`).join('\n')}
      <Language><LanguageRole>01</LanguageRole><LanguageCode>chi</LanguageCode></Language>${r.pages ? `
      <Extent><ExtentType>00</ExtentType><ExtentValue>${r.pages}</ExtentValue><ExtentUnit>03</ExtentUnit></Extent>` : ''}${r.keywords.length ? `
      <Subject><SubjectSchemeIdentifier>20</SubjectSchemeIdentifier><SubjectHeadingText>${xml(r.keywords.join(';'))}</SubjectHeadingText></Subject>` : ''}
    </DescriptiveDetail>${r.description ? `
    <CollateralDetail><TextContent><TextType>03</TextType><ContentAudience>00</ContentAudience><Text>${xml(r.description)}</Text></TextContent></CollateralDetail>` : ''}
    <PublishingDetail>
      <Publisher><PublishingRole>01</PublishingRole><PublisherName>${xml(r.publisher)}</PublisherName></Publisher>${r.place ? `
      <CityOfPublication>${xml(r.place)}</CityOfPublication>` : ''}
      <PublishingStatus>04</PublishingStatus>${pub ? `
      <PublishingDate><PublishingDateRole>01</PublishingDateRole><Date dateformat="${pub.length === 6 ? '01' : '05'}">${pub}</Date></PublishingDate>` : ''}
    </PublishingDetail>${r.amount !== null && r.currency ? `
    <ProductSupply>
      <SupplyDetail>
        <Supplier><SupplierRole>01</SupplierRole><SupplierName>${xml(r.publisher)}</SupplierName></Supplier>
        <ProductAvailability>20</ProductAvailability>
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
