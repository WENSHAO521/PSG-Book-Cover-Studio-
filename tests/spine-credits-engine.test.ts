import { describe, expect, it } from 'vitest';
import type { SpineCreditSettings } from '../src/core/contributors';
import { abbreviateGroups, roleCenterOffset, verifyCredits, type SpineCreditGroup } from '../src/cover/engine/spineCredits';
import { computeSpineLayout, PT_MM, verifySpine, type SpineInput, type SpineLayout } from '../src/cover/engine/spineLayout';

/**
 * 書脊責任者署名（規格 §十四）：以引擎算出的實際方框檢查，不只看元素是否存在：
 * 每位貢獻者都排出、互不重疊、不超出書脊安全區、不與書名與出版社碰撞、責任方式跟著自己的姓名、共用責任方式置中於整組姓名。
 */

const PRESS = { publisher: '全景學術集團有限公司', publisherEn: 'Panorama Scholarly Group Limited' };
const g = (names: string[], role: string, o: Partial<SpineCreditGroup> = {}): SpineCreditGroup => ({
  names, ids: names.map((n) => 'id-' + n), role, text: names.join('　') + (role ? '　' + role : ''), ...o,
});
const input = (groups: SpineCreditGroup[], settings: SpineCreditSettings = {}, o: Partial<SpineInput> = {}): SpineInput => ({
  S: 20, H: 240, title: '中國官僚政治研究', authors: groups[0]?.names ?? [], role: groups[0]?.role ?? '', bottom: 223, lang: 'zh-Hant', ...PRESS,
  credits: { groups: groups.map((x, i) => ({ primary: i === 0, ...x })), settings }, ...o,
});

function check(L: SpineLayout, groups: SpineCreditGroup[], settings: SpineCreditSettings = {}) {
  expect(L.credits, '應有署名區塊').toBeDefined();
  const C = L.credits!;
  const shown = abbreviateGroups(groups, settings.abbreviate);
  expect(verifyCredits(C, shown)).toEqual([]);
  expect(verifySpine(L, { bottom: 223 })).toEqual([]);
  // 每位姓名都在可用寬度內
  for (const it of C.items) {
    expect(it.x).toBeGreaterThanOrEqual(L.safe - 0.55);
    expect(it.x + it.w).toBeLessThanOrEqual(L.S - L.safe + 0.55);
    expect(it.w).toBeGreaterThan(0);
    expect(it.h).toBeGreaterThan(0);
  }
  return C;
}

const LIU = g(['刘洋', '陈晓东', '王明'], '编著');

describe('上下橫排＋共用責任方式置中（使用者指定的版面）', () => {
  it('姓名橫寫、由上而下一人一行，「编著」在姓名下方、置中於整組姓名', () => {
    const L = computeSpineLayout(input([LIU], { arrangement: 'stackH' }));
    const C = check(L, [LIU]);
    expect(C.arrangement).toBe('stackH');
    const names = C.items.filter((i) => i.kind === 'name');
    expect(names.map((n) => n.text)).toEqual(['刘洋', '陈晓东', '王明']);
    expect(names.every((n) => n.dir === 'horizontal')).toBe(true);
    // 上下排列、依序
    for (let i = 1; i < names.length; i++) expect(names[i]!.y).toBeGreaterThan(names[i - 1]!.y + names[i - 1]!.h - 0.01);
    // 兩字名撐開與三字名同寬
    expect(new Set(names.map((n) => n.w)).size).toBe(1);
    expect(names.find((n) => n.text === '刘洋')!.spread).toBe(true);
    // 编著在全部姓名之下、中線對齊
    const role = C.items.find((i) => i.kind === 'role')!;
    expect(role.text).toBe('编著');
    expect(role.y).toBeGreaterThan(Math.max(...names.map((n) => n.y + n.h)));
    expect(roleCenterOffset(C, 0)).toBeLessThan(0.02);
    // 責任方式較小
    expect(role.em).toBeLessThan(names[0]!.em);
  });

  it.each([10, 12, 15, 20, 25, 30, 40, 50])('書脊 %s mm：上下橫排放得下、不越界不重疊', (S) => {
    const L = computeSpineLayout(input([LIU], { arrangement: 'stackH' }, { S }));
    const C = check(L, [LIU]);
    expect(C.arrangement).toBe('stackH');
    expect(C.pt).toBeGreaterThanOrEqual(6 - 0.01);
    // 姓名區不超過可用寬度
    expect(C.w).toBeLessThanOrEqual(S - 2 * L.safe + 1e-6);
  });

  it('選定的上下橫排在極窄書脊放不下時，改用較窄的排列並說明，不擠出書脊', () => {
    const L = computeSpineLayout(input([LIU], { arrangement: 'stackH' }, { S: 7 }));
    check(L, [LIU]);
    expect(L.credits!.arrangement).not.toBe('stackH');
    expect(L.notes.join()).toContain('所選的署名排列');
  });

  it('自動排列在一般書脊寬度選上下橫排', () => {
    for (const S of [12, 20, 30]) expect(computeSpineLayout(input([LIU], {}, { S })).credits!.arrangement).toBe('stackH');
  });
});

