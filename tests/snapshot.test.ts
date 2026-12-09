// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { inlineSvgStyles, normalizeSvgText, waitForOnlineSnapshotFonts } from '../src/ui/snapshot';

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('EPUB SVG text', () => {
  it('preserves glyph proportions while fitting the publisher name', () => {
    const host = document.createElement('div');
    host.innerHTML = '<svg><text textLength="60" lengthAdjust="spacingAndGlyphs" style="font-size:20px">Publisher</text></svg>';
    document.body.append(host);
    const text = host.querySelector('text')!;
    const box = { left: 0, top: 0, right: 200, bottom: 100, width: 200, height: 100, x: 0, y: 0, toJSON: () => ({}) };
    host.getBoundingClientRect = () => box;
    text.getBoundingClientRect = () => box;
    text.getComputedTextLength = () => 120 * (parseFloat(text.style.fontSize) / 20) + 9 * (parseFloat(text.style.letterSpacing) || 0);
    normalizeSvgText(host);
    expect(text.hasAttribute('lengthAdjust')).toBe(false);
    expect(text.hasAttribute('textLength')).toBe(false);
    expect(parseFloat(text.style.fontSize)).toBeCloseTo(10);
    expect(text.getComputedTextLength()).toBeCloseTo(60);
    expect(text.style.transform).toBe('');
  });
});

describe('inlineSvgStyles', () => {
  it('writes class-based SVG fills inline so a raster copy keeps the QR white background', () => {
    const style = document.createElement('style');
    style.textContent = '.qr-bg { fill: #ffffff; } .qr-dots { fill: #141414; }';
    document.head.append(style);
    const host = document.createElement('div');
    host.innerHTML = '<svg class="qr-code"><rect class="qr-bg"/><path class="qr-dots"/></svg>';
    document.body.append(host);
    inlineSvgStyles(host);
    const rect = host.querySelector('rect')!;
    const path = host.querySelector('path')!;
    expect(rect.style.getPropertyValue('fill')).toMatch(/#ffffff|rgb\(255, 255, 255\)/);
    expect(path.style.getPropertyValue('fill')).toMatch(/#141414|rgb\(20, 20, 20\)/);
    // 深層複製後樣式仍在（html-to-image 就是這樣複製 <svg> 的）
    const copy = host.querySelector('svg')!.cloneNode(true) as SVGSVGElement;
    expect(copy.querySelector('rect')!.getAttribute('style')).toContain('fill');
  });
});

describe('fixed online snapshot font loading',()=>{
  it('rejects browser sanitizer failures and missing faces, even if fonts.ready resolved',async()=>{
    const family='PSG Online online:v:test-serif:5.3.1';
    const node=document.createElement('div');
    node.style.fontFamily='"'+family+'", serif';node.style.fontWeight='700';node.style.fontStyle='italic';node.textContent='ABBA';
    document.body.append(node);
    const load=vi.fn().mockRejectedValueOnce(new Error('sanitizer')).mockResolvedValueOnce([]).mockResolvedValueOnce([{family,status:'error'}]).mockResolvedValueOnce([{family,status:'loaded'}]);
    const previous=Object.getOwnPropertyDescriptor(document,'fonts');
    Object.defineProperty(document,'fonts',{configurable:true,value:{ready:Promise.resolve(),load}});
    try{
      for(let i=0;i<3;i++)await expect(waitForOnlineSnapshotFonts(node)).rejects.toThrow(/固定版本字體載入失敗/);
      await expect(waitForOnlineSnapshotFonts(node)).resolves.toBeUndefined();
      expect(load).toHaveBeenLastCalledWith(expect.stringContaining('italic 700'), 'AB');
    }finally{if(previous)Object.defineProperty(document,'fonts',previous);else Reflect.deleteProperty(document,'fonts');}
  });
});
