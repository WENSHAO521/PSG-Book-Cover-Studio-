import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { geometry, PRINT_SCALE, PX_PER_MM, round } from '../core/geometry';
import { CoverBody } from './CoverBody';
import { coverTemplateDef } from './coverTemplates';
import { plateCss, plateLabel } from './finishes';
/** 書脊色帶在設計畫布上高 40 px，換算成毫米。 */
const BAND_MM = 40 / PX_PER_MM;
/** 物理尺寸的輸出印張：頁面、出血延伸與校樣標記都以毫米定位。 */
export function Sheet({ book, mode, page, plate }) {
    const g = geometry(book.spec, mode);
    const spine = g.panels.find((p) => p.key === 'spine');
    const tpl = coverTemplateDef(book.style.template);
    const bleedPx = `${round(g.bleed * PX_PER_MM, 3)}px`;
    return (_jsxs("div", { className: "psg-sheet", "data-mode": mode, "data-plate": plate, style: { width: `${g.page.width}mm`, height: `${g.page.height}mm`, background: plate ? '#ffffff' : book.style.palette.paper, page }, children: [plate && _jsx("style", { children: plateCss(book.style, plate) }), mode !== 'digital' && tpl.spineBand && spine && g.bleed > 0 && (_jsx("div", { className: "psg-bleed-band", style: {
                    left: `${g.offset + spine.x}mm`,
                    top: `${round(g.offset + g.trim.height - BAND_MM, 3)}mm`,
                    width: `${spine.width}mm`,
                    height: `${round(BAND_MM + g.bleed, 3)}mm`,
                    background: book.style.palette.band,
                } })), _jsx("div", { className: "psg-trim", style: { left: `${g.offset}mm`, top: `${g.offset}mm`, width: `${g.trim.width}mm`, height: `${g.trim.height}mm` }, children: _jsx("div", { className: "psg-print", style: { transform: `scale(${PRINT_SCALE})`, transformOrigin: '0 0', '--psg-bleed': bleedPx }, children: _jsx(CoverBody, { book: book }) }) }), (mode === 'proof' || plate === 'dieline') && _jsx(ProofMarks, { g: g }), plate && plate !== 'dieline' && mode === 'proof' && _jsx(PlateTag, { text: plateLabel(plate), g: g })] }));
}
/** 校樣標記：出血框、裁切框、各面安全區、四角裁切線、折線與尺寸標註。 */
export function ProofMarks({ g, className = 'psg-proof' }) {
    const { page, trim, offset: o } = g;
    const bleed = (g.bleedBox.width - trim.width) / 2;
    const x0 = o, y0 = o, x1 = o + trim.width, y1 = o + trim.height;
    const bx0 = x0 - bleed, by0 = y0 - bleed;
    const folds = g.panels.slice(1).map((p) => o + p.x);
    const crop = 7, gap = 1.5;
    const safe = (key, width) => (key === 'spine' ? Math.min(3, width * 0.2) : key.endsWith('Flap') ? 8 : 10);
    return (_jsxs("svg", { className: className, viewBox: `0 0 ${page.width} ${page.height}`, width: `${page.width}mm`, height: `${page.height}mm`, "aria-hidden": "true", children: [_jsx("rect", { x: bx0, y: by0, width: g.bleedBox.width, height: g.bleedBox.height, fill: "none", stroke: "#E6007E", strokeWidth: 0.2, strokeDasharray: "1.5,1" }), _jsx("rect", { x: x0, y: y0, width: trim.width, height: trim.height, fill: "none", stroke: "#009FE3", strokeWidth: 0.22 }), g.panels.map((p) => {
                const s = safe(p.key, p.width);
                const sy = p.key.endsWith('Flap') ? 8 : 10;
                return (_jsx("rect", { x: o + p.x + s, y: y0 + sy, width: Math.max(0.5, p.width - 2 * s), height: trim.height - 2 * sy, fill: "none", stroke: "#00A0E9", strokeWidth: 0.18, strokeDasharray: "1.2,1.2" }, p.key));
            }), _jsx("g", { stroke: "#141414", strokeWidth: 0.25, children: [[x0, -1], [x1, 1]].map(([x, sx]) => [[y0, -1], [y1, 1]].map(([y, sy]) => (_jsxs("g", { children: [_jsx("line", { x1: x + sx * gap, y1: y, x2: x + sx * (gap + crop), y2: y }), _jsx("line", { x1: x, y1: y + sy * gap, x2: x, y2: y + sy * (gap + crop) })] }, `${x}-${y}`)))) }), _jsx("g", { stroke: "#A0713A", strokeWidth: 0.25, strokeDasharray: "1.2,0.8", children: folds.map((x) => (_jsxs("g", { children: [_jsx("line", { x1: x, y1: by0 - 7, x2: x, y2: y0 - 0.5 }), _jsx("line", { x1: x, y1: y1 + 0.5, x2: x, y2: y1 + bleed + 7 })] }, x))) }), _jsxs("g", { stroke: "#5A534C", strokeWidth: 0.18, children: [_jsx("line", { x1: x0, y1: by0 - 4, x2: x1, y2: by0 - 4 }), [x0, ...folds, x1].map((x) => (_jsx("line", { x1: x, y1: by0 - 5.2, x2: x, y2: by0 - 2.8 }, x)))] }), g.hinge !== undefined && _jsx(CaseMarks, { g: g }), _jsxs("g", { fontFamily: '"IBM Plex Mono", "Noto Sans TC", sans-serif', fontSize: 2.5, fill: "#33251E", textAnchor: "middle", children: [g.panels.map((p) => (_jsxs("text", { x: o + p.x + p.width / 2, y: by0 - 5, children: [p.label, " ", round(p.width), "mm"] }, p.key))), _jsx("text", { x: bx0 - 5, y: (y0 + y1) / 2, transform: `rotate(-90 ${bx0 - 5} ${(y0 + y1) / 2})`, children: g.hinge !== undefined ? `書殼板高 ${trim.height}mm，四邊包邊 ${bleed}mm` : `成品高 ${trim.height}mm，四邊出血 ${bleed}mm` })] }), _jsx("text", { x: x0, y: y1 + bleed + 5.5, fontFamily: '"IBM Plex Mono", "Noto Sans TC", sans-serif', fontSize: 2.1, fill: "#7A7269", children: g.hinge !== undefined
                    ? `書殼展開 ${trim.width}×${trim.height}mm，含包邊 ${g.bleedBox.width}×${g.bleedBox.height}mm。青框為灰板外緣（包邊折線），品紅虛線為裁切線，紫虛線為書槽，棕虛線為書脊板邊。`
                    : `展開淨尺寸 ${trim.width}×${trim.height}mm，含出血 ${g.bleedBox.width}×${g.bleedBox.height}mm。青框為裁切線，品紅虛線為出血線，棕虛線為折線，內虛框為安全區。` })] }));
}
/** 精裝書殼的書槽線：書脊板兩側各一條書槽外緣。 */
function CaseMarks({ g }) {
    const spine = g.panels.find((p) => p.key === 'spine');
    if (!spine || g.hinge === undefined)
        return null;
    const o = g.offset;
    const y0 = o - g.bleed - 7, y1 = o + g.trim.height + g.bleed + 7;
    const xs = [o + spine.x - g.hinge, o + spine.x + spine.width + g.hinge];
    return (_jsx("g", { stroke: "#7B3FA0", strokeWidth: 0.22, strokeDasharray: "2,1", children: xs.map((x) => _jsx("line", { x1: x, y1: y0, x2: x, y2: y1 }, x)) }));
}
/** 校樣版的工藝版標示。 */
function PlateTag({ text, g }) {
    return (_jsx("svg", { className: "psg-proof", viewBox: `0 0 ${g.page.width} ${g.page.height}`, width: `${g.page.width}mm`, height: `${g.page.height}mm`, "aria-hidden": "true", children: _jsxs("text", { x: g.page.width - 4, y: g.page.height - 3, textAnchor: "end", fontSize: 3, fontFamily: '"Noto Sans TC", sans-serif', fill: "#000", children: [text, "\uFF08100% K\uFF09"] }) }));
}
