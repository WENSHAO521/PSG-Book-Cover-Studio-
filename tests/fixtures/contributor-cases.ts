/**
 * PSG Contributor & Rights 1.0 標準測試出版案例 A–J（規格 §二十二）。
 * 只供測試使用，不寫入書庫；權利設定是測試資料，不是法律結論。
 */
import type { Contributor } from '../../src/core/contributors';
import { createProject, createVolume } from '../../src/core/project';
import { emptyOriginalWork, emptyRightsRecord, type RightsRecord } from '../../src/core/rights';
import type { Project } from '../../src/core/types';

const person = (id: string, name: string, roles: Contributor['roles'], extra: Partial<Contributor> = {}): Contributor => ({ id, kind: 'person', name, bio: '', roles, ...extra });
const confirmed = (r: RightsRecord): RightsRecord => ({ ...r, confirmed: true });

function base(script: 'sc' | 'tc' = 'tc'): Project {
  const p = createProject('sample', undefined, undefined, script);
  p.content.titleConnector = '';
  p.content.titleLine2 = '';
  p.content.subtitle = '';
  p.content.colophon.jurisdiction = 'HK';
  p.content.colophon.date = '2027.1';
  p.content.colophon.rights.publisher = '全景學術集團有限公司';
  return p;
}

/** 案例 A：普通單作者專著，標準著作權聲明。 */
export function caseA(): Project {
  const p = base();
  p.content.titleLine1 = '城市治理導論';
  p.content.contributors = [person('a1', '陳立言', [{ role: 'author' }], { bio: '陳立言，政治學者。' })];
  Object.assign(p.content.colophon.rights, { mode: 'reserved', workHolder: '陳立言', workYear: '2027', workConfirmed: true });
  return p;
}

/** 案例 B：多人編著，相同角色合併署名。 */
export function caseB(): Project {
  const p = base();
  p.content.titleLine1 = '區域發展比較研究';
  p.content.contributors = ['甲一', '乙二', '丙三'].map((n, i) => person('b' + i, n, [{ role: 'compiler-author' }]));
  return p;
}

/** 案例 C：主編論文集，主編、副主編、各章作者（篇章責任者不進整書署名）。 */
export function caseC(): Project {
  const p = base();
  p.content.titleLine1 = '公共政策論文集';
  p.content.contributors = [
    person('c1', '林主編', [{ role: 'chief-editor' }]),
    person('c2', '何副編', [{ role: 'deputy-editor' }]),
    person('c3', '章作者', [{ role: 'author' }], { chapters: ['ch-1'] }),
  ];
  return p;
}

/** 案例 D：翻譯著作，原著作者、譯者、譯註者，原著與翻譯權利分離。 */
export function caseD(): Project {
  const p = base();
  p.content.titleLine1 = '國家的視角';
  p.content.contributors = [
    person('d1', 'James C. Scott', [{ role: 'original-author' }], { nameLang: 'en', family: 'Scott', given: 'James C.', names: { 'zh-Hant': { display: '詹姆斯・斯科特' } } }),
    person('d2', '王譯者', [{ role: 'translator' }]),
    person('d3', '李註者', [{ role: 'translator-annotator' }]),
  ];
  p.content.original = { ...emptyOriginalWork(), title: 'Seeing Like a State', authorIds: ['d1'], language: 'en', firstPublished: '1998', publisher: 'Yale University Press', firstPublishedConfirmed: true };
  Object.assign(p.content.colophon.rights, {
    mode: 'records', publicationType: 'translation',
    records: [
      confirmed({ ...emptyRightsRecord('r1', 'original-work'), contributorIds: ['d1'], status: 'licensed', holder: 'Yale University Press', year: '1998', basis: '中文翻譯版權授權合約 2026-001', grant: 'exclusive' }),
      confirmed({ ...emptyRightsRecord('r2', 'translation'), contributorIds: ['d2'], status: 'copyright', holder: '王譯者', year: '2027' }),
    ],
  });
  p.content.colophon.layout.typeTemplate = 'translation';
  return p;
}

