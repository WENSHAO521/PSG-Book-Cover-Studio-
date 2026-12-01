import { useMemo } from 'react';
import { PRINT_SCALE } from '../../core/geometry';
import type { Book } from '../../core/types';
import { Jacket } from '../../template/Jacket';
import { coverMaster, masterForTemplate } from '../../template/masters';
import { ctxOf, Flat } from '../masters/Flat';
import { masterById } from '../masters/registry';
import { geoForBook } from './geometry';
import { coverTextFromBook } from './text';

let uidN = 0;

/**
 * 母版渲染入口：輸入一冊書稿與母版 ID，輸出 1:1 毫米尺寸的展開面（含出血或包邊）。
 *
 * - renderer 為 engine 的母版（文衡與 49 款新母版）用母版定義排版：幾何來自書稿開本，文字來自書稿資料。
 * - renderer 為 jacket 的母版（19 款退役舊模板）原封不動交給現有 Jacket 元件，
 *   外層只做毫米換算，舊書稿畫面不變。
 *
 * masterId 省略時依書稿的 style.template 找對應母版。
 */
export function MasterCover({ book: src, masterId, noArt = false }: { book: Book; masterId?: string; noArt?: boolean }) {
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
  return <Flat def={def} c={ctxOf(def, g, coverTextFromBook(book), { noArt, vol: book.volumeIndex, vols: book.volumeCount, uid, book })} />;
}
