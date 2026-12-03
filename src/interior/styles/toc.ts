import type { Interior, InteriorLayout } from '../../core/types';
import { presetById } from './registry';
import { resolveSlot } from './resolver';
import type { EditorialStyles } from './types';
import { MASTER } from './types';

/**
 * 目錄樣式：總目錄與分冊目錄各自解析（頁面類型 setToc／volumeToc，也可依冊覆寫）。
 * 結果是加在目錄條目與目錄標題上的 class，以及欄數、雙語兩個排版參數；
 * 沒有設定時全部為空，目錄與以前完全相同。
 */
export interface TocStyle {
  /** 加在每個 .ip-toc 條目上的 class */
  entry: string;
  /** 加在目錄標題（.ip-chead.kind-toc）上的 class */
  head: string;
  cols: 1 | 2;
  bilingual: boolean;
}

type Source = Pick<Interior, 'layout'> & { styles?: EditorialStyles };

export function tocStyleOf(it: Source, scope: 'set' | 'volume', volumeId?: string): TocStyle {
  const slot = resolveSlot(it, 'toc', { pageType: scope === 'set' ? 'setToc' : 'volumeToc', ...(volumeId ? { volumeId } : {}) });
  const p = slot.props;
  const explicit = (k: string) => !!p[k] && p[k]!.source !== 'system';
  const preset = slot.preset;
  const base = preset === MASTER ? undefined : presetById(preset)?.id ?? it.styles?.custom?.find((c) => c.id === preset)?.base;
  const cls: string[] = [];
  if (base) cls.push('es-toc', `es-${base}`);
  // 沿用母版設計時，只有明確改過的引導線、頁碼位置才加 class
  if (base || explicit('leader')) cls.push(`toc-leader-${p.leader?.off ? 'none' : String(p.leader?.value ?? 'dots')}`);
  if (base || explicit('folio')) cls.push(`toc-folio-${String(p.folio?.value ?? 'right')}`);
  const vertical = it.layout.direction === 'vertical';
  return {
    entry: cls.join(' '),
    head: base ? `es-toc-head es-${base}` : '',
    cols: !vertical && p.columns?.value === '2' ? 2 : 1,
    bilingual: p.bilingual?.value === true,
  };
}

/** 副語言的目錄字樣（雙語目錄標題用）；沒有副語言時不加。 */
export const hasSecondLanguage = (layout: Pick<InteriorLayout, 'language2'>) => !!layout.language2;
