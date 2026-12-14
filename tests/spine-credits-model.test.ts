import { describe, expect, it } from 'vitest';
import { creditLines, parseSpineCredits, roleLabel, spineShowsAll, type Contributor } from '../src/core/contributors';
import { CURRENT_DATA_VERSION, SPINE_CREDITS_VERSION } from '../src/core/migrations';
import { createProject, parseProject, serializeProject } from '../src/core/project';
import { ROLE_IDS, ROLES, roleTerm, type RoleId } from '../src/core/roles';
import type { Project } from '../src/core/types';

const person = (id: string, name: string, role: RoleId, extra: Partial<Contributor> = {}): Contributor => ({ id, kind: 'person', name, bio: '', roles: [{ role }], ...extra });

/** 王亞南 著；宋成文 整理；李導讀 導讀 */
function threeGroups(p: Project): Project {
  p.content.contributors = [person('w', '王亞南', 'author'), person('s', '宋成文', 'collator'), person('l', '李導讀', 'introduction')];
  return p;
}

/** 存成 v2 書稿（書脊設定出現之前）。 */
function asV2(p: Project): string {
  const json = JSON.parse(serializeProject(p)) as { project: { dataVersion: number; content: { credits?: { spine?: unknown } } } };
  json.project.dataVersion = 2;
  if (json.project.content.credits) delete json.project.content.credits.spine;
  return JSON.stringify(json);
}

