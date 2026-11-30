import { create } from 'zustand';
import type { Palette, Style } from '../core/types';

export type CoverPreviewKey = `palette.${keyof Palette}` | 'wm.strength' | 'wm.size' | 'art.opacity' | 'art.focusY' | 'art.textureStrength' | 'spineArt.opacity';
export interface CoverDraft { owner: symbol; projectId: string; key: CoverPreviewKey; value: string | number }
interface CoverPreviewState { draft: CoverDraft | null }
export const useCoverPreview = create<CoverPreviewState>(() => ({ draft: null }));
export function showCoverDraft(draft: CoverDraft) { useCoverPreview.setState({ draft }); }
export function clearCoverDraft(owner: symbol) {
  if (useCoverPreview.getState().draft?.owner === owner) useCoverPreview.setState({ draft: null });
}
export function applyCoverDraft(style: Style, draft: CoverDraft | null): Style {
  if (!draft) return style;
  const { key, value } = draft;
  if (key.startsWith('palette.') && typeof value === 'string') return { ...style, palette: { ...style.palette, [key.slice(8)]: value } };
  if (typeof value !== 'number') return style;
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
