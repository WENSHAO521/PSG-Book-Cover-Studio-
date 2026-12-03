import { useRef, type ReactNode } from 'react';
import { mmToPx, PRINT_SCALE } from '../../../core/geometry';
import type { Book } from '../../../core/types';
import { useClassicFit } from '../../../template/classicFit';
import { JacketFace, JacketSpine, jacketVars, pressVarsOf } from '../../../template/Jacket';
import { volumeMarkDef } from '../../../template/templates';
import { WhBack, WhFlapB, WhFlapF, type WhColors } from '../../layout/wenhengPanels';
import type { Ctx, MasterDef } from '../types';

/**
 * 01 文衡（相容舊 ID classic），由母版引擎組裝，和 A–E 版式母版共用同一套底層：
 *
 * - 封底、前後勒口：共用的文衡版式（layout/wenhengPanels），顏色取書稿配色與原版的灰階。
 * - 封面、書脊：沿用原版的結構與 jacket.css（設計比例 593 px = 240 mm，外層縮放成毫米），
 *   每個出版元素都帶永久 ID，可在專業編輯逐個移動、縮放、改色或隱藏。
 * - 書稿圖片、底紋、套書書脊連圖、書脊色帶由引擎畫（與 A–E 相同）。
 *
 * 外觀與改寫前逐張比對一致；小開本仍由 classicFit 縮小過長的書名與作者行。
 */

/** 原版的灰階（jacket.css） */
const GREYS = { sub: '#8e8880', meta: '#948e86', hair: '#e4dfd8', sep: '#d8d2ca' };

function colors(c: Ctx): WhColors {
  const p = c.book?.style.palette;
  return { main: c.p.ink, accent: c.p.accent, body: p?.text ?? '#333333', price: p?.price ?? '#a62b26', ...GREYS };
}

/** 一個面板的原版結構：設計比例 px，外層縮放成毫米。 */
function JacketPanel({ book, w, children, fit }: { book: Book; w: number; children: ReactNode; fit?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  useClassicFit(root, !!fit);
  const { style } = book;
  return (
    <div className="cm-b cm-wh-jacket" style={{ left: 0, top: 0, transform: `scale(${PRINT_SCALE})`, transformOrigin: '0 0' }}>
      <div ref={root} className="psg-jacket tpl-classic" style={{ ...jacketVars(book), width: mmToPx(w) }} data-template="classic" data-script={style.script}
        lang={style.script === 'tc' ? 'zh-Hant' : 'zh-Hans'} data-vol={volumeMarkDef(style.volumeMark).id} data-binding={book.spec.binding}>
        {children}
      </div>
    </div>
  );
}

export const wenheng: MasterDef = {
  id: 'pcm-wenheng', no: 1, zh: '文衡', en: 'Classic Heritage', series: 'brand',
  pal: { paper: '#ffffff', ink: '#33251e', accent: '#a0713a', mute: '#6e4423' },
  refs: [],
  ownWatermark: true,
  spineBand: (c) => c.p.mute,
  front: (c) =>
    c.book ? (
      <JacketPanel book={c.book} w={c.g.W} fit>
        <JacketFace book={c.book} width={mmToPx(c.g.W)} pressVars={pressVarsOf(c.book).front} />
      </JacketPanel>
    ) : null,
  spine: (c) =>
    c.book ? (
      <JacketPanel book={c.book} w={c.g.S} fit>
        <JacketSpine book={c.book} width={mmToPx(c.g.S)} pressVars={pressVarsOf(c.book).spine} band />
      </JacketPanel>
    ) : null,
  back: (c) => <WhBack c={c} col={colors(c)} />,
  flapF: (c) => <WhFlapF c={c} col={colors(c)} />,
  flapB: (c) => <WhFlapB c={c} col={colors(c)} />,
};
