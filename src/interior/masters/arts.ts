/**
 * 章首圖版登記表：編號 → 名稱、設計成品尺寸（mm）。
 * 圖版內容不在這裡生成：預設圖是公版名畫（DEFAULT_PLATES），使用者可換成自己的圖或關閉。
 */

export interface ArtEntry {
  name: string;
  w: number;
  h: number;
  make: (w: number, h: number) => string;
  /** 無點陣化濾鏡的向量或 CSS 裝飾 */
  vector?: boolean;
}

export const ARTS: Record<string, ArtEntry> = {
  'D06-tuban-plate': { name: '文徵明《拙政園圖》冊頁（大都會藝術博物館 CC0）', w: 185, h: 128, make: () => '' },
};
