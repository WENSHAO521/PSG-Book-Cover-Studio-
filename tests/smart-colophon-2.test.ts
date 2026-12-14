import { describe, expect, it } from 'vitest';
import { colophonText } from '../src/core/colophon';
import { defaultBookSet } from '../src/core/bookset';
import { COLOPHON_TYPE_TEMPLATES, colophonTerms } from '../src/core/colophonTerms';
import { effectiveTypeStyle, recommendPublicationType, recommendTypeStyle, TYPE_STYLE_RULES } from '../src/core/colophonStyles';
import { complianceReport, formalOutputErrors, isbnCompliance, rightsCompliance } from '../src/core/compliance';
import { isbnAssignmentStatus, isbnGroup, isbnUses, type IsbnAssignment } from '../src/core/isbn';
import { applyLegalVocabulary, hasTypographicRight } from '../src/core/jurisdictionLaw';
import { CORE_LANGUAGES } from '../src/core/languages';
import { createVolume, parseProject, serializeProject } from '../src/core/project';
import { emptyRightsRecord, normalizePublicationType, reservedSentence, rightsConflicts, rightsStatements, type RightsRecord } from '../src/core/rights';
import { CURRENT_DATA_VERSION } from '../src/core/migrations';
import { marketsOf, parseRegions } from '../src/core/rightsRegions';
import { applySmartRights, smartRightsProposals, staleRightsRecords } from '../src/core/smartRights';
import type { Project } from '../src/core/types';
import { caseA, caseD, caseE, caseF } from './fixtures/contributor-cases';

/** 智能版權頁 2.0 驗收案例。權利設定是測試資料，不是法律結論。 */

let n = 0;
const nid = () => 'r2-' + ++n;
const rec = (scope: RightsRecord['scope'], extra: Partial<RightsRecord> = {}): RightsRecord => ({ ...emptyRightsRecord(nid(), scope), confirmed: true, ...extra });
const assign = (p: Project): Project => {
  p.content.colophon.isbnRecords = isbnUses(p).map((u): IsbnAssignment => ({
    isbn: u.digits, product: u.product, ...(u.volumeId ? { volumeId: u.volumeId } : {}), agency: '測試編配機構', registrant: p.content.colophon.rights.publisher, title: '', date: '2026-11-20', evidence: '', confirmed: true,
  }));
  return p;
};
const errors = (p: Project, m: 'print' | 'epub' = 'print') => formalOutputErrors(p, m);
const smart = (p: Project) => {
  const out = applySmartRights(p.content.colophon.rights.records ?? [], smartRightsProposals(p), 'sync', nid);
  p.content.colophon.rights.records = out.records;
  return out;
};

/** 《中國官僚政治研究——2027年校勘整理本》：校勘整理、跨法域發行。 */
function bureaucracy(markets = 'HK, CN'): Project {
  const p = caseE();
  p.content.subtitle = '2027年校勘整理本';
  p.content.colophon.rights.publicationType = 'critical-edition';
  p.content.colophon.rights.records = [];
  p.content.colophon.distributionMarkets = markets;
  p.content.original!.baseText = '1948年時代文化出版社初版';
  p.content.original!.collated = '1981年中國社會科學出版社版';
  p.content.original!.edition = '1948年初版';
  p.content.original!.history = [{ year: '1948', label: '', publisher: '時代文化出版社' }, { year: '1981', label: '新版', publisher: '中國社會科學出版社' }];
  p.content.colophon.layout.typeTemplate = 'critical-edition';
  return assign(p);
}
const pd = (region: string) => ({ status: 'public-domain' as const, jurisdiction: region, basis: '測試資料：作者 1969 年逝世，保護期屆滿', pdBasis: 'term-expired' as const, verified: '2026-11-30' });

