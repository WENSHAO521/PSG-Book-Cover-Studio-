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
/** EPUB 用的外觀參數，由 scripts 從設計樣張讀出寫進 meta.json（流式版面沒有頁面裝飾，只保留各款的主色、字體與框樣式）。 */
export interface EpubRule { side: 'left' | 'top' | 'bottom'; w: number; color: string | null }
export interface EpubTheme {
  accent: string;
  headFont: 'serif' | 'sans' | 'kai';
  bodyFont: 'serif' | 'sans' | 'kai';
  titleAlign: 'center' | 'start';
  h2Align: 'center' | 'start';
  h2Weight: 400 | 700;
  thesis: { bg: string | null; color: string | null; rule: EpubRule | null } | null;
  plan: EpubRule | null;
}
export interface DesignMeta {
  id: string;
  status: DesignStatus;
  /** 特色定位：一句話說明這款為誰、像什麼書 */
  character?: string;
  /** v3 才生效：覆寫母版規格推導出的引擎預設值（字級、行距、版心、欄數、字體角色…） */
  layout?: Partial<Omit<InteriorLayout, 'template' | 'script'>>;
  epub?: EpubTheme;
}

const metas = import.meta.glob<DesignMeta>('/design/interior/*/meta.json', { eager: true, import: 'default' });

export const DESIGN_META: Record<string, DesignMeta> = Object.fromEntries(
  Object.values(metas).map((m) => [m.id, m]),
);

export const isRedesigned = (id: string): boolean => DESIGN_META[id]?.status === 'v3';

const FONT = { serif: 'serif', sans: 'sans-serif', kai: '"Kaiti TC", "BiauKai", "STKaiti", "Kaiti SC", KaiTi, serif' } as const;
const SIDE = { left: 'inline-start', top: 'block-start', bottom: 'block-end' } as const;
const rule = (r: EpubRule, fallback: string) => `border-${SIDE[r.side]}: ${r.w}pt solid ${r.color ?? fallback};`;

/** 3.0 母版的 EPUB 樣式：只用邏輯方向屬性，直排電子書時跟著轉向。 */
export function epubThemeCss(id: string, accent?: string): string {
  const base = DESIGN_META[id]?.status === 'v3' ? DESIGN_META[id]?.epub : undefined;
  if (!base) return '';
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
