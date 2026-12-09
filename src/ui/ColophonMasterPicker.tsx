import { useEffect, useRef, useState } from 'react';
import { COLOPHON_MASTERS, colophonMasterOf, type ColophonMasterId } from '../core/colophonMasters';
import { fitColophon, loadColophonFonts, type ColophonFit } from '../core/colophonPage';
import type { ColophonMedium } from '../core/colophon';
import { bookOf } from '../core/project';
import type { Project } from '../core/types';

type Proofs = Partial<Record<ColophonMasterId, ColophonFit>>;
interface ProofResult { project: Project; volume: number; medium: ColophonMedium; proofs: Proofs }

/** Display the first real fitted page at a scaled physical trim size.
 * The thumbnail never uses the formal .cp-page class or joins print output. */
function MasterProof({ fit, width, height }: { fit?: ColophonFit; width: number; height: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setAvailable(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return <div className="cpm-thumb" aria-hidden="true">
    <div className="cpm-paper" ref={ref} style={{ aspectRatio: width + ' / ' + height }}>
      {fit?.pages[0] && available > 0 && <div className="cpm-proof"
        style={{ width: width + 'mm', height: height + 'mm', zoom: Math.min(1, available / (width * 96 / 25.4)) }}
        dangerouslySetInnerHTML={{ __html: fit.pages[0] }} />}
    </div>
  </div>;
}

/** Real draft proofs: change only the master, never the user's numeric settings.
 * Generate lazily when the gallery opens; discard stale asynchronous results. */
export function ColophonMasterPicker({ project, volume, medium, onChange }: { project: Project; volume: number; medium: ColophonMedium; onChange: (id: ColophonMasterId) => void }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<ProofResult>();
  const [failed, setFailed] = useState(false);
  const selected = colophonMasterOf(project.content.colophon.layout.master).id;
  const { trimWidth, trimHeight } = bookOf(project, volume).block;
  const proofs = result?.project === project && result.volume === volume && result.medium === medium ? result.proofs : {};
  const ready = Object.keys(proofs).length === COLOPHON_MASTERS.length;
  useEffect(() => {
    if (!open) return;
    let active = true;
    setFailed(false);
    const candidates = COLOPHON_MASTERS.map(master => ({
      id: master.id,
      project: { ...project, content: { ...project.content, colophon: { ...project.content.colophon,
        layout: { ...project.content.colophon.layout, master: master.id } } } },
    }));
    void (async () => {
      try {
        // Finish all font requests before fitting any candidate, and ignore
        // obsolete results if the editor changes or the gallery closes.
        await Promise.all(candidates.map(c => loadColophonFonts(c.project, volume, true, medium)));
        if (!active) return;
        const measure = () => {
          const next: Proofs = {};
          for (const c of candidates) next[c.id] = fitColophon(c.project, volume, true, medium);
          return next;
        };
        let next = measure();
        // Measuring may itself trigger another face or unicode slice. Do not
        // publish fallback geometry: await those faces, then refit.
        while (active && document.fonts?.status === 'loading') {
          await document.fonts.ready;
          if (!active) return;
          next = measure();
        }
        if (active) setResult({ project, volume, medium, proofs: next });
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => { active = false; };
  }, [open, project, volume, medium]);

  return <details className="cpm-picker" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>瀏覽八款排印母版</summary>
    <p className="field-hint">比較目前書稿、分冊及出版形式的實際排印首頁。保留現有排印數值，切換母版不會套用推薦數值。正式成品以中央預覽及匯出為準。</p>
    {open && <>
      {!ready && <p className="field-hint" role="status">{failed ? '縮圖暫時無法生成，可關閉後重新展開；仍可選擇母版。' : '正在量度目前書稿的母版縮圖…'}</p>}
      <div className="cpm-grid" role="group" aria-label="專業排印母版圖庫" data-proofs-ready={ready}>
        {COLOPHON_MASTERS.map(master => {
          const fit = proofs[master.id];
          return <div className="cpm-option" key={master.id} data-selected={selected === master.id}>
            <MasterProof fit={fit} width={trimWidth} height={trimHeight} />
            <button type="button" className="cpm-name" aria-pressed={selected === master.id} onClick={() => onChange(master.id)}>{master.label}</button>
            <span className="cpm-description">{master.description}</span>
            {fit && <span className="cpm-description">{fit.pages.length} 頁 · {fit.overflow ? '仍有溢出' : '版面適配'}{fit.steps.length ? ' · 已調整' : ''}</span>}
          </div>;
        })}
      </div>
    </>}
  </details>;
}