describe('共用責任方式置中於整組實際範圍（§6.1）', () => {
  const sets = [['甲乙', '丙丁'], ['甲乙', '丙丁戊', '己庚'], ['趙一', '錢二二', '孫三', '李四四'], ['周甲', '吳乙乙', '鄭丙', '王丁丁', '馮戊']];
  for (const arr of ['columns', 'stackH', 'matrix'] as const) {
    it.each(sets.map((s) => [s.length, s]))(`${arr}：%s 人`, (_n, names) => {
      const grp = g(names as string[], '主編');
      const L = computeSpineLayout(input([grp], { arrangement: arr }, { S: 32 }));
      const C = check(L, [grp]);
      expect(roleCenterOffset(C, 0)).toBeLessThan(0.02);
      // 只有一個共用的責任方式
      expect(C.items.filter((i) => i.kind === 'role')).toHaveLength(1);
    });
  }
});

describe('左右並列直排（§5.2）', () => {
  it('預設由右至左；可改由左至右', () => {
    const grp = g(['張三', '李四', '王五'], '著');
    const rtl = check(computeSpineLayout(input([grp], { arrangement: 'columns' }, { S: 30 })), [grp]).items.filter((i) => i.kind === 'name');
    expect(rtl[0]!.x).toBeGreaterThan(rtl[1]!.x);
    expect(rtl[1]!.x).toBeGreaterThan(rtl[2]!.x);
    const ltr = check(computeSpineLayout(input([grp], { arrangement: 'columns', order: 'ltr' }, { S: 30 })), [grp]).items.filter((i) => i.kind === 'name');
    expect(ltr[0]!.x).toBeLessThan(ltr[1]!.x);
  });
  it('頂端對齊，字數不同時撐成等長', () => {
    const grp = g(['王明', '歐陽春曉'], '著');
    const items = check(computeSpineLayout(input([grp], { arrangement: 'columns' }, { S: 24 })), [grp]).items.filter((i) => i.kind === 'name');
    expect(items[0]!.y).toBeCloseTo(items[1]!.y, 5);
    expect(items[0]!.h).toBeCloseTo(items[1]!.h, 5);
  });
  it('放不下時自動換到下一層，不擠出書脊', () => {
    const grp = g(['甲一', '乙二', '丙三', '丁四', '戊五', '己六', '庚七'], '著');
    const C = check(computeSpineLayout(input([grp], { arrangement: 'columns' }, { S: 14 })), [grp]);
    const ys = new Set(C.items.filter((i) => i.kind === 'name').map((i) => i.y));
    expect(ys.size).toBeGreaterThan(1);
  });
});

describe('上下單列直排與單列直排（§5.1、§5.3）', () => {
  it('上下單列：每人一段、間距明顯，責任方式在最後', () => {
    const grp = g(['王明', '陈晓东'], '著');
    const C = check(computeSpineLayout(input([grp], { arrangement: 'stack' }, { S: 10 })), [grp]);
    const [a, b] = C.items.filter((i) => i.kind === 'name');
    expect(b!.y - (a!.y + a!.h)).toBeGreaterThan(a!.em * 0.5);
    expect(C.items.at(-1)!.kind).toBe('role');
  });
  it('單一作者沿用單列直排「姓名　著」', () => {
    const grp = g(['宋成文'], '著');
    const C = check(computeSpineLayout(input([grp])), [grp]);
    expect(C.arrangement).toBe('single');
    expect(C.items.map((i) => i.text)).toEqual(['宋成文', '著']);
    expect(C.items.every((i) => i.dir === 'vertical')).toBe(true);
  });
});

