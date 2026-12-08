import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { validateXML } from 'xmllint-wasm';
import { createProject, createVolume } from '../src/core/project';
import { defaultBookSet } from '../src/core/bookset';
import { onix } from '../src/core/metadata';
import { emptyOriginalWork } from '../src/core/rights';
import type { Project } from '../src/core/types';

/** 以 EDItEUR 官方 ONIX 3.0 XSD（Issue 75）驗證匯出結果：代碼必須在官方代碼表內，結構必須合法。 */
const dir = join(process.cwd(), 'tests/fixtures/onix-3.0-xsd');
const file = (name: string) => ({ fileName: name, contents: gunzipSync(readFileSync(join(dir, name + '.gz'))).toString('utf8') });
const schema = [file('ONIX_BookProduct_3.0_reference.xsd')];
const preload = [file('ONIX_BookProduct_CodeLists.xsd'), file('ONIX_XHTML_Subset.xsd')];

async function validate(xml: string) {
  const r = await validateXML({ xml: [{ fileName: 'onix.xml', contents: xml }], schema, preload });
  return r.errors.map((e) => e.rawMessage);
}

function rich(): Project {
  const p = createProject('sample');
  p.content.contributors = [
    { id: 'w', kind: 'person', name: '王亞南', family: '王', given: '亞南', bio: '經濟學家', roles: [{ role: 'author' }], isni: '0000000121032683', orcid: '0000-0002-1825-0097' },
    { id: 's', kind: 'person', name: '宋成文', bio: '', roles: [{ role: 'collator' }, { role: 'introduction' }] },
    { id: 't', kind: 'person', name: 'Jane Doe', bio: '', roles: [{ role: 'translator' }, { role: 'annotator' }] },
    { id: 'o', kind: 'organization', name: '某研究所', bio: '', roles: [{ role: 'corporate-author' }] },
    { id: 'r', kind: 'person', name: '責編', bio: '', roles: [{ role: 'responsible-editor' }] },
  ];
  p.content.seriesName = '學術經典';
  p.content.seriesNo = '3';
  p.content.original = { ...emptyOriginalWork(), title: 'Bureaucratic Politics', authorIds: ['w'], language: 'en', firstPublished: '1948', identifier: '9787010268156' };
  p.content.colophon.rights.publicationType = 'critical-edition';
  p.content.colophon.language2 = 'en';
  return p;
}

describe('ONIX 3.0 XSD 驗證', () => {
  it('範例書稿通過', async () => {
    expect(await validate(onix([createProject('sample')], 'Publisher'))).toEqual([]);
  }, 30_000);

  it('多角色、機構、識別碼、叢書、原著、版本類型、雙語都通過', async () => {
    const xml = onix([rich()], 'Publisher');
    expect(xml).toContain('<NameIDType>16</NameIDType>');
    expect(xml).toContain('<NameIDType>21</NameIDType>');
    expect(xml).toContain('<CorporateName>某研究所</CorporateName>');
    expect(xml).toContain('<EditionType>CRI</EditionType>');
    expect(xml).toContain('<LanguageRole>02</LanguageRole>');
    // 責任編輯沒有 ONIX 對應代碼，不輸出
    expect(xml).not.toContain('責編');
    expect(await validate(xml)).toEqual([]);
  }, 30_000);

  it('全套產品（多冊）通過', async () => {
    const p = rich();
    p.volumes.push(createVolume(p.volumes[0]!.spec, '下冊'));
    p.volumes[1]!.isbn = '978-7-01-026816-3';
    p.set = { ...defaultBookSet(), isbn: '978-7-01-026817-0', price: 'HKD 300', currency: 'HKD', autoPrice: false };
    expect(await validate(onix([p], 'Publisher'))).toEqual([]);
  }, 30_000);
});

it('驗證器確實會拒絕官方代碼表以外的代碼', async () => {
  const xml = onix([createProject('sample')], 'Publisher').replace(/<ContributorRole>A0\d<\/ContributorRole>/, '<ContributorRole>A00</ContributorRole>');
  expect(xml).toContain('A00');
  expect((await validate(xml)).length).toBeGreaterThan(0);
}, 30_000);

/** 系統內建的 ONIX 代碼逐一對照官方代碼表（Issue 75），不得虛構。 */
describe('ONIX 代碼對照官方代碼表', () => {
  const lists = preload[0]!.contents;
  const codes = (n: number) => {
    const m = new RegExp(`<xs:simpleType name="List${n}">([\\s\\S]*?)</xs:simpleType>`).exec(lists);
    return new Set([...(m?.[1] ?? '').matchAll(/<xs:enumeration value="([^"]+)"/g)].map((x) => x[1]!));
  };
  it('角色（List 17）', async () => {
    const { ROLES, ONIX_LIST_17 } = await import('../src/core/roles');
    const list17 = codes(17);
    expect(list17.size).toBeGreaterThan(100);
    for (const [id, def] of Object.entries(ROLES)) for (const code of def.onix) expect(list17.has(code), id + ' ' + code).toBe(true);
    for (const code of ONIX_LIST_17) expect(list17.has(code), code).toBe(true);
  });
  it('語言（List 74）與版本類型（List 21）', async () => {
    const { ALL_LANGUAGES, LANGUAGES } = await import('../src/core/languages');
    const { EDITION_TYPES } = await import('../src/core/metadata');
    const list74 = codes(74);
    for (const tag of ALL_LANGUAGES) expect(list74.has(LANGUAGES[tag].onix), tag).toBe(true);
    const list21 = codes(21);
    for (const t of Object.values(EDITION_TYPES).flat()) expect(list21.has(t), t).toBe(true);
    expect(list21.has('BLL')).toBe(true);
    expect(codes(44).has('16') && codes(44).has('21')).toBe(true);
  });
});

it('independent PDF and EPUB identifiers pass official ONIX XSD', async () => {
  const p=rich();
  p.volumes[0]!.epubIsbn='9787010268163';
  p.volumes[0]!.pdfIsbn='9787010268170';
  const xml=onix([p],'Publisher');
  expect(xml).toContain('<ProductFormDetail>E101</ProductFormDetail>');
  expect(xml).toContain('<ProductFormDetail>E107</ProductFormDetail>');
  expect(await validate(xml)).toEqual([]);
},30_000);
