import { describe, expect, it } from 'vitest';
import { suggestedSpine } from '../src/core/geometry';
import { ALL_PAPERS, PAPER_GROUPS, paperById, paperDetail, paperOf } from '../src/core/papers';
import { createProject, parseProject, serializeProject } from '../src/core/project';
import { diffProjects } from '../src/core/diff';
import { paperLabel, specSheet } from '../src/core/specsheet';
import { ALL_TRIMS, TRIM_GROUPS } from '../src/core/trimSizes';

describe('全球內文印刷用紙', () => {
  it('分成中國大陸、台港、日本、韓國、歐洲、北美六組，每組至少五種紙', () => {
    expect(PAPER_GROUPS.map((g) => g.id)).toEqual(['cn', 'tw', 'jp', 'kr', 'eu', 'na']);
    for (const g of PAPER_GROUPS) expect(g.papers.length, g.id).toBeGreaterThanOrEqual(5);
  });

  it('代號不重複，克重與每張厚度都在合理範圍，厚度可用 0.005 mm 的步進輸入', () => {
    expect(new Set(ALL_PAPERS.map((p) => p.id)).size).toBe(ALL_PAPERS.length);
    for (const p of ALL_PAPERS) {
      expect(p.thickness, p.id).toBeGreaterThan(0.03);
      expect(p.thickness, p.id).toBeLessThan(0.2);
      expect(p.gsm, p.id).toBeGreaterThanOrEqual(35);
      expect(p.gsm, p.id).toBeLessThanOrEqual(170);
      expect(Math.abs(Math.round(p.thickness / 0.005) * 0.005 - p.thickness), p.id).toBeLessThan(1e-9);
      expect(paperDetail(p)).toContain(`${p.gsm} g/m²`);
    }
  });

  it('舊版九種紙的代號與厚度不變', () => {
    const legacy: [string, number][] = [
      ['offset60', 0.075], ['offset70', 0.085], ['offset80', 0.1], ['offset100', 0.12],
      ['light60', 0.1], ['light70', 0.115], ['light80', 0.13], ['coated105', 0.09], ['coated128', 0.11],
    ];
    for (const [id, t] of legacy) expect(paperById(id)?.thickness, id).toBe(t);
  });

  it('舊書稿沒有紙種代號時依紙厚對應；有代號時同厚度的紙也分得開', () => {
    expect(paperOf({ paperThickness: 0.1 })?.id).toBe('offset80');
    expect(paperOf({ paper: 'tw-wf60', paperThickness: 0.1 })?.id).toBe('tw-wf60');
    expect(paperOf({ paper: 'kr-mojo80', paperThickness: 0.1 })?.id).toBe('kr-mojo80');
    // 手動改過紙厚、代號已不相符時，不再沿用代號
    expect(paperOf({ paper: 'kr-mojo80', paperThickness: 0.12 })?.id).toBe('offset100');
    expect(paperOf({ paperThickness: 0.123 })).toBeUndefined();
  });

  it('選紙後書脊依該紙厚度試算', () => {
    const p = paperById('us-natural55')!;
    expect(suggestedSpine({ pages: 320, paperThickness: p.thickness, bindingAllowance: 1 })).toBe(23.4);
    const j = paperById('jp-bunko52')!;
    expect(suggestedSpine({ pages: 320, paperThickness: j.thickness, bindingAllowance: 1 })).toBe(13);
  });

  it('紙種存檔重開不變，未知代號丟棄，差異清單列出紙種', () => {
    const p = createProject('sample');
    const before = parseProject(serializeProject(p));
    p.volumes[0]!.spec.paper = 'jp-shoseki72';
    p.volumes[0]!.spec.paperThickness = 0.115;
    const back = parseProject(serializeProject(p));
    expect(back.volumes[0]!.spec.paper).toBe('jp-shoseki72');
    expect(paperOf(back.volumes[0]!.spec)?.id).toBe('jp-shoseki72');
    expect(diffProjects(before, back).some((c) => c.text.startsWith('內文紙種'))).toBe(true);
    const raw = JSON.parse(serializeProject(p));
    raw.project.volumes[0].spec.paper = 'no-such-paper';
    expect(parseProject(raw).volumes[0]!.spec.paper).toBeUndefined();
  });

  it('印製規格單寫出紙名、地區、克重與每張厚度', () => {
    const p = createProject('sample');
    Object.assign(p.volumes[0]!.spec, { paper: 'eu-wove80', paperThickness: 0.12 });
    expect(paperLabel(p.volumes[0]!.spec)).toBe('Book wove cream 80 g（歐洲，約 80 g/m²，每張約 0.12 mm）');
    expect(specSheet(p)).toContain('內文用紙：Book wove cream 80 g（歐洲');
    expect(paperLabel({ ...p.volumes[0]!.spec, paper: undefined, paperThickness: 0.123 })).toBe('每張厚 0.123 mm 的紙');
  });
});

describe('常用開本含韓國尺寸', () => {
  it('韓國一組，代號全站不重複', () => {
    const kr = TRIM_GROUPS.find((g) => g.id === 'kr');
    expect(kr?.sizes.map((t) => t.id)).toEqual(['krsinguk', 'krguk', 'krcrown', 'kr46', 'kr46b']);
    expect(new Set(ALL_TRIMS.map((t) => t.id)).size).toBe(ALL_TRIMS.length);
  });
});
