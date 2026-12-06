import { esc } from './render';
/** 解析「3, 12-15, iii, #5」：頁碼或頁碼區間（阿拉伯數字），羅馬數字只比對單頁，#n 表示第 n 張。 */
export function pageListMatcher(text) {
    const parts = text.split(/[,，、;；\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    const singles = new Set();
    const sheets = new Set();
    const ranges = [];
    for (const p of parts) {
        const sheet = /^#(\d+)$/.exec(p);
        if (sheet) {
            sheets.add(Number(sheet[1]) - 1);
            continue;
        }
        const range = /^(\d+)\s*[-–—~～至到]\s*(\d+)$/.exec(p);
        if (range) {
            const a = Number(range[1]);
            const b = Number(range[2]);
            ranges.push([Math.min(a, b), Math.max(a, b)]);
            continue;
        }
        singles.add(p);
    }
    return (page) => {
        if (sheets.has(page.index))
            return true;
        const f = page.folio.toLowerCase();
        if (singles.has(f))
            return true;
        const n = /^\d+$/.test(f) ? Number(f) : NaN;
        return Number.isFinite(n) && ranges.some(([a, b]) => n >= a && n <= b);
    };
}
/** 這張頁面圖片要不要放在這一頁。空白頁一律不放。 */
export function overlayOnPage(o, page) {
    if (o.hidden || page.kind === 'blank')
        return false;
    if (o.side === 'recto' && !page.recto)
        return false;
    if (o.side === 'verso' && page.recto)
        return false;
    const opening = page.kind === 'opening';
    switch (o.scope) {
        case 'all': return true;
        case 'body': return page.kind === 'body';
        case 'opening': return opening && !page.part;
        case 'part': return opening && page.part;
        case 'front': return page.front;
        case 'title': return page.kind === 'title';
        case 'toc': return page.kind === 'toc' || page.kind === 'toc-first';
        case 'index': return page.kind === 'index' || page.kind === 'index-first';
        case 'front-opening': return opening && !page.part && page.matter === 'front';
        case 'back-opening': return opening && !page.part && page.matter === 'back';
        case 'chapter': return !!o.chapter && page.chapter === o.chapter && (o.chapterPages === 'all' || opening);
        case 'pages': return !!o.pages && pageListMatcher(o.pages)(page);
        default: return false;
    }
}
/** 頁面圖片的 HTML：絕對定位在成品頁上，以中心點與頁寬百分比放置；偶數頁可左右對調。 */
export function overlayHTML(o, image, recto) {
    const flip = o.mirror && !recto;
    const x = flip ? 100 - o.x : o.x;
    const style = `left:${x}%;top:${o.y}%;width:${o.width}%;${o.opacity < 100 ? `opacity:${o.opacity / 100};` : ''}aspect-ratio:${image.width} / ${image.height}`;
    return `<div class="ip-ov is-${o.layer}" data-ov="${esc(o.id)}"${flip ? ' data-flip="1"' : ''} style="${style}"><img src="${esc(image.src)}" alt="" draggable="false"></div>`;
}
/** 某一頁的頁面圖片，分成文字下方與上方兩層。 */
export function pageOverlays(list, images, page) {
    let below = '';
    let above = '';
    for (const o of list ?? []) {
        if (!overlayOnPage(o, page))
            continue;
        const image = images.find((i) => i.id === o.imageId);
        if (!image)
            continue;
        const html = overlayHTML(o, image, page.recto);
        if (o.layer === 'above')
            above += html;
        else
            below += html;
    }
    return { below, above };
}
/** 頁面圖片印出來的有效解析度：寬度 = 頁寬 × 百分比。 */
export function overlayPPI(o, image, trimWidth) {
    const mm = (trimWidth * o.width) / 100;
    return mm > 0 ? Math.round(image.width / (mm / 25.4)) : 0;
}
export const OVERLAY_SCOPES = [
    ['opening', '每章章首頁（含序、後記等）'],
    ['body', '正文頁'],
    ['all', '每一頁'],
    ['title', '扉頁'],
    ['part', '編首頁'],
    ['toc', '目錄頁'],
    ['front-opening', '書前章首頁（序、前言等）'],
    ['back-opening', '書後章首頁（後記、參考文獻等）'],
    ['index', '索引頁'],
    ['front', '書前所有頁'],
    ['chapter', '指定章節'],
    ['pages', '指定頁碼'],
];
