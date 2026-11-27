import { describe, expect, it } from 'vitest';
import { createChapter, ensureInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { fromSeries, seriesSeed } from '../src/core/series';
describe('書系範本', () => {
    it('保留模板、開本、出版社與內文版式，去掉書名、作者、書號與稿件', () => {
        const p = createProject('sample', 'classic');
        p.style.palette.band = '#123456';
        p.volumes[0].spec.trimWidth = 155;
        p.volumes[0].isbn = '9787010268163';
        p.content.publisherZh = '某某出版社';
        const it = ensureInterior(p);
        it.layout.fontSize = 10.5;
        it.chapters.push(createChapter('# 一', 0));
        const n = fromSeries(seriesSeed(p), '新書');
        expect(n.id).not.toBe(p.id);
        expect(n.name).toBe('新書');
        expect(n.style.palette.band).toBe('#123456');
        expect(n.volumes).toHaveLength(1);
        expect(n.volumes[0].spec.trimWidth).toBe(155);
        expect(n.volumes[0].isbn).toBe('');
        expect(n.content.publisherZh).toBe('某某出版社');
        expect(n.content.titleLine1).toBe('');
        expect(n.content.authors.every((a) => !a.name)).toBe(true);
        expect(n.interior?.layout.fontSize).toBe(10.5);
        expect(n.interior?.chapters).toEqual([]);
    });
});
