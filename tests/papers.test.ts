import { describe, expect, it } from 'vitest';
import { suggestedSpine } from '../src/core/geometry';
import { ALL_PAPERS, CUSTOM_PAPER, outdatedPaper, PAPER_GROUPS, paperById, paperDetail, paperGroupOf, paperOf, PREVIOUS_THICKNESS } from '../src/core/papers';
import { checkContent } from '../src/core/preflight';
import { createProject, parseProject, serializeProject } from '../src/core/project';
import { diffProjects } from '../src/core/diff';
import { paperLabel, specSheet } from '../src/core/specsheet';
import { ALL_TRIMS, TRIM_GROUPS } from '../src/core/trimSizes';

describe('全球內文印刷用紙', () => {
  it('分成中國大陸、台港、日本、韓國、歐洲、北美六組，每組至少五種紙', () => {
    expect(PAPER_GROUPS.map((g) => g.id)).toEqual(['cn', 'tw', 'jp', 'kr', 'eu', 'na']);
    for (const g of PAPER_GROUPS) expect(g.papers.length, g.id).toBeGreaterThanOrEqual(5);
  });

  it('代號不重複，克重與每張厚度都在合理範圍，厚度以 0.001 mm 為單位，每種紙都寫明數據出處', () => {
    expect(new Set(ALL_PAPERS.map((p) => p.id)).size).toBe(ALL_PAPERS.length);
    for (const p of ALL_PAPERS) {
      expect(p.thickness, p.id).toBeGreaterThan(0.03);
      expect(p.thickness, p.id).toBeLessThan(0.2);
      expect(p.gsm, p.id).toBeGreaterThanOrEqual(35);
      expect(p.gsm, p.id).toBeLessThanOrEqual(170);
      expect(Math.abs(Math.round(p.thickness / 0.001) * 0.001 - p.thickness), p.id).toBeLessThan(1e-9);
      expect(p.source.trim().length, p.id).toBeGreaterThan(4);
      expect(paperDetail(p)).toContain(`${p.gsm} g/m²`);
      expect(paperDetail(p)).toContain(`數據：${p.source}`);
      // 松厚度（厚度 µm ÷ 克重）要像真的紙：塗布紙 0.6–1.1，其他 1.0–2.4
      const bulk = (p.thickness * 1000) / p.gsm;
      if (p.kind === 'coated' || p.kind === 'matte') expect(bulk, p.id).toBeGreaterThanOrEqual(0.6);
      if (p.kind === 'coated' || p.kind === 'matte') expect(bulk, p.id).toBeLessThanOrEqual(1.1);
      else expect(bulk, p.id).toBeGreaterThanOrEqual(1.0);
      expect(bulk, p.id).toBeLessThanOrEqual(2.4);
    }
  });

  it('台灣磅數依四六版全紙一令換算（×1.055），100 磅銅版約 105 g/m²', () => {
    for (const p of PAPER_GROUPS.find((g) => g.id === 'tw')!.papers) {
      const lb = /(\d+) 磅/.exec(p.label)?.[1];
      if (lb) expect(Math.abs(p.gsm - Number(lb) * 1.055), p.id).toBeLessThanOrEqual(1);
    }
    expect(paperById('tw-tong100')?.gsm).toBe(105);
  });

  it('依紙廠與印廠資料的厚度', () => {
    const want: [string, number][] = [
      ['offset70', 0.088], ['light70', 0.122], ['cn-mengken70', 0.105], ['tw-wf70', 0.09], ['tw-xuetong120', 0.12],
      ['jp-shoseki72', 0.097], ['jp-kasadaka68', 0.137], ['kr-mise80', 0.09], ['kr-light70', 0.115],
      ['eu-wove80', 0.12], ['eu-bulky60', 0.116], ['us-offset50', 0.1], ['us-natural55', 0.14],
    ];
    for (const [id, t] of want) expect(paperById(id)?.thickness, id).toBe(t);
  });

  it('最早九種紙的代號都還在；更正過厚度的，舊值記在 PREVIOUS_THICKNESS', () => {
    const legacy: [string, number][] = [
      ['offset60', 0.075], ['offset70', 0.085], ['offset80', 0.1], ['offset100', 0.12],
      ['light60', 0.1], ['light70', 0.115], ['light80', 0.13], ['coated105', 0.09], ['coated128', 0.11],
    ];
    for (const [id, t] of legacy) {
      const p = paperById(id)!;
      expect(p, id).toBeDefined();
      expect(p.thickness === t || PREVIOUS_THICKNESS[id] === t, id).toBe(true);
    }
    for (const [id, old] of Object.entries(PREVIOUS_THICKNESS)) {
      expect(paperById(id), id).toBeDefined();
      expect(paperById(id)!.thickness, id).not.toBe(old);
    }
  });

  it('舊書稿沒有紙種代號時依紙厚對應；有代號時同厚度的紙也分得開', () => {
    expect(paperOf({ paperThickness: 0.1 })?.id).toBe('offset80');
    // 0.09 在舊版是 105g 銅版紙，新的 70g 米黃膠版紙同厚度也不會搶走
    expect(paperOf({ paperThickness: 0.09 })?.id).toBe('coated105');
    expect(paperOf({ paper: 'tw-wf80', paperThickness: 0.1 })?.id).toBe('tw-wf80');
    expect(paperOf({ paper: 'kr-mojo80', paperThickness: 0.09 })?.id).toBe('kr-mojo80');
    // 手動改過紙厚、代號已不相符時，不再沿用代號
    expect(paperOf({ paper: 'kr-mojo80', paperThickness: 0.12 })?.id).toBe('offset100');
    expect(paperOf({ paperThickness: 0.123 })).toBeUndefined();
  });

  it('存著舊紙厚的書稿仍認得原來的紙，並標出新舊厚度', () => {
    expect(outdatedPaper({ paper: 'light70', paperThickness: 0.115 })).toEqual({ paper: paperById('light70'), old: 0.115, current: 0.122 });
    expect(outdatedPaper({ paper: 'tw-wf70', paperThickness: 0.115 })?.current).toBe(0.09);
    // 沒有代號的最早版本書稿：0.085 是當時的 70g 雙膠紙
    const legacy = outdatedPaper({ paperThickness: 0.085 });
    expect(legacy?.paper.id).toBe('offset70');
    expect(paperOf({ paperThickness: 0.085 })?.id).toBe('offset70');
    expect(outdatedPaper({ paper: 'light70', paperThickness: 0.122 })).toBeNull();
    expect(outdatedPaper({ paperThickness: 0.1 })).toBeNull();
    expect(outdatedPaper({ paperThickness: 0.123 })).toBeNull();
  });

  it('手動填的紙厚是自訂紙厚，和舊紙厚相同也不提示、不猜紙種', () => {
    expect(outdatedPaper({ paper: CUSTOM_PAPER, paperThickness: 0.085 })).toBeNull();
    expect(paperOf({ paper: CUSTOM_PAPER, paperThickness: 0.085 })).toBeUndefined();
    expect(paperOf({ paper: CUSTOM_PAPER, paperThickness: 0.1 })).toBeUndefined();
    const p = createProject('sample');
    Object.assign(p.volumes[0]!.spec, { paper: CUSTOM_PAPER, paperThickness: 0.085, pages: 320 });
    const back = parseProject(serializeProject(p));
    expect(back.volumes[0]!.spec.paper).toBe(CUSTOM_PAPER);
    expect(checkContent(back, 'print').find((x) => x.id === 'paper-data')).toBeUndefined();
  });

  it('預檢提示舊紙厚與更正後的書脊，書脊本身不自動改', () => {
    const p = createProject('sample');
    Object.assign(p.volumes[0]!.spec, { paper: 'tw-wf70', paperThickness: 0.115, pages: 320, spine: 19.4, autoSpine: true });
    const back = parseProject(serializeProject(p));
    expect(back.volumes[0]!.spec.spine).toBe(19.4);
    expect(back.volumes[0]!.spec.paperThickness).toBe(0.115);
    const f = checkContent(back, 'print').find((x) => x.id === 'paper-data');
    expect(f?.severity).toBe('warning');
    expect(f?.detail).toContain('0.09 mm');
    expect(f?.detail).toContain('約 15.4 mm');
    p.volumes[0]!.spec.paperThickness = 0.09;
    expect(checkContent(p, 'print').find((x) => x.id === 'paper-data')).toBeUndefined();
  });

  it('選紙後書脊依該紙厚度試算', () => {
    const p = paperById('us-natural55')!;
    expect(suggestedSpine({ pages: 320, paperThickness: p.thickness, bindingAllowance: 1 })).toBe(23.4);
    const j = paperById('jp-bunko52')!;
    expect(suggestedSpine({ pages: 320, paperThickness: j.thickness, bindingAllowance: 1 })).toBe(13.8);
    const t = paperById('tw-wf70')!;
    expect(suggestedSpine({ pages: 320, paperThickness: t.thickness, bindingAllowance: 1 })).toBe(15.4);
  });

  it('紙種存檔重開不變，未知代號丟棄，差異清單列出紙種', () => {
    const p = createProject('sample');
    const before = parseProject(serializeProject(p));
    p.volumes[0]!.spec.paper = 'jp-shoseki72';
    p.volumes[0]!.spec.paperThickness = 0.097;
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
    // 舊紙厚的書稿照實寫出用來算書脊的厚度
    expect(paperLabel({ ...p.volumes[0]!.spec, paper: 'tw-wf70', paperThickness: 0.115 })).toBe('道林紙 70 磅（台灣、香港，約 74 g/m²，每張約 0.115 mm）');
    expect(paperGroupOf('tw-wf70')?.id).toBe('tw');
  });
});

describe('常用開本含韓國尺寸', () => {
  it('韓國一組，代號全站不重複', () => {
    const kr = TRIM_GROUPS.find((g) => g.id === 'kr');
    expect(kr?.sizes.map((t) => t.id)).toEqual(['krsinguk', 'krguk', 'krcrown', 'kr46', 'kr46b']);
    expect(new Set(ALL_TRIMS.map((t) => t.id)).size).toBe(ALL_TRIMS.length);
  });
});
