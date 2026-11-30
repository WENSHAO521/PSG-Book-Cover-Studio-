import type { InteriorLayout } from '../../core/types';

/**
 * 正文模板 3.0：每款母版一個資料夾 design/interior/<id>/
 *   index.html     設計樣張（由正式引擎即時排出）
 *   template.css   這款的全部外觀，選擇器一律以 `.psg-v3.tpl-<id>` 開頭
 *   meta.json      狀態與設計定位
 *
 * status 為 'legacy' 的母版仍走舊的六層樣式；改成 'v3' 後，bookClass() 只輸出
 * 排印機制需要的 class，外觀完全交給 template.css。
 */
export type DesignStatus = 'legacy' | 'v3';
export interface DesignMeta {
  id: string;
  status: DesignStatus;
  /** 特色定位：一句話說明這款為誰、像什麼書 */
  character?: string;
  /** v3 才生效：覆寫母版規格推導出的引擎預設值（字級、行距、版心、欄數、字體角色…） */
  layout?: Partial<Omit<InteriorLayout, 'template' | 'script'>>;
}

const metas = import.meta.glob<DesignMeta>('/design/interior/*/meta.json', { eager: true, import: 'default' });

export const DESIGN_META: Record<string, DesignMeta> = Object.fromEntries(
  Object.values(metas).map((m) => [m.id, m]),
);

export const isRedesigned = (id: string): boolean => DESIGN_META[id]?.status === 'v3';
