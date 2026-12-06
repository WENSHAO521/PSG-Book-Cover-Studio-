import { describe, expect, it } from 'vitest';
import { figurePlace, parseChapter } from '../src/interior/markdown';
describe('圖片排法屬性', () => {
    it('英文與中文寫法都能辨認', () => {
        expect(figurePlace('{place=page}')).toBe('page');
        expect(figurePlace('{單獨成頁}')).toBe('page');
        expect(figurePlace('{width=80% place=span}')).toBe('span');
        expect(figurePlace('{跨栏}')).toBe('span');
        expect(figurePlace('{width=60%}')).toBeUndefined();
    });
    it('解析進圖片區塊，寬度與錨點照舊', () => {
        const { blocks } = parseChapter('# 一\n\n![地圖](map.png){#map width=70% place=page}');
        const fig = blocks.find((b) => b.type === 'figure');
        expect(fig).toMatchObject({ type: 'figure', place: 'page', width: 70, id: 'map' });
    });
});
