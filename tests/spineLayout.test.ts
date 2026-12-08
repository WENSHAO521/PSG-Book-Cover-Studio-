import { describe, expect, it } from 'vitest';
import { advance, PT_MM, chooseMode, computeSpineLayout, customTitleRows, joinTitle, splitTitle, spineSafe, titleGraphemes, verifySpine, type SpineInput } from '../src/cover/engine/spineLayout';
import { spineInputOfBook } from '../src/cover/engine/spineInput';
import { sampleBook } from '../src/cover/masters/content';
import { spineTitle } from '../src/core/project';

const PRESS = { publisher: '全景學術集團有限公司', publisherEn: 'Panorama Scholarly Group Limited' };
const base = (o: Partial<SpineInput>): SpineInput => ({ S: 20, H: 240, title: '中国发展战略与政策实践', authors: ['宋成文'], role: '著', bottom: 223, ...PRESS, ...o });

const TITLES = ['宋詞的聲音', '中国发展战略与政策实践', '国家治理现代化的制度逻辑与政策评估', 'The Political Economy of Development Strategy', '東アジア仏教思想史の研究', '한국 근대 사상사 연구', '人工智慧治理LLM 時代的公共政策'];
const AUTHORS = [['沈清和'], ['宋成文', '吴梦舟', '王昕萌', '徐荣利', '陈霏霏', '林语澄'], ['Margaret L. Hughes', 'David Chen']];

