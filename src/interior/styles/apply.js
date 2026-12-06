import { chapterStyleDefaults } from '../../core/interior';
import { presetById } from './registry';
import { resolveSlot } from './resolver';
import { MASTER } from './types';
export const pageTypeOf = (kind, appendix = false) => (appendix ? 'appendix' : kind);
const align = (v) => (v === 'end' ? 'right' : v === 'center' ? 'center' : 'left');
/** 章首樣式 → 通用章首設定；保留原有的圖片、顏色、透明度與獨立頁選擇。 */
export function chapterStyleFromSlot(slot, prev, baseId) {
    if (slot.preset === MASTER)
        return undefined;
    const id = baseId ?? presetById(slot.preset)?.id ?? slot.preset;
    const kindFromImage = { top: 'image-top', bottom: 'image-bottom', side: 'image-side', background: 'background' };
    let kind = presetById(id)?.opening ?? 'center';
    if (kind === 'image-top')
        kind = kindFromImage[slot.props.image?.value ?? 'top'] ?? 'image-top';
    const base = chapterStyleDefaults(kind);
    const p = slot.props;
    return {
        ...base,
        ...(prev?.kind === kind ? { dedicated: prev.dedicated, imageSize: prev.imageSize } : {}),
        ...(prev?.imageId ? { imageId: prev.imageId } : {}),
        ...(prev?.color ? { color: prev.color } : {}),
        ...(prev ? { opacity: prev.opacity, fit: prev.fit } : {}),
        ...(prev?.parts ? { parts: true } : {}),
        ...(prev?.matter ? { matter: true } : {}),
        align: p.align?.value != null ? align(p.align.value) : base.align,
        top: typeof p.top?.value === 'number' ? p.top.value : base.top,
        rule: p.rule?.off ? false : typeof p.rule?.value === 'boolean' ? p.rule.value : base.rule,
    };
}
const hasLegacy = (id) => !!presetById(id)?.legacy?.length;
const sameStyle = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** 解析一章的樣式。ctx 帶章節 ID、頁面類型與分冊。 */
export function chapterEs(layout, ctx, part, matter = false) {
    const it = { layout, styles: layout.styles };
    // 自訂樣式用底樣式的版式
    const baseId = (p) => presetById(p)?.id ?? layout.styles?.custom?.find((c) => c.id === p)?.base ?? p;
    const out = {};
    if (part) {
        // 編首頁：明確選了樣式（任何一層）才加 es-part；沒選過的書（系統預設）維持母版自己的編首設計。
        // 舊版 part-* 根節點 class 的權重不夠壓過 3.0 母版，所以舊版設定也改由這裡的元素 class 落實。
        const own = resolveSlot(it, 'part', ctx);
        if (own.preset !== MASTER && own.presetSource !== 'system') {
            out.head = `es-part es-${baseId(own.preset)}`;
            const top = own.props.top?.value;
            const al = own.props.align?.value;
            out.headVars = [typeof top === 'number' ? `--es-top:${top / 100}` : '', typeof al === 'string' ? `--es-align:${al}` : ''].filter(Boolean).join(';');
        }
    }
    else {
        const own = resolveSlot(it, 'chapter', ctx);
        const id = own.preset === MASTER ? undefined : baseId(own.preset);
        if (id && presetById(id) && !hasLegacy(id))
            out.head = `es-ch es-${id}`;
        // 本章與全書不同：算出本章自己的章首設定
        if (ctx.chapterId || ctx.volumeId || ctx.pageType) {
            const book = resolveSlot(it, 'chapter');
            if (own.preset !== book.preset || JSON.stringify(own.props) !== JSON.stringify(book.props)) {
                const cs = chapterStyleFromSlot(own, layout.chapterStyle, own.preset === MASTER ? undefined : baseId(own.preset));
                if (!sameStyle(cs, layout.chapterStyle)) {
                    out.chapterStyle = cs ?? null;
                    // 本章改回母版章首：母版章首的版面規則改由標題自己的 class 觸發（全書根節點是通用章首時）
                    if (!cs)
                        out.head = [out.head, 'es-master-head'].filter(Boolean).join(' ');
                }
            }
        }
    }
    // 書前書後頁（序、前言、後記、參考文獻…）：通用章首沒有套到這些頁時，才用特殊頁面樣式
    if (matter && !part && !layout.chapterStyle?.matter) {
        const fm = resolveSlot(it, 'matter', ctx);
        if (fm.preset !== MASTER)
            out.head = [out.head, `es-fm es-${baseId(fm.preset)}`].filter(Boolean).join(' ');
    }
    const sec = resolveSlot(it, 'section', ctx);
    if (sec.preset !== MASTER)
        out.section = `es-sec es-${baseId(sec.preset)}`;
    const sub = resolveSlot(it, 'subhead', ctx);
    if (sub.preset !== MASTER)
        out.subhead = `es-sub es-${baseId(sub.preset)}`;
    return out;
}