describe('驗收案例 5：《中國官僚政治研究》2027 年校勘整理本（公有領域校勘整理）', () => {
  it('智能配置：每個發行地區各一筆待確認的原著紀錄，新增內容不限法域，排印編排只在香港', () => {
    const p = bureaucracy('HK, CN, US');
    expect(smart(p).added).toBe(6);
    const recs = p.content.colophon.rights.records!;
    const originals = recs.filter((r) => r.scope === 'original-work');
    expect(originals.map((r) => r.jurisdiction)).toEqual(['HK', 'CN', 'US']);
    expect(originals.every((r) => r.status === 'pending' && !r.confirmed && !r.holder)).toBe(true);
    expect(recs.find((r) => r.scope === 'editorial')).toMatchObject({ holder: '宋成文', jurisdiction: '' });
    expect(recs.find((r) => r.scope === 'typography')).toMatchObject({ jurisdiction: 'HK', medium: 'print' });
    // 公有領域永不自動判定：待確認紀錄阻擋輸出
    expect(errors(p).join()).toContain('逐筆確認');
  });

  it('香港、內地公有領域、美國未記錄 → 阻擋；不在美國發行即可輸出', () => {
    const p = bureaucracy('HK, CN, US');
    p.content.colophon.rights.records = [
      rec('original-work', { ...pd('HK'), contributorIds: ['e1'] }), rec('original-work', { ...pd('CN'), contributorIds: ['e1'] }),
      rec('editorial', { status: 'copyright', holder: '宋成文', year: '2027' }), rec('introduction', { status: 'copyright', holder: '宋成文', year: '2027' }),
      rec('typography', { status: 'copyright', holder: '全景學術集團有限公司', year: '2027', jurisdiction: 'HK', medium: 'print' }),
    ];
    expect(errors(p).some((e) => e.includes('原著在發行地區「美國」'))).toBe(true);
    p.content.colophon.distributionMarkets = 'HK, CN';
    expect(errors(p)).toEqual([]);
    const notice = colophonText(p).notice;
    expect(notice).toContain('在中國香港、中國內地屬公有領域');
    expect(notice).toContain('新增原創內容版權（學術整理內容、原創學術導讀） © 2027 宋成文');
    expect(notice).toContain('不及於原著文本');
    expect(notice).toContain('排印編排版權 © 2027 全景學術集團有限公司');
    expect(notice).toContain('出版者不對公有領域原著主張版權');
    expect(notice).toContain('《版權條例》（第528章）准許（包括公平處理）');
    expect(notice).not.toMatch(/©[^\n]*王亞南/);
    expect(notice).not.toContain('著作權');
    // 次序：原著狀態 → 新增內容 → 獨創性限定 → 排印編排 → 不主張 → 保留權利
    const order = ['原著權利狀態', '新增原創內容', '不及於原著文本', '排印編排', '不對公有領域', '公有領域內容及另有授權'].map((x) => notice.indexOf(x));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('版權頁：原著書名、初版版次、初版歷史、本版年份不重複；底本與參校版本保留', () => {
    const p = bureaucracy();
    p.content.colophon.layout.detail = 'detailed';
    const rows = Object.fromEntries(colophonText(p).rows);
    expect(rows['原著書名']).toBeUndefined();
    expect(rows['原著版次']).toBeUndefined();
    expect(rows['本版年份']).toBeUndefined();
    expect(rows['整理底本']).toBe('1948年時代文化出版社初版');
    expect(rows['參校版本']).toBe('1981年中國社會科學出版社版');
    expect(rows['版本記錄']).toBe('1981年中國社會科學出版社新版');
    expect(rows['出版類型']).toBe('校勘整理本');
  });

  it('缺學術整理紀錄 → 阻擋（校勘整理本必須記錄整理成果的權利）', () => {
    const p = bureaucracy('HK');
    p.content.colophon.rights.records = [rec('original-work', pd('HK'))];
    expect(errors(p).join()).toContain('缺少「學術整理內容」');
  });

  it('七種正式語言都產生聲明，香港用語只用於中文', () => {
    const p = bureaucracy('HK');
    p.content.colophon.rights.records = [rec('original-work', pd('HK')), rec('editorial', { status: 'copyright', holder: '宋成文', year: '2027' })];
    for (const lang of CORE_LANGUAGES) {
      p.content.colophon.language = lang;
      p.content.colophon.followBook = false;
      const t = colophonText(p).notice;
      expect(t, lang).toContain('2027');
      expect(t, lang).toContain(applyLegalVocabulary(colophonTerms(lang).sentences.editorialOriginality, lang, 'HK'));
    }
  });
});

describe('驗收案例 1：原創專著', () => {
  it('依權利紀錄生成，香港出版：版權用語、法律例外、排印編排', () => {
    const p = assign(caseA());
    Object.assign(p.content.colophon.rights, { mode: 'records', publicationType: 'original', records: [] });
    smart(p);
    p.content.colophon.rights.records = p.content.colophon.rights.records!.map((r) => ({ ...r, confirmed: true }));
    expect(errors(p)).toEqual([]);
    const t = colophonText(p).notice;
    expect(t).toContain('作品版權 © 2027 陳立言');
    expect(t).toContain('版權所有。除《版權條例》（第528章）准許（包括公平處理）或現有許可授權的使用外');
  });

  it('原創著作標為公有領域 → 阻擋', () => {
    const p = assign(caseA());
    Object.assign(p.content.colophon.rights, { mode: 'records', publicationType: 'original', records: [rec('original-work', pd('HK'))] });
    expect(errors(p).join()).toContain('原創著作的正文不應標為公有領域');
  });

  it('美國出版：不建立也不允許排印編排權利紀錄', () => {
    const p = assign(caseA());
    p.content.colophon.jurisdiction = 'US';
    Object.assign(p.content.colophon.rights, { mode: 'records', publicationType: 'original', records: [] });
    smart(p);
    expect(p.content.colophon.rights.records!.some((r) => r.scope === 'typography')).toBe(false);
    p.content.colophon.rights.records!.push(rec('typography', { status: 'copyright', holder: '出版者', year: '2027', medium: 'print' }));
    p.content.colophon.rights.records = p.content.colophon.rights.records!.map((r) => ({ ...r, confirmed: true }));
    expect(errors(p).join()).toContain('沒有排印編排');
    expect(errors(p, 'epub').join()).not.toContain('沒有排印編排');
    expect(colophonText(p).notice).toContain('《美國法典》第17編第107條');
  });
});

describe('驗收案例 2：公有領域原著重刊（跨法域）', () => {
  it('原著在香港公有領域、在美國經授權使用：各自註明地區，不構成衝突', () => {
    const p = assign(caseE());
    p.content.colophon.distributionMarkets = 'HK, US';
    p.content.colophon.rights.records = [
      rec('original-work', pd('HK')),
      rec('original-work', { status: 'licensed', holder: '某權利繼承人', basis: '授權合約 2026-07', jurisdiction: 'US' }),
      rec('introduction', { status: 'copyright', holder: '宋成文', year: '2027' }),
    ];
    expect(rightsConflicts(p.content.colophon.rights.records)).toEqual([]);
    expect(errors(p)).toEqual([]);
    const t = colophonText(p).notice;
    expect(t).toContain('在中國香港屬公有領域');
    expect(t).toContain('經某權利繼承人授權使用（適用於美國）');
  });

  it('授權已屆滿 → 阻擋；只授權紙本 → EPUB 阻擋', () => {
    const p = assign(caseE());
    p.content.colophon.distributionMarkets = 'HK, US';
    const us = rec('original-work', { status: 'licensed', holder: '某權利繼承人', basis: '合約', jurisdiction: 'US', end: '2020-12-31' });
    p.content.colophon.rights.records = [rec('original-work', pd('HK')), us];
    expect(errors(p).join()).toContain('授權已於 2020-12-31 屆滿');
    Object.assign(us, { end: '', medium: 'print' });
    expect(errors(p)).toEqual([]);
    expect(errors(p, 'epub').join()).toContain('原著在發行地區「美國」');
  });

  it('舊出版類型 pd-reprint 安全遷移為「原著重刊」，已確認的紀錄保持已確認', () => {
    const p = caseE();
    const json = JSON.parse(serializeProject(p)) as { project: { content: { colophon: { rights: { publicationType: string } } } } };
    json.project.content.colophon.rights.publicationType = 'pd-reprint';
    const back = parseProject(JSON.stringify(json));
    expect(back.content.colophon.rights.publicationType).toBe('reprint');
    expect(back.dataVersion).toBe(CURRENT_DATA_VERSION);
    expect(CURRENT_DATA_VERSION).toBeGreaterThanOrEqual(2);
    expect(back.content.colophon.rights.records!.every((r) => r.confirmed)).toBe(true);
    expect(normalizePublicationType('pd-reprint')).toBe('reprint');
  });
});

describe('驗收案例 3、4：學術校註本與翻譯著作', () => {
  it('學術校註本須有原創學術註釋紀錄；有註者角色時提示', () => {
    const p = assign(caseE());
    p.content.contributors[1]!.roles = [{ role: 'annotator' }];
    p.content.colophon.rights.publicationType = 'annotated';
    p.content.colophon.rights.records = [rec('original-work', pd('HK'))];
    expect(errors(p).join()).toContain('缺少「原創學術註釋」');
    expect(recommendPublicationType(p)).toBe('annotated');
    expect(recommendTypeStyle(p)).toBe('annotated');
  });

  it('翻譯著作：缺翻譯紀錄阻擋；原著標為受保護時提示改為經授權使用', () => {
    const p = assign(caseD());
    expect(errors(p)).toEqual([]);
    p.content.colophon.rights.records = p.content.colophon.rights.records!.filter((r) => r.scope !== 'translation');
    expect(errors(p).join()).toContain('缺少「翻譯作品」');
    const q = assign(caseD());
    q.content.colophon.rights.records![0] = { ...q.content.colophon.rights.records![0]!, status: 'copyright' };
    expect(rightsCompliance(q).some((x) => x.level === 'warn' && x.message.includes('經授權使用'))).toBe(true);
  });

  it('翻譯樣式：原版資訊排在署名前，原著作者排在譯者前', () => {
    const p = assign(caseD());
    const keys = colophonText(p).rows.map(([k]) => k);
    expect(keys.indexOf('原著書名')).toBeLessThan(keys.findIndex((k) => k.includes('譯')));
    expect(keys).toContain('原著語言');
  });
});

describe('驗收案例 6：開放獲取著作', () => {
  it('須至少一筆 CC 紀錄；CC 聲明只及於所列範圍', () => {
    const p = assign(caseF());
    expect(errors(p)).toEqual([]);
    expect(colophonText(p).notice).toContain('此授權不適用於本書其他部分');
    p.content.colophon.rights.records = p.content.colophon.rights.records!.map((r) => (r.status === 'cc' ? { ...r, status: 'copyright' as const } : r));
    expect(errors(p).join()).toContain('Creative Commons');
    expect(recommendTypeStyle(caseF())).toBe('open-access');
  });
});

describe('驗收案例 7：跨法域權利衝突判定', () => {
  const base = { holder: 'X', year: '2027' };
  it('同一範圍：地區不同不衝突，地區重疊才衝突', () => {
    expect(rightsConflicts([rec('original-work', pd('HK')), rec('original-work', { status: 'copyright', ...base, jurisdiction: 'US' })])).toEqual([]);
    expect(rightsConflicts([rec('original-work', pd('HK')), rec('original-work', { status: 'copyright', ...base, jurisdiction: 'HK, US' })])[0]).toContain('HK');
    // 未限定地區與任何地區重疊
    expect(rightsConflicts([rec('original-work', pd('HK')), rec('original-work', { status: 'copyright', ...base })])).toHaveLength(1);
  });
  it('媒介、期限不重疊不衝突', () => {
    expect(rightsConflicts([rec('translation', { status: 'copyright', ...base, medium: 'print' }), rec('translation', { status: 'cc', ...base, medium: 'epub' })])).toEqual([]);
    expect(rightsConflicts([rec('translation', { status: 'licensed', holder: 'A', basis: 'x', grant: 'exclusive', end: '2025-12-31' }), rec('translation', { status: 'licensed', holder: 'B', basis: 'y', grant: 'exclusive', start: '2026-01-01' })])).toEqual([]);
    expect(rightsConflicts([rec('translation', { status: 'licensed', holder: 'A', basis: 'x', grant: 'exclusive' }), rec('translation', { status: 'licensed', holder: 'B', basis: 'y', grant: 'exclusive' })])).toHaveLength(1);
  });
  it('公有領域不得寫「全球」，必須列明法域', () => {
    const p = assign(caseE());
    p.content.colophon.rights.records = [rec('original-work', { ...pd('全球') })];
    expect(errors(p).join()).toMatch(/逐筆確認|全球/);
  });
  it('地區解析：代碼、中英文名稱、空白分隔', () => {
    expect(parseRegions('HK, 中國內地、the United States').ids).toEqual(['HK', 'CN', 'US']);
    expect(parseRegions('HK CN').ids).toEqual(['HK', 'CN']);
    expect(parseRegions('Hong Kong, China').ids).toEqual(['HK']);
    expect(parseRegions('worldwide').worldwide).toBe(true);
    expect(marketsOf({ distributionMarkets: '', jurisdiction: 'HK' })).toEqual(['HK']);
  });
});

describe('ISBN：格式有效與正式獲配', () => {
  it('格式有效但未確認獲配 → 阻擋正式輸出（舊版相容法域只提示）', () => {
    const p = caseA();
    p.volumes[0]!.isbn = '978-962-000-000-3';
    expect(isbnCompliance(p)[0]).toMatchObject({ level: 'error' });
    expect(isbnAssignmentStatus(undefined, isbnUses(p)[0]!)).toBe('format-valid');
    p.content.colophon.jurisdiction = 'legacy';
    expect(isbnCompliance(p)[0]).toMatchObject({ level: 'warn' });
  });
  it('確認獲配後：登記出版者、登記書名不同只提示；用途不符阻擋；重複阻擋', () => {
    const p = caseA();
    p.volumes[0]!.isbn = '978-962-000-000-3';
    assign(p);
    expect(isbnCompliance(p).filter((x) => x.level === 'error')).toEqual([]);
    p.content.colophon.isbnRecords![0]!.registrant = '另一出版社';
    p.content.colophon.isbnRecords![0]!.title = '另一本書';
    expect(isbnCompliance(p).filter((x) => x.level === 'warn')).toHaveLength(2);
    p.content.colophon.isbnRecords![0]!.product = 'epub';
    expect(isbnCompliance(p).some((x) => x.level === 'error' && x.message.includes('不符'))).toBe(true);
    p.volumes[0]!.epubIsbn = '978-962-000-000-3';
    expect(isbnCompliance(p).some((x) => x.message.includes('同時用於'))).toBe(true);
  });
  it('只輸出某一冊時只檢查該冊書號', () => {
    const p = caseA();
    p.volumes[0]!.isbn = '978-962-000-000-3';
    assign(p);
    p.volumes.push({ ...createVolume(p.volumes[0]!.spec, '下冊'), isbn: '978-988-000-000-3' });
    expect(formalOutputErrors(p, 'print', 0)).toEqual([]);
    expect(formalOutputErrors(p, 'print', 1).join()).toContain('尚未確認正式獲配');
  });
  it('組區提示', () => {
    expect(isbnGroup('9789620000003')).toMatchObject({ region: 'HK', agency: '香港公共圖書館書刊註冊組' });
    expect(isbnGroup('9787010268156')?.region).toBe('CN');
    expect(isbnGroup('9786260000000')?.region).toBe('TW');
  });
});

describe('專業版權聲明與法域用語', () => {
  it('所有保留權利聲明（含限定範圍版本）都保留法律准許的使用例外', () => {
    for (const lang of CORE_LANGUAGES) {
      const s = colophonTerms(lang).sentences;
      expect(s.reserved, lang).toContain(s.lawPhrase);
      expect(s.reservedScoped, lang).toContain(s.lawPhrase);
    }
    expect(reservedSentence('ja', 'JP', true)).toContain('著作権法');
    expect(reservedSentence('de', 'DE', false)).toContain('§§ 44a ff. UrhG');
    expect(reservedSentence('en', 'GB', false)).toContain('Copyright, Designs and Patents Act 1988');
    // 沒有收錄條文的法域沿用一般說法
    expect(reservedSentence('zh-Hant', 'MO', false)).toBe(colophonTerms('zh-Hant').sentences.reserved);
  });
  it('香港稱「版權」；台灣、內地稱「著作權」；舊版相容資料不改', () => {
    expect(applyLegalVocabulary('作品著作權 ©', 'zh-Hant', 'HK')).toBe('作品版權 ©');
    expect(applyLegalVocabulary('作品著作權 ©', 'zh-Hant', 'TW')).toBe('作品著作權 ©');
    expect(hasTypographicRight('HK') && hasTypographicRight('GB') && hasTypographicRight('CN')).toBe(true);
    expect(hasTypographicRight('US') || hasTypographicRight('TW')).toBe(false);
    const p = caseA();
    p.content.colophon.jurisdiction = 'legacy';
    expect(colophonText(p).notice).toContain(colophonTerms('zh-Hant').sentences.reserved);
  });
  it('自訂公開聲明不套用法域用語', () => {
    const out = rightsStatements([rec('original-work', { status: 'copyright', holder: 'X', year: '2027', publicText: { 'zh-Hant': '本書著作權歸 X 所有。' } })], { lang: 'zh-Hant', medium: 'print', draft: false, jurisdiction: 'HK' });
    expect(out).toContain('本書著作權歸 X 所有。');
  });
});

describe('出版類型樣式與智能推薦', () => {
  it('11 款樣式都有獨立規則', () => {
    expect(Object.keys(TYPE_STYLE_RULES).sort()).toEqual(COLOPHON_TYPE_TEMPLATES.map((t) => t.id).sort());
    const signature = (id: keyof typeof TYPE_STYLE_RULES) => JSON.stringify({ ...TYPE_STYLE_RULES[id], id: '' });
    expect(new Set(COLOPHON_TYPE_TEMPLATES.map((t) => signature(t.id))).size).toBe(COLOPHON_TYPE_TEMPLATES.length);
  });
  it('樣式未指定時自動推薦；手動指定後固定', () => {
    const p = caseE();
    delete p.content.colophon.layout.typeTemplate;
    expect(effectiveTypeStyle(p)).toEqual({ id: 'classic-reprint', auto: true });
    p.content.colophon.rights.publicationType = 'critical-edition';
    expect(effectiveTypeStyle(p).id).toBe('critical-edition');
    p.content.colophon.layout.typeTemplate = 'monograph';
    expect(effectiveTypeStyle(p)).toEqual({ id: 'monograph', auto: false });
  });
  it('多卷本樣式：全套書號排在分冊書號前', () => {
    const p = caseA();
    p.volumes[0]!.isbn = '978-962-000-000-3';
    p.volumes.push(createVolume(p.volumes[0]!.spec, '下冊'));
    p.set = { ...defaultBookSet(), enabled: true, colophon: true, isbn: '978-988-000-000-3', autoPrice: false, price: 'HKD 300' };
    expect(recommendTypeStyle(p)).toBe('multivolume');
    const keys = colophonText(p).rows.map(([k]) => k);
    expect(keys.indexOf('全套書號')).toBeLessThan(keys.indexOf('書號'));
  });
  it('可能已不適用的舊紀錄只提示，不刪除、不改動', () => {
    const p = bureaucracy('HK');
    smart(p);
    p.content.contributors = p.content.contributors.filter((c) => c.id !== 'e2');
    const before = JSON.stringify(p.content.colophon.rights.records);
    const stale = staleRightsRecords(p.content.colophon.rights.records!, smartRightsProposals(p), 'HK');
    expect(stale.length).toBe(2);
    expect(JSON.stringify(p.content.colophon.rights.records)).toBe(before);
    expect(complianceReport(p).some((x) => x.message.includes('不再需要'))).toBe(true);
  });
});

describe('Codex 審查修正', () => {
  it('排印編排紀錄標為「不適用」後不再阻擋輸出', () => {
    const p = assign(caseA());
    p.content.colophon.jurisdiction = 'HK';
    Object.assign(p.content.colophon.rights, { mode: 'records', publicationType: 'original', records: [] });
    smart(p);
    p.content.colophon.rights.records = p.content.colophon.rights.records!.map((r) => ({ ...r, confirmed: true, holder: r.holder || '出版者', year: r.year || '2027', status: r.status === 'pending' ? 'copyright' as const : r.status }));
    p.content.colophon.jurisdiction = 'US';
    expect(errors(p).join()).toContain('版式設計');
    p.content.colophon.rights.records = p.content.colophon.rights.records!.map((r) => (r.scope === 'typography' ? { ...r, status: 'not-applicable' as const } : r));
    expect(errors(p).join()).not.toContain('版式設計');
  });

  it('獨家授權以授權地區判斷重疊：香港、內地各自獨家授權不衝突', () => {
    const lic = (holder: string, territory: string) => rec('translation', { status: 'licensed', holder, basis: 'x', grant: 'exclusive', territory });
    expect(rightsConflicts([lic('A', 'HK'), lic('B', 'CN')])).toEqual([]);
    expect(rightsConflicts([lic('A', 'HK'), lic('B', 'HK, CN')])).toHaveLength(1);
  });

  it('香港用語不改使用者填寫的權利人與原著資料', () => {
    const p = assign(caseA());
    p.content.colophon.jurisdiction = 'HK';
    Object.assign(p.content.colophon.rights, { mode: 'records', publicationType: 'original', records: [
      rec('original-work', { status: 'copyright', holder: '中華著作權協會', year: '2027', scopeNote: '著作權研究篇' }),
    ] });
    const t = colophonText(p).notice;
    expect(t).toContain('中華著作權協會');
    expect(t).toContain('著作權研究篇');
    expect(t).toContain('版權');
  });

  it('只勾選一個發行地區（不是出版法域）時，原著紀錄建在該地區', () => {
    const p = assign(caseE());
    p.content.colophon.jurisdiction = 'HK';
    p.content.colophon.distributionMarkets = 'US';
    p.content.colophon.rights.records = [];
    smart(p);
    expect(p.content.colophon.rights.records!.filter((r) => r.scope === 'original-work').map((r) => r.jurisdiction)).toEqual(['US']);
  });

  it('同一範圍在不同地區 CC 授權與保留權利並存時，CC 句子註明適用地區', () => {
    const p = assign(caseF());
    p.content.colophon.distributionMarkets = 'HK, US';
    const cc = p.content.colophon.rights.records!.find((r) => r.status === 'cc')!;
    p.content.colophon.rights.records = [
      ...p.content.colophon.rights.records!.map((r) => (r.id === cc.id ? { ...r, jurisdiction: 'HK' } : r)),
      rec(cc.scope, { status: 'copyright', holder: cc.holder || 'X', year: '2027', jurisdiction: 'US', scopeNote: cc.scopeNote }),
    ];
    const line = colophonText(p).notice.split('\n').find((l) => l.includes('知識共享') || l.includes('Creative Commons'))!;
    expect(line).toContain('中國香港');
  });

  it('原著重刊：原著作者未列在署名時，版權頁仍印原著作者', () => {
    const p = assign(caseE());
    p.content.contributors = p.content.contributors.filter((c) => c.id !== 'e1');
    p.content.original = { ...p.content.original!, authorIds: [], authorText: '王亞南' };
    const rows = colophonText(p).rows ?? [];
    expect(JSON.stringify(rows)).toContain('王亞南');
  });
});
