import { boxesFor, MM_TO_PT } from '../core/pdfboxes';
import { attachLinks, detachLinks } from './pdfLinks';
/**
 * 交印前的 PDF 後處理：在瀏覽器裡打開「另存為 PDF」得到的檔案，
 * 依書稿開本寫入 TrimBox、BleedBox、文件資訊與書籤，不經過伺服器。
 */
export async function finishPdf(data, opt) {
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(data, { updateMetadata: false });
    const pages = doc.getPages();
    let matched = 0;
    const sizes = new Set();
    for (const page of pages) {
        const { width, height } = page.getMediaBox();
        const box = boxesFor(width / MM_TO_PT, height / MM_TO_PT, opt.targets);
        if (!box)
            continue;
        matched++;
        sizes.add(`${box.target.label} ${box.target.trimWidth} × ${box.target.trimHeight} mm`);
        const pt = (r) => [r.x * MM_TO_PT, r.y * MM_TO_PT, r.width * MM_TO_PT, r.height * MM_TO_PT];
        page.setTrimBox(...pt(box.trim));
        page.setBleedBox(...pt(box.bleed));
        page.setCropBox(0, 0, width, height);
    }
    doc.setTitle(opt.title, { showInWindowTitleBar: true });
    doc.setAuthor(opt.author);
    if (opt.subject)
        doc.setSubject(opt.subject);
    if (opt.keywords?.length)
        doc.setKeywords(opt.keywords);
    doc.setCreator('全景印務');
    doc.setProducer('全景印務（pdf-lib）');
    doc.setModificationDate(new Date());
    if (opt.outline?.length)
        await addOutline(doc, opt.outline.filter((o) => o.page >= 0 && o.page < pages.length));
    // 目錄連結改成直接指向頁面（不靠具名目的地），切冊、合併後也不會斷
    await detachLinks(doc);
    const links = await attachLinks(doc);
    return { bytes: await doc.save(), total: pages.length, matched, sizes: [...sizes], links };
}
async function addOutline(doc, items) {
    if (!items.length)
        return;
    const { PDFName, PDFHexString } = await import('pdf-lib');
    const ctx = doc.context;
    const root = [];
    const stack = [];
    for (const item of items) {
        const node = { item, ref: ctx.nextRef(), children: [] };
        while (stack.length && stack[stack.length - 1].item.level >= item.level)
            stack.pop();
        (stack.length ? stack[stack.length - 1].children : root).push(node);
        stack.push(node);
    }
    const outlinesRef = ctx.nextRef();
    const pages = doc.getPages();
    const count = (list) => list.reduce((n, c) => n + 1 + count(c.children), 0);
    const write = (list, parent) => {
        list.forEach((node, i) => {
            const dict = {
                Title: PDFHexString.fromText(node.item.title),
                Parent: parent,
                Dest: [pages[node.item.page].ref, PDFName.of('XYZ'), null, null, null],
            };
            if (i > 0)
                dict.Prev = list[i - 1].ref;
            if (i < list.length - 1)
                dict.Next = list[i + 1].ref;
            if (node.children.length) {
                dict.First = node.children[0].ref;
                dict.Last = node.children[node.children.length - 1].ref;
                // 負數表示預設收合，只展開第一層
                dict.Count = -count(node.children);
                write(node.children, node.ref);
            }
            ctx.assign(node.ref, ctx.obj(dict));
        });
    };
    write(root, outlinesRef);
    ctx.assign(outlinesRef, ctx.obj({ Type: 'Outlines', First: root[0].ref, Last: root[root.length - 1].ref, Count: count(root) }));
    doc.catalog.set(PDFName.of('Outlines'), outlinesRef);
    doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
}
