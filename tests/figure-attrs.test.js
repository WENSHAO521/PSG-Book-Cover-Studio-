import { describe, expect, it } from 'vitest';
import { readFigure, sizeOf, writeFigure } from '../src/interior/figureAttrs';
import { parseChapter } from '../src/interior/markdown';
import { layoutFor, parseInterior } from '../src/core/interior';
import { bookClass, bookVars } from '../src/interior/engine';
import { paletteVars, resolvedPalette } from '../src/interior/palettes';
describe('正文圖片的大小與佈局', () => {
    it('讀寫圖片那一行的屬性，保留錨點', () => {
        const line = '![地圖](map.png){#地圖 width=60%}';
        expect(readFigure(line)).toEqual({ layout: 'center', width: 60 });
        const wrapped = writeFigure(line, 'left', 'medium');
        expect(wrapped).toBe('![地圖](map.png){#地圖 width=45% wrap=left}');
        expect(readFigure(wrapped)).toEqual({ layout: 'left', width: 45 });
        expect(sizeOf('left', 45)).toBe('medium');
        expect(writeFigure(wrapped, 'center', 'full')).toBe('![地圖](map.png){#地圖}');
        expect(writeFigure('![圖](a.png)', 'page', 'large')).toBe('![圖](a.png){width=80% place=page}');
        expect(readFigure('正文')).toBeUndefined();
    });
    it('繞排圖解析成 wrap，中文寫法也接受', () => {
        const b = parseChapter('# 章\n\n![圖](a.png){width=40% wrap=right}\n\n![圖](b.png){圖左文右}').blocks.filter((x) => x.type === 'figure');
        expect(b.map((x) => x.type === 'figure' && x.wrap)).toEqual(['right', 'left']);
    });
});
describe('方框裡的表格照正文排', () => {
    it('表格前的段落收框、表格後的段落接回方框（不重印名稱）', () => {
        const blocks = parseChapter('# 章\n\n::: 案例 標題\n前文。\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n後文。\n:::').blocks;
        const paras = blocks.filter((b) => b.type === 'para' && b.box);
        expect(paras.map((b) => b.type === 'para' && [!!b.box.first, !!b.box.pause, !!b.box.resume, !!b.box.last])).toEqual([[true, true, false, false], [false, false, true, true]]);
    });
});
describe('正文配色', () => {
    it('預設色、漸變、自訂色換掉模板的主色變數；讀檔驗證', () => {
        const base = layoutFor('psg-cn-gb');
        expect(paletteVars(base)).toEqual({});
        expect(paletteVars({ ...base, palette: 'indigo' })).toMatchObject({ '--red': '#1f3a68', '--accent': '#1f3a68' });
        const g = { ...base, palette: 'g-sea' };
        expect(paletteVars(g)['--accent-fill']).toBe('linear-gradient(135deg, #1f3a68, #0f8a86)');
        expect(bookClass(g)).toContain('has-accent-fill');
        expect(bookVars(g, { width: 148, height: 210 })['--red']).toBe('#1f3a68');
        expect(resolvedPalette({ ...base, palette: 'indigo', accentColor: '#123456', accentColor2: '#abcdef' })).toEqual({ accent: '#123456', accent2: '#abcdef' });
        const l = parseInterior({ layout: { template: 'psg-cn-gb', palette: 'nope', accentColor: 'red', accentColor2: '#ABCDEF' } }, 'tc', 1).layout;
        expect(l.palette).toBeUndefined();
        expect(l.accentColor).toBeUndefined();
        const ok = parseInterior({ layout: { template: 'psg-cn-gb', palette: 'mono', accentColor: '#AA0000', accentColor2: '#00AA00' } }, 'tc', 1).layout;
        expect(ok).toMatchObject({ palette: 'mono', accentColor: '#aa0000', accentColor2: '#00aa00' });
    });
});
