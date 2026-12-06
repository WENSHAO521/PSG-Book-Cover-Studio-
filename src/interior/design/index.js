const metas = import.meta.glob('/design/interior/*/meta.json', { eager: true, import: 'default' });
export const DESIGN_META = Object.fromEntries(Object.values(metas).map((m) => [m.id, m]));
export const isRedesigned = (id) => DESIGN_META[id]?.status === 'v3';
const FONT = { serif: 'serif', sans: 'sans-serif', kai: '"Kaiti TC", "BiauKai", "STKaiti", "Kaiti SC", KaiTi, serif' };
const SIDE = { left: 'inline-start', top: 'block-start', bottom: 'block-end' };
const rule = (r, fallback) => `border-${SIDE[r.side]}: ${r.w}pt solid ${r.color ?? fallback};`;
/** 3.0 母版的 EPUB 樣式：只用邏輯方向屬性，直排電子書時跟著轉向。 */
export function epubThemeCss(id, accent) {
    const base = DESIGN_META[id]?.status === 'v3' ? DESIGN_META[id]?.epub : undefined;
    if (!base)
        return '';
    const t = accent ? { ...base, accent } : base;
    const th = t.thesis;
    return `
/* 母版 ${id} */
body { font-family: ${FONT[t.bodyFont]}; }
h1, h3, h4, h5, .ch-num { font-family: ${FONT[t.headFont]}; }
.ch-num, .ip-hn, .ip-box-l, .cl, .ip-cl, .notes-title, .tp-press { color: ${t.accent}; }
.ch-head, .ch-head h1, .ch-num { text-align: ${t.titleAlign}; }
h3.ip-h2 { text-align: ${t.h2Align}; font-weight: ${t.h2Weight}; }
h4.ip-h3 { color: ${t.accent}; }
.tp-title { font-family: ${FONT[t.headFont]}; }
table { border-block-color: ${t.accent}; }
${t.plan ? `.ip-box-plan-text { background: none; padding-inline-start: 1em; ${rule(t.plan, t.accent)} }` : ''}
${th ? `.ip-box-thesis { ${th.bg ? `background: ${th.bg};` : 'background: none;'} ${th.color && th.bg ? `color: ${th.color};` : ''} ${th.rule ? rule(th.rule, t.accent) : ''} }` : ''}
`;
}
