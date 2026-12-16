import type { CSSProperties, ReactNode } from 'react';
import type { Box, Mapper } from '../spec';

/**
 * 版式檔共用的裝飾外框。帶 el 的裝飾透過 m.Deco（render 提供）接上專業編輯：隱藏、透明度與位移都照使用者的設定；
 * hide 為母版預設隱藏（使用者可在專業編輯打開）。版式檔不能 import kit（會經 registry 形成循環依賴），所以走 Mapper。
 * 2026-12-15：原本只有 J 典藏特裝接上，H 古典書衣、I 全景經典學術與 E 期號的裝飾在專業編輯裡按了沒作用，統一改走這裡。
 */
export function decoDiv(m: Mapper, key: string, o: { el?: string; hide?: boolean; className: string; style: CSSProperties }, children: ReactNode): ReactNode {
  const D = m.Deco;
  if (D) return <D key={key} el={o.el} hide={o.hide} className={o.className} style={o.style}>{children}</D>;
  const hide = !!o.hide;
  return (
    <div key={key} className={o.className} data-el={o.el} data-hidden={hide ? '' : undefined} data-default-hidden={hide ? '' : undefined}
      style={hide ? { ...o.style, visibility: 'hidden' } : o.style}>{children}</div>
  );
}

export interface SvgBoxOpts {
  el?: string;
  bleed?: Parameters<Mapper['box']>[1];
  /** preserveAspectRatio，預設 none（跟著開本伸縮） */
  keep?: string;
  hide?: boolean;
  /** 繪圖座標（預設等於方框大小） */
  view?: { w: number; h: number };
  /** 母版設定的底透明度；使用者在專業編輯調過透明度時以使用者的為準 */
  opacity?: number;
}

/** 放一張 SVG 在展開面座標的方框裡（viewBox 用 B5 毫米，跟著開本伸縮）。 */
export function svgBox(m: Mapper, b: Box, key: string, children: ReactNode, extra?: SvgBoxOpts): ReactNode {
  const r = m.box(b, extra?.bleed);
  const style: CSSProperties = { left: r.x + 'mm', top: r.y + 'mm', width: r.w + 'mm', height: r.h + 'mm', ...(extra?.opacity !== undefined ? { opacity: extra.opacity } : {}) };
  const vb = extra?.view ?? b;
  const svg = <svg viewBox={`0 0 ${vb.w} ${vb.h}`} preserveAspectRatio={extra?.keep ?? 'none'} width="100%" height="100%" style={{ display: 'block', overflow: 'visible' }}>{children}</svg>;
  return decoDiv(m, key, { el: extra?.el, hide: extra?.hide, className: 'cm-b cm-l-svg', style }, svg);
}
