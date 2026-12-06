import { describe, expect, it } from 'vitest';
import { layoutFor } from '../src/core/interior';
import { checkInterior } from '../src/interior/check';
import { collectAnchors, makeLabeler } from '../src/interior/engine';
import { parseChapter, parseInline } from '../src/interior/markdown';
import { mathError, mathHTML, mathToMathML } from '../src/interior/math';
import { blockHTML, unitCount } from '../src/interior/render';
import { fixRuns } from '../src/interior/typography';
import { createChapter } from '../src/core/interior';
describe('LaTeX 公式', () => {
    it('行內 $…$：金額與貨幣符號不當成公式', () => {
        expect(parseInline('質能 $E=mc^2$ 方程').map((r) => r.math ?? r.t)).toEqual(['質能 ', 'E=mc^2', ' 方程']);
        for (const s of ['價格 $100 與 $200', 'US$5 和 HK$10', '$ 不是公式 $', '單獨的 $'])
            expect(parseInline(s).some((r) => r.math !== undefined), s).toBe(false);
        expect(parseInline('跳脫 \\$x$ 不算').some((r) => r.math !== undefined)).toBe(false);
    });
    it('公式整個算一個單位，不會被分頁拆開', () => {
        expect(unitCount(parseInline('a$\\frac{1}{2}$b'))).toBe(3);
    });
    it('標點整理不會吃掉公式', () => {
        const runs = parseInline('因此,$x+y$,成立.');
        const out = fixRuns(runs, { quotes: 'corner', autospace: true }).runs;
        expect(out.filter((r) => r.math !== undefined).map((r) => r.math)).toEqual(['x+y']);
    });
    it('獨立公式 $$…$$ 可跨行，有 {#eq:名稱} 時依章編號並可交叉引用', () => {
        const md = '# 章\n\n$$\na^2+b^2\n=c^2\n$$ {#eq:pyth}\n\n$$ x = 1 $$\n\n見 [@eq:pyth]。';
        const { blocks } = parseChapter(md);
        const maths = blocks.filter((b) => b.type === 'math');
        expect(maths).toEqual([{ type: 'math', tex: 'a^2+b^2\n=c^2', id: 'eq:pyth' }, { type: 'math', tex: 'x = 1' }]);
        const l = layoutFor('classic', 'tc');
        const labeled = blocks.map(makeLabeler('body', 3, l)).filter((b) => b.type === 'math');
        expect(labeled.map((b) => (b.type === 'math' ? b.label : ''))).toEqual(['(3.1)', undefined]);
        const ch = createChapter(md);
        expect(collectAnchors([ch], new Map([[ch.id, 3]]), l).get('eq:pyth')).toBe('式（3.1）');
    });
    it('輸出 KaTeX HTML 並附 MathML；EPUB 換成純 MathML', () => {
        const h = mathHTML('\\sqrt{x}', false);
        expect(h).toContain('class="katex"');
        expect(h).toContain('<math');
        const epub = mathToMathML(`<p>a ${h} b</p>`);
        expect(epub).toContain('<math');
        expect(epub).not.toContain('katex-html');
        expect(epub).not.toContain('<!--/m-->');
        const block = blockHTML({ type: 'math', tex: 'x', label: '(1.1)' }, { images: [], script: 'tc', en: false, label: () => '' });
        expect(block).toContain('ip-math has-num');
        expect(block).toContain('<span class="ip-eqn">(1.1)</span>');
    });
    it('寫錯的公式照原文標紅，品質檢查列為需修正', () => {
        expect(mathError('\\frac{1}{')).not.toBeNull();
        expect(mathError('\\frac{1}{2}')).toBeNull();
        expect(mathHTML('\\frac{1}{', false)).toContain('ip-math-error');
        const ch = createChapter('# 章\n\n錯誤 $\\frac{1}{$ 公式。');
        const f = checkInterior({ chapters: [ch], allChapters: [ch], images: [], layout: layoutFor('classic', 'tc'), size: { width: 170, height: 240 }, result: null });
        expect(f.some((x) => x.severity === 'error' && x.title.startsWith('公式有誤'))).toBe(true);
    });
});
describe('公式：審查修正', () => {
    it('標題裡的公式留在純文字與章名裡', async () => {
        const { runsText } = await import('../src/interior/markdown');
        const { prepareChapter } = await import('../src/interior/engine');
        expect(runsText(parseInline('關於 $E=mc^2$'))).toBe('關於 E=mc^2');
        const ch = createChapter('# 第一章 關於 $E=mc^2$\n\n正文。');
        const p = prepareChapter(ch, 1, layoutFor('classic', 'tc'), []);
        expect(p.label).toBe('第一章');
        expect(p.titleRuns.some((r) => r.math === 'E=mc^2')).toBe(true);
        expect(p.titleRuns.map((r) => r.t).join('')).toBe('關於 ');
    });
    it('獨立公式後同一行的文字不會丟', () => {
        const { blocks } = parseChapter('$$x$$，因此成立。');
        expect(blocks[0]).toMatchObject({ type: 'math', tex: 'x' });
        expect(blocks[1]).toMatchObject({ type: 'para' });
        expect(blocks[1].type === 'para' && blocks[1].runs.map((r) => r.t).join('')).toBe('，因此成立。');
    });
    it('表格、圖說與注釋裡寫錯的公式也列為需修正', () => {
        const ch = createChapter('# 章\n\n| 甲 | 乙 |\n| --- | --- |\n| $\\frac{1}{$ | 2 |\n\n正文[^1]。\n\n[^1]: 注 $\\sqrt{$。');
        const f = checkInterior({ chapters: [ch], allChapters: [ch], images: [], layout: layoutFor('classic', 'tc'), size: { width: 170, height: 240 }, result: null });
        expect(f.filter((x) => x.title.startsWith('公式有誤')).length).toBe(2);
    });
});
describe('公式：收尾修正', () => {
    it('強調裡的公式：$a*b$、$x_i$ 的 * 和 _ 不會提早結束強調', () => {
        const a = parseInline('*計算 $a*b$ 現在*');
        expect(a.filter((r) => r.math !== undefined).map((r) => r.math)).toEqual(['a*b']);
        expect(a.every((r) => r.i)).toBe(true);
        const b = parseInline('_數值 $x_i$ 在此_');
        expect(b.filter((r) => r.math !== undefined).map((r) => r.math)).toEqual(['x_i']);
        expect(b.every((r) => r.i)).toBe(true);
        const c = parseInline('**粗體 $a**b$ 結束**');
        expect(c.filter((r) => r.math !== undefined).map((r) => r.math)).toEqual(['a**b']);
        expect(c.every((r) => r.b)).toBe(true);
        // 行內程式碼裡的 $ 不當成公式開頭
        const d = parseInline('*寫 `$x`* 或 `$y`。');
        expect(d.filter((r) => r.code).map((r) => r.t)).toEqual(['$x', '$y']);
        expect(d.find((r) => r.code && r.t === '$x').i).toBe(true);
        expect(d.some((r) => r.t.includes('*'))).toBe(false);
        // 不是公式的 $ 不影響強調
        expect(parseInline('*價格 $100*').every((r) => r.i)).toBe(true);
    });
    it('章名與框題裡寫錯的公式也列為需修正', () => {
        const ch = createChapter('# 第一章 關於 $\\frac{1}{$\n\n::: 定理 中值 $\\sqrt{$\n內容。\n:::\n\n正文。');
        const f = checkInterior({ chapters: [ch], allChapters: [ch], images: [], layout: layoutFor('classic', 'tc'), size: { width: 170, height: 240 }, result: null });
        expect(f.filter((x) => x.title.startsWith('公式有誤')).map((x) => x.title)).toEqual(['公式有誤：\\frac{1}{', '公式有誤：\\sqrt{']);
    });
    it('超寬公式記下自然寬度後，EPUB 仍能換成純 MathML', () => {
        // jsdom 量不到寬度，不加縮放資訊
        expect(mathHTML('x+y', false)).toMatch(/^<span class="ip-mi" data-tex=/);
        const h = mathHTML('\\sqrt{x}', true).replace('class="ip-mathd"', 'class="ip-mathd" style="--mw:42.10"');
        const out = mathToMathML(`<div class="ip-math">${h}</div>`);
        expect(out).toContain('<math');
        expect(out).not.toContain('katex-html');
        expect(out).not.toContain('--mw');
    });
});
