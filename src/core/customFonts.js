/* ---------------- 碼位區段 ---------------- */
export function mergeRanges(rs) {
    const s = [...rs].sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const r of s) {
        const last = out[out.length - 1];
        if (last && r[0] <= last[1] + 1)
            last[1] = Math.max(last[1], r[1]);
        else
            out.push([r[0], r[1]]);
    }
    return out;
}
export const covers = (ranges, cp) => {
    let lo = 0;
    let hi = ranges.length - 1;
    while (lo <= hi) {
        const m = (lo + hi) >> 1;
        const r = ranges[m];
        if (cp < r[0])
            hi = m - 1;
        else if (cp > r[1])
            lo = m + 1;
        else
            return true;
    }
    return false;
};
/** OS/2 fsType 的內嵌權限說明；restricted 為 true 時 PDF 不可內嵌。 */
export function embedding(fsType) {
    const restricted = (fsType & 0x000f) === 0x0002;
    const noSubset = !!(fsType & 0x0100);
    const bitmapOnly = !!(fsType & 0x0200);
    const label = restricted ? '受限：字型作者不允許內嵌（不可用於 PDF 輸出）'
        : fsType & 0x0004 ? '預覽與列印：可內嵌 PDF'
            : fsType & 0x0008 ? '可編輯：可內嵌 PDF'
                : '可安裝：可內嵌 PDF';
    return { restricted, label: label + (noSubset ? '；不可子集化（整套內嵌）' : '') + (bitmapOnly ? '；只能內嵌點陣' : ''), noSubset, bitmapOnly };
}
/* ---------------- 執行期登錄表 ---------------- */
const registry = new Map();
const subs = new Set();
let version = 0;
/** 已在本機安裝（IndexedDB 有字檔）的自訂字體資訊。 */
export const customFontMeta = (id) => registry.get(id);
export const customFontList = () => [...registry.values()].sort((a, b) => b.importedAt - a.importedAt);
export const customFontsVersion = () => version;
export function setCustomFonts(list) {
    registry.clear();
    for (const m of list)
        registry.set(m.id, m);
    version++;
    subs.forEach((f) => f());
}
export function onCustomFonts(f) {
    subs.add(f);
    return () => void subs.delete(f);
}
