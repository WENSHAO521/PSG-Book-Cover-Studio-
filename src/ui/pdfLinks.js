/**
 * PDF 內部連結（可點擊目錄）。
 *
 * 列印時目錄條目帶著指向目標頁的 <a href="#…">，Chromium「另存為 PDF」會寫成 Link 註解＋具名目的地（catalog /Dests）。
 * 具名目的地在切冊、複製頁面時會斷掉，所以先把每個連結換成「第幾頁」記在註解上（detach），
 * 頁面搬好之後再接回該檔自己的頁面（attach）；目標頁不在這個檔案裡的連結移除。
 */
const MARK = 'PsgTarget';
export async function detachLinks(doc) {
    const { PDFName, PDFArray, PDFDict: Dict, PDFNumber, PDFString, PDFHexString } = await import('pdf-lib');
    const pages = doc.getPages();
    const index = new Map(pages.map((p, i) => [p.ref.toString(), i]));
    const dests = doc.catalog.lookupMaybe(PDFName.of('Dests'), Dict);
    const named = (name) => {
        const d = dests?.lookup(PDFName.of(name));
        return d instanceof PDFArray ? pageOf(d) : undefined;
    };
    const pageOf = (arr) => {
        const first = arr.get(0);
        return first ? index.get(first.toString()) : undefined;
    };
    let n = 0;
    for (const page of pages) {
        const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
        if (!annots)
            continue;
        for (let i = 0; i < annots.size(); i++) {
            const a = annots.lookup(i);
            if (a.get(PDFName.of('Subtype'))?.toString() !== '/Link')
                continue;
            const dest = a.lookup(PDFName.of('Dest'));
            let target;
            if (dest instanceof PDFArray)
                target = pageOf(dest);
            else if (dest instanceof PDFName)
                target = named(dest.decodeText());
            else if (dest instanceof PDFString || dest instanceof PDFHexString)
                target = named(dest.decodeText());
            if (target === undefined)
                continue;
            a.delete(PDFName.of('Dest'));
            a.set(PDFName.of(MARK), PDFNumber.of(target));
            n++;
        }
    }
    doc.catalog.delete(PDFName.of('Dests'));
    return n;
}
/** 接回連結：記錄的頁序減去 offset 就是本檔的頁序；不在本檔的連結移除。回傳接上的數目。 */
export async function attachLinks(doc, offset = 0) {
    const { PDFName, PDFArray, PDFNumber, PDFNull } = await import('pdf-lib');
    const pages = doc.getPages();
    let n = 0;
    for (const page of pages) {
        const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
        if (!annots)
            continue;
        for (let i = annots.size() - 1; i >= 0; i--) {
            const a = annots.lookup(i);
            const mark = a.lookup(PDFName.of(MARK));
            if (!(mark instanceof PDFNumber))
                continue;
            a.delete(PDFName.of(MARK));
            const t = mark.asNumber() - offset;
            const target = pages[t];
            if (!target) {
                annots.remove(i);
                continue;
            }
            a.set(PDFName.of('Dest'), doc.context.obj([target.ref, PDFName.of('XYZ'), PDFNull, PDFNull, PDFNull]));
            n++;
        }
    }
    return n;
}
