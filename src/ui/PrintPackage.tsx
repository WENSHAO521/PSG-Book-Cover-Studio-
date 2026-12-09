import { useRef, useState } from 'react';
import { geometry } from '../core/geometry';
import { bibCsv, onix } from '../core/metadata';
import type { PageTarget } from '../core/pdfboxes';
import { authorNames, bookOf, fullTitle, volumeName } from '../core/project';
import { specSheet } from '../core/specsheet';
import type { Project } from '../core/types';
import { finishPdf } from './pdfFinish';

/** 正文校樣版四周的裁切線區（與正文輸出對話框相同）。 */
const INTERIOR_SLUG = 12;

export interface Done {
  name: string;
  kind: string;
  total: number;
  matched: number;
  sizes: string[];
  preservedPdfx?: { warnings: string[] };
}

type State = { kind: 'idle' } | { kind: 'busy'; text: string } | { kind: 'done'; files: Done[]; zip: string } | { kind: 'error'; text: string };

const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, '_');

/** 這本書所有可能出現在交印 PDF 裡的成品尺寸：每冊的封面（含精裝書殼）與正文。 */
export function packageTargets(project: Project): { cover: PageTarget[]; interior: PageTarget[] } {
  const cover: PageTarget[] = [];
  const interior: PageTarget[] = [];
  project.volumes.forEach((_, i) => {
    const name = project.volumes.length > 1 ? volumeName(project, i) : '';
    for (const part of ['jacket', 'case'] as const) {
      const b = bookOf(project, i, part);
      if (part === 'case' && !b.spec.hardcover?.enabled) continue;
      for (const mode of ['print', 'proof'] as const) {
        const g = geometry(b.spec, mode);
        cover.push({ trimWidth: g.trim.width, trimHeight: g.trim.height, bleed: g.bleed, insets: [g.offset], label: `${name}${part === 'case' ? '書殼' : '封面'}` });
      }
    }
    const block = bookOf(project, i).block;
    interior.push({ trimWidth: block.trimWidth, trimHeight: block.trimHeight, bleed: 0, insets: [0, INTERIOR_SLUG], label: `${name}內文` });
    // 正文輸出可勾「四周加 3 mm 出血」
    interior.push({ trimWidth: block.trimWidth, trimHeight: block.trimHeight, bleed: 3, insets: [3], label: `${name}內文（含出血）` });
  });
  return { cover, interior };
}

/** 逐檔加框並打包；拆出來方便測試。onProgress 給畫面顯示進度。 */
export async function buildPrintPackage(project: Project, inputs: { name: string; data: ArrayBuffer }[], onProgress?: (text: string) => void): Promise<{ bytes: Uint8Array; files: Done[]; zipName: string }> {
  const title = safe(fullTitle(project.content) || project.name || 'book');
  const { cover, interior } = packageTargets(project);
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const files: Done[] = [];
  const meta = { author: authorNames(project.content).join('、'), subject: project.content.subtitle, keywords: project.content.keywords };
  const used = new Set<string>();
  for (const [n, input] of inputs.entries()) {
    onProgress?.(`處理第 ${n + 1} / ${inputs.length} 個檔案…`);
    // 先只用封面尺寸認一次：有任何一頁對上就當封面檔，否則當內文（含版權頁）
    const asCover = await finishPdf(input.data.slice(0), { ...meta, targets: cover, title: `${fullTitle(project.content) || project.name}（封面）` });
    const isCover = asCover.matched > 0;
    const r = isCover ? asCover : await finishPdf(input.data, { ...meta, targets: interior, title: fullTitle(project.content) || project.name });
    const base = safe(input.name.replace(/\.pdf$/i, '').replace(/_交印$/, ''));
    const stem = r.preservedPdfx ? safe(input.name.replace(/\.pdf$/i, '')) : `${base}_交印`;
    let name = `${stem}.pdf`;
    for (let k = 2; used.has(name); k++) name = r.preservedPdfx ? `${stem}_${k}.pdf` : `${base}_${k}_交印.pdf`;
    used.add(name);
    zip.file(name, r.bytes);
    files.push({ name, kind: isCover ? '封面' : r.matched ? '內文' : '未認出', total: r.total, matched: r.matched, sizes: r.sizes, ...(r.preservedPdfx ? {preservedPdfx:r.preservedPdfx} : {}) });
  }
  zip.file(`${title}_印製規格單.txt`, specSheet(project));
  zip.file(`${title}_書目.csv`, bibCsv([project]));
  if (project.volumes.some((v) => v.isbn.trim())) zip.file(`${title}.onix.xml`, onix([project], project.content.publisherZh));
  onProgress?.('打包中…');
  return { bytes: await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }), files, zipName: `${title}_交印包.zip` };
}

