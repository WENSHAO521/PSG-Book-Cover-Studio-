import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { artOf, filterCovers, toneOf } from '../src/template/coverSearch';
import { PICKABLE } from '../src/template/coverTemplates';
import { MASTER_SPECS } from '../src/template/masters';
import { cleanIds } from '../src/ui/coverPrefs';

describe('Cover-07 封面樣式中心', () => {
  it('每款都有設計規格摘要；A–E 取自版式說明', () => {
    const doc = readFileSync('docs/cover-masters/design-specification.md', 'utf8');
    for (const { master } of PICKABLE) {
      const s = MASTER_SPECS[master.id];
      expect(s, master.id).toBeDefined();
      for (const v of [s!.layout, s!.title, s!.image, s!.craft]) expect(v, master.id).toBeTruthy();
    }
    // 退役的 02–50 規格仍與規格文件逐字一致
    for (const [id, s] of Object.entries(MASTER_SPECS)) {
      if (id === 'pcm-wenheng' || /^pcm-[a-e]-/.test(id)) continue;
      for (const v of [s.layout, s.title, s.image, s.craft]) expect(doc, id).toContain(v);
    }
  });

  it('書系、色調、圖像與關鍵字篩選', () => {
    expect(filterCovers(PICKABLE, { category: 'geometric' })).toHaveLength(5);
    expect(filterCovers(PICKABLE, { q: '題簽' }).map((p) => p.templateId)).toContain('pcm-c-tiqian');
    expect(filterCovers(PICKABLE, { q: 'wenheng' }).map((p) => p.templateId)).toEqual(['classic']);
    const dark = filterCovers(PICKABLE, { tone: 'dark' });
    expect(dark.map((p) => p.templateId)).toEqual(expect.arrayContaining(['pcm-a-yedu', 'pcm-c-tiqian', 'pcm-c-jiandu']));
    expect(dark.every((p) => toneOf(p.master) === 'dark')).toBe(true);
    expect(artOf(PICKABLE.find((p) => p.templateId === 'pcm-d-changtian')!.master)).toBe('museum');
    expect(filterCovers(PICKABLE, { art: 'museum', category: 'image' })).toHaveLength(3);
  });

  it('收藏與最近使用照順序，退役模板與不認得的 ID 不收', () => {
    expect(filterCovers(PICKABLE, { category: 'favorites' }, ['pcm-e-qihao', 'classic']).map((p) => p.templateId)).toEqual(['pcm-e-qihao', 'classic']);
    expect(cleanIds(['pcm-wenheng', 'classic', 'grid', 'pcm-moyun', 'pcm-a-mohen', 42, 'nope'])).toEqual(['classic', 'pcm-a-mohen']);
  });
});
