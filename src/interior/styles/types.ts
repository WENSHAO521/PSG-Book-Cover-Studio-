/**
 * 正文樣式系統 3.0（Editorial Style System）的資料型別。
 *
 * 每一類子樣式（編首、章首、節標題…）是一個「槽」（slot），每個槽選一款樣式並可逐項覆寫屬性。
 * 解析順序由低到高：系統預設 → 正文母版預設 → 全書 → 分冊 → 頁面類型 → 單一章節 → 局部覆寫。
 */

/** 子樣式種類。 */
export type StyleKind = 'part' | 'chapter' | 'section' | 'subhead' | 'toc' | 'matter' | 'running' | 'numbering' | 'paragraph' | 'character' | 'object';

/** 每類子樣式都有的特殊值：沿用正文母版自己的設計（母版 template.css 原樣）。 */
export const MASTER = 'master';

/** 屬性值：數字、文字或開關。 */
export type PropValue = number | string | boolean;

/**
 * 單一屬性的狀態。沒有寫（undefined）＝繼承上一層。
 * - master：明確回到母版預設（即使上一層改過）
 * - set：使用者自訂值
 * - off：明確停用這一項（例如不要分隔線），和「沒設定」「空字串」不同
 */
export type PropState = { m: 'master' } | { m: 'set'; v: PropValue } | { m: 'off' };

/** 一個槽在某一層的設定；preset 沒寫＝繼承上一層。 */
export interface SlotSetting {
  preset?: string;
  props?: Record<string, PropState>;
}

export type SlotMap = Partial<Record<StyleKind, SlotSetting>>;

/** 頁面類型層：同一槽在不同種類頁面上可以不同（例如總目錄與分冊目錄用不同目錄樣式）。 */
export type PageType = 'body' | 'front' | 'back' | 'appendix' | 'setToc' | 'volumeToc';

/** 使用者自訂樣式：以某款內建樣式為底，存一組屬性；可跨專案匯入匯出。 */
export interface CustomStylePreset {
  id: string;
  kind: StyleKind;
  /** 底樣式（內建樣式 ID） */
  base: string;
  name: string;
  group?: string;
  favorite?: boolean;
  props: Record<string, PropValue>;
  /** 建立時的 schema 版本 */
  schema: number;
}

/** 存在 interior.styles；舊書稿沒有這一項，等於全部沿用正文母版。 */
export interface EditorialStyles {
  schema: 1;
  book?: SlotMap;
  /** 依分冊 ID */
  volumes?: Record<string, SlotMap>;
  pageTypes?: Partial<Record<PageType, SlotMap>>;
  /** 依章節 ID */
  chapters?: Record<string, SlotMap>;
  custom?: CustomStylePreset[];
  recent?: string[];
  favorites?: string[];
}

/** 屬性定義：型別、預設與合法範圍。 */
export type PropDef =
  | { type: 'number'; default: number; min: number; max: number; unit?: string; label: string }
  | { type: 'enum'; default: string; options: readonly string[]; label: string }
  | { type: 'bool'; default: boolean; label: string }
  | { type: 'color'; default: string; label: string }
  | { type: 'text'; default: string; label: string };

/** 內建樣式。 */
export interface EditorialStylePreset {
  id: string;
  kind: StyleKind;
  schema: number;
  name: { 'zh-Hant': string; 'zh-Hans': string; en: string };
  /** 核心設計（一句話） */
  design: string;
  /** 適用書籍類型 */
  suits: string[];
  /** 推薦搭配的正文母版 */
  recommended: string[];
  /** 這款樣式的屬性預設值（覆寫該類的系統預設） */
  defaults: Record<string, PropValue>;
  /** 相容限制：不支援時的原因；解析器會改用母版設計並提出警告，不靜默失敗 */
  limits?: { vertical?: string };
  /** 章首樣式的底層構圖（通用章首引擎的 kind）；版式差異再由 es-<ID> 的 CSS 決定 */
  opening?: import('../../core/types').ChapterStyleKind;
  /** 舊版設定對應（例如 partStyle: 'number'），讀舊書稿時映射到這款 */
  legacy?: { field: string; value: string }[];
}

/** 解析後一個屬性的值與來源。 */
export type Source = 'system' | 'master' | 'book' | 'volume' | 'pageType' | 'chapter' | 'local';
export interface ResolvedProp { value: PropValue | null; source: Source; off?: boolean }

export interface ResolvedSlot {
  kind: StyleKind;
  /** 實際使用的樣式 ID（MASTER＝母版設計） */
  preset: string;
  presetSource: Source;
  props: Record<string, ResolvedProp>;
  warnings: string[];
}
