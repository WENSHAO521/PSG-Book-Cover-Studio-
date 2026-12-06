import { PDFDocument, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { boxesFor, MM_TO_PT } from '../src/core/pdfboxes';
import { finishPdf } from '../src/ui/pdfFinish';
const cover = { trimWidth: 528, trimHeight: 240, bleed: 3, label: '封面' };
describe('裁切框推算', () => {
    it('印刷版：四周 3 mm 出血', () => {
        const b = boxesFor(534, 246, [cover]);
        expect(b.trim).toEqual({ x: 3, y: 3, width: 528, height: 240 });
        expect(b.bleed).toEqual({ x: 0, y: 0, width: 534, height: 246 });
    });
    it('校樣版：出血外再 10 mm，出血框只到出血', () => {
        const b = boxesFor(554, 266, [cover]);
        expect(b.trim.x).toBeCloseTo(13);
        expect(b.bleed.x).toBeCloseTo(10);
        expect(b.bleed.width).toBeCloseTo(534);
    });
    it('容許瀏覽器捨入，尺寸不符時認不出', () => {
        expect(boxesFor(534.3, 246.1, [cover])).not.toBeNull();
        expect(boxesFor(210, 297, [cover])).toBeNull();
    });
    it('長寬差一樣多的兩冊，靠留白分辨，分不出就不寫', () => {
        const a = { trimWidth: 508, trimHeight: 220, bleed: 3, label: '上冊', insets: [3] };
        const b = { ...cover, label: '下冊', insets: [3] };
        expect(boxesFor(534, 246, [a, b]).target.label).toBe('下冊');
        expect(boxesFor(534, 246, [{ ...a, insets: undefined }, { ...b, insets: undefined }])).toBeNull();
    });
    it('多冊開本不同時各自配對', () => {
        const small = { trimWidth: 300, trimHeight: 200, bleed: 3, label: '下冊' };
        expect(boxesFor(306, 206, [cover, small]).target.label).toBe('下冊');
    });
});
describe('交印 PDF', () => {
    it('寫入 TrimBox、BleedBox、書名與書籤', async () => {
        const src = await PDFDocument.create();
        src.addPage([534 * MM_TO_PT, 246 * MM_TO_PT]);
        src.addPage([534 * MM_TO_PT, 246 * MM_TO_PT]);
        const r = await finishPdf((await src.save()).buffer, {
            targets: [cover], title: '測試書', author: '作者',
            outline: [{ title: '第一章', page: 0, level: 1 }, { title: '第一節', page: 1, level: 2 }],
        });
        expect(r.matched).toBe(2);
        const out = await PDFDocument.load(r.bytes);
        const t = out.getPage(0).getTrimBox();
        expect(t.x / MM_TO_PT).toBeCloseTo(3);
        expect(t.width / MM_TO_PT).toBeCloseTo(528);
        expect(out.getTitle()).toBe('測試書');
        expect(out.catalog.get(PDFName.of('Outlines'))).toBeDefined();
    });
});
import { signatureFill, specSheet } from '../src/core/specsheet';
import { createProject } from '../src/core/project';
describe('印製規格單', () => {
    it('帖數與補白', () => {
        expect(signatureFill(250, 16)).toEqual({ signature: 16, signatures: 16, blanks: 6 });
        expect(signatureFill(256, 16).blanks).toBe(0);
        expect(signatureFill(100, 32)).toEqual({ signature: 32, signatures: 4, blanks: 28 });
    });
    it('列出開本、書脊與待填欄位', () => {
        const t = specSheet(createProject('sample'));
        expect(t).toContain('成品尺寸：170 × 240 mm');
        expect(t).toContain('書脊厚度');
        expect(t).toContain('印量：＿');
    });
});