describe('責任方式（規格 §四）', () => {
  const zhHant: [RoleId, string][] = [
    ['writer', '撰'], ['writer-author', '撰著'], ['editorial-editor', '編輯'], ['anthologist', '選編'], ['emender', '校訂'],
    ['glossator', '箋注'], ['fragment-collector', '輯佚'], ['critical-annotator', '評注'], ['re-reviser', '重訂'], ['enlarger', '增訂'],
    ['supplementary-annotator', '補注'], ['proof-reviewer', '校閱'], ['scholarly-reviewer', '審訂'], ['chief-translator', '主譯'],
    ['interpreter', '解讀'], ['postscript', '跋'],
    // 既有角色
    ['author', '著'], ['co-author', '合著'], ['compiler-author', '編著'], ['collator', '整理'], ['textual-critic', '校勘'],
    ['punctuator', '點校'], ['introduction', '導讀'], ['chief-editor', '主編'], ['deputy-editor', '副主編'], ['translator', '譯'],
  ];
  it.each(zhHant)('%s 的繁體署名用語是「%s」', (id, verb) => {
    expect(roleTerm(id, 'zh-Hant').verb).toBe(verb);
  });
  it('簡體用語', () => {
    expect(roleTerm('glossator', 'zh-Hans').verb).toBe('笺注');
    expect(roleTerm('editorial-editor', 'zh-Hans').verb).toBe('编辑');
    expect(roleTerm('chief-translator', 'zh-Hans').verb).toBe('主译');
  });
  it('每個角色在七種核心語言都有用語', () => {
    for (const id of ROLE_IDS) for (const lang of ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en', 'de', 'fr'] as const) expect(roleTerm(id, lang).missing).toBeUndefined();
  });
  it('不產生「整理著」之類的組合', () => {
    const lines = creditLines([person('s', '宋成文', 'collator')], { placement: 'cover', lang: 'zh-Hant' });
    expect(lines.map((l) => l.text)).toEqual(['宋成文　整理']);
    for (const id of ROLE_IDS) expect(roleLabel({ role: id }, 'zh-Hant')).not.toMatch(/^(整理|導讀|校注|點校)著$/);
  });
  it('ONIX 代碼都在 List 17 之內或留空', () => {
    for (const id of ROLE_IDS) for (const code of ROLES[id].onix) expect(code).toMatch(/^[A-Z]\d\d$/);
  });
});

describe('書脊署名設定的讀檔', () => {
  it('保留合法值、丟棄不認得的值', () => {
    expect(parseSpineCredits({ scope: 'all', arrangement: 'stackH', roleMode: 'shared', rolePos: 'below', order: 'rtl', justify: true, matrixCols: 3, nameGap: 0.4, bogus: 1 }))
      .toEqual({ scope: 'all', arrangement: 'stackH', roleMode: 'shared', rolePos: 'below', order: 'rtl', justify: true, matrixCols: 3, nameGap: 0.4 });
    expect(parseSpineCredits({ arrangement: 'diagonal', scope: 'x', minPt: 'big' })).toBeUndefined();
    expect(parseSpineCredits({ nameScale: 9, matrixCols: 40 })).toEqual({ nameScale: 2, matrixCols: 8 });
    expect(parseSpineCredits({ abbreviate: { mode: 'selected', ids: ['a', 3, 'b'] } })).toEqual({ abbreviate: { mode: 'selected', ids: ['a', 'b'] } });
    expect(parseSpineCredits({ abbreviate: { mode: 'nope' } })).toBeUndefined();
  });
  it('存檔再讀回不變', () => {
    const p = threeGroups(createProject('blank', undefined, undefined, 'tc'));
    p.content.credits = { spine: { arrangement: 'stackH', roleMode: 'shared', abbreviate: { mode: 'first' } } };
    p.content.contributors[0]!.group = '原著';
    p.content.contributors[1]!.spineScale = 0.9;
    const back = parseProject(serializeProject(p));
    expect(back.content.credits?.spine).toEqual(p.content.credits.spine);
    expect(back.content.contributors[0]!.group).toBe('原著');
    expect(back.content.contributors[1]!.spineScale).toBe(0.9);
  });
});

describe('v3 遷移（規格 §十三）', () => {
  it('目前版本是書脊署名版本', () => {
    expect(CURRENT_DATA_VERSION).toBe(SPINE_CREDITS_VERSION);
  });
  it('v2 書稿：書脊只印主要署名，貢獻者資料不變', () => {
    const before = threeGroups(createProject('blank', undefined, undefined, 'tc'));
    const p = parseProject(asV2(before));
    expect(p.dataVersion).toBe(CURRENT_DATA_VERSION);
    expect(p.content.credits?.spine).toEqual({ scope: 'primary' });
    expect(p.content.contributors).toEqual(before.content.contributors);
    const spine = creditLines(p.content.contributors, { placement: 'spine', lang: 'zh-Hant', settings: p.content.credits });
    expect(spine.map((l) => l.text)).toEqual(['王亞南　著']);
  });
  it('重複遷移不重複貢獻者、不改設定', () => {
    const once = parseProject(asV2(threeGroups(createProject('blank', undefined, undefined, 'tc'))));
    const twice = parseProject(serializeProject(once));
    const thrice = parseProject(serializeProject(twice));
    expect(thrice.content.contributors).toEqual(once.content.contributors);
    expect(thrice.content.credits).toEqual(once.content.credits);
  });
  it('v2 書稿已有其他署名設定時一併保留', () => {
    const before = threeGroups(createProject('blank', undefined, undefined, 'tc'));
    before.content.credits = { order: 'roleFirst', hideSecondary: true };
    const p = parseProject(asV2(before));
    expect(p.content.credits).toEqual({ order: 'roleFirst', hideSecondary: true, spine: { scope: 'primary' } });
  });
  it('新書稿：書脊印出全部署名組（整理、導讀不遺失）', () => {
    const p = threeGroups(createProject('blank', undefined, undefined, 'tc'));
    const back = parseProject(serializeProject(p));
    expect(spineShowsAll(back.content.credits)).toBe(true);
    const spine = creditLines(back.content.contributors, { placement: 'spine', lang: 'zh-Hant', settings: back.content.credits });
    expect(spine.map((l) => l.text)).toEqual(['王亞南　著', '宋成文　整理', '李導讀　導讀']);
  });
  it('全部署名時書脊個別開關仍然優先；製作人員不上書脊', () => {
    const cs = [person('w', '王亞南', 'author'), person('s', '宋成文', 'collator', { show: { spine: false } }), person('d', '封面設計', 'cover-designer'), person('c', '只上書脊', 'introduction', { show: { cover: false } })];
    const spine = creditLines(cs, { placement: 'spine', lang: 'zh-Hant' });
    expect(spine.map((l) => l.text)).toEqual(['王亞南　著', '只上書脊　導讀']);
  });
});

describe('署名分組（規格 §5.6）', () => {
  it('同角色可依 group 分成兩組', () => {
    const cs = [person('a', '甲', 'author', { group: '原著' }), person('b', '乙', 'author'), person('c', '丙', 'author', { group: '原著' })];
    expect(creditLines(cs, { placement: 'cover', lang: 'zh-Hant' }).map((l) => l.names)).toEqual([['甲', '丙'], ['乙']]);
  });
});
