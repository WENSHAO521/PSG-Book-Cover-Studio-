import { describe, expect, it } from 'vitest';
import { fixRuns, fixText } from '../src/interior/typography';
import { autospace, AUTOSPACE, latinQuotes, runsHTML, blockHTML } from '../src/interior/render';
import { parseInline } from '../src/interior/markdown';
import { fontStack, prepareChapter } from '../src/interior/engine';
import { layoutFor, parseInterior } from '../src/core/interior';
const corner = { quotes: 'corner', autospace: true };
const curly = { quotes: 'curly', autospace: false };
const fx = (s, o = corner) => fixText(s, o);
describe('punctuation fixing', () => {
    it('turns half-width punctuation in Chinese into full-width', () => {
        expect(fx('我們使用React,然後部署到AWS上.')).toBe('我們使用React，然後部署到AWS上。');
        expect(fx('問題是:為什麼?因為;所以!')).toBe('問題是：為什麼？因為；所以！');
    });
    it('leaves numbers, times and decimals alone', () => {
        expect(fx('價格是3,000元，時間12:30，比例3.14。')).toBe('價格是3,000元，時間12:30，比例3.14。');
    });
    it('uses full-width parentheses in Chinese and half-width in English', () => {
        expect(fx('研究表明(Smith, 2020),這個結論成立。')).toBe('研究表明（Smith, 2020），這個結論成立。');
        expect(fx('The (parenthetical) remark.')).toBe('The (parenthetical) remark.');
        expect(fx('（English only）in text')).toBe('(English only) in text');
    });
    it('turns full-width punctuation between English words into half-width', () => {
        expect(fx('Hello，world and more')).toBe('Hello, world and more');
        expect(fx('A，B 兩組')).toContain('A，B');
    });
    it('pairs quotes and follows the chosen style', () => {
        expect(fx('他說:"你好"然後離開了.')).toBe('他說：「你好」然後離開了。');
        expect(fx('他說:"你好"然後離開了.', curly)).toBe('他說：“你好”然後離開了。');
        expect(fx('“第一句“和”第二句”')).toBe('「第一句」和「第二句」');
        expect(fx('「甲」與『乙』', curly)).toBe('“甲”與‘乙’');
        expect(fx('He said "hello" and left. It\'s fine.')).toBe('He said “hello” and left. It’s fine.');
        expect(fx('他說"好"', { quotes: 'keep', autospace: true })).toBe('他說"好"');
    });
    it('normalises ellipses and dashes', () => {
        expect(fx('等等...還有。。。以及…')).toBe('等等……還有……以及……');
        expect(fx('中文--破折號—還有')).toBe('中文——破折號——還有');
        expect(fx('Wait... what?')).toBe('Wait... what?');
    });
    it('converts full-width letters and digits, and removes stray spaces', () => {
        expect(fx('ＡＢＣ１２３是全形')).toBe('ABC123是全形');
        expect(fx('這是一個 test 的例子 ， 很好 。')).toBe('這是一個test的例子，很好。');
        expect(fx('這是一個 test 的例子', curly)).toBe('這是一個 test 的例子');
        expect(fx('好，，很好。。')).toBe('好，很好。');
    });
    it('keeps code and footnote marks, and drops indent spaces at paragraph start', () => {
        const runs = parseInline('　　使用`a,b`函數,見注[^1].');
        const { runs: out, fixes } = fixRuns(runs, corner);
        expect(fixes).toBeGreaterThan(0);
        expect(out[0].t).toBe('使用');
        expect(out.find((r) => r.code).t).toBe('a,b');
        expect(out.some((r) => r.fn === '1')).toBe(true);
        expect(out.map((r) => r.t).join('')).toBe('使用a,b函數，見注。');
    });
    it('works across bold and italic runs', () => {
        const { runs } = fixRuns(parseInline('這是**重點**,也是*強調*.'), corner);
        expect(runs.map((r) => r.t).join('')).toBe('這是重點，也是強調。');
        expect(runs.find((r) => r.b).t).toBe('重點');
    });
});
describe('mixed Chinese and English rendering', () => {
    it('inserts a quarter space between Han and Latin', () => {
        expect(autospace('用React寫2個app')).toBe(`用${AUTOSPACE}React${AUTOSPACE}寫${AUTOSPACE}2${AUTOSPACE}個${AUTOSPACE}app`);
        expect(autospace('React框架', '用')).toBe(`${AUTOSPACE}React${AUTOSPACE}框架`);
    });
    it('sets English quotes in the Latin font and leaves Chinese quotes full-width', () => {
        expect(latinQuotes('He said “hi” and it’s ok')).toBe('He said <span class="ip-lq">“</span>hi<span class="ip-lq">”</span> and it<span class="ip-lq">’</span>s ok');
        expect(latinQuotes('他說“好”')).toBe('他說“好”');
    });
    it('puts Latin-only font families before the Chinese ones', () => {
        const l = layoutFor('classic', 'tc');
        expect(fontStack('serif', l)[0]).toBe('QJ Latin Serif');
        expect(fontStack('serif', { ...l, latinFont: 'cjk' })[0]).toBe('Noto Serif TC');
        expect(fontStack('serif', layoutFor('western'))[0]).toBe('Noto Serif');
    });
});
describe('parentheses font', () => {
    const ctx = { images: [], script: 'tc', en: false, label: () => '1', deco: { paren: true, space: false } };
    it('wraps the text inside full-width parentheses', () => {
        expect(runsHTML([{ t: '甲（乙丙）丁' }], undefined, false, ctx.deco)).toBe('甲（<span class="ip-pa">乙丙</span>）丁');
    });
    it('keeps nested parentheses and bold runs inside one span each', () => {
        const html = runsHTML(parseInline('甲（乙**丙（丁）**戊）己'), undefined, false, ctx.deco);
        expect(html).toBe('甲（<span class="ip-pa">乙</span><strong><span class="ip-pa">丙（丁）</span></strong><span class="ip-pa">戊</span>）己');
    });
    it('continues the parenthesis font on the next page', () => {
        const b = { type: 'para', runs: [{ t: '甲（乙丙丁）戊' }] };
        expect(blockHTML(b, ctx, 3)).toContain('<span class="ip-pa">丙丁</span>）戊');
    });
    it('is configurable per template and saved with the project', () => {
        expect(layoutFor('classic').parenFont).toBe('kai');
        expect(layoutFor('literary').parenFont).toBe('serif');
        expect(layoutFor('western').parenFont).toBe('none');
        const it2 = parseInterior({ layout: { template: 'classic', parenFont: 'sans', parenScale: 0.9, quotes: 'curly', punct: false } }, 'tc', 1);
        expect(it2.layout).toMatchObject({ parenFont: 'sans', parenScale: 0.9, quotes: 'curly', punct: false, autospace: true, latinFont: 'match' });
        // 舊檔沒有這些欄位時用模板預設值
        expect(parseInterior({ layout: { template: 'guji' } }, 'tc', 1).layout).toMatchObject({ punct: true, quotes: 'auto', parenFont: 'kai', parenScale: 0.9 });
    });
});
describe('chapter preparation', () => {
    it('fixes punctuation in titles, paragraphs and notes and counts the fixes', () => {
        const l = layoutFor('classic', 'tc');
        const pc = prepareChapter({ id: 'c', kind: 'body', volume: 0, md: '# 導論:問題\n\n他說"好",然後走了[^1].\n\n[^1]: 見(Smith,2020).' }, 1, l, []);
        expect(pc.title).toBe('導論：問題');
        expect(pc.blocks[0]).toMatchObject({ type: 'para' });
        expect(pc.blocks[0].runs.map((r) => r.t).join('')).toBe('他說「好」，然後走了。');
        expect(pc.notes.get('1').map((r) => r.t).join('')).toBe('見（Smith,2020）。');
        expect(pc.fixes).toBeGreaterThan(4);
        const off = prepareChapter({ id: 'c', kind: 'body', volume: 0, md: '# 導論:問題' }, 1, { ...l, punct: false }, []);
        expect(off.title).toBe('導論:問題');
        expect(off.fixes).toBe(0);
    });
});
describe('Latin-only font faces', () => {
    it('are bundled for serif and sans without the shared punctuation', async () => {
        const { readFileSync } = await import('node:fs');
        const css = readFileSync('src/styles/fonts.css', 'utf8');
        for (const fam of ['QJ Latin Serif', 'QJ Latin Sans'])
            expect(css).toContain(`font-family: '${fam}'`);
        // “”‘’—… 不在西文字族的範圍裡，仍由中文字族排成全形
        expect(css).not.toMatch(/QJ Latin[^}]*U\+20/);
    });
});
describe('review follow-ups', () => {
    it('keeps quotation marks that span paragraphs', () => {
        expect(fx('他說「第一段。')).toBe('他說「第一段。');
        expect(fx('第二段。」他說「第三段。」')).toBe('第二段。」他說「第三段。」');
    });
    it('treats trailing possessive apostrophes as apostrophes', () => {
        expect(fx("The students’ books are James’ property.")).toBe('The students’ books are James’ property.');
        expect(fx("The students' books")).toBe('The students’ books');
        expect(fx('He said ‘yes’ to it.')).toBe('He said ‘yes’ to it.');
    });
    it('leaves URLs untouched', () => {
        const { runs } = fixRuns([{ t: '見https://example.com/搜尋?q=中文,再看.' }], corner);
        expect(runs.map((r) => r.t).join('')).toBe('見https://example.com/搜尋?q=中文，再看。');
    });
    it('ignores parentheses in inline code when continuing on the next page', () => {
        const ctx = { images: [], script: 'tc', en: false, label: () => '1', deco: { paren: true, space: false } };
        const b = { type: 'para', runs: [{ t: '（', code: true }, { t: '甲乙丙丁' }] };
        expect(blockHTML(b, ctx, 3)).not.toContain('ip-pa');
    });
    it('marks index terms before normalising the text', async () => {
        const { termMatcher, parseTerms } = await import('../src/interior/indexer');
        const m = termMatcher(parseTerms('ＡＩ\n中 English').rules);
        const pc = prepareChapter({ id: 'c', kind: 'body', volume: 0, md: '# 章\n\nＡＩ 與 中 English' }, 1, layoutFor('classic', 'tc'), [], m);
        const runs = pc.blocks[0].runs;
        expect(runs.filter((r) => r.ix).length).toBe(2);
    });
});
describe('long URLs', () => {
    const U = (u) => `<span class="ip-url">${u}</span>`;
    it('marks URLs so they can break anywhere instead of jumping to the next line', () => {
        expect(runsHTML([{ t: '中国政府网，https://www.gov.cn/zhengce/202310/content_6908396.htm。' }])).toBe(`中国政府网，${U('https://www.gov.cn/zhengce/202310/content_6908396.htm')}。`);
        expect(runsHTML([{ t: 'See https://example.com/a.' }])).toBe(`See ${U('https://example.com/a')}.`);
        expect(runsHTML([{ t: '(https://example.com/a).' }])).toBe(`(${U('https://example.com/a')}).`);
    });
    it('marks DOIs and paths but leaves ordinary words, numbers and short tokens alone', () => {
        expect(runsHTML([{ t: 'doi:10.1000/xyz123abc' }])).toBe(U('doi:10.1000/xyz123abc'));
        expect(runsHTML([{ t: 'internationalization 1234567890.5 e.g. U.S.' }])).toBe('internationalization 1234567890.5 e.g. U.S.');
        expect(runsHTML([{ t: 'internationalization. Introduction: questionable? (internationalization) a.b.c.....' }])).toBe('internationalization. Introduction: questionable? (internationalization) a.b.c.....');
    });
    it('keeps escaping, vertical text and autospace intact', () => {
        const html = runsHTML([{ t: '見http://a.example.com/?q=1&r=2' }], undefined, false, { paren: true, space: true });
        expect(html).toBe(`見${AUTOSPACE}${U('http://a.example.com/?q=1&amp;r=2')}`);
        expect(html).not.toMatch(/[\uE0B0\uE0B1]/);
        expect(runsHTML([{ t: '網址https://www.gov.cn/a' }], undefined, true)).toBe(`網址${U('https://www.gov.cn/a')}`);
        // 直排：網址裡的數字不直立，網址外的照舊
        expect(runsHTML([{ t: '2022年https://www.gov.cn/2022-09/15/a.htm' }], undefined, true)).toBe(`<span class="ip-up">2022</span>年${U('https://www.gov.cn/2022-09/15/a.htm')}`);
    });
});
