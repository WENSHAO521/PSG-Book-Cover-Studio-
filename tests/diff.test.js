import { describe, expect, it } from 'vitest';
import { diffProjects } from '../src/core/diff';
import { createProject } from '../src/core/project';
import { createChapter, ensureInterior } from '../src/core/interior';
describe('快照比較', () => {
    it('列出封面、分冊與內文的改動', () => {
        const a = createProject('sample');
        ensureInterior(a);
        a.interior.chapters.push(createChapter('# 第一章\n\n內容', 0));
        const b = structuredClone(a);
        b.content.subtitle = '新的副書名';
        b.volumes[0].isbn = '9787010268163';
        b.interior.chapters[0].md += '再加一句';
        b.interior.chapters.push(createChapter('# 第二章', 0));
        const t = diffProjects(a, b).map((c) => c.text);
        expect(t.some((x) => x.startsWith('副書名'))).toBe(true);
        expect(t.some((x) => x.startsWith('ISBN'))).toBe(true);
        expect(t).toContain('「第一章」有修改（多 4 字元）');
        expect(t).toContain('新增「第二章」');
        expect(diffProjects(a, structuredClone(a))).toEqual([]);
        const c = structuredClone(b);
        c.interior.chapters.reverse();
        expect(diffProjects(b, c).map((x) => x.text).some((x) => x.startsWith('章節順序有調整'))).toBe(true);
    });
});
