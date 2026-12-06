import { PDFDocument, PDFName, PDFDict, PDFArray } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { buildRasterPdf, deflate, iccColorSpace, inkCoverage, isIccProfile, neutralToK, outputCondition } from '../src/core/pdfx';
/** 假的 CMYK ICC 檔頭：只用來測試 PDF 結構，不做色彩轉換。 */
function fakeIcc() {
    const b = new Uint8Array(132);
    b.set([...'CMYK'].map((c) => c.charCodeAt(0)), 16);
    b.set([...'acsp'].map((c) => c.charCodeAt(0)), 36);
    return b;
}
describe('PDF/X-1a raster output', () => {
    it('writes PDF 1.3 with trim and bleed boxes, a CMYK image and an output intent', async () => {
        const cmyk = new Uint8Array(4 * 4 * 2).fill(0);
        const bytes = await buildRasterPdf({
            pages: [{ widthMm: 100, heightMm: 50, trim: { x: 3, y: 3, width: 94, height: 44 }, bleed: { x: 0, y: 0, width: 100, height: 50 }, image: { width: 4, height: 2, components: 4, deflated: await deflate(cmyk) } }],
            profile: { bytes: fakeIcc(), name: 'PSO Coated v3' },
            title: '測試',
            author: '作者',
            now: new Date('2026-01-01T00:00:00Z'),
        });
        expect(new TextDecoder().decode(bytes.slice(0, 8))).toBe('%PDF-1.3');
        const text = new TextDecoder('latin1').decode(bytes);
        expect(text).toContain('/GTS_PDFXVersion (PDF/X-1:2001)');
        expect(text).toContain('/Trapped /False');
        expect(text).toContain('/DeviceCMYK');
        expect(text).not.toContain('/ObjStm');
        expect(text).toMatch(/\/ID \[/);
        const doc = await PDFDocument.load(bytes);
        const page = doc.getPages()[0];
        const pt = 72 / 25.4;
        expect(page.getTrimBox().x).toBeCloseTo(3 * pt, 2);
        expect(page.getTrimBox().width).toBeCloseTo(94 * pt, 2);
        expect(page.getBleedBox().width).toBeCloseTo(100 * pt, 2);
        const intents = doc.catalog.lookup(PDFName.of('OutputIntents'), PDFArray);
        const intent = intents.lookup(0, PDFDict);
        expect(String(intent.get(PDFName.of('OutputConditionIdentifier')))).toBe('(FOGRA51)');
        expect(intent.get(PDFName.of('DestOutputProfile'))).toBeTruthy();
    });
    it('maps common profiles to registered output conditions', () => {
        expect(outputCondition('PSO Uncoated v3 (FOGRA52)').id).toBe('FOGRA52');
        expect(outputCondition('ISO Coated v2 (ECI)').id).toBe('FOGRA39');
        expect(outputCondition('Japan Color 2001 Coated').id).toBe('JC200103');
        expect(outputCondition('印廠自訂').id).toBe('Custom');
    });
    it('reads the ICC header', () => {
        expect(isIccProfile(fakeIcc())).toBe(true);
        expect(iccColorSpace(fakeIcc())).toBe('CMYK');
        expect(isIccProfile(new Uint8Array(200))).toBe(false);
    });
    it('puts neutral greys on the black plate only and measures total ink', () => {
        const rgb = new Uint8Array([0, 0, 0, 128, 128, 128, 255, 0, 0, 255, 255, 255]);
        const cmyk = new Uint8Array([200, 180, 170, 230, 120, 100, 100, 20, 0, 255, 255, 0, 0, 0, 0, 0]);
        neutralToK(rgb, cmyk);
        expect([...cmyk.slice(0, 4)]).toEqual([0, 0, 0, 255]);
        expect([...cmyk.slice(4, 8)]).toEqual([0, 0, 0, 127]);
        expect([...cmyk.slice(8, 12)]).toEqual([0, 255, 255, 0]);
        expect(inkCoverage(new Uint8Array([255, 255, 255, 255]), 300).max).toBe(400);
    });
});
