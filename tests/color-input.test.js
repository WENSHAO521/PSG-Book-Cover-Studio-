import { describe, expect, it } from 'vitest';
import { parseColor } from '../src/ui/fields';
describe('色碼輸入', () => {
    it('接受常見寫法，統一成 #rrggbb', () => {
        expect(parseColor('#8A2B22')).toBe('#8a2b22');
        expect(parseColor('8a2b22')).toBe('#8a2b22');
        expect(parseColor('#abc')).toBe('#aabbcc');
        expect(parseColor('rgb(138, 43, 34)')).toBe('#8a2b22');
        expect(parseColor('138 43 34')).toBe('#8a2b22');
    });
    it('認不出的不改色', () => {
        expect(parseColor('#8a2b2')).toBeNull();
        expect(parseColor('300 0 0')).toBeNull();
        expect(parseColor('紅色')).toBeNull();
    });
});
