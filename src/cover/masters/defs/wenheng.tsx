import { PRINT_SCALE } from '../../../core/geometry';
import { Jacket } from '../../../template/Jacket';
import type { MasterDef } from '../types';

/**
 * 01 文衡（相容舊 ID classic）。
 *
 * 文衡已改由母版引擎渲染：開本與展開幾何、精裝部件、書稿資料、安全區檢查都走引擎，
 * 和 A–E 版式母版一致。版面本身沿用原有的結構與 jacket.css（設計比例 593 px = 240 mm，
 * 這裡換算成毫米），不改任何視覺參數，輸出與升級前逐像素相同。
 * 水印、冊次樣式、工藝版、QR Code、圖片與書脊連圖等書稿設定照常生效。
 */
export const wenheng: MasterDef = {
  id: 'pcm-wenheng', no: 1, zh: '文衡', en: 'Classic Heritage', series: 'brand',
  pal: { paper: '#ffffff', ink: '#33251e', accent: '#a0713a', mute: '#6e4423' },
  refs: [],
  whole: true,
  htmlBase: (c) =>
    c.book ? (
      <div className="cm-b" style={{ left: 0, top: 0, transform: `scale(${PRINT_SCALE})`, transformOrigin: '0 0' }}>
        <Jacket book={c.book} />
      </div>
    ) : null,
  front: () => null,
};
