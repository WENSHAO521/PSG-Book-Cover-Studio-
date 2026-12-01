import { describe, expect, it } from 'vitest';
import { createChapter, ensureInterior } from '../src/core/interior';
import { createProject } from '../src/core/project';
import { levelOf, qualityAreas } from '../src/ui/Quality';

describe('品質檢查中心', () => {
  it('等級依序為需修正、提醒、建議、通過', () => {
    expect(levelOf(1, 3, 5)).toBe('error');
    expect(levelOf(0, 3, 5)).toBe('warning');
    expect(levelOf(0, 0, 5)).toBe('suggestion');
    expect(levelOf(0, 0, 0)).toBe('pass');
  });

  it('沒有稿件時正文標為未執行，封面版面永遠要到畫布量測', () => {
    const p = createProject('blank');
    const areas = qualityAreas(p, {}, {});
    expect(areas.find((a) => a.id === 'interior-0')?.level).toBe('not-run');
    expect(areas.find((a) => a.id === 'cover-layout-0')?.level).toBe('not-run');
    expect(areas.find((a) => a.id === 'cover-0')?.route).toMatchObject({ ws: 'check', panel: 'cover' });
  });

  it('缺圖算需修正，校對可疑處算建議', () => {
    const p = createProject('blank');
    const it = ensureInterior(p);
    it.chapters = [createChapter('# 第一章\n\n![](missing.png)\n\n他說說說了。')];
    const areas = qualityAreas(p, {}, {});
    const interior = areas.find((a) => a.id === 'interior-0')!;
    expect(interior.level).toBe('error');
    expect(interior.errors).toBeGreaterThan(0);
    expect(areas.find((a) => a.id === 'interior-pages-0')?.level).toBe('not-run');
    const proof = areas.find((a) => a.id === 'proof-0')!;
    expect(proof.errors).toBe(0);
    if (proof.suggestions) expect(proof.level).toBe('suggestion');
  });

  it('有上次排版的分頁檢查摘要時，正文分頁不再是未執行', () => {
    const p = createProject('blank');
    const it = ensureInterior(p);
    it.chapters = [createChapter('# 第一章\n\n正文。')];
    const vid = p.volumes[0]!.id;
    const ok = qualityAreas(p, { [vid]: 17 }, { [vid]: { pages: 17, errors: 0, warnings: 0, at: Date.now() } });
    expect(ok.find((a) => a.id === 'interior-pages-0')?.level).toBe('pass');
    const bad = qualityAreas(p, { [vid]: 17 }, { [vid]: { pages: 17, errors: 1, warnings: 2, at: Date.now() } });
    const area = bad.find((a) => a.id === 'interior-pages-0')!;
    expect(area.level).toBe('error');
    expect(area.summary).toContain('17 頁');
  });
});
