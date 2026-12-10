import { createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { geometry } from '../core/geometry';
import { authorNames, bookOf, fullTitle, volumeName } from '../core/project';
import type { Book, FinishProcess, Project } from '../core/types';
import { assertOnlineFontOutputAllowed } from '../core/fontChecks';
import { Sheet } from '../template/Sheet';
import { fileTitle } from '../template/output';
import { plateLabel, usedProcesses } from '../template/finishes';
import { cutsSettled } from '../finish/cutMask';
import { finishSettingsOf } from '../finish/model';
import { buildSeparationPdf, dielineLines, maskFromRgba } from '../finish/separation';
import type { SepPlatePage } from '../finish/separation';
import { finishPreflight, loadImageSizes } from '../finish/preflight';
import type { FinishFinding } from '../finish/preflight';
import { finishElementsCsv, finishSpecText } from '../finish/report';
import { renderToCanvas } from './snapshot';
import { useEditor } from './store';

type State = { kind: 'idle' } | { kind: 'busy'; text: string } | { kind: 'done'; text: string } | { kind: 'error'; text: string };

const DPIS = [600, 1200];
/** 瀏覽器畫布單邊的像素上限（與 renderToCanvas 的檢查相同）。 */
const CANVAS_MAX_PX = 16384;

/** 這些分冊的印張在畫布上限內能輸出的最高解析度。 */
export function maxSeparationDpi(pagesMm: { width: number; height: number }[]): number {
  const mm = Math.max(1, ...pagesMm.map((p) => Math.max(p.width, p.height)));
  return Math.floor((CANVAS_MAX_PX * 25.4) / mm);
}

/** 可選的分版解析度：超出畫布上限的不列；連 600 dpi 都超出時給上限值（取 50 的倍數）。 */
export function separationDpis(maxDpi: number): number[] {
  const ok = DPIS.filter((d) => d <= maxDpi);
  return ok.length ? ok : [Math.max(50, Math.floor(maxDpi / 50) * 50)];
}
const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, '_');
const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

/** 把印刷版印張畫在畫面外量測（工藝預檢用），量完即移除。 */
async function withSheet<T>(book: Book, fn: (trim: HTMLElement) => Promise<T> | T): Promise<T> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;';
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(createElement('div', { className: 'snapshot-host' }, createElement(Sheet, { book, mode: 'print' }))));
    await frame();
    await cutsSettled();
    await frame();
    await document.fonts?.ready;
    const trim = host.querySelector<HTMLElement>('.psg-trim');
    if (!trim) throw new Error('找不到封面印張');
    return await fn(trim);
  } finally {
    root.unmount();
    host.remove();
  }
}

export async function runFinishPreflight(project: Project, volumes: number[], part?: 'jacket' | 'case'): Promise<FinishFinding[]> {
  const out: FinishFinding[] = [];
  const seen = new Set<string>();
  for (const i of volumes) {
    const book = bookOf(project, i, part);
    const g = geometry(book.spec, 'print');
    const found = await withSheet(book, async (trim) => finishPreflight(trim, book.style, g, await loadImageSizes(trim, book.style)));
    const prefix = volumes.length > 1 ? `${volumeName(project, i)}：` : '';
    for (const f of found) {
      if (seen.has(f.id) && !f.key) continue;
      seen.add(f.id);
      out.push(f.key ? { ...f, id: `${i}-${f.id}`, detail: prefix + f.detail } : f);
    }
  }
  return out;
}

