import { LAYOUT_MASTER_SPECS } from '../../cover/layout/catalog';

/**
 * 母版的設計規格摘要：文衡依原版版式描述，A–E 版式母版由版式檔產生。
 * 樣式中心的搜尋與比較、Cover-09 的工藝預設都讀這裡。規格文件變動時要同步（測試會逐項比對）。
 */
export interface MasterSpec {
  /** 骨架 */
  layout: string;
  /** 書名處理 */
  title: string;
  /** 圖像 */
  image: string;
}

export const MASTER_SPECS: Record<string, MasterSpec> = {
  'pcm-wenheng': { layout: "保留原有版面：留白、書法水印、雙色書名與書脊色帶。", title: "橫排兩行，第一行主色、第二行強調色，可加圓圈連接字。", image: "書法水印；可加封面圖片、底紋與書脊連圖。", },
  ...Object.fromEntries(
    LAYOUT_MASTER_SPECS.map((m) => {
      const L = m.layout;
      const v = (m.text?.dir ?? L.text.dir) === 'v';
      const art = (m.art?.length ?? 0) > 0;
      return [m.id, {
        layout: L.note + '。',
        title: v ? '直排書名，靠右；最多 2 欄，過長自動縮字。' : '橫排書名，依版式對齊；最多 3 行，過長自動縮字。',
        image: art ? '館藏 CC0 圖像（可換成自己的圖，或隱藏圖像層）。' : L.pattern ? '可換的底紋層（回紋、格紋、竹簡等），不用圖片。' : L.shapes || L.big ? '參數化幾何圖層，顏色取自配色。' : '無圖，只靠字和留白。',
      } satisfies MasterSpec];
    }),
  ),
};
