import { describe, expect, it } from 'vitest';
import { creditLines, type Contributor, type SpineCreditSettings } from '../src/core/contributors';
import { abbreviateGroups, type SpineCreditGroup } from '../src/cover/engine/spineCredits';
import { computeSpineLayout, PT_MM, type SpineInput } from '../src/cover/engine/spineLayout';
import { spineCreditsInput } from '../src/cover/engine/text';

/** PR #206 審查意見的回歸測試。 */

const PRESS = { publisher: '全景學術集團有限公司', publisherEn: 'Panorama Scholarly Group Limited' };
const person = (id: string, name: string, role: string, nameLang: Contributor['nameLang']): Contributor => ({ id, kind: 'person', name, nameLang, bio: '', roles: [{ role: role as never }] });

function groupsOf(contributors: Contributor[], lang: 'en' | 'zh-Hant', settings: SpineCreditSettings = {}) {
  const credits = { spine: settings };
  return spineCreditsInput(creditLines(contributors, { placement: 'spine', lang, settings: credits }), contributors, credits)!;
}

const zh = (groups: SpineCreditGroup[], settings: SpineCreditSettings, o: Partial<SpineInput> = {}): SpineInput => ({
  S: 20, H: 240, title: '中國官僚政治研究', authors: groups[0]!.names, role: groups[0]!.role, bottom: 223, lang: 'zh-Hant', ...PRESS,
  credits: { groups, settings }, ...o,
});
const g = (names: string[], role: string): SpineCreditGroup => ({ names, ids: names.map((n) => 'id-' + n), role, text: names.join('　') + '　' + role, primary: true });

describe('責任方式字級比例在每種排列都生效', () => {
  const cases: [string, SpineCreditSettings][] = [
    ['單列直排', { arrangement: 'single' }],
    ['左右並列＋每人各自', { arrangement: 'columns', roleMode: 'each' }],
    ['上下橫排＋每人各自', { arrangement: 'stackH', roleMode: 'each' }],
  ];
  for (const [label, s] of cases) {
    it(label, () => {
      const groups = [g(['劉洋', '陳曉東'], '編著')];
      const roleEm = (roleScale?: number) => {
        const L = computeSpineLayout(zh(groups, { ...s, fixedPt: 9, ...(roleScale !== undefined ? { roleScale } : {}) }, { S: 30 }));
        const roles = L.credits!.items.filter((i) => i.kind === 'role');
        expect(roles.length).toBeGreaterThan(0);
        return roles[0]!.em / PT_MM;
      };
      // 沒設比例：與姓名同大（舊版單列直排的外觀）
      expect(roleEm()).toBeCloseTo(9, 1);
      expect(roleEm(0.5)).toBeCloseTo(4.5, 1);
      expect(roleEm(1.2)).toBeCloseTo(10.8, 1);
    });
  }
});

describe('側轉、橫排書脊的簡略署名', () => {
  const eds = [person('j', 'Jane Doe', 'editor', 'en'), person('r', 'John Roe', 'editor', 'en')];

  it('只印指定的人：整行文字跟著重組', () => {
    const C = groupsOf(eds, 'en', { abbreviate: { mode: 'selected', ids: ['r'] } });
    const [line] = abbreviateGroups(C.groups, C.settings?.abbreviate);
    expect(line!.text).toContain('John Roe');
    expect(line!.text).not.toContain('Jane Doe');
    expect(line!.text).toContain('et al.');
  });

  it('只印姓名：整行文字不再有責任方式', () => {
    const C = groupsOf(eds, 'en', { abbreviate: { mode: 'namesOnly' } });
    const full = C.groups[0]!.text;
    const [line] = abbreviateGroups(C.groups, C.settings?.abbreviate);
    expect(full).toMatch(/Edited/);
    expect(line!.text).toBe('Jane Doe and John Roe');
  });

  it('英文書脊實際印出的作者跟著簡略設定', () => {
    const C = groupsOf(eds, 'en', { abbreviate: { mode: 'first' } });
    const L = computeSpineLayout({ S: 14, H: 240, title: 'Political Economy', authors: [], role: '', bottom: 223, lang: 'en', ...PRESS, credits: C });
    expect(L.mode).not.toBe('vertical');
    const shown = JSON.stringify(L.authors);
    expect(shown).toContain('Jane Doe');
    expect(shown).not.toContain('John Roe');
  });

  it('中文第一位＋等：組成「王亞南　等著」', () => {
    const cs = [person('a', '王亞南', 'author', 'zh-Hant'), person('b', '宋成文', 'author', 'zh-Hant')];
    const C = groupsOf(cs, 'zh-Hant', { abbreviate: { mode: 'first' } });
    const [line] = abbreviateGroups(C.groups, C.settings?.abbreviate);
    expect(line!.text).toBe('王亞南　等著');
  });
});

describe('側轉、橫排書脊不擅自省略責任者', () => {
  const many = Array.from({ length: 8 }, (_, i) => person('p' + i, `Author Number${i}`, i % 2 ? 'editor' : 'translator', 'en'));
  const C = groupsOf(many, 'en');
  const base: SpineInput = { S: 7, H: 240, title: 'Political Economy of Global Development', authors: [], role: '', bottom: 223, lang: 'en', ...PRESS, credits: C };

  it('沒有允許自動簡略：不印「et al.」、不刪整組，放不下就提示', () => {
    for (const H of [240, 100]) {
      const L = computeSpineLayout({ ...base, H, bottom: H - 17 });
      if (L.mode === 'minimal' || L.mode === 'blank') continue;
      const shown = JSON.stringify(L.authors ?? '');
      expect(shown, `${H}`).not.toContain('et al.');
      expect(L.authors?.rows.length ?? 0, `${H} 作者被省略`).toBeGreaterThan(0);
      if (L.warnings.some((w) => w.includes('放不下'))) expect(L.creditSuggestion).toBe('abbreviate');
    }
  });

  it('允許自動簡略時才可改為第一位 等，並記在 notes', () => {
    const L = computeSpineLayout({ ...base, credits: { ...C, settings: { allowAutoAbbrev: true } } });
    if (JSON.stringify(L.authors ?? '').includes('et al.')) expect(L.notes.join()).toContain('第一位 等');
  });
});

describe('最小字級以縮放後的姓名字級計算', () => {
  it('姓名比例 50%、最小 6 pt：姓名不低於 6 pt，也不建議簡略', () => {
    const groups = [g(['劉洋', '陳曉東'], '著')];
    const L = computeSpineLayout(zh(groups, { nameScale: 0.5, minPt: 6 }, { S: 7 }));
    expect(L.mode).toBe('vertical');
    const names = L.credits!.items.filter((i) => i.kind === 'name');
    for (const n of names) expect(n.em / PT_MM).toBeGreaterThanOrEqual(6 - 0.05);
    expect(L.creditSuggestion).toBeUndefined();
  });
});
