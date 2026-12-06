import { describe, expect, it } from 'vitest';
import { extendToBleed, touchingEdges } from '../src/interior/bleed';
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) });
describe('正文出血', () => {
    const page = rect(0, 0, 170, 240);
    it('只延伸夠大的、貼齊成品邊的面', () => {
        expect(touchingEdges(rect(0, 0, 170, 60), page, 1)).toEqual({ left: true, right: true, top: true, bottom: false });
        expect(touchingEdges(rect(20, 20, 130, 60), page, 1)).toBeNull();
        // 頁碼這種小東西即使貼邊也不延伸
        expect(touchingEdges(rect(0, 230, 10, 10), page, 1)).toBeNull();
    });
    it('貼邊的底色塊往外推出血寬度，文字段落不動', () => {
        document.body.innerHTML = '<div id="r"><div class="ip-page"><div class="band" style="background-color:#c00"></div><p class="txt">正文</p></div></div>';
        const root = document.getElementById('r');
        const pageEl = root.querySelector('.ip-page');
        const band = root.querySelector('.band');
        const txt = root.querySelector('.txt');
        pageEl.getBoundingClientRect = () => rect(0, 0, 170, 240);
        band.getBoundingClientRect = () => rect(0, 0, 170, 50);
        txt.getBoundingClientRect = () => rect(0, 0, 170, 10);
        expect(extendToBleed(root, 170, 3)).toBe(1);
        expect(band.style.width).toBe('176px');
        expect(band.style.marginLeft).toBe('-3px');
        expect(band.style.marginTop).toBe('-3px');
        expect(band.style.height).toBe('53px');
        expect(txt.style.width).toBe('');
    });
    it('不加出血時什麼都不改', () => {
        document.body.innerHTML = '<div id="r"><div class="ip-page"><div style="background-color:#c00"></div></div></div>';
        expect(extendToBleed(document.getElementById('r'), 170, 0)).toBe(0);
    });
});