describe('分組署名（§5.6）與責任方式跟著自己的姓名', () => {
  const sets: [string, SpineCreditGroup[]][] = [
    ['著＋整理', [g(['王亞南'], '著'), g(['宋成文'], '整理')]],
    ['著＋整理＋導讀', [g(['王亞南'], '著'), g(['宋成文'], '整理'), g(['李明'], '導讀')]],
    ['原著＋譯', [g(['詹姆斯・斯科特'], '著'), g(['王譯者', '李譯者'], '譯')]],
    ['主編＋副主編', [g(['林主編'], '主編'), g(['何副編', '周副編'], '副主編')]],
    ['點校＋校注＋箋注', [g(['甲'], '點校'), g(['乙'], '校注'), g(['丙'], '箋注')]],
  ];
  for (const arr of ['single', 'stack', 'columns', 'stackH'] as const) {
    it.each(sets)(`${arr}：%s`, (_n, groups) => {
      const L = computeSpineLayout(input(groups, { arrangement: arr }, { S: 28 }));
      const C = check(L, groups);
      groups.forEach((grp, gi) => {
        const roles = C.items.filter((i) => i.kind === 'role' && i.group === gi);
        expect(roles.map((r) => r.text)).toEqual([grp.role]);
        // 責任方式的 ID 與姓名的 ID 一致（不錯置到別組）
        const ids = new Set(C.items.filter((i) => i.kind === 'name' && i.group === gi).flatMap((i) => i.ids));
        for (const r of roles) for (const id of r.ids) expect(ids.has(id)).toBe(true);
      });
      // 各組上下依序、不交錯
      const gy = groups.map((_, gi) => Math.min(...C.items.filter((i) => i.group === gi).map((i) => i.y)));
      for (let i = 1; i < gy.length; i++) expect(gy[i]!).toBeGreaterThan(gy[i - 1]!);
    });
  }
  it('多組左右並列（放得下時）', () => {
    const groups = [g(['王亞南'], '著'), g(['宋成文'], '整理')];
    const C = check(computeSpineLayout(input(groups, { arrangement: 'single', groupFlow: 'side' }, { S: 30 })), groups);
    const first = C.items.filter((i) => i.group === 0);
    const second = C.items.filter((i) => i.group === 1);
    expect(Math.min(...first.map((i) => i.x))).toBeGreaterThan(Math.max(...second.map((i) => i.x)));
  });
});

describe('責任方式：每人各自、隱藏、在前（§6.2、§6.3）', () => {
  const grp = g(['王明', '陈晓东'], '编著');
  it('each：每位姓名各帶完整的責任方式', () => {
    for (const arr of ['single', 'columns', 'stackH'] as const) {
      const C = check(computeSpineLayout(input([grp], { arrangement: arr, roleMode: 'each' }, { S: 30 })), [grp]);
      const roles = C.items.filter((i) => i.kind === 'role');
      expect(roles.map((r) => r.text)).toEqual(['编著', '编著']);
      expect(roles.map((r) => r.ids[0])).toEqual(['id-王明', 'id-陈晓东']);
    }
  });
  it('hidden：不印責任方式', () => {
    const C = check(computeSpineLayout(input([grp], { arrangement: 'stackH', roleMode: 'hidden' })), [grp]);
    expect(C.items.some((i) => i.kind === 'role')).toBe(false);
  });
  it('above：責任方式在姓名上方', () => {
    const C = check(computeSpineLayout(input([grp], { arrangement: 'stackH', rolePos: 'above' })), [grp]);
    const role = C.items.find((i) => i.kind === 'role')!;
    expect(role.y + role.h).toBeLessThan(Math.min(...C.items.filter((i) => i.kind === 'name').map((i) => i.y)));
  });
  it('多字責任方式完整排出', () => {
    const long = g(['王明', '陈晓东'], '校注並導讀');
    for (const arr of ['single', 'columns', 'stackH'] as const) {
      const C = check(computeSpineLayout(input([long], { arrangement: arr }, { S: 24 })), [long]);
      expect(C.items.find((i) => i.kind === 'role')!.text).toBe('校注並導讀');
    }
  });
});

