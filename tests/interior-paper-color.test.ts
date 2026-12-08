import { describe, expect, it } from 'vitest';
import { defaultInterior, parseInterior } from '../src/core/interior';
import { bookVars } from '../src/interior/engine';
import { PAPER_COLORS, parsePaperColor, paperColorOf, paperOutputColor, paperBleedInset } from '../src/interior/paperColor';

describe('independent interior paper color', () => {
  it('keeps old books white and accepts only six-digit hex colors', () => {
    expect(paperColorOf(defaultInterior().layout)).toBe('#ffffff');
    for (const p of PAPER_COLORS) expect(parsePaperColor(p.color)).toBe(p.color);
    for (const bad of [null, 123, '', 'red', '#abc', '#ffffff;display:none', 'url(x)']) expect(parsePaperColor(bad)).toBeUndefined();
    expect(parsePaperColor('#F7F1E5')).toBe('#f7f1e5');
  });
  it('round trips the paper color separately from the accent palette', () => {
    const it0 = defaultInterior('tc');
    it0.layout.paperColor = '#f7f1e5';
    it0.layout.accentColor = '#8a1c1c';
    const parsed = parseInterior(JSON.parse(JSON.stringify(it0)), 'tc', 1)!;
    expect(parsed.layout.paperColor).toBe('#f7f1e5');
    expect(parsed.layout.accentColor).toBe('#8a1c1c');
    expect(bookVars(parsed.layout, {width:148,height:210})['--ip-paper-color']).toBe('#f7f1e5');
    expect(paperOutputColor(parsed.layout,false)).toBe('#ffffff');
    expect(paperOutputColor(parsed.layout,true)).toBe('#f7f1e5');
    expect(parsed.layout.paperColor).toBe('#f7f1e5');
  });
  it('retains the paper setting across legacy master migration', () => {
    const p = parseInterior({layout:{template:'unknown-legacy',paperColor:'#eaddc4'}},'tc',1)!;
    expect(p.layout.paperColor).toBe('#eaddc4');
  });
  it('limits bleed to the trim plus bleed region, not the crop-mark slug', () => {
    expect(paperBleedInset(3,3)).toBe(0);
    expect(paperBleedInset(3,8)).toBe(5);
    expect(paperBleedInset(0,8)).toBe(8);
  });
});
