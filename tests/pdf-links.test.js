import JSZip from 'jszip';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { finishPdf } from '../src/ui/pdfFinish';
import { splitVolumesPdf } from '../src/ui/splitVolumes';
/** 仿 Chromium「另存為 PDF」：Link 註解用具名目的地，名字對到 catalog /Dests。 */
async function chromeLike(pages, links) {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pages; i++)
        doc.addPage([400, 600]);
    const ps = doc.getPages();
    const ctx = doc.context;
    const dests = {};
    links.forEach(([from, to], k) => {
        const name = `pdfp-0-${to}-${k}`;
        dests[name] = [ps[to].ref, PDFName.of('XYZ'), PDFNumber.of(0), PDFNumber.of(600), PDFNumber.of(0)];
        const annot = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [10, 500 - k * 20, 300, 515 - k * 20], Border: [0, 0, 0], Dest: PDFName.of(name) }));
        const page = ps[from].node;
        const arr = page.lookupMaybe(PDFName.of('Annots'), PDFArray) ?? ctx.obj([]);
        arr.push(annot);
        page.set(PDFName.of('Annots'), arr);
    });
    doc.catalog.set(PDFName.of('Dests'), ctx.obj(dests));
    const bytes = await doc.save();
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}
const destsOf = async (bytes) => {
    const doc = await PDFDocument.load(bytes);
    const index = new Map(doc.getPages().map((p, i) => [p.ref.toString(), i]));
    return {
        named: doc.catalog.get(PDFName.of('Dests')),
        links: doc.getPages().flatMap((p, from) => {
            const annots = p.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
            return Array.from({ length: annots?.size() ?? 0 }, (_, i) => {
                const a = annots.lookup(i);
                return [from, index.get(a.lookup(PDFName.of('Dest'), PDFArray).get(0).toString())];
            });
        }),
    };
};
describe('PDF 可點擊目錄', () => {
    it('第二步整理：具名目的地改成直接指向頁面，數目回報給使用者', async () => {
        const r = await finishPdf(await chromeLike(5, [[1, 3], [1, 4]]), { targets: [], title: 't', author: 'a' });
        expect(r.links).toBe(2);
        const d = await destsOf(r.bytes);
        expect(d.named).toBeUndefined();
        expect(d.links).toEqual([[1, 3], [1, 4]]);
    });
    it('重複整理同一個檔案結果相同（冪等）', async () => {
        const once = await finishPdf(await chromeLike(3, [[0, 2]]), { targets: [], title: 't', author: 'a' });
        const twice = await finishPdf(once.bytes.buffer.slice(once.bytes.byteOffset, once.bytes.byteOffset + once.bytes.byteLength), { targets: [], title: 't', author: 'a' });
        expect(twice.links).toBe(1);
        expect((await destsOf(twice.bytes)).links).toEqual([[0, 2]]);
    });
    it('全套切冊：各冊連結指向自己的頁面；指到別冊的連結拿掉，不會把別冊的頁帶進來', async () => {
        // 第 1 冊 3 頁（目錄在第 0 頁，連到第 2 頁與第 2 冊的第 4 頁），第 2 冊 3 頁（目錄在第 3 頁，連到第 5 頁）
        const data = await chromeLike(6, [[0, 2], [0, 4], [3, 5]]);
        const out = await splitVolumesPdf(data, [{ name: '上', pages: 3, title: '上' }, { name: '下', pages: 3, title: '下' }], { targets: [], author: 'a' });
        const zip = await JSZip.loadAsync(out.zip);
        const [a, b] = await Promise.all(['上_交印.pdf', '下_交印.pdf'].map((n) => zip.file(n).async('uint8array')));
        expect((await destsOf(a)).links).toEqual([[0, 2]]);
        expect((await destsOf(b)).links).toEqual([[0, 2]]);
        for (const bytes of [a, b]) {
            const doc = await PDFDocument.load(bytes);
            expect(doc.getPageCount()).toBe(3);
            // 沒有孤兒頁面物件被複製進來
            const pageObjs = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFDict && o.get(PDFName.of('Type'))?.toString() === '/Page');
            expect(pageObjs).toHaveLength(3);
        }
    });
});
