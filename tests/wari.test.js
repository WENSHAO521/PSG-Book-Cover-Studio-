import { describe, expect, it } from 'vitest';
import { parseInline } from '../src/interior/markdown';
import { runsHTML, unitCount, wariHTML, WARI_MAX } from '../src/interior/render';
import { fixRuns } from '../src/interior/typography';
describe('雙行夾注', () => {
    it('{{夾注:…}} 與 {{夹注：…}} 都認得，整段算一個單位', () => {
        const runs = parseInline('學而時習之{{夾注:習，鳥數飛也}}，不亦說乎');
        expect(runs.map((r) => r.wari ?? r.t)).toEqual(['學而時習之', '習，鳥數飛也', '，不亦說乎']);
        expect(unitCount(runs)).toBe(5 + 1 + 5);
        expect(parseInline('甲{{夹注：乙丙}}').some((r) => r.wari === '乙丙')).toBe(true);
        expect(parseInline('{{夾注:}} {{參考文獻}}').some((r) => r.wari !== undefined)).toBe(false);
    });
    it('短注前一半排第一行，後一半排第二行', () => {
        expect(wariHTML('甲乙丙丁戊', false)).toBe('<span class="ip-wari"><span class="ip-wari-r">甲乙丙</span><span class="ip-wari-r">丁戊</span></span>');
        expect(runsHTML(parseInline('a{{夾注:注}}b'))).toContain('ip-wari');
    });
    it(`超過 ${WARI_MAX} 字的長注改排成可換行的小字`, () => {
        expect(wariHTML('注'.repeat(WARI_MAX + 1), false)).toContain('ip-wari is-long');
    });
    it('標點整理不會吃掉夾注', () => {
        const out = fixRuns(parseInline('然,{{夾注:注文,一}}也.'), { quotes: 'corner', autospace: true }).runs;
        expect(out.filter((r) => r.wari !== undefined).map((r) => r.wari)).toEqual(['注文,一']);
    });
});
