import { create } from 'zustand';
export const useCoverPreview = create(() => ({ draft: null }));
export function showCoverDraft(draft) { useCoverPreview.setState({ draft }); }
export function clearCoverDraft(owner) {
    if (useCoverPreview.getState().draft?.owner === owner)
        useCoverPreview.setState({ draft: null });
}
export function applyCoverDraft(style, draft) {
    if (!draft)
        return style;
    const { key, value } = draft;
    if (key.startsWith('palette.') && typeof value === 'string')
        return { ...style, palette: { ...style.palette, [key.slice(8)]: value } };
    if (typeof value !== 'number')
        return style;
    switch (key) {
        case 'wm.strength': return { ...style, wm: { ...style.wm, strength: value } };
        case 'wm.size': return { ...style, wm: { ...style.wm, size: value } };
        case 'art.opacity': return { ...style, art: { ...style.art, opacity: value } };
        case 'art.focusY': return { ...style, art: { ...style.art, focusY: value } };
        case 'art.textureStrength': return { ...style, art: { ...style.art, textureStrength: value } };
        case 'spineArt.opacity': return { ...style, spineArt: { ...style.spineArt, opacity: value } };
        default: return style;
    }
}
