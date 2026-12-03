/**
 * 章首圖版登記表：編號 → 名稱、設計成品尺寸（mm）。
 * 圖版內容不在這裡生成：沒有預設圖時圖版位置留白，使用者可放自己的圖（DEFAULT_PLATES 為預設圖）。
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
  // 韓式留白：章首上方約 45% 的留白，預設空著，可放自己的圖
  'K04-essay-window': { name: '章首上方留白（可放圖）', w: 152, h: 100, make: () => '' },
};