describe('簡略署名（§5.7）', () => {
  const six = g(['宋成文', '吴梦舟', '王昕萌', '徐荣利', '陈霏霏', '林语澄'], '著');
  it('first：第一位＋等著', () => {
    const C = check(computeSpineLayout(input([six], { abbreviate: { mode: 'first' } })), [six], { abbreviate: { mode: 'first' } });
    expect(C.items.map((i) => i.text)).toEqual(['宋成文', '等著']);
    expect(C.abbreviated).toBe('first');
  });
  it('selected：指定的人＋等著', () => {
    const s: SpineCreditSettings = { abbreviate: { mode: 'selected', ids: ['id-宋成文', 'id-王昕萌'] } };
    const C = check(computeSpineLayout(input([six], s)), [six], s);
    expect(C.items.filter((i) => i.kind === 'name').map((i) => i.text)).toEqual(['宋成文', '王昕萌']);
    expect(C.items.find((i) => i.kind === 'role')!.text).toBe('等著');
  });
  it('primary：只印主要署名組；namesOnly：只印姓名；custom：自訂文字', () => {
    const groups = [g(['王亞南'], '著'), g(['宋成文'], '整理')];
    expect(computeSpineLayout(input(groups, { abbreviate: { mode: 'primary' } })).credits!.items.map((i) => i.text)).toEqual(['王亞南', '著']);
    expect(computeSpineLayout(input(groups, { abbreviate: { mode: 'namesOnly' } })).credits!.items.every((i) => i.kind === 'name')).toBe(true);
    expect(computeSpineLayout(input(groups, { abbreviate: { mode: 'custom', text: '王亞南 等' } })).credits!.items.map((i) => i.text)).toEqual(['王亞南 等']);
  });
  it('已含「等」的責任方式不重複加「等」；西文加 et al.', () => {
    expect(abbreviateGroups([g(['甲', '乙'], '等編')], { mode: 'first' })[0]!.role).toBe('等編');
    expect(abbreviateGroups([g(['Jane Doe', 'John Roe'], 'Edited by')], { mode: 'first' })[0]!.names).toEqual(['Jane Doe et al.']);
  });
  it('放不下時不擅自省略作者：保留全部姓名並提示簡略署名', () => {
    const many = g(Array.from({ length: 14 }, (_, i) => '作者' + '甲乙丙丁戊己庚辛壬癸子丑寅卯'[i]), '著');
    const L = computeSpineLayout(input([many], {}, { S: 7, H: 150, bottom: 133, title: '國家治理現代化的制度邏輯與政策評估研究' }));
    expect(L.credits!.items.filter((i) => i.kind === 'name')).toHaveLength(14);
    expect(L.credits!.abbreviated).toBeUndefined();
    expect(L.creditSuggestion).toBe('abbreviate');
    expect(L.warnings.join()).toContain('不會自動省略作者');
  });
  it('使用者允許自動簡略時才改「第一位 等著」，並記在 notes', () => {
    const many = g(Array.from({ length: 14 }, (_, i) => '作者' + '甲乙丙丁戊己庚辛壬癸子丑寅卯'[i]), '著');
    const L = computeSpineLayout(input([many], { allowAutoAbbrev: true }, { S: 7, H: 150, bottom: 133, title: '國家治理現代化的制度邏輯與政策評估研究' }));
    expect(L.credits!.abbreviated).toBe('first');
    expect(L.notes.join()).toContain('第一位 等');
    expect(L.credits!.items.map((i) => i.text)).toEqual(['作者甲', '等著']);
  });
});

