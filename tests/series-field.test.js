import { jsx as _jsx } from "react/jsx-runtime";
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { colophonText } from '../src/core/colophon';
import { bookOf, createProject, parseProject, serializeProject } from '../src/core/project';
import { MasterCover } from '../src/cover/engine';
describe('叢書名＋本冊編號（出版資訊・書目）', () => {
    it('B 系列封面色塊反白印叢書名與編號；沒填時色塊只留色', () => {
        const p = createProject('sample', 'pcm-b-wenku');
        const plain = renderToStaticMarkup(_jsx(MasterCover, { book: bookOf(p), palette: "book" }));
        expect(plain).toContain('data-el="front.seriesMark"');
        expect(plain).not.toContain('data-el="front.series"');
        p.content.seriesName = '當代中國研究叢書';
        p.content.seriesNo = '3';
        const html = renderToStaticMarkup(_jsx(MasterCover, { book: bookOf(p), palette: "book" }));
        expect(html).toMatch(/data-el="front\.series"[^>]*>當代中國研究叢書\u3000<span[^>]*>3<\/span>/);
    });
    it('版權頁：書名後列出叢書項，出版者編目帶（叢書名；編號）', () => {
        const p = createProject('sample');
        expect(colophonText(p).rows.map(([k]) => k)).not.toContain('丛书');
        p.content.seriesName = '當代中國研究叢書';
        p.content.seriesNo = '3';
        p.content.colophon.catalog.mode = 'publisher';
        const t = colophonText(p);
        const keys = t.rows.map(([k]) => k);
        expect(keys.indexOf('丛书')).toBe(keys.indexOf('书名') + 1);
        expect(t.cip.join('\n')).toContain('（當代中國研究叢書；3）');
    });
    it('存檔讀回保留叢書欄位，舊檔沒有這兩欄也能讀', () => {
        const p = createProject('sample');
        p.content.seriesName = '譯叢';
        p.content.seriesNo = '12';
        const back = parseProject(serializeProject(p));
        expect(back.content.seriesName).toBe('譯叢');
        expect(back.content.seriesNo).toBe('12');
        expect(parseProject(serializeProject(createProject('sample'))).content.seriesName).toBeUndefined();
    });
});
