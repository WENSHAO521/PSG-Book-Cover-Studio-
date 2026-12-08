// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { inlineSvgStyles, normalizeSvgText } from '../src/ui/snapshot';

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