describe('字級、間距與縮放（§七、§八）', () => {
  it('固定字級', () => {
    const C = computeSpineLayout(input([LIU], { arrangement: 'stackH', fixedPt: 9 }, { S: 30 })).credits!;
    expect(C.pt).toBeCloseTo(9, 1);
  });
  it('姓名字級比例與責任方式比例', () => {
    const a = computeSpineLayout(input([LIU], { arrangement: 'stackH', fixedPt: 9, roleScale: 1 }, { S: 30 })).credits!;
    const role = a.items.find((i) => i.kind === 'role')!;
    const name = a.items.find((i) => i.kind === 'name')!;
    expect(role.em).toBeCloseTo(name.em, 5);
  });
  it('個別貢獻者縮放（例如整理者略小，但預設不強制縮小）', () => {
    const groups = [g(['王亞南'], '著'), g(['宋成文'], '整理')];
    const same = computeSpineLayout(input(groups, { arrangement: 'stack' })).credits!.items.filter((i) => i.kind === 'name');
    expect(same[0]!.em).toBeCloseTo(same[1]!.em, 5);
    const scaled = computeSpineLayout(input([groups[0]!, { ...groups[1]!, scales: [0.8] }], { arrangement: 'stack' })).credits!.items.filter((i) => i.kind === 'name');
    expect(scaled[1]!.em).toBeCloseTo(scaled[0]!.em * 0.8, 1);
  });
  it('間距可調：姓名間距加大，整組變高', () => {
    const a = computeSpineLayout(input([LIU], { arrangement: 'stackH', fixedPt: 9 }, { S: 30 })).credits!;
    const b = computeSpineLayout(input([LIU], { arrangement: 'stackH', fixedPt: 9, nameGap: 1 }, { S: 30 })).credits!;
    expect(b.h).toBeGreaterThan(a.h);
  });
  it('字身不低於最小字級；書脊太窄時改用較窄的排列', () => {
    const L = computeSpineLayout(input([LIU], {}, { S: 7 }));
    expect(L.credits!.pt).toBeGreaterThanOrEqual(6 - 0.01);
    expect(L.credits!.arrangement).not.toBe('stackH');
    expect(L.credits!.w).toBeLessThanOrEqual(7 - 2 * L.safe + 1e-6);
  });
  it('西文與中文混排姓名（直排書脊）', () => {
    const grp = g(['James C. Scott', '王譯者'], '著');
    for (const arr of ['single', 'stack', 'columns', 'stackH'] as const) check(computeSpineLayout(input([grp], { arrangement: arr }, { S: 34 })), [grp]);
  });
});

describe('防碰撞（§九）', () => {
  const titles = ['宋詞的聲音', '國家治理現代化的制度邏輯與政策評估', '中國官僚政治研究'];
  const groupsets = [[LIU], [g(['王亞南'], '著'), g(['宋成文'], '整理'), g(['李明'], '導讀')], [g(['甲一', '乙二', '丙三', '丁四', '戊五', '己六'], '主編')]];
  for (const S of [8, 12, 18, 26, 40]) {
    it(`書脊 ${S} mm：書名、分冊、署名、標誌、社名互不重疊`, () => {
      for (const title of titles) for (const groups of groupsets) for (const arrangement of ['auto', 'single', 'stack', 'columns', 'stackH', 'matrix'] as const) {
        const L = computeSpineLayout(input(groups, { arrangement }, { S, title, volume: '上冊' }));
        expect(verifySpine(L, { bottom: 223 }), `${S} ${title} ${arrangement}`).toEqual([]);
        // 署名組都在（沒有被省略）
        const names = new Set(L.credits!.items.filter((i) => i.kind === 'name').map((i) => i.text));
        for (const grp of groups) for (const n of grp.names) expect(names.has(n)).toBe(true);
      }
    });
  }
  it('相同輸入得到相同結果（編輯器、預覽、PDF 共用）', () => {
    const a = computeSpineLayout(input([LIU], { arrangement: 'stackH' }));
    const b = computeSpineLayout(input([LIU], { arrangement: 'stackH' }));
    expect(a).toEqual(b);
  });
  it('沒有 credits 時沿用舊版單組排法（舊書稿外觀不變）', () => {
    const legacy = computeSpineLayout({ S: 20, H: 240, title: '中國官僚政治研究', authors: ['王明', '陈晓东'], role: '编著', bottom: 223, ...PRESS });
    expect(legacy.credits).toBeUndefined();
    expect(legacy.authors).toBeDefined();
    expect(legacy.authorRole?.text).toBe('编著');
  });
  it('西文側轉書脊：每組署名排成一列，不遺漏', () => {
    const groups = [g(['Jane Doe'], ''), g(['John Roe'], 'Translated by', { text: 'Translated by John Roe' })];
    const L = computeSpineLayout(input(groups, {}, { title: 'The Political Economy of Development', lang: 'en' }));
    expect(L.mode).toBe('rotated');
    expect(L.authors!.rows.join(' ')).toContain('Jane Doe');
    expect(L.authors!.rows.join(' ')).toContain('Translated by John Roe');
  });
  it('字身換算 pt', () => {
    const C = computeSpineLayout(input([LIU], { arrangement: 'stackH' })).credits!;
    const name = C.items.find((i) => i.kind === 'name')!;
    expect(C.pt).toBeCloseTo(name.em / PT_MM, 1);
  });
});
