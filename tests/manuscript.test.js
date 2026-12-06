import { describe, expect, it } from 'vitest';
import { createChapter, defaultInterior } from '../src/core/interior';
import { missingImages, sectionHeadings } from '../src/ui/manuscript/Structure';
describe('manuscript structure', () => {
    it('lists second-level headings, skipping code blocks and anchors', () => {
        const md = '# 第一章\n\n## 第一節 起源 {#s1}\n\n```\n## not a heading\n```\n\n### 小節\n\n## 第二節\n';
        expect(sectionHeadings(md)).toEqual(['第一節 起源', '第二節']);
    });
    it('finds figures the manuscript cites but the library lacks', () => {
        const it0 = defaultInterior('tc');
        it0.chapters.push(createChapter('# 一\n\n![圖說](fig-1.png)\n\n![圖說](Fig-2.PNG)\n', 0));
        it0.images.push({ id: 'a', name: 'fig-2.png', src: 'data:', width: 10, height: 10 });
        expect(missingImages(it0).map((m) => m.src)).toEqual(['fig-1.png']);
    });
});
