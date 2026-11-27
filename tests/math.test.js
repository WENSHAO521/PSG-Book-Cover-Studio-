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
