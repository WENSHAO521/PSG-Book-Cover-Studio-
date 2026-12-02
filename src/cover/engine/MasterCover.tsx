import { useMemo } from 'react';
import { PRINT_SCALE } from '../../core/geometry';
import type { Book } from '../../core/types';
import { Jacket } from '../../template/Jacket';
import { coverMaster, masterForTemplate } from '../../template/masters';
import { ctxOf, Flat } from '../masters/Flat';
import { masterById } from '../masters/registry';
import type { Pal } from '../masters/types';
import { geoForBook } from './geometry';
import { coverTextFromBook } from './text';

let uidN = 0;
const NO_EDITS = {};

/** 書稿六色 → 母版四色。 */
export const palFromBook = (book: Book): Pal => ({ paper: book.style.palette.paper, ink: book.style.palette.ink, accent: book.style.palette.accent, mute: book.style.palette.band });

/**
 * 母版渲染入口：輸入一冊書稿與母版 ID，輸出 1:1 毫米尺寸的展開面（含出血或包邊）。
 *
 * - renderer 為 engine 的母版（文衡與 A–E 版式母版）用母版定義排版：幾何來自書稿開本，文字來自書稿資料。
 * - renderer 為 jacket 的母版（19 款退役舊模板）原封不動交給現有 Jacket 元件，
 *   外層只做毫米換算，舊書稿畫面不變。
 *
 * masterId 省略時依書稿的 style.template 找對應母版。
 * palette 為 'book' 時新母版改用書稿配色（紙→paper、主色→ink、強調→accent、色塊→mute），省略時用母版預設色。
 */
export function MasterCover({ book: src, masterId, noArt = false, palette, showAll }: { book: Book; masterId?: string; noArt?: boolean; palette?: 'book' | 'master'; showAll?: boolean }) {
  const uid = useMemo(() => 'mc' + uidN++, []);
  const master = masterId ? coverMaster(masterId) : masterForTemplate(src.style.template);
  // 明確指定的母版若以 Jacket 版面渲染（文衡、退役模板），書稿的模板 ID 要換成它，否則 Jacket 仍畫原模板
  const book = master?.templateId && src.style.template !== master.templateId ? { ...src, style: { ...src.style, template: master.templateId } } : src;
  const def = master?.renderer === 'engine' ? masterById(master.id) : undefined;
  const g = geoForBook(book);
  if (!def) {
    const b = g.b;
    return (
      <div className="cm-flat" data-master={master?.id ?? book.style.template} data-renderer="jacket" style={{ width: g.total + 2 * b + 'mm', height: g.H + 2 * b + 'mm', background: book.style.palette.paper }}>
        <div style={{ position: 'absolute', left: b + 'mm', top: b + 'mm', transform: `scale(${PRINT_SCALE})`, transformOrigin: '0 0' }}>
          <Jacket book={book} />
        </div>
      </div>
    );
  }
  // 新母版的四色取自書稿配色（選母版時已換成母版預設色，使用者可再調整）
  const editor = !def.whole && palette === 'book';
  const pal = editor ? palFromBook(book) : undefined;
  // 正式編輯器：疊上使用者對這款母版的逐元素調整與「隱藏圖像層」
  const edits = editor ? (book.style.coverEdits?.[def.id] ?? NO_EDITS) : undefined;
  return <Flat def={def} c={ctxOf(def, g, coverTextFromBook(book), { noArt: noArt || (editor && !!book.style.coverNoArt), vol: book.volumeIndex, vols: book.volumeCount, uid, book, pal, edits, showAll })} />;
}
