// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { inlineSvgStyles } from '../src/ui/snapshot';
afterEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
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
        const rect = host.querySelector('rect');
        const path = host.querySelector('path');
        expect(rect.style.getPropertyValue('fill')).toMatch(/#ffffff|rgb\(255, 255, 255\)/);
        expect(path.style.getPropertyValue('fill')).toMatch(/#141414|rgb\(20, 20, 20\)/);
        // 深層複製後樣式仍在（html-to-image 就是這樣複製 <svg> 的）
        const copy = host.querySelector('svg').cloneNode(true);
        expect(copy.querySelector('rect').getAttribute('style')).toContain('fill');
    });
});
