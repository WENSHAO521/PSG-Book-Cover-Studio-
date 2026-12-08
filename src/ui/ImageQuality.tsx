import { useMemo, useState } from 'react';
import { IMAGE_CLASS_LABEL, OUTPUT_PATHS, PRINT_SPEC_PRESETS, imageClass, isSvgSrc, printSpecOf, requiredPPI } from '../core/imageAssets';
import { loadImageOriginal } from '../core/storage';
import type { ImageClass, Interior, InteriorImage, PrintImageSpec } from '../core/types';
import { imageUses } from '../interior/check';
import { renderLayout } from '../interior/styles';
import { volumeChapters } from '../interior/useTypeset';

type Edit = (key: string, recipe: (it: Interior) => void) => void;

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const WHERE: Record<string, string> = { figure: '插圖', art: '章首插畫', style: '章首樣式', overlay: '頁面圖片' };

/** 圖片類型標籤與選單：SVG 固定為向量圖；點陣圖可改照片／線稿／掃描稿，或回到自動判斷。 */
export function ImageKind({ img, edit }: { img: InteriorImage; edit: Edit }) {
  const k = imageClass(img);
  if (k === 'vector') return <span className="img-kind is-vector">向量圖（SVG）</span>;
  return (
    <select className="select select-sm img-kind-select" aria-label={`${img.name}的類型`} value={img.kindManual ? k : 'auto'}
      onChange={(e) => edit(`image.kind.${img.id}`, (it) => {
        const x = it.images.find((y) => y.id === img.id);
        if (!x) return;
        if (e.target.value === 'auto') {
          if (x.autoKind) x.kind = x.autoKind;
          delete x.kindManual;
          delete x.autoKind;
        } else {
          if (!x.kindManual && x.kind) x.autoKind = x.kind;
          x.kind = e.target.value as ImageClass;
          x.kindManual = true;
        }
      })}>
      <option value="auto">自動：{IMAGE_CLASS_LABEL[img.kindManual ? (img.autoKind ?? 'photo') : k]}</option>
      {(['photo', 'line', 'scan'] as const).map((c) => <option key={c} value={c}>{IMAGE_CLASS_LABEL[c]}</option>)}
    </select>
  );
}

/** 原檔資訊、下載原檔、匯入提醒 */
export function ImageOrigin({ img }: { img: InteriorImage }) {
  const [missing, setMissing] = useState(false);
  const o = img.origin;
  if (!o && !img.notes?.length) return null;
  const download = async () => {
    const blob = o?.hash ? await loadImageOriginal(o.hash) : null;
    if (!blob) { setMissing(true); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = o!.name || img.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  return (
    <div className="img-origin">
      {o && (
        <p className="img-meta">
          原檔 {o.name !== img.name ? `${o.name} · ` : ''}{kb(o.bytes)}{o.width ? ` · ${o.width} × ${o.height}` : ''}
          {o.changed ? (isSvgSrc(img.src) ? ' · 書稿存的是過濾後版本' : ' · 書稿存的是縮圖或壓縮版') : ' · 書稿保存的就是原檔'}
          {o.changed && o.hash && <> · <button type="button" className="link-btn" onClick={() => void download()}>下載原檔</button></>}
          {missing && <span className="is-warn">（這台電腦上沒有原檔）</span>}
        </p>
      )}
      {img.notes?.map((n) => <p key={n} className="img-meta img-note">{n}</p>)}
    </div>
  );
}

/** 向量圖放大檢視：直接放大 SVG，線條保持清晰。 */
export function VectorZoom({ img }: { img: InteriorImage }) {
  const [zoom, setZoom] = useState(1);
  if (!isSvgSrc(img.src)) return null;
  return (
    <details className="img-zoom">
      <summary>放大檢視</summary>
      <div className="segmented" role="radiogroup" aria-label="放大倍數">
        {[1, 2, 4, 8].map((z) => <button key={z} type="button" role="radio" aria-checked={zoom === z} className="segment" onClick={() => setZoom(z)}>{z * 100}%</button>)}
      </div>
      <div className="img-zoom-stage"><img src={img.src} alt={`${img.name}放大 ${zoom * 100}%`} style={{ width: `${zoom * 100}%` }} /></div>
    </details>
  );
}

/** 印廠圖片解析度要求：預設組合或逐類自訂。 */
export function PrintSpecSettings({ interior, edit }: { interior: Interior; edit: Edit }) {
  const spec = printSpecOf(interior.printImages);
  const preset = PRINT_SPEC_PRESETS.find((p) => p.spec.photo === spec.photo && p.spec.line === spec.line && p.spec.scan === spec.scan)?.id ?? 'custom';
  const set = (patch: Partial<PrintImageSpec>) => edit('printImages', (it) => { it.printImages = { ...printSpecOf(it.printImages), ...patch }; });
  return (
    <fieldset className="print-spec">
      <legend>印廠圖片要求</legend>
      <div className="segmented" role="radiogroup" aria-label="印廠圖片要求">
        {PRINT_SPEC_PRESETS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={preset === p.id} className="segment" onClick={() => edit('printImages', (it) => { if (p.id === 'standard') delete it.printImages; else it.printImages = { ...p.spec }; })}>{p.label}</button>
        ))}
        {preset === 'custom' && <span className="segment" aria-checked="true" role="radio">自訂</span>}
      </div>
      <div className="print-spec-fields">
        {(['photo', 'line', 'scan'] as const).map((k) => (
          <label key={k} className="print-spec-field">
            <span>{IMAGE_CLASS_LABEL[k]}</span>
            <input className="input input-sm num" type="number" min={72} max={2400} step={10} value={spec[k]} aria-label={`${IMAGE_CLASS_LABEL[k]}最低 ppi`}
              onChange={(e) => { const v = Number(e.target.value); if (v >= 72 && v <= 2400) set({ [k]: v }); }} />
            <span className="muted">ppi</span>
          </label>
        ))}
      </div>
      <p className="note">向量圖（SVG）不受解析度限制。低於要求的一半列為錯誤，其餘列為提醒。</p>
    </fieldset>
  );
}