/** 案例 E：學術經典整理重刊（中國官僚政治研究）。原著公有領域按測試法域設定，僅為測試資料。 */
export function caseE(): Project {
  const p = base();
  p.content.titleLine1 = '中國官僚政治研究';
  p.content.contributors = [
    person('e1', '王亞南', [{ role: 'original-author' }], { nameLang: 'zh-Hant', born: '1901', died: '1969', names: { 'zh-Hans': { display: '王亚南' }, en: { display: 'Wang Yanan' }, ja: { display: '王亜南' }, ko: { display: '왕야난' }, de: { display: 'Wang Yanan' }, fr: { display: 'Wang Yanan' } } }),
    person('e2', '宋成文', [{ role: 'collator' }, { role: 'introduction' }], { nameLang: 'zh-Hant', names: { 'zh-Hans': { display: '宋成文' }, en: { display: 'Song Chengwen' }, ja: { display: '宋成文' }, ko: { display: '쑹청원' }, de: { display: 'Song Chengwen' }, fr: { display: 'Song Chengwen' } } }),
  ];
  p.content.original = { ...emptyOriginalWork(), title: '中國官僚政治研究', authorIds: ['e1'], language: 'zh-Hant', firstPublished: '1948', publisher: '時代文化出版社', place: '上海', editionYear: '2027' };
  Object.assign(p.content.colophon.rights, {
    mode: 'records', publicationType: 'pd-reprint',
    records: [
      confirmed({ ...emptyRightsRecord('e-r1', 'original-work'), contributorIds: ['e1'], status: 'public-domain', jurisdiction: 'HK', basis: '測試資料：作者 1969 年逝世，按測試法域保護期屆滿' }),
      confirmed({ ...emptyRightsRecord('e-r2', 'introduction'), contributorIds: ['e2'], status: 'copyright', holder: '宋成文', year: '2027' }),
      confirmed({ ...emptyRightsRecord('e-r3', 'editorial'), contributorIds: ['e2'], status: 'copyright', holder: '宋成文', year: '2027' }),
      confirmed({ ...emptyRightsRecord('e-r4', 'typography'), status: 'copyright', holder: '全景學術集團有限公司', year: '2027' }),
    ],
  });
  p.content.colophon.layout.typeTemplate = 'classic-reprint';
  return p;
}

/** 案例 F：開放獲取，CC 授權正文與第三方保留權利材料並存。 */
export function caseF(): Project {
  const p = base();
  p.content.titleLine1 = '開放科學與學術傳播';
  p.content.contributors = [person('f1', '周開放', [{ role: 'author' }])];
  Object.assign(p.content.colophon.rights, {
    mode: 'records', publicationType: 'open-access',
    records: [
      confirmed({ ...emptyRightsRecord('f-r1', 'original-work'), status: 'cc', licence: 'BY', holder: '周開放', year: '2027' }),
      confirmed({ ...emptyRightsRecord('f-r2', 'third-party'), scopeNote: '第五章圖 5.1', status: 'third-party-reserved', holder: '某博物館', year: '2020' }),
    ],
  });
  return p;
}

/** 案例 G：多語言著作——同一份資料，切換書籍語言。 */
export function caseG(): Project {
  return caseE();
}

/** 案例 H：機構著作，研究機構為著者，個人擔任主編及編輯。 */
export function caseH(): Project {
  const p = base();
  p.content.titleLine1 = '年度發展報告';
  p.content.contributors = [
    { id: 'h1', kind: 'organization', name: '全景發展研究院', bio: '', roles: [{ role: 'corporate-author' }] },
    person('h2', '趙主編', [{ role: 'chief-editor' }]),
    person('h3', '錢編輯', [{ role: 'editor' }]),
  ];
  return p;
}

/** 案例 I：多卷本，不同分冊有不同貢獻者，套書保留總主編。 */
export function caseI(): Project {
  const p = base();
  p.content.titleLine1 = '中國經濟史';
  p.volumes[0]!.label = '上冊';
  p.volumes.push(createVolume(p.volumes[0]!.spec, '下冊'));
  const [v1, v2] = p.volumes.map((v) => v.id);
  p.content.contributors = [
    person('i1', '總主編', [{ role: 'series-editor' }]),
    person('i2', '上冊作者', [{ role: 'author' }], { volumes: [v1!] }),
    person('i3', '下冊作者', [{ role: 'author' }], { volumes: [v2!] }),
  ];
  return p;
}

/** 案例 J：舊版資料（Author[]＋authorRole＋舊版權設定），遷移前的原始 JSON。 */
export function caseJLegacy(): Record<string, unknown> {
  const p = createProject('sample', undefined, undefined, 'sc');
  const json = JSON.parse(JSON.stringify(p)) as Record<string, unknown> & { content: Record<string, unknown> };
  delete json.dataVersion;
  delete json.content.contributors;
  delete json.content.credits;
  json.content.authors = [
    { id: 'old-1', name: '宋成文', bio: '宋成文，学者。' },
    { id: 'old-2', name: '吴梦舟', bio: '' },
    { id: 'old-3', name: '王昕萌', bio: '简介三' },
  ];
  json.content.authorRole = '等编著';
  const col = json.content.colophon as { rights: Record<string, unknown> };
  Object.assign(col.rights, { mode: 'reserved', workHolder: '宋成文', workYear: '2026', workConfirmed: false });
  return json;
}
