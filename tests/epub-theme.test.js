import { describe, it, expect } from 'vitest';
import { DESIGN_META, epubThemeCss } from '../src/interior/design';
describe('EPUB 主題（每款正文母版）', () => {
    const ids = Object.keys(DESIGN_META).filter((id) => DESIGN_META[id].status === 'v3');
    it('每款模板都有 epub 主題', () => {
        expect(ids.length).toBe(10);
        for (const id of ids)
            expect(DESIGN_META[id].epub, id).toBeTruthy();
    });
    it('主題 CSS 帶主色、只用邏輯屬性（直排也通用）', () => {
        for (const id of ids) {
            const css = epubThemeCss(id);
            expect(css, id).toContain(DESIGN_META[id].epub.accent);
            expect(css, id).not.toMatch(/(?:border|padding|margin)-(?:left|right|top|bottom)\b/);
        }
    });
    it('主色在白底上看得見（不能是白字壓色帶那種反白色）', () => {
        const lum = (hex) => {
            const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
                .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
            return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
        };
        for (const id of ids)
            expect(lum(DESIGN_META[id].epub.accent), id).toBeLessThan(0.4);
    });
    it('非 v3 或未知母版不輸出任何主題', () => {
        expect(epubThemeCss('no-such-master')).toBe('');
    });
});
