import { presetById } from './registry';
import { resolveSlot } from './resolver';
import { MASTER } from './types';
export function tocStyleOf(it, scope, volumeId) {
    const slot = resolveSlot(it, 'toc', { pageType: scope === 'set' ? 'setToc' : 'volumeToc', ...(volumeId ? { volumeId } : {}) });
    const p = slot.props;
    const explicit = (k) => !!p[k] && p[k].source !== 'system';
    const preset = slot.preset;
    const base = preset === MASTER ? undefined : presetById(preset)?.id ?? it.styles?.custom?.find((c) => c.id === preset)?.base;
    const cls = [];
    if (base)
        cls.push('es-toc', `es-${base}`);
    // 沿用母版設計時，只有明確改過的引導線、頁碼位置才加 class
    if (base || explicit('leader'))
        cls.push(`toc-leader-${p.leader?.off ? 'none' : String(p.leader?.value ?? 'dots')}`);
    if (base || explicit('folio'))
        cls.push(`toc-folio-${String(p.folio?.value ?? 'right')}`);
    const vertical = it.layout.direction === 'vertical';
    return {
        entry: cls.join(' '),
        head: base ? `es-toc-head es-${base}` : '',
        cols: !vertical && p.columns?.value === '2' ? 2 : 1,
        bilingual: p.bilingual?.value === true,
    };
}
/** 副語言的目錄字樣（雙語目錄標題用）；沒有副語言時不加。 */
export const hasSecondLanguage = (layout) => !!layout.language2;
