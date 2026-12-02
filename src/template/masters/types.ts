/**
 * PSG Cover Masters 資料模型（Cover-04）。
 * 這一層只描述母版是什麼、能不能選、用哪套渲染、引用哪些素材；
 * 不含任何繪製程式，正式編輯器與樣張庫都從這裡讀登記資料。
 */

/** 七個書系＋品牌經典；舊模板歸在 legacy。 */
export type CoverSeriesId = 'brand' | 'scholarly' | 'governance' | 'history' | 'philosophy' | 'global' | 'science' | 'arts' | 'legacy' | 'pure' | 'serieskit' | 'oriental' | 'image' | 'geometric';

/**
 * active：正式可選。
 * preview：只在 /cover-masters/ 樣張庫，尚未接入正式編輯器（Cover-06 接入後改為 active）。
 * retired：退出選擇器，但舊書稿照原樣渲染，不會被換成別的版式。
 */
export type CoverMasterStatus = 'active' | 'preview' | 'retired';

/**
 * jacket：由現有 Jacket 元件與 jacket.css 渲染（19 款退役舊模板）。
 * engine：由資料驅動母版引擎渲染（文衡與 49 款新母版）。
 */
export type CoverMasterRenderer = 'jacket' | 'engine';

/** 母版代表色（樣張庫配色；正式六色色盤在 Cover-06 由引擎定義）。 */
export interface CoverSwatch {
  paper: string;
  ink: string;
  accent: string;
  mute: string;
}

export interface CoverMaster {
  /** 新母版用 pcm- 前綴；舊模板保留原 ID，舊書稿檔案不必改寫。 */
  id: string;
  /** 01–50；舊模板沒有編號。 */
  no: number | null;
  name: { zh: string; en: string };
  series: CoverSeriesId;
  /** 語意化版本。母版外觀或版面結構改變時升版，書稿記錄所用版本以便重現。 */
  version: string;
  status: CoverMasterStatus;
  renderer: CoverMasterRenderer;
  /** 書稿 style.template 實際存的模板 ID（文衡為 classic，舊模板為原 ID）。 */
  templateId?: string;
  swatch: CoverSwatch;
  /** 參考案例編號，見 docs/cover-masters/references/cases.md。 */
  refs: string[];
  /** 引用的素材 ID，見 assets.ts。 */
  assets: string[];
}

export type CoverAssetKind = 'artwork' | 'dataset';

export interface CoverAsset {
  id: string;
  kind: CoverAssetKind;
  title: string;
  /** SPDX 授權識別碼。 */
  license: string;
  /** 授權依據或必須保留的聲明。 */
  rightsNote: string;
  sourcePage: string;
  /** 倉庫內的檔案（相對於 src/）。 */
  file: string;
  /** 圖像預覽檔的 SHA-256；資料集不填。 */
  sha256?: string;
  /** 以原圖計算，每個放置位置是否達 300 ppi；資料集為向量繪製，不適用。 */
  printReady?: boolean;
  /** 人工目視審閱是否完成。 */
  reviewed: boolean;
}