/** 印前圖片報告：本冊每處用圖的印刷寬度、有效解析度與要求。 */
export function ImageReport({ interior, volume, size }: { interior: Interior; volume: number; size: { width: number; height: number } }) {
  const uses = useMemo(() => {
    const chapters = volumeChapters(interior, volume);
    return imageUses({ chapters, images: interior.images, layout: renderLayout(interior), size, overlays: interior.overlays, printSpec: interior.printImages });
  }, [interior, volume, size]);
  const vectors = new Set(uses.filter((u) => imageClass(u.image) === 'vector').map((u) => u.image.id)).size;
  const bad = uses.filter((u) => u.level !== 'ok').length;
  if (!uses.length) return null;
  return (
    <section className="group img-report" aria-labelledby="img-report-title">
      <h3 id="img-report-title" className="group-title">印前圖片報告</h3>
      <p className="note" role="status">本冊用圖 {uses.length} 處：向量圖 {vectors} 張保持向量；{bad ? `${bad} 處解析度不足` : '點陣圖解析度都符合要求'}。</p>
      <div className="img-report-scroll" role="region" aria-label="印前圖片報告表格" tabIndex={0}>
      <table className="data-table img-report-table">
        <thead><tr><th>圖片</th><th>類型</th><th>用在</th><th className="num">印寬</th><th className="num">有效解析度</th><th className="num">要求</th><th>結果</th></tr></thead>
        <tbody>
          {uses.map((u, i) => (
            <tr key={`${u.image.id}-${i}`} className={u.level !== 'ok' ? `is-${u.level}` : undefined}>
              <td>{u.image.name}</td>
              <td>{IMAGE_CLASS_LABEL[imageClass(u.image)]}</td>
              <td>{WHERE[u.where]}</td>
              <td className="num">{Math.round(u.mm)} mm</td>
              <td className="num">{u.need ? `${u.ppi} ppi` : '向量'}</td>
              <td className="num">{u.need ? `${requiredPPI(u.image, interior.printImages)} ppi` : '—'}</td>
              <td>{u.level === 'ok' ? '符合' : u.level === 'error' ? '不足' : '偏低'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      <ul className="img-paths">
        {OUTPUT_PATHS.map((p) => <li key={p.id}><strong>{p.label}</strong>：{p.vector ? '保持向量' : '點陣化'}。{p.note}</li>)}
      </ul>
    </section>
  );
}