/**
 * 一鍵交印包：把從封面、正文、版權頁輸出存下的 PDF 一次拖進來，
 * 逐檔依頁面尺寸認出是封面還是內文，寫入裁切框與出血框，連同印製規格單、書目 CSV、ONIX 打包成一個 ZIP。
 * 全部在瀏覽器裡處理，檔案不上傳。
 */
export function PrintPackage({ project }: { project: Project }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [over, setOver] = useState(false);

  const run = async (list: File[]) => {
    const pdfs = list.filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
    if (!pdfs.length) { setState({ kind: 'error', text: '請選擇 PDF 檔，可以一次選多個。' }); return; }
    try {
      const inputs = await Promise.all(pdfs.map(async (f) => ({ name: f.name, data: await f.arrayBuffer() })));
      const pkg = await buildPrintPackage(project, inputs, (text) => setState({ kind: 'busy', text }));
      const url = URL.createObjectURL(new Blob([pkg.bytes as BlobPart], { type: 'application/zip' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = pkg.zipName;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setState({ kind: 'done', files: pkg.files, zip: pkg.zipName });
    } catch (e) {
      setState({ kind: 'error', text: e instanceof Error && /encrypt/i.test(e.message) ? '有 PDF 設了密碼保護，無法處理。' : '有 PDF 讀不了，請確認是從列印視窗「另存為 PDF」存下的檔案。' });
    }
  };

  const busy = state.kind === 'busy';
  return (
    <div className="print-package">
      <p className="note">先在封面、正文、版權頁各自按「列印為 PDF」存好檔案，再把這些 PDF 一次拖進來。會依頁面尺寸認出封面或內文，加上裁切框（TrimBox）與出血框（BleedBox）；已有 PDF/X 標記的檔案保留原始位元組及既有頁框，不重寫。連同印製規格單、書目 CSV{project.volumes.some((v) => v.isbn.trim()) ? '、ONIX' : ''} 打包成一個 ZIP。檔案只在這台電腦處理，不會上傳。</p>
      <button
        type="button"
        className={`drop-zone${over ? ' is-over' : ''}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void run([...e.dataTransfer.files]); }}
        disabled={busy}
      >
        {busy ? state.text : '選擇或拖入封面、正文、版權頁 PDF（可多選）'}
      </button>
      <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden aria-label="選擇交印 PDF" onChange={(e) => { void run([...(e.target.files ?? [])]); e.target.value = ''; }} />
      {state.kind === 'done' && (
        <div role="status">
          <p className="note">已下載 {state.zip}：</p>
          <ul className="print-package-list">
            {state.files.map((f) => (
              <li key={f.name} className={f.matched < f.total || f.preservedPdfx?.warnings.length ? 'is-warn' : undefined}>
                <strong>{f.kind}</strong> {f.name}：
                {f.preservedPdfx ? `原檔保留（${f.matched} / ${f.total} 頁尺寸及頁框相符），未做 PDF/X 合規驗證。${f.preservedPdfx.warnings.join(' ')}` : f.matched === f.total ? `${f.total} 頁都加上裁切框與出血框（${f.sizes.join('、')}）` : `只有 ${f.matched} / ${f.total} 頁對得上書稿開本，其餘頁面保持原樣；請確認列印時縮放 100%，且是這本書目前的開本`}
              </li>
            ))}
            <li>印製規格單、書目 CSV{project.volumes.some((v) => v.isbn.trim()) ? '、ONIX 3.0' : ''}</li>
          </ul>
        </div>
      )}
      {state.kind === 'error' && <p className="note is-warn" role="alert">{state.text}</p>}
    </div>
  );
}
