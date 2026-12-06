import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { isolateNames } from '../cover/engine/names';
import { mentionsQjyw, QjywMark } from './QjywMark';
import { memo, useRef } from 'react';
import { coverFontVars, elemProps, FONT, fontCss, slotStack, useElem } from '../cover/masters/kit';
import { isFontId } from '../core/fontLibrary';
import { useClassicFit } from './classicFit';
import { flaps, mmToPx, PRINT_SCALE, spineK } from '../core/geometry';
import { ean13Modules, humanReadable, validateIsbn } from '../core/isbn';
import { fullTitle, spineTitle, watermarkStyle } from '../core/project';
import { coverTextFromBook } from '../cover/engine/text';
import qrcode from 'qrcode-generator';
import { logoVars, spinePanorama, spineSlice, textureCss } from './art';
import logoRaw from './psg-logo.svg?raw';
// 出版社標誌只留圖形，拿掉標誌下方的「PSG」與英文小字（與 A–E 版式母版一致）
// 拿掉文字後視框只框住圖形本身，標誌高度才能和兩行社名對齊（固定組合，新母版同此）
const logoSvg = logoRaw
    .replace(/viewBox="[^"]*"/, 'viewBox="93.75 93.75 178.125 187.5"')
    .replace(/<g fill="(?:#000000|#e30613)" fill-opacity="1"><g transform="translate\([^"]*337[^]*$/i, '</svg>');
import { templateDef, volumeMarkDef, volumeNumber } from './templates';
/**
 * 展開封面。所有模板共用同一份結構，版式差異由 tpl-<id> 樣式決定；
 * 經典學術（classic）即原版《中国发展战略与政策实践》展開印張。
 * 以 593 px = 240 mm 的設計比例排版；所有文字與尺寸由書稿資料決定。
 * data-field 標出可編輯的元素，data-panel 標出五個版面，data-fit 標出不可換行的單行文字。
 */
