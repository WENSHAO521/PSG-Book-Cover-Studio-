import { readFileSync } from 'node:fs';
import { BUILTIN_PROFILES, builtinProfiles } from '../src/ui/icc';
import { iccColorSpace, isIccProfile, outputCondition } from '../src/core/pdfx';
describe('內建 ECI 設定檔', () => {
    it('每個都找得到檔案、是 CMYK，常用的對到 ICC 登錄條件', () => {
        const list = builtinProfiles();
        expect(list.map((p) => p.fileName)).toEqual(BUILTIN_PROFILES.map((b) => b.file));
        expect(list[0].id).toBe('eci-PSOcoated_v3');
        for (const b of BUILTIN_PROFILES) {
            const bytes = new Uint8Array(readFileSync(`src/icc/${b.file}`));
            expect(isIccProfile(bytes)).toBe(true);
            expect(iccColorSpace(bytes)).toBe('CMYK');
        }
        expect(outputCondition('PSO Coated v3').id).toBe('FOGRA51');
        expect(outputCondition('PSO Uncoated v3 (FOGRA52)').id).toBe('FOGRA52');
        expect(outputCondition('PSO Coated v3 Matte laminate').id).toBe('Custom');
        expect(outputCondition('ISO Coated v2 300% (ECI)').id).toBe('FOGRA39L');
        expect(outputCondition('PSO Uncoated ISO12647 (ECI)').id).toBe('FOGRA47');
    });
});
