import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { artOf, filterCovers, searchText, toneOf } from '../src/template/coverSearch';
import { PICKABLE } from '../src/template/coverTemplates';
import { MASTER_SPECS } from '../src/template/masters';
import { cleanIds } from '../src/ui/coverPrefs';

describe('Cover-07 封面樣式中心', () => {
  it('50 款都有設計規格摘要，02–50 與規格文件逐字一致', () => {
    const doc = readFileSync('docs/cover-masters/design-specification.md', 'utf8');
    for (const { master } of PICKABLE) {
      const s = MASTER_SPECS[master.id];
      expect(s, master.id).toBeDefined();
      if (master.id === 'pcm-wenheng') continue;
      for (const v of [s!.layout, s!.title, s!.image, s!.craft]) expect(doc, master.id).toContain(v);
    }
  });

  it('書系、色調、圖像與關鍵字篩選', () => {
    expect(filterCovers(PICKABLE, { category: 'science' })).toHaveLength(7);
    expect(filterCovers(PICKABLE, { q: '山水' }).map((p) => p.templateId)).toContain('pcm-shanhe');
    expect(filterCovers(PICKABLE, { q: 'atlas' }).map((p) => p.templateId)).toEqual(expect.arrayContaining(['pcm-huantu', 'pcm-xingtu']));
    expect(filterCovers(PICKABLE, { q: '37' }).map((p) => p.templateId)).toContain('pcm-xingtu');
    expect(filterCovers(PICKABLE, { q: 'wenheng' }).map((p) => p.templateId)).toEqual(['classic']);
    const dark = filterCovers(PICKABLE, { tone: 'dark' });
    expect(dark.map((p) => p.templateId)).toEqual(expect.arrayContaining(['pcm-xingtu', 'pcm-xuansi', 'pcm-jiyue']));
    expect(dark.every((p) => toneOf(p.master) === 'dark')).toBe(true);
    expect(artOf(PICKABLE.find((p) => p.templateId === 'pcm-shanhe')!.master)).toBe('museum');
    expect(artOf(PICKABLE.find((p) => p.templateId === 'pcm-xingtu')!.master)).toBe('data');
    expect(filterCovers(PICKABLE, { art: 'museum', category: 'history' }).length).toBeGreaterThan(2);
    expect(searchText(PICKABLE[1]!.master)).toContain('elegance');
  });

  it('收藏與最近使用照順序，退役模板與不認得的 ID 不收', () => {
    expect(filterCovers(PICKABLE, { category: 'favorites' }, ['pcm-xingtu', 'classic']).map((p) => p.templateId)).toEqual(['pcm-xingtu', 'classic']);
    expect(cleanIds(['pcm-wenheng', 'classic', 'grid', 'pcm-moyun', 42, 'nope'])).toEqual(['classic', 'pcm-moyun']);
  });
});
