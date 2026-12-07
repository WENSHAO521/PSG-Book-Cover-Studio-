import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { PX_PER_MM as COVER_PX_PER_MM } from '../core/geometry';
import { bookOf, volumeName } from '../core/project';
import type { Project } from '../core/types';
import { pageHTML } from '../interior/compose';
import { bookClass, bookLang, bookVars, isRightBound, PX_PER_MM } from '../interior/engine';
import { interiorOf } from '../core/interior';
import { renderLayout } from '../interior/styles';
import { useTypeset } from '../interior/useTypeset';
import { CoverFace } from '../template/CoverBody';
import { DialogHeader } from './DialogHeader';

type Leaf = { kind: 'cover'; face: 'front' | 'back' } | { kind: 'page'; index: number } | null;

/**
 * 整書預覽：封面 → 扉頁、版權頁、目錄 → 正文 → 封底，依實際對頁一頁頁翻，
 * 交付前確認封面母版與正文模板搭不搭。用的是正文排版與封面設計的同一份結果，不另外排。
 */
export function BookPreview({ project, volume, onClose }: { project: Project; volume: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const ts = useTypeset(project, volume);
  const layout = renderLayout(interiorOf(project));
  const book = bookOf(project, volume);
  const pages = useMemo(() => ts.result?.pages ?? [], [ts.result]);
  const rtl = isRightBound(layout);
  // 封面單獨一頁（右頁），正文第 1 頁是右頁，最後補封底（左頁）
  const spreads = useMemo(() => {
    const out: Leaf[][] = [[null, { kind: 'cover', face: 'front' }]];
    const leaves: Leaf[] = [null, ...pages.map((_, index) => ({ kind: 'page' as const, index }))];
    if (leaves.length % 2 === 1) leaves.push(null);
    for (let i = 0; i < leaves.length; i += 2) if (leaves[i] || leaves[i + 1]) out.push([leaves[i]!, leaves[i + 1]!]);
    out.push([{ kind: 'cover', face: 'back' }, null]);
    return out;
  }, [pages]);
  const [at, setAt] = useState(0);
  const cur = Math.min(at, spreads.length - 1);
  const pw = ts.size.width * PX_PER_MM;
  const ph = ts.size.height * PX_PER_MM;
  const [fit, setFit] = useState(1);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => setFit(Math.min(1.2, (el.clientWidth - 32) / (pw * 2), (el.clientHeight - 16) / ph));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pw, ph]);
  const go = (d: number) => setAt((a) => Math.max(0, Math.min(spreads.length - 1, Math.min(a, spreads.length - 1) + d)));
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') go(rtl ? -1 : 1);
    else if (e.key === 'ArrowLeft') go(rtl ? 1 : -1);
  };
  const coverScale = ph / (book.spec.trimHeight * COVER_PX_PER_MM);
  const leaf = (l: Leaf, k: number) => {
    if (!l) return <div key={k} className="bp-leaf is-void" style={{ width: pw, height: ph }} />;
    if (l.kind === 'cover') {
      return (
        <div key={k} className="bp-leaf bp-cover" style={{ width: pw, height: ph }} aria-label={l.face === 'front' ? '封面' : '封底'}>
          <div style={{ transform: `scale(${coverScale})`, transformOrigin: '0 0' }}><CoverFace book={book} face={l.face} /></div>
        </div>
      );
    }
    const p = pages[l.index]!;
    return <div key={k} className="bp-leaf" data-folio={p.folio} dangerouslySetInnerHTML={{ __html: pageHTML(p, l.index) }} />;
  };
  const label = (s: Leaf[]) => s.map((l) => (!l ? '' : l.kind === 'cover' ? (l.face === 'front' ? '封面' : '封底') : pages[l.index]!.kind === 'blank' ? '空白頁' : `第 ${pages[l.index]!.folio} 頁`)).filter(Boolean).join('、');
  const spread = spreads[cur]!;
  return (
    <dialog ref={ref} className="dialog dialog-book" aria-labelledby="bp-title" onClose={onClose}>
      <div className="dialog-body bp-body" onKeyDown={onKey}>
        <DialogHeader id="bp-title" title={`整書預覽${project.volumes.length > 1 ? `・${volumeName(project, volume)}` : ''}`} closeLabel="關閉整書預覽" onClose={() => ref.current?.close()} />
        <div className="bp-stage" ref={stage} tabIndex={0} aria-label="書頁">
          {!ts.result ? <p className="note">正文排版中…</p> : (
            <div className={bookClass(layout)} lang={bookLang(layout)} style={{ ...(bookVars(layout, ts.size) as CSSProperties), zoom: fit } as CSSProperties}>
              <div className={`bp-spread${rtl ? ' is-rtl' : ''}`}>{spread.map(leaf)}</div>
            </div>
          )}
        </div>
        <div className="bp-nav">
          <button type="button" className="btn btn-outline btn-sm" disabled={cur === 0} onClick={() => go(-1)}>上一對頁</button>
          <span className="note num" role="status">{label(spread)}（{cur + 1} / {spreads.length}）</span>
          <button type="button" className="btn btn-outline btn-sm" disabled={cur === spreads.length - 1} onClick={() => go(1)}>下一對頁</button>
          <input type="range" className="bp-scrub" aria-label="翻到" min={0} max={spreads.length - 1} value={cur} onChange={(e) => setAt(Number(e.target.value))} />
        </div>
      </div>
    </dialog>
  );
}
