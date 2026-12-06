import { describe, expect, it } from 'vitest';
import { checkInterior, figureRefs } from '../src/interior/check';
import { proofread } from '../src/interior/proof';
import { createChapter, layoutFor, createImage } from '../src/core/interior';
import { DEFAULT_INTERIOR_TEMPLATE } from '../src/interior/templates';
import { parseChapter } from '../src/interior/markdown';
import { checkTypesetPages } from '../src/core/preflight';
import { createProject } from '../src/core/project';
describe('內文印前檢查', () => {
    const layout = layoutFor(DEFAULT_INTERIOR_TEMPLATE, 'tc');
    const size = { width: 170, height: 240 };
    it('找出缺圖、低解析度與沒用到的圖片', () => {
        const ch = createChapter('# 第一章\n\n![圖說](a.png)\n\n![](missing.png){width=50%}\n', 0);
        const small = createImage('a.png', 'data:image/png;base64,AA', 600, 400);
        const extra = createImage('extra.png', 'data:image/png;base64,AA', 3000, 2000);
        const f = checkInterior({ chapters: [ch], allChapters: [ch], images: [small, extra], layout, size, result: null });
        expect(f.find((x) => x.title.startsWith('缺圖'))?.severity).toBe('error');
        expect(f.find((x) => x.id.startsWith('ppi-'))?.title).toMatch(/a\.png 約 \d+ ppi/);
        expect(f.find((x) => x.id === 'unused')?.title).toContain('1 張');
    });
    it('讀出圖片寬度百分比', () => {
        expect(figureRefs('![x](b.jpg "說明"){width=60%}')).toEqual([{ src: 'b.jpg', width: 60 }]);
    });
});
describe('校對', () => {
    const ch = (md) => [{ id: 'c1', md, title: '' }];
    it('繁體稿裡的簡體字', () => {
        const h = proofread(ch('這是一个測試，这裡有问題。'), 'tc');
        expect(h.filter((x) => x.kind === 'script').map((x) => x.title)).toEqual(['簡體字「个」', '簡體字「这」', '簡體字「问」']);
    });
    it('異體字混用、標點不成對、誤疊字', () => {
        const h = proofread(ch('這裏與那裡。他說「好。我們的的書（上'), 'tc');
        expect(h.some((x) => x.kind === 'variant' && x.title.includes('裏'))).toBe(true);
        expect(h.filter((x) => x.kind === 'pair').map((x) => x.title)).toEqual(['「」 不成對', '（） 不成對']);
        const rep = h.find((x) => x.kind === 'repeat');
        expect(rep.title).toBe('重複「的的」');
        expect('這裏與那裡。他說「好。我們的的書（上'.slice(rep.offset, rep.offset + rep.length)).toBe('的的');
    });
    it('連結網址與程式碼不檢查', () => {
        expect(proofread(ch('見[網站](http://x.cn/这个)與`这个`。'), 'tc')).toEqual([]);
    });
});
describe('圖片替代文字', () => {
    it('有圖說時取方括號文字', () => {
        const b = parseChapter('# 章\n\n![地圖顯示三條河流](map.png "圖說：河流")').blocks.find((x) => x.type === 'figure');
        expect(b && b.type === 'figure' && b.alt).toBe('地圖顯示三條河流');
    });
});
describe('書脊跟內文頁數', () => {
    it('頁數差很多時報錯', () => {
        const spec = { ...createProject('sample').volumes[0].spec, pages: 200, spine: 20, paperThickness: 0.1, bindingAllowance: 0 };
        expect(checkTypesetPages(spec, 199, 'print')).toBeNull();
        expect(checkTypesetPages(spec, 260, 'print')?.severity).toBe('error');
        expect(checkTypesetPages(spec, 204, 'print')?.severity).toBe('warning');
    });
});
import { collectAnchors, resolveRefs } from '../src/interior/engine';
describe('交叉引用', () => {
    const layout = layoutFor(DEFAULT_INTERIOR_TEMPLATE, 'tc');
    it('圖、表、小標與章的編號', () => {
        const c1 = { ...createChapter('# 緒論 {#intro}\n\n正文', 0), kind: 'body' };
        const c2 = { ...createChapter('# 河流\n\n## 水系 {#sec-water}\n\n![圖說](a.png){#fig-map width=50%}\n\n表：流量 {#tbl-flow}\n\n| a | b |\n| - | - |\n| 1 | 2 |\n', 0), kind: 'body' };
        const numbers = new Map([[c2.id, 1]]);
        const a = collectAnchors([c1, c2], numbers, layout);
        expect(a.get('fig-map')).toBe('圖 1-1');
        expect(a.get('tbl-flow')).toBe('表 1-1');
        expect(a.get('intro')).toBe('「緒論」');
        const missing = [];
        expect(resolveRefs('見[@fig-map]與[@tbl-flow]，`[@fig-map]`，[@nope]', a, missing)).toBe('見圖 1-1與表 1-1，`[@fig-map]`，??nope');
        expect(missing).toEqual(['nope']);
        expect(resolveRefs('~~~\n[@fig-map]\n~~~\n[@fig-map]', a)).toBe('~~~\n[@fig-map]\n~~~\n圖 1-1');
    });
    it('錨點不會留在標題與表題裡', () => {
        const p = parseChapter('# 章 {#c}\n\n## 小節 {#s}\n');
        expect(p.titleText).toBe('章');
        expect(p.titleId).toBe('c');
        const h = p.blocks[0];
        expect(h.type === 'heading' && h.runs.map((r) => r.t).join('')).toBe('小節');
    });
});
describe('稿件自己寫的圖表號', () => {
    const layout = layoutFor(DEFAULT_INTERIOR_TEMPLATE, 'sc');
    it('表0-1 照用，不自動改成表 1', async () => {
        const { prepareChapter } = await import('../src/interior/engine');
        const ch = { ...createChapter('# 导论\n\n表0-1　本书的研究问题\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n表 二 自动\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n![图0-2 研究框架](f.png)\n', 0), kind: 'front' };
        const pc = prepareChapter(ch, 0, layout, []);
        const tables = pc.blocks.filter((b) => b.type === 'table');
        expect(tables[0].type === 'table' && tables[0].label).toBe('表0-1');
        expect(tables[0].type === 'table' && tables[0].caption.map((r) => r.t).join('')).toBe('本书的研究问题');
        const fig = pc.blocks.find((b) => b.type === 'figure');
        expect(fig?.type === 'figure' && fig.label).toBe('图0-2');
        expect(fig?.type === 'figure' && fig.caption.map((r) => r.t).join('')).toBe('研究框架');
    });
});
import { chapterTitle } from '../src/core/interior';
describe('章名錨點', () => {
    it('不影響章名與是否編號', () => {
        expect(chapterTitle('# 緒論 {#intro}\n')).toBe('緒論');
    });
});
describe('appendix namespaces', () => {
    it('keeps explicit appendix letters independent of ordinary chapter numbers', () => {
        const layout = layoutFor(DEFAULT_INTERIOR_TEMPLATE, 'tc');
        const a = createChapter('# 附錄 A：研究工具 {#app-a}\n\n![示意](a.png){#fig-a}\n\n表：資料 {#tbl-a}\n\n| a |\n| - |\n| 1 |');
        const b = createChapter('# Appendix B: Evidence {#app-b}\n\n![示意](b.png){#fig-b}');
        const c = createChapter('# 普通章\n\n![示意](c.png){#fig-c}');
        const anchors = collectAnchors([a, b, c], new Map([[c.id, 1]]), layout);
        expect(a.kind).toBe('back');
        expect(anchors.get('app-a')).toBe('「附錄 A：研究工具」');
        expect(anchors.get('fig-a')).toBe('圖 A-1');
        expect(anchors.get('tbl-a')).toBe('表 A-1');
        expect(anchors.get('fig-b')).toBe('圖 B-1');
        expect(anchors.get('fig-c')).toBe('圖 1-1');
    });
});