export function Jacket({ book, screen = false }) {
    const { content: c, spec, style } = book;
    const tpl = templateDef(style.template);
    const root = useRef(null);
    useClassicFit(root, tpl.id === 'classic');
    const f = flaps(spec);
    const height = mmToPx(spec.trimHeight);
    const panelWidth = mmToPx(spec.trimWidth);
    const vars = jacketVars(book);
    // QR Code：有後勒口時放在出版機構下方，平裝無勒口時才留在封底條碼旁
    const qrUrl = c.qr.show ? c.qr.url.trim() : '';
    const qrOnFlap = Boolean(qrUrl) && f.back > 0;
    // ---------- 封底定價與條碼：多卷本可印本冊、全套或兩者 ----------
    const set = book.set;
    const showVolPrice = !set || set.backPrice !== 'set';
    const showSetPrice = !!set && set.backPrice !== 'volume';
    const setOnlyIsbn = !book.isbn.trim() && !!set && validateIsbn(set.isbn).status === 'valid';
    const volBarcode = !setOnlyIsbn && (!set || set.backBarcode !== 'set');
    const setBarcode = !!set && (set.backBarcode !== 'volume' || setOnlyIsbn);
    const barcodes = volBarcode && setBarcode ? (_jsxs("div", { className: "code-pair", children: [_jsx(Barcode, { isbn: book.isbn, tag: book.volumeLabel || (style.script === 'tc' ? '本冊' : '本册') }), _jsx(Barcode, { isbn: set.isbn, tag: "\u5168\u5957", field: "set.isbn" })] })) : setBarcode ? (_jsx(Barcode, { isbn: set.isbn, tag: "\u5168\u5957", field: "set.isbn" })) : (_jsx(Barcode, { isbn: book.isbn }));
    // ---------- 圖片、底紋與書脊連圖 ----------
    const { art, spineArt } = style;
    const tex = textureCss(art.texture, style.palette.ink);
    const spinePx = mmToPx(spec.spine);
    const panelX = { backFlap: 0, back: mmToPx(f.back), spine: mmToPx(f.back) + panelWidth, front: mmToPx(f.back) + panelWidth + spinePx, frontFlap: mmToPx(f.back) + panelWidth * 2 + spinePx };
    const totalPx = panelX.frontFlap + mmToPx(f.front);
    const img = art.image;
    const imgOpacity = art.opacity / 100;
    const spreadBg = (key) => {
        if (!img || art.placement !== 'spread')
            return undefined;
        const sl = spineSlice(img.width, img.height, totalPx, height, panelX[key]);
        return { backgroundImage: `url("${img.src}")`, backgroundSize: sl.size, backgroundPosition: sl.position, opacity: imgOpacity };
    };
    const panelArt = (key) => (_jsxs(_Fragment, { children: [tex && _jsx("i", { className: "panel-tex", "aria-hidden": "true", style: { backgroundImage: tex.image, backgroundSize: tex.size, opacity: (art.textureStrength / 100) * 0.4 } }), spreadBg(key) && _jsx("i", { className: "panel-art", "aria-hidden": "true", style: spreadBg(key) })] }));
    let spineArtStyle;
    if (spineArt.source !== 'none') {
        const totalSpine = mmToPx(Math.max(spec.spine, book.spineTotal));
        const offset = mmToPx(book.spineOffset);
        if (spineArt.source === 'image' && spineArt.image) {
            const sl = spineSlice(spineArt.image.width, spineArt.image.height, totalSpine, height, offset);
            spineArtStyle = { backgroundImage: `url("${spineArt.image.src}")`, backgroundSize: sl.size, backgroundPosition: sl.position };
        }
        else {
            const pano = spinePanorama(spineArt.source, style.palette, totalSpine, height);
            if (pano)
                spineArtStyle = { backgroundImage: pano, backgroundSize: `${totalSpine}px ${height}px`, backgroundPosition: `${-offset}px 0` };
        }
        if (spineArtStyle)
            spineArtStyle.opacity = spineArt.opacity / 100;
    }
    const pal = style.palette;
    const { front: pressVars, spine: spinePressVars } = pressVarsOf(book);
    const backDark = logoVars(style.logoTone, img && art.placement === 'spread' && art.opacity >= 60 && img.bottomLuma !== undefined ? (img.bottomLuma < 0.35 ? '#000000' : '#ffffff') : pal.paper)['--psg-logo-mark'] === '#ffffff';
    const mark = volumeMarkDef(style.volumeMark);
    return (_jsxs("div", { ref: root, className: `psg-jacket tpl-${tpl.id}`, style: vars, "data-template": tpl.id, "data-script": style.script, lang: style.script === 'tc' ? 'zh-Hant' : 'zh-Hans', "data-vol": mark.id, "data-binding": spec.binding, "data-screen": screen ? '' : undefined, children: [f.back > 0 && (_jsxs("aside", { className: "flap back-flap", "data-panel": "backFlap", style: { width: mmToPx(f.back), flexBasis: mmToPx(f.back) }, children: [panelArt('backFlap'), _jsx(Label, { field: "headings.authors", children: c.headings.authors }), _jsx("ul", { className: "bio-list", "data-field": "authors", children: coverTextFromBook(book).bios.map((a, i) => (_jsxs("li", { children: [_jsx("b", { children: a.name }), a.bio] }, i))) }), _jsx(Label, { field: "headings.publisher", gap: true, children: c.headings.publisher }), _jsx("p", { className: "flap-text indent", "data-field": "publisherIntro", children: c.publisherIntro }), qrOnFlap ? (
                    // QR Code 放在出版機構簡介下方，與網址並排成一組，連結通常就是出版社網站
                    _jsxs("div", { className: "flap-foot flap-qr", children: [_jsxs("div", { className: "flap-qr-row", children: [_jsx(QrCode, { url: qrUrl, caption: "" }), c.qr.caption.trim() && (_jsx("div", { className: "qr-caption", "data-field": "qr.caption", children: c.qr.caption.trim() }))] }), _jsx("div", { className: "press-url", "data-field": "publisherUrl", children: c.publisherUrl })] })) : (_jsx("div", { className: "flap-foot", children: _jsx("div", { className: "press-url", "data-field": "publisherUrl", children: c.publisherUrl }) }))] })), _jsxs("section", { className: "back", "data-panel": "back", style: { width: panelWidth, flexBasis: panelWidth }, children: [panelArt('back'), _jsx(Label, { field: "headings.abstract", children: c.headings.abstract }), c.abstract.map((para, i) => (_jsx("p", { className: "abstract", "data-field": "abstract", children: para }, i))), c.keywords.length > 0 && (_jsx("p", { className: "kw", "data-field": "keywords", children: c.keywords.map((k, i) => (_jsxs("span", { children: [i > 0 && _jsx("i", { children: "\uFF0F" }), _jsx("span", { className: "kw-item", children: k })] }, i))) })), _jsxs("div", { className: "bfoot", children: [style.booksLogo && _jsx(BooksLogo, { light: backDark }), _jsxs("div", { className: "meta", "data-field": "meta", children: [c.meta.map((m, i) => (_jsxs("div", { className: style.qjywMark && mentionsQjyw(m) ? 'meta-qjyw' : undefined, children: [style.qjywMark && mentionsQjyw(m) && _jsx(QjywMark, { className: "qjyw-inline" }), m] }, i))), showVolPrice && book.price.trim() && (_jsx("div", { className: "price", "data-field": "price", children: book.price })), showSetPrice && set.price.trim() && (_jsx("div", { className: "price price-set", "data-field": "set.price", children: set.price }))] }), qrUrl && !qrOnFlap ? (_jsxs("div", { className: "codes", children: [_jsx(QrCode, { url: qrUrl, caption: c.qr.caption }), barcodes] })) : (barcodes)] })] }), _jsx(JacketSpine, { book: book, width: mmToPx(spec.spine), art: _jsxs(_Fragment, { children: [panelArt('spine'), spineArtStyle && _jsx("i", { className: "spine-art", "aria-hidden": "true", style: spineArtStyle })] }), band: tpl.spineBand, pressVars: spinePressVars }), _jsx(JacketFace, { book: book, width: panelWidth, pressVars: pressVars, art: _jsxs(_Fragment, { children: [panelArt('front'), img && art.placement !== 'spread' && (_jsx("i", { className: "cover-img", "data-place": art.placement, "aria-hidden": "true", style: { backgroundImage: `url("${img.src}")`, backgroundPosition: `50% ${art.focusY}%`, opacity: imgOpacity } }))] }) }), f.front > 0 && (_jsxs("aside", { className: "flap front-flap", "data-panel": "frontFlap", style: { width: mmToPx(f.front), flexBasis: mmToPx(f.front) }, children: [panelArt('frontFlap'), _jsx(Label, { field: "headings.intro", children: c.headings.intro }), c.intro.map((para, i) => (_jsx("p", { className: "flap-text indent", "data-field": "intro", children: para }, i))), c.values.length > 0 && (_jsxs(_Fragment, { children: [_jsx(Label, { field: "headings.values", gap: true, children: c.headings.values }), _jsx("ul", { className: "value-list", "data-field": "values", children: c.values.map((v) => (_jsxs("li", { children: [_jsx("b", { children: v.title }), v.text] }, v.id))) })] })), c.readers.trim() && (_jsxs(_Fragment, { children: [_jsx(Label, { field: "headings.readers", gap: true, children: c.headings.readers }), _jsx("p", { className: "flap-text", "data-field": "readers", children: c.readers })] }))] }))] }));
}
/**
 * 專業編輯的逐元素調整（文衡）：Jacket 以設計比例（px）排版、外層再縮放成毫米，
 * 位移換回設計比例，字級以 scale 縮放（不改版面）。不在母版引擎裡時（舊模板、輸出）不加任何屬性。
 */