describe('自動書脊排版引擎', () => {
  it('書名字級隨書脊寬度放大，不再是固定上限（根本原因）', () => {
    const pts = [10, 20, 30, 45].map((S) => computeSpineLayout(base({ S, title: '宋詞的聲音' })).title!.pt);
    for (let i = 1; i < pts.length; i++) expect(pts[i]!).toBeGreaterThan(pts[i - 1]!);
    // 28 mm 書脊的短書名明顯大於舊版的 14 pt
    expect(computeSpineLayout(base({ S: 28, title: '宋詞的聲音' })).title!.pt).toBeGreaterThan(28);
  });

  it('視覺層級：書名 > 分冊 ≥ 作者，社名不大於書名', () => {
    for (const S of [9, 14, 20, 28, 40]) {
      const l = computeSpineLayout(base({ S, volume: '上册' }));
      expect(l.title!.pt).toBeGreaterThan(l.authors!.pt);
      if (l.volume) expect(l.title!.pt).toBeGreaterThanOrEqual(l.volume.pt);
      if (l.pressZh) expect(l.pressZh.pt).toBeLessThanOrEqual(l.title!.pt + 0.01);
    }
  });

  it('依厚度與文字選版式：太薄不印、極窄精簡、中日韓直排、西文旋轉、厚書脊西文短書名橫排', () => {
    expect(chooseMode({ S: 2, H: 240, title: '書名' })).toBe('blank');
    expect(chooseMode({ S: 4, H: 240, title: '書名' })).toBe('minimal');
    expect(chooseMode({ S: 20, H: 240, title: '書名' })).toBe('vertical');
    expect(chooseMode({ S: 20, H: 240, title: 'The Political Economy' })).toBe('rotated');
    expect(chooseMode({ S: 60, H: 240, title: 'Political Economy' })).toBe('horizontal');
    // 中文書的書名夾西文仍直排
    expect(chooseMode({ S: 60, H: 240, title: 'LLM 時代', lang: 'zh-Hant' })).toBe('vertical');
    const minimal = computeSpineLayout(base({ S: 4.5 }));
    expect(minimal.authors).toBeUndefined();
    expect(minimal.logo).toBeUndefined();
    expect(computeSpineLayout(base({ S: 2 })).warnings[0]).toContain('太薄');
  });

  it('所有組合都不重疊、不越出安全區，同樣輸入得到同樣結果', () => {
    for (const S of [3, 5, 7, 10, 14, 20, 28, 40, 60, 90]) {
      for (const title of TITLES) {
        for (const authors of AUTHORS) {
          for (const volume of ['', '下册']) {
            const inp = base({ S, title, authors, volume, lang: /[A-Za-z]{4}/.test(title) && !/[一-龥]/.test(title) ? 'en' : 'zh-Hant' });
            const l = computeSpineLayout(inp);
            expect(verifySpine(l, { bottom: 223 }), `${S} ${title} ${authors.length} ${volume}`).toEqual([]);
            expect(computeSpineLayout(inp)).toEqual(l);
            if (S >= 6) expect(l.title, `${S} ${title}`).toBeDefined();
            if (S >= 6) expect(!!l.pressZh && !!l.pressEn && l.pressZh.y === l.pressEn.y, `${S} 中英社名並排`).toBe(true);
          }
        }
      }
    }
  });

  it('長書名、多作者在窄書脊上自動取捨並記錄原因', () => {
    const l = computeSpineLayout(base({ S: 9, title: '国家治理现代化的制度逻辑与政策评估', authors: AUTHORS[1] }));
    expect(l.title!.lines).toBe(1);
    expect(l.title!.rows.join('')).toBe('国家治理现代化的制度逻辑与政策评估');
    expect(l.title!.pt).toBeGreaterThanOrEqual(8);
    // 中文、英文社名一律保留，而且左右並排
    expect(l.pressZh).toBeDefined();
    expect(l.pressEn).toBeDefined();
    expect(l.pressEn!.y).toBe(l.pressZh!.y);
    expect(l.pressEn!.x + l.pressEn!.w).toBeLessThanOrEqual(l.pressZh!.x);
    // 厚書脊也不為放大字級擅自分列
    const wide = computeSpineLayout(base({ S: 40, title: '国家治理现代化的制度逻辑与政策评估' }));
    expect(wide.title!.lines).toBe(1);
    expect(wide.title!.rows.join('')).toBe('国家治理现代化的制度逻辑与政策评估');
  });

  it('保留兩位與五位作者的原始順序及署名方向', () => {
    for (const names of [['宋成文', '劉榮源'], ['宋成文', '吳夢舟', '王昕萌', '徐榮利', '陳霏霏']]) {
      for (const roleFirst of [false, true]) {
        const l = computeSpineLayout(base({ S: 40, authors: names, role: '編著', roleFirst }));
        expect(l.authors?.rows.flatMap((r) => r.split('　'))).toEqual(names);
        expect(l.authors?.roleFirst).toBe(roleFirst);
        expect(l.authors?.role).toBe('編著');
        expect(verifySpine(l, { bottom: 223 })).toEqual([]);
      }
    }
  });

  it.each(['著','編著','主編','合著'])('兩列作者共同署名「%s」置於姓名下方中軸，並計入安全區', (role) => {
    const l = computeSpineLayout(base({ S: 40, authors: ['宋成文', '劉榮源'], role }));
    const a = l.authors!;
    const r = l.authorRole!;
    expect(a.rows).toEqual(['宋成文','劉榮源']);
    expect(r.text).toBe(role);
    expect(r.x + r.w / 2).toBeCloseTo(a.x + a.w / 2, 1);
    expect(r.y - (a.y + a.h)).toBeCloseTo(a.pt * PT_MM, 1);
    expect(r.pt).toBeCloseTo(a.pt * 0.8, 1);
    expect(verifySpine(l, { bottom: 223 })).toEqual([]);
  });

  it('不同姓名長度也以完整作者組合置中，不將署名附在短姓名後', () => {
    const l = computeSpineLayout(base({ S: 40, authors: ['宋成文', '歐陽文遠'], role: '著' }));
    const a = l.authors!;
    const r = l.authorRole!;
    expect(a.rows).toEqual(['宋成文','歐陽文遠']);
    expect(r.y).toBeGreaterThan(a.y + a.h);
    expect(verifySpine(l, { bottom: 223 })).toEqual([]);
  });

  it('單列、三位以上、西文及明確角色在前仍使用原規則', () => {
    for (const o of [
      { S: 7, authors: ['宋成文','劉榮源'] },
      { S: 40, authors: ['宋成文'] },
      { S: 40, authors: ['宋成文','劉榮源','王昕萌'] },
      { S: 40, authors: ['宋成文','劉榮源'], roleFirst: true },
      { S: 40, authors: ['宋成文','劉榮源'], role: '' },
      { S: 40, authors: ['David Chen','Margaret Hughes'], title: 'Political Economy', lang: 'en', role: 'by' },
    ]) {
      const l = computeSpineLayout(base(o));
      expect(l.authorRole).toBeUndefined();
      expect(verifySpine(l, { bottom: 223 })).toEqual([]);
    }
  });

  it('署名已含「等」時不重複', () => {
    const l = computeSpineLayout(base({ S: 9, authors: AUTHORS[1], role: '等著' }));
    expect(l.authors?.text ?? '').not.toContain('等　等');
  });

  it('手動微調是在自動結果上加減', () => {
    const auto = computeSpineLayout(base({ S: 28, title: '宋詞的聲音' })).title!.pt;
    const smaller = computeSpineLayout(base({ S: 28, title: '宋詞的聲音', adjust: { title: 80 } })).title!.pt;
    expect(smaller).toBeCloseTo(auto * 0.8, 0);
  });

  it('安全區、量字與斷行工具', () => {
    expect(spineSafe(10)).toBe(1.5);
    expect(spineSafe(40)).toBe(3.6);
    expect(advance('中文', 0)).toBe(2);
    expect(advance('AB', 0.1)).toBeCloseTo(1.56);
    expect(joinTitle('The Political Economy of', '', 'Development')).toBe('The Political Economy of Development');
    expect(joinTitle('中国发展', '', '战略')).toBe('中国发展战略');
    const [a, b] = splitTitle('The Political Economy of Development Strategy');
    expect(a + b).toBe('The Political Economy of Development Strategy');
  });

  it('各種厚度的中文、日韓與混排書名預設保留完整單列', () => {
    for (const S of [3, 5, 6, 9, 14, 20, 24, 28, 40, 60, 90]) {
      for (const title of ['国家治理现代化的制度逻辑与政策评估', '《東アジア：思想史》の研究', '한국 근대 사상사 연구', '人工智慧與 LLM：公共政策']) {
        const l = computeSpineLayout(base({ S, title, lang: 'zh-Hant' }));
        expect(l.title?.lines, `${S} ${title}`).toBe(1);
        expect(l.title?.rows, `${S} ${title}`).toEqual([title]);
        expect(l.title?.text, `${S} ${title}`).toBe(title);
      }
    }
  });

  it('長書名依可用高度縮字，保持完整單列及安全區', () => {
    const short = computeSpineLayout(base({ S: 30, title: '中國政治制度研究' }));
    const title = '中國政治制度與國家治理現代化的歷史演進及其政策實踐研究';
    const long = computeSpineLayout(base({ S: 30, title, authors: ['宋成文','劉榮源'], volume: '上冊' }));
    expect(long.title!.rows).toEqual([title]);
    expect(long.title!.pt).toBeLessThan(short.title!.pt);
    expect(verifySpine(long, { bottom: 223 })).toEqual([]);
  });

  it('手動放大仍受書脊寬度限制，不會在渲染時任意斷列', () => {
    for (const S of [6, 9, 14, 20, 30]) {
      const l = computeSpineLayout(base({ S, title: '中國政治制度研究', adjust: { title: 140 } }));
      expect(l.title!.lines).toBe(1);
      expect(l.title!.pt * PT_MM * 1.1).toBeLessThanOrEqual(S - 2*l.safe + 0.02);
      expect(verifySpine(l, { bottom: 223 })).toEqual([]);
    }
  });

  it('完整單列仍放不下時保留原文並回報警告', () => {
    const title = '《國家治理：制度與政策》'.repeat(18);
    const l = computeSpineLayout(base({ S: 9, H: 148, bottom: 131, title }));
    expect(l.title!.rows).toEqual([title]);
    expect(l.title!.text).toBe(title);
    expect(l.warnings.length).toBeGreaterThan(0);
  });

  it('智能分列僅在明確選擇後參與比較，保留完整字元', () => {
    const title = '国家治理现代化的制度逻辑与政策评估';
    const single = computeSpineLayout(base({ S: 40, title }));
    const smart = computeSpineLayout(base({ S: 40, title, titleLayout: { strategy: 'smart' } }));
    expect(single.title!.lines).toBe(1);
    expect(smart.title!.lines).toBe(2);
    expect(smart.title!.rows.join('')).toBe(title);
    expect(verifySpine(smart, { bottom: 223 })).toEqual([]);
  });

  it('自訂斷點保留空格、標點與完整字素；書名變更後提醒重新選擇', () => {
    const title = '思想與 👩🏽‍🔬 e\u0301：制度研究';
    const prefix = '思想與 👩🏽‍🔬 ';
    expect(customTitleRows(title, prefix)).toEqual([prefix, 'e\u0301：制度研究']);
    expect(titleGraphemes(title)).toContain('👩🏽‍🔬');
    expect(customTitleRows(title, '思想與 👩')).toBeUndefined();
    const chosen = computeSpineLayout(base({ S: 40, title, titleLayout: { strategy: 'custom', splitAfter: prefix } }));
    expect(chosen.title!.rows).toEqual([prefix, 'e\u0301：制度研究']);
    expect(chosen.title!.rows.join('')).toBe(title);
    expect(verifySpine(chosen, { bottom: 223 })).toEqual([]);
    const stale = computeSpineLayout(base({ S: 40, title: '新' + title, titleLayout: { strategy: 'custom', splitAfter: prefix } }));
    expect(stale.title!.rows).toEqual(['新' + title]);
    expect(stale.warnings.join()).toContain('重新選擇斷點');
    const narrow = computeSpineLayout(base({ S: 6, title, titleLayout: { strategy: 'custom', splitAfter: prefix } }));
    expect(narrow.title!.rows).toEqual([title]);
    expect(narrow.warnings.join()).toContain('單列');
    const enlarged = computeSpineLayout(base({ S: 9, title, adjust: { title: 140 }, titleLayout: { strategy: 'custom', splitAfter: prefix } }));
    const usable = 9 - 2 * enlarged.safe;
    expect(enlarged.title!.lines).toBe(2);
    expect(enlarged.title!.pt * PT_MM * 2.45).toBeLessThanOrEqual(usable + 0.02);
  });

  it('西文旋轉保持完整單列，厚書脊橫排仍可按單字換行', () => {
    const title = 'The Political Economy of Development Strategy';
    const rotated = computeSpineLayout(base({ S: 20, title, lang: 'en' }));
    expect(rotated.mode).toBe('rotated');
    expect(rotated.title!.rows).toEqual([title]);
    const horizontal = computeSpineLayout(base({ S: 60, title: 'Political Economy of Development', lang: 'en' }));
    expect(horizontal.mode).toBe('horizontal');
    expect(horizontal.title!.rows.join(' ')).toBe('Political Economy of Development');
    const word = 'Interdisciplinarity';
    expect(splitTitle(word)).toEqual([word, '']);
    const unbroken = computeSpineLayout(base({ S: 20, title: word, lang: 'en', titleLayout: { strategy: 'smart' } }));
    expect(unbroken.title!.rows).toEqual([word]);
    const existingBreak = '書名\n與副題';
    expect(splitTitle(existingBreak)).toEqual([existingBreak, '']);
    const invalid = computeSpineLayout(base({ S: 40, title: existingBreak, titleLayout: { strategy: 'custom', splitAfter: '書名' } }));
    expect(invalid.title!.rows).toEqual([existingBreak]);
    expect(invalid.warnings.join()).toContain('重新選擇斷點');
  });

  it('書稿 → 引擎輸入：書脊書名、書脊署名、分冊與色帶', () => {
    const book = sampleBook({ masterId: 'pcm-a-sujian', preset: 'std', part: 'flapped', trim: { W: 170, H: 240, S: 18 }, vols: 3, vol: 1 });
    const inp = spineInputOfBook(book);
    expect(inp.title).toBe(spineTitle(book.content));
    expect(inp.volume).toContain('中册');
    expect(inp.bottom).toBe(240 - 16 - 1);
    expect(inp.S).toBe(18);
  });
});

describe('Codex 審查修正', () => {
  it('橫排厚書脊：長姓氏不超出可用寬度', () => {
    const l = computeSpineLayout({ S: 38, H: 240, title: 'Art History', authors: ['Srinivasaraghavan'], publisher: '全景印務', publisherEn: 'Panorama', lang: 'en', bottom: 223 });
    expect(l.mode).toBe('horizontal');
    const U = l.S - 2 * l.safe;
    expect(advance('Srinivasaraghavan', 0.02) * l.authors!.pt * PT_MM).toBeLessThanOrEqual(U + 0.01);
  });
  it('沒有英文社名時仍可選其他取捨方案，中文社名照印', () => {
    const l = computeSpineLayout({ S: 9, H: 148, bottom: 131, title: '国家治理现代化的制度逻辑与政策评估', authors: ['王小明0'], role: '著', publisher: '全景學術集團有限公司', lang: 'zh-Hans' });
    expect(l.pressZh).toBeDefined();
    expect(l.pressEn).toBeUndefined();
    expect(verifySpine(l, { bottom: 131 })).toEqual([]);
  });
});
