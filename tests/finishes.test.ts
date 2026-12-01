import { describe, expect, it } from 'vitest';
import { createProject, parseProject, serializeProject } from '../src/core/project';
import { plateCss, usedProcesses } from '../src/template/finishes';
import { fileTitle } from '../src/template/output';

describe('special finishes', () => {
  it('lists the processes in use and builds plate CSS that keeps only the finished elements', () => {
    const p = createProject('sample');
    p.style.finishes = { title: ['gold', 'emboss'], spineTitle: ['gold'], image: ['uv'] };
    expect(usedProcesses(p.style)).toEqual(['gold', 'uv', 'emboss']);
    const css = plateCss(p.style, 'gold');
    expect(css).toContain('.psg-sheet[data-plate] .face .title');
    expect(css).toContain('.psg-sheet[data-plate] .spine .s-title');
    expect(css).not.toContain('cover-img');
    expect(css).toContain('brightness(0)');
    expect(plateCss(p.style, 'dieline')).not.toContain('brightness');
  });
  it('keeps finishes through save and load and names plate files', () => {
    const p = createProject('sample');
    p.style.finishes = { title: ['silver'], author: ['bogus' as never] };
    const back = parseProject(serializeProject(p));
    expect(back.style.finishes).toEqual({ title: ['silver'] });
    expect(fileTitle(back, 'print', [0], undefined, 'silver')).toContain('_Foil_Silver_');
    expect(fileTitle(back, 'proof', [0], undefined, 'dieline')).toContain('_Dieline_');
  });
});

describe('Cover-09 新母版的工藝版', () => {
  it('新母版用逐元素鍵與結構層、圖像層選擇器，沒有對應的元素不算', async () => {
    const { finishTargets, craftSuggestion } = await import('../src/template/finishes');
    const p = createProject('sample', 'pcm-yazheng');
    expect(finishTargets('pcm-yazheng').map((t) => t.id)).not.toContain('watermark');
    p.style.finishes = { title: ['deboss'], ornament: ['gold'], watermark: ['uv'] };
    expect(usedProcesses(p.style)).toEqual(['gold', 'deboss']);
    const gold = plateCss(p.style, 'gold');
    expect(gold).toContain('.cm-base:not([data-hidden])');
    expect(gold).toContain('.cm-svg');
    expect(gold).not.toContain('front.title');
    const deboss = plateCss(p.style, 'deboss');
    expect(deboss).toContain('[data-el="front.title"]:not([data-hidden])');
    expect(deboss).not.toContain('.cm-svg');
    expect(craftSuggestion('書名壓凹。')).toEqual([{ target: 'title', process: 'deboss' }]);
    expect(craftSuggestion('章徽與書名燙金；精裝版書殼布面＋燙金。')).toEqual([{ target: 'title', process: 'gold' }]);
    expect(craftSuggestion('框線燙金。')).toEqual([]);
    expect(craftSuggestion('無。')).toEqual([]);
  });
});