/** 版面的配色變數（設計比例 px 的高度）。 */
export function jacketVars(book) {
    const p = book.style.palette;
    return {
        '--psg-paper': p.paper, '--psg-body': p.text, '--psg-ink': p.ink, '--psg-accent': p.accent, '--psg-band': p.band, '--psg-price': p.price,
        '--psg-h': `${mmToPx(book.spec.trimHeight)}px`,
        ...langFontVars(book),
    };
}
/** 書籍語言不是中文、或正文另選了字體時，文衡的宋體與黑體也跟著換（與版式母版的 --cm-* 同一份堆疊）。 */
function langFontVars(book) {
    const l = book.lang;
    const zh = !l?.language || l.language === 'zh-Hant' || l.language === 'zh-Hans';
    if (!l || (zh && !l.fontFaces))
        return {};
    const sc = book.style.script === 'sc';
    const v = coverFontVars({ ...l, script: sc ? 'sc' : 'tc', language: l.language ?? (sc ? 'zh-Hans' : 'zh-Hant') });
    return { '--psg-serif': v['--cm-serif'], '--psg-sans': v['--cm-sans'] };
}
/** 出版社標誌依底色自動換深色版或淺色版；封面圖片滿版時以圖片為底，預設改用淺色版。 */
export function pressVarsOf(book) {
    const { style } = book;
    const { image: img, placement, opacity } = style.art;
    const pal = style.palette;
    const imageUnderPress = img && placement !== 'frontTop' && opacity >= 60 && img.bottomLuma !== undefined;
    const frontBg = imageUnderPress ? (img.bottomLuma < 0.35 ? '#000000' : '#ffffff') : pal.paper;
    const spineBg = pal.paper;
    return { front: logoVars(style.logoTone, frontBg), spine: logoVars(style.logoTone, spineBg) };
}
function useJacketElem(field, dataField, origin = 'left top') {
    const el = useElem(field);
    const { attrs, style } = elemProps(el);
    const e = el?.e;
    if (e?.dx || e?.dy)
        style.translate = `${((e.dx ?? 0) * 96) / 25.4 / PRINT_SCALE}px ${((e.dy ?? 0) * 96) / 25.4 / PRINT_SCALE}px`;
    if (e?.size)
        Object.assign(style, { scale: String(e.size / 100), transformOrigin: origin });
    if (e?.font)
        style.fontFamily = e.font === 'sans' ? 'var(--psg-sans)' : e.font === 'kai' ? FONT.kai : e.font === 'serif' ? 'var(--psg-serif)' : fontCss(slotStack(e.font));
    if (e?.font && isFontId(e.font))
        style.fontSynthesis = 'none';
    return { ...attrs, 'data-field': attrs['data-field'] ?? dataField, style };
}
function volParts(book) {
    const mark = volumeMarkDef(book.style.volumeMark);
    const volNum = book.volumeCount > 1 ? volumeNumber(mark, book.volumeIndex) : '';
    const show = Boolean(book.volumeLabel || volNum);
    const inner = (_jsxs(_Fragment, { children: [volNum && _jsx("span", { className: "vol-num", children: volNum }), book.volumeLabel && _jsx("span", { className: "vol-text", children: book.volumeLabel })] }));
    return { mark, show, inner };
}
/** 書脊（設計比例 px）。art 為底紋、連圖等底層；band 為底部色帶。 */
export function JacketSpine({ book, width, art, band, pressVars }) {
    const { content: c, spec } = book;
    const spineScale = spineK(spec.spine);
    // 書脊署名：署名引擎的書脊設定（預設只有主要著作者）
    const credit = coverTextFromBook(book);
    const spineAuthors = chunk(credit.spineAuthors ?? credit.authors, 3);
    const vol = volParts(book);
    const pTitle = useJacketElem('spineTitle', 'spineTitle', 'center top');
    const pAuthors = useJacketElem('authors', 'authors', 'center top');
    const pVol = useJacketElem('volume', 'volumeLabel', 'center top');
    const pPress = useJacketElem('publisher', 'publisher', 'center bottom');
    return (_jsxs("aside", { className: "spine", "data-panel": "spine", style: { width, flexBasis: width }, children: [art, _jsxs("div", { className: "mid", style: spineScale !== 1 ? { transform: `scale(${spineScale.toFixed(3)})`, flex: 'none', height: `calc((100% - ${band ? 40 : 0}px) / ${spineScale.toFixed(3)})` } : undefined, children: [_jsx("div", { className: "s-title vd", "data-fit": "", ...pTitle, children: spineTitle(c) }), spineAuthors.length > 0 && (_jsx("div", { className: "s-author vd", ...pAuthors, dir: credit.creditDir, style: credit.creditLatin ? { ...pAuthors.style, textOrientation: 'mixed' } : pAuthors.style, children: spineAuthors.map((row, i) => (_jsx("span", { className: "s-author-row", children: isolateNames(row, ' ') }, i))) })), vol.show && (_jsx("div", { className: "s-vol", ...pVol, children: vol.inner })), _jsxs("div", { className: "spine-press", ...pPress, style: { ...pressVars, ...pPress.style }, children: [_jsx("div", { className: "sp-logo", dangerouslySetInnerHTML: { __html: logoSvg } }), _jsx("div", { className: "sp-names", children: _jsxs("div", { className: "sp-names-inner", children: [_jsx("svg", { className: "sp-en", width: "11", height: "190", viewBox: "0 0 11 190", "aria-label": c.publisherEn, children: _jsx("text", { transform: "translate(2.4 0) rotate(90)", x: "0", y: "0", textLength: "190", lengthAdjust: "spacingAndGlyphs", children: c.publisherEn }) }), _jsx("div", { className: "sp-zh", children: spread(c.publisherZh) })] }) })] })] }), band && _jsx("div", { className: "band" })] }));
}
/** 封面（設計比例 px）。art 為底紋、封面圖片等底層。 */
export function JacketFace({ book, width, art, pressVars }) {
    const { content: c, style } = book;
    const wm = watermarkStyle(style.wm.show ? style.watermark : 'none');
    const firstChar = [...fullTitle(c)][0] ?? '';
    // 底部橫排時整行要放得進封面寬度
    const wmChars = Math.max(1, [...c.watermark.trim()].length);
    const wmFontSize = Math.round(Math.min((wm.size * style.wm.size) / 100, style.wm.position === 'bottom' ? (width - 48) / wmChars : Infinity));
    const credit = coverTextFromBook(book);
    const names = credit.authors;
    const vol = volParts(book);
    const pWm = useJacketElem('watermark', 'watermark', 'center top');
    const pVolEdge = useJacketElem('volume', 'volumeLabel');
    const pPinyin = useJacketElem('pinyin', 'pinyin');
    const pLine1 = useJacketElem('title1', 'titleLine1');
    const pLine2 = useJacketElem('title2', 'titleLine2');
    const pConn = useJacketElem('connector', 'titleConnector', 'center');
    const pVol = useJacketElem('volume', 'volumeLabel');
    const pSub = useJacketElem('subtitle', 'subtitle');
    const pAuthor = useJacketElem('authors', 'authors');
    const pCredits = useJacketElem('byline2', 'authors');
    const pPress = useJacketElem('publisher', 'publisher', 'center');
    return (_jsxs("main", { className: "face", "data-panel": "front", style: { width, flexBasis: width }, children: [art, _jsx("div", { className: "fold" }), _jsx("div", { className: "fold-right" }), _jsx("div", { className: "orn orn-a", "aria-hidden": "true" }), _jsx("div", { className: "orn orn-b", "aria-hidden": "true" }), _jsx("div", { className: "orn orn-c", "aria-hidden": "true" }), _jsx("div", { className: "big-char", "aria-hidden": "true", children: firstChar }), _jsx("div", { className: "seal", "aria-hidden": "true", children: [...c.publisherZh.trim()].slice(0, 2).join('') }), wm.family && c.watermark.trim() && (_jsx("div", { className: "wm", "data-pos": style.wm.position, ...pWm, style: { fontFamily: `"${wm.family}", var(--psg-serif)`, fontSize: wmFontSize, lineHeight: wm.lineHeight, fontWeight: wm.weight, opacity: Math.min(0.4, (wm.opacity * style.wm.strength) / 100), ...pWm.style }, children: spread(c.watermark) })), vol.show && vol.mark.placement === 'edge' && (_jsx("div", { className: "vol-edge", ...pVolEdge, children: vol.inner })), _jsxs("div", { className: "content", children: [_jsx("div", { className: "pinyin", ...pPinyin, children: lines(c.pinyin) }), _jsxs("h2", { className: "title", children: [_jsx("span", { className: "line line1", "data-fit": "", ...pLine1, children: c.titleLine1 }), _jsxs("span", { className: "line line2", "data-fit": "", ...pLine2, children: [c.titleConnector.trim() && (_jsx("span", { className: "circ", ...pConn, children: _jsx("b", { children: c.titleConnector.trim() }) })), c.titleLine2] })] }), vol.show && vol.mark.placement === 'inline' && (_jsx("p", { className: "vol", ...pVol, children: vol.inner })), c.subtitle.trim() && (_jsx("p", { className: "subline", ...pSub, children: c.subtitle })), _jsxs("p", { className: "author", "data-fit": "", ...pAuthor, dir: credit.creditDir, children: [credit.roleFirst && credit.role && _jsxs("em", { children: [credit.role, " "] }), isolateNames(names, credit.creditLatin ? ', ' : ' '), !credit.roleFirst && credit.role && _jsxs("em", { children: [" /", credit.role] })] }), (credit.credits?.length ?? 0) + (credit.credits2?.length ?? 0) > 0 && (_jsx("p", { className: "author author-2", ...pCredits, dir: credit.creditDir, children: [...(credit.credits ?? []).map((x) => x.text), ...(credit.credits2 ?? [])].map((line, i) => (_jsx("span", { className: "author-2-line", children: line }, i))) }))] }), _jsx("div", { className: "press-wrap", ...pPress, style: { ...pressVars, ...pPress.style }, children: _jsxs("div", { className: "press", children: [_jsx("div", { className: "press-logo", dangerouslySetInnerHTML: { __html: logoSvg } }), _jsx("div", { className: "press-names", children: _jsxs("div", { className: "press-names-inner", children: [_jsx("div", { className: "name-zh", children: spread(c.publisherZh) }), _jsx("svg", { className: "name-en", width: "220", height: "13", viewBox: "0 0 220 13", "aria-label": c.publisherEn, children: _jsx("text", { x: "0", y: "10.4", textLength: "220", lengthAdjust: "spacingAndGlyphs", children: c.publisherEn }) })] }) })] }) })] }));
}
function Label({ field, gap, children }) {
    return (_jsx("div", { className: gap ? 'sec-label flap-sec-gap' : 'sec-label', "data-field": field, children: children }));
}
/**
 * Panorama Scholarly Books 品牌標誌（依官方 books-logo-light.svg 重繪）。
 * 深色底用淺色版（白、灰），淺色底用深色版。
 */
