import { describe, expect, it } from 'vitest';
import { createProject } from '../src/core/project';
import { interiorOf } from '../src/core/interior';
import { proofread } from '../src/interior/proof';
import { SAMPLE_CHAPTERS } from '../src/interior/sample';
import { SAMPLE_CHAPTERS_TC } from '../src/interior/sampleTc';
describe('新建書稿的範例用字', () => {
    it('預設仍是簡體範例', () => {
        const p = createProject('sample');
        expect(p.name).toBe('中国发展战略与政策实践');
        expect(p.style.script).toBe('sc');
        expect(p.content.colophon.language).toBe('zh-Hans');
    });
    it('選繁體時封面、版權頁語言與正文預設都用繁體', () => {
        const p = createProject('sample', undefined, undefined, 'tc');
        expect(p.name).toBe('中國發展戰略與政策實踐');
        expect(p.style.script).toBe('tc');
        expect(p.content.colophon.language).toBe('zh-Hant');
        expect(p.content.headings.abstract).toBe('內容提要');
        expect(p.volumes[0].price).toContain('定價');
        expect(interiorOf(p).layout.script).toBe('tc');
        const text = JSON.stringify(p.content);
        const hits = proofread([{ id: 'cover', md: text, title: '' }], 'tc').filter((h) => h.kind === 'script');
        expect(hits.map((h) => h.title)).toEqual([]);
    });
    it('空白繁體書稿也用繁體欄位標題與版權頁語言', () => {
        const p = createProject('blank', undefined, undefined, 'tc');
        expect(p.content.headings.authors).toBe('作者簡介');
        expect(p.content.meta[0]).toContain('出版發行');
        expect(p.content.colophon.language).toBe('zh-Hant');
    });
    it('繁體範例內文與簡體版章數相同，校對找不到簡體字', () => {
        expect(SAMPLE_CHAPTERS_TC).toHaveLength(SAMPLE_CHAPTERS.length);
        const hits = proofread(SAMPLE_CHAPTERS_TC.map((md, i) => ({ id: String(i), md, title: '' })), 'tc').filter((h) => h.kind === 'script');
        expect(hits.map((h) => h.title)).toEqual([]);
    });
});
