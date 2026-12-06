import { describe, it, expect } from 'vitest';
import { safeFlowCut } from '../src/interior/flowBreak';
import { parseInterior } from '../src/core/interior';
describe('legal cross-frame break', () => {
    const cut = (s, n) => safeFlowCut([...s], 0, n);
    it('does not split Latin words, Hangul words or numerical tokens', () => {
        expect(cut('甲 governance 乙', 7)).toBe(2);
        expect(cut('governance', 5)).toBe(0);
        expect(cut('甲 3.1415926 乙', 7)).toBe(2);
        expect(cut('甲 12,345 乙', 5)).toBe(2);
        expect(cut('甲 cross-cultural 乙', 9)).toBe(2);
        expect(cut('甲 행정관리 乙', 4)).toBe(2);
    });
    it('keeps punctuation and grapheme extensions with their characters', () => {
        expect(cut('甲乙，丙', 2)).toBe(1);
        expect(cut('甲（乙）', 2)).toBe(1);
        expect(cut('甲e\u0301乙', 2)).toBe(1);
        expect(cut('甲👩‍🔬乙', 3)).toBe(1);
        expect(cut('甲🇰🇷乙', 2)).toBe(1);
        expect(cut('甲👍🏽乙', 2)).toBe(1);
        expect(cut('甲✈️乙', 2)).toBe(1);
        expect(cut('甲乙丙', 2)).toBe(2);
    });
    it('uses template defaults and preserves explicit column-rule and balancing choices', () => {
        expect(parseInterior({ layout: { columns: 2 } }, 'tc', 1)?.layout.columnRule).toBeUndefined();
        expect(parseInterior({ layout: { columns: 2, columnRule: true } }, 'tc', 1)?.layout.columnRule).toBe(true);
        expect(parseInterior({ layout: { columns: 2, columnRule: false } }, 'tc', 1)?.layout.columnRule).toBe(false);
        expect(parseInterior({ layout: { columns: 2 } }, 'tc', 1)?.layout.balanceLastColumns).toBe(true);
        expect(parseInterior({ layout: { template: 'psg-wenheng', columns: 2 } }, 'tc', 1)?.layout.balanceLastColumns).toBe(true);
        expect(parseInterior({ layout: { template: 'psg-pangzhu', columns: 2 } }, 'tc', 1)?.layout.balanceLastColumns).toBe(true);
        expect(parseInterior({ layout: { columns: 2, balanceLastColumns: true } }, 'tc', 1)?.layout.balanceLastColumns).toBe(true);
        expect(parseInterior({ layout: { columns: 2, balanceLastColumns: false } }, 'tc', 1)?.layout.balanceLastColumns).toBe(false);
    });
});