function BooksLogo({ light }) {
    const [a, b, c] = light ? ['#FFFFFF', '#AAAAAA', '#777777'] : ['#141414', '#555555', '#888888'];
    return (_jsxs("svg", { className: "books-logo", viewBox: "90 70 220 310", role: "img", "aria-label": "Panorama Scholarly Books", children: [_jsx("rect", { x: "100", y: "80", width: "120", height: "160", fill: a }), _jsx("rect", { x: "130", y: "110", width: "120", height: "160", fill: b, opacity: "0.8" }), _jsx("rect", { x: "160", y: "140", width: "120", height: "160", fill: c, opacity: "0.6" }), _jsx("line", { x1: "100", y1: "310", x2: "300", y2: "310", stroke: a, strokeWidth: "2" }), _jsx("text", { x: "200", y: "340", fontFamily: "'Noto Sans SC', sans-serif", fontWeight: "900", fontSize: "28", fill: a, textAnchor: "middle", letterSpacing: "2", children: "PANORAMA" }), _jsx("text", { x: "200", y: "370", fontFamily: "'Noto Sans SC', sans-serif", fontWeight: "300", fontSize: "16", fill: b, textAnchor: "middle", letterSpacing: "4", children: "SCHOLARLY BOOKS" })] }));
}
/** 封底 QR Code，以 SVG 繪製，列印時保持向量。 */
const QrCode = memo(function QrCode({ url, caption }) {
    const qr = qrcode(0, 'M');
    qr.addData(url, 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
            if (qr.isDark(r, c))
                d += `M${c} ${r}h1v1h-1z`;
    return (_jsxs("div", { className: "qr", "data-field": "qr", children: [_jsxs("svg", { className: "qr-code", viewBox: `-2 -2 ${n + 4} ${n + 4}`, shapeRendering: "crispEdges", role: "img", "aria-label": `QR Code：${url}`, children: [_jsx("rect", { x: "-2", y: "-2", width: n + 4, height: n + 4, className: "qr-bg" }), _jsx("path", { d: d, className: "qr-dots" })] }), caption.trim() && _jsx("span", { className: "qr-caption", children: caption.trim() })] }));
});
const Barcode = memo(function Barcode({ isbn, tag, field = 'isbn' }) {
    const v = validateIsbn(isbn);
    const modules = v.status === 'valid' ? ean13Modules(v.digits) : null;
    // 本冊與全套並列時，在書號前標出「上册」「全套」
    const label = tag ? _jsx("span", { className: "code-tag", children: tag }) : null;
    if (!modules) {
        return (_jsx("div", { className: "code code-empty", "data-field": field, children: v.status === 'empty' ? '' : _jsxs("span", { className: "isbn-t", children: [label, "ISBN ", isbn.trim()] }) }));
    }
    return (_jsxs("div", { className: "code", "data-field": field, children: [_jsxs("div", { className: "isbn-t", children: [label, "ISBN ", isbn.trim()] }), _jsx("svg", { className: "bars", viewBox: `0 0 ${modules.length} 62`, preserveAspectRatio: "none", shapeRendering: "crispEdges", role: "img", "aria-label": `EAN-13 ${v.digits}`, children: modules.map((m, i) => (m.bar ? _jsx("rect", { x: i, y: 0, width: 1, height: m.guard ? 62 : 55 }, i) : null)) }), _jsx("div", { className: "isbn-b", children: humanReadable(v.digits) })] }));
});
const spread = (text) => [...text.trim()].map((ch, i) => _jsx("span", { children: ch }, i));
function lines(text) {
    const parts = text.split('\n');
    return parts.map((line, i) => (_jsxs("span", { children: [line, i < parts.length - 1 && _jsx("br", {})] }, i)));
}
function chunk(list, size) {
    const out = [];
    for (let i = 0; i < list.length; i += size)
        out.push(list.slice(i, i + size));
    return out;
}