function download(name: string, bytes: Uint8Array | string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * 特殊工藝分版與交付：專色分版 PDF（每種工藝一頁，Separation 專色、疊印、TrimBox／BleedBox，刀模為向量）、
 * 工藝預檢、效果校樣圖與工藝說明打包。全部在本機完成。
 */
export function FinishExport({ project, volumes, part, blocked }: { project: Project; volumes: number[]; part?: 'jacket' | 'case'; blocked: boolean }) {
  const [dpiPick, setDpi] = useState(600);
  const maxDpi = maxSeparationDpi(volumes.map((i) => geometry(bookOf(project, i, part).spec, 'print').page));
  const dpis = separationDpis(maxDpi);
  const dpi = dpis.includes(dpiPick) ? dpiPick : dpis[dpis.length - 1]!;
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [findings, setFindings] = useState<FinishFinding[] | null>(null);
  const used = usedProcesses(project.style);
  const busy = state.kind === 'busy';
  const title = safe(fullTitle(project.content) || project.name || 'book');
  const guard = () => { const cur = useEditor.getState().project; assertOnlineFontOutputAllowed(cur?.id === project.id ? cur : project); };

  const separations = async (): Promise<Uint8Array> => {
    const st = finishSettingsOf(project.style);
    const pages: SepPlatePage[] = [];
    for (const [n, i] of volumes.entries()) {
      const book = bookOf(project, i, part);
      const g = geometry(book.spec, 'print');
      const base = { widthMm: g.page.width, heightMm: g.page.height, trim: { x: g.offset, y: g.offset, width: g.trim.width, height: g.trim.height }, bleed: { x: 0, y: 0, width: g.page.width, height: g.page.height } };
      const vol = volumes.length > 1 ? `${volumeName(project, i)} ` : '';
      for (const p of used as FinishProcess[]) {
        guard();
        setState({ kind: 'busy', text: `${volumes.length > 1 ? `第 ${n + 1}／${volumes.length} 冊：` : ''}${plateLabel(p)}（${dpi} dpi）…` });
        const canvas = await renderToCanvas(<Sheet book={book} mode="print" plate={p} />, { pixelRatio: dpi / 96, physicalSizeMm: g.page, background: '#ffffff', select: (h) => h.querySelector('.psg-sheet') });
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('canvas');
        const mask = maskFromRgba(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
        canvas.width = canvas.height = 0;
        pages.push({ ...base, plate: p, spot: st.prod.spot[p], label: `${vol}${plateLabel(p)}`, mask });
      }
      pages.push({ ...base, plate: 'dieline', spot: st.prod.spot.dieline, label: `${vol}刀模`, lines: dielineLines(g), lineMm: 0.25 });
    }
    setState({ kind: 'busy', text: '寫入分版 PDF…' });
    return buildSeparationPdf({ pages, title: `${fullTitle(project.content) || project.name}（特殊工藝分版）`, author: authorNames(project.content).join('、') });
  };

  const sepName = () => `${fileTitle(project, 'print', volumes, part)}_特殊工藝分版_專色.pdf`;

  const runSeparations = async () => {
    if (blocked) return;
    try {
      guard();
      const bytes = await separations();
      guard();
      download(sepName(), bytes, 'application/pdf');
      setState({ kind: 'done', text: `已下載特殊工藝分版 PDF（${(bytes.byteLength / 1048576).toFixed(1)} MB）：${used.map(plateLabel).join('、')}與刀模版，每版一頁、尺寸相同可直接套準。` });
    } catch (e) {
      setState({ kind: 'error', text: e instanceof Error ? e.message : '分版輸出失敗。' });
    }
  };

  const runPreflight = async () => {
    try {
      setState({ kind: 'busy', text: '量測加工元素…' });
      const f = await runFinishPreflight(project, volumes, part);
      setFindings(f);
      setState({ kind: 'idle' });
    } catch (e) {
      setState({ kind: 'error', text: e instanceof Error ? e.message : '工藝預檢失敗。' });
    }
  };

  const runPackage = async () => {
    if (blocked) return;
    try {
      guard();
      setState({ kind: 'busy', text: '工藝預檢…' });
      const f = await runFinishPreflight(project, volumes, part);
      setFindings(f);
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const files: string[] = [];
      const sep = await separations();
      zip.file(sepName(), sep);
      files.push(`${sepName()}：專色分版（${used.map(plateLabel).join('、')}、刀模），每版一頁`);
      for (const i of volumes) {
        guard();
        const book = bookOf(project, i, part);
        const g = geometry(book.spec, 'print');
        setState({ kind: 'busy', text: `效果校樣圖${volumes.length > 1 ? `（${volumeName(project, i)}）` : ''}…` });
        const canvas = await renderToCanvas(<Sheet book={book} mode="print" effect />, { pixelRatio: 150 / 96, physicalSizeMm: g.page, background: book.style.palette.paper, select: (h) => h.querySelector('.psg-sheet') });
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
        canvas.width = canvas.height = 0;
        if (!blob) throw new Error('效果校樣圖產生失敗');
        const name = `${fileTitle(project, 'print', [i], part, null, true)}_150dpi.png`;
        zip.file(name, new Uint8Array(await blob.arrayBuffer()));
        files.push(`${name}：工藝效果模擬校樣（螢幕模擬，非交印文件）`);
      }
      const csvName = `${title}_工藝元素清單.csv`;
      zip.file(csvName, finishElementsCsv(project));
      files.push(`${csvName}：每個加工元素的工藝、專色與主印版處理`);
      const specName = `${title}_特殊工藝說明與預檢.txt`;
      files.push(`${specName}：本說明`);
      files.push('主印版（彩色或 CMYK 交印 PDF）請在上方「列印為 PDF」或「點陣 CMYK 交印 PDF」輸出後一併交付');
      zip.file(specName, finishSpecText(project, f, files));
      setState({ kind: 'busy', text: '打包中…' });
      const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
      guard();
      download(`${title}_特殊工藝交付包.zip`, bytes, 'application/zip');
      const errors = f.filter((x) => x.severity === 'error').length;
      setState({ kind: 'done', text: `已下載特殊工藝交付包（${(bytes.byteLength / 1048576).toFixed(1)} MB）。${errors ? `工藝預檢有 ${errors} 項需修正，詳見說明檔。` : '工藝預檢沒有需修正的項目。'}` });
    } catch (e) {
      const mem = e instanceof RangeError || (e instanceof Error && /memory|allocation/i.test(e.message));
      setState({ kind: 'error', text: mem ? '記憶體不夠，請改用 600 dpi，或一次只輸出一冊。' : e instanceof Error ? e.message : '交付包輸出失敗。' });
    }
  };

  const sev = { error: '需修正', warning: '提醒', info: '說明' } as const;
  return (
    <section className="finish-export" aria-labelledby="finish-export-title">
      <h3 id="finish-export-title" className="group-title">特殊工藝分版與交付</h3>
      <p className="note">專色分版 PDF：{used.map(plateLabel).join('、')}與刀模各一頁，以 Separation 專色（名稱、色調、疊印依「特殊工藝 › 印製設定」）寫入，頁面尺寸、裁切框與出血框和主印版相同。加工範圍以 1-bit 高解析點陣遮罩寫入，刀模是向量線。未經第三方 PDF/X 預檢，交印前請和印廠確認。</p>
      <div className="btn-row">
        <label className="field-inline">
          <span className="field-label">分版解析度</span>
          <select className="input input-sm" value={dpi} disabled={busy} onChange={(e) => setDpi(Number(e.target.value))} aria-label="分版解析度">
            {dpis.map((d) => <option key={d} value={d}>{d} dpi</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={runPreflight}>工藝預檢</button>
        <button type="button" className="btn btn-outline btn-sm" disabled={busy || blocked} onClick={runSeparations}>專色分版 PDF</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy || blocked} onClick={runPackage}>工藝交付包</button>
      </div>
      {maxDpi < 1200 && <p className="field-hint">這個開本的印張較寬，受瀏覽器畫布寬度上限（{CANVAS_MAX_PX} 像素）限制，分版最高約 {maxDpi} dpi。</p>}
      {state.kind === 'busy' && <p className="note" role="status">{state.text}</p>}
      {state.kind === 'done' && <p className="note" role="status">{state.text}</p>}
      {state.kind === 'error' && <p className="dialog-alert" role="alert">{state.text}</p>}
      {findings && (
        <div className="finish-findings" aria-live="polite">
          <p className="field-label">工藝預檢（門檻為可調建議值，不是印刷標準）</p>
          {findings.length ? (
            <ul className="finish-issues">
              {findings.map((f) => <li key={f.id} data-severity={f.severity}><strong>【{sev[f.severity]}】{f.title}</strong>：{f.detail}</li>)}
            </ul>
          ) : <p className="note">沒有發現問題。</p>}
        </div>
      )}
    </section>
  );
}
