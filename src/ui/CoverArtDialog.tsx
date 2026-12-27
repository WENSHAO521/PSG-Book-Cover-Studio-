import { useEffect, useRef, useState } from 'react';
import { interiorOf } from '../core/interior';
import { fullTitle, volumeName } from '../core/project';
import type { Book } from '../core/types';
import { ART_LAYOUTS, artMismatch, artSize, artZones, coverSheet, GUIDE_GROUP, pageSheet, TEMPLATE_PPI, templateDocument } from '../finish/coverArt';
import type { ArtLayout } from '../finish/coverArt';
import { writePsd } from '../finish/psd';
import { renderLayout } from '../interior/styles';
import { artKey, readArt, readCover, saveCoverArt, useCoverArt } from './coverArtStore';
import type { CoverArt } from './coverArtStore';
import { DialogHeader } from './DialogHeader';
import { useEditor } from './store';

const ACCEPT = '.psd,.psb,.png,.jpg,.jpeg,image/png,image/jpeg,image/vnd.adobe.photoshop';
type Template = 'cover' | 'recto' | 'verso';
const TEMPLATES: { id: Template; label: string }[] = [{ id: 'cover', label: '封面展開面' }, { id: 'recto', label: '內頁右頁' }, { id: 'verso', label: '內頁左頁' }];

/** 模板上的文字標示：在小畫布上寫字，取回 RGBA。 */
function labelPixels(lines: string[], width: number, height: number, vertical: boolean): Uint8ClampedArray | null {
  const c = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.translate(width / 2, height / 2);
  if (vertical) ctx.rotate(Math.PI / 2);
  const [along, across] = vertical ? [height, width] : [width, height];
  const size = Math.min(across / (lines.length * 1.5), along / Math.max(...lines.map((l) => l.length)) * 1.2, across * 0.4);
  ctx.font = `500 ${size}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3c4a46';
  lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * size * 1.4, along * 0.96));
  return ctx.getImageData(0, 0, width, height).data;
}

const mm = (n: number) => String(Math.round(n * 10) / 10);

/** 成品樣張的設計檔：匯入 PSD、PNG、JPG 當封面或內頁，並下載帶參考線的 PSD 模板。 */
export function CoverArtDialog({ book, onClose }: { book: Book; onClose: () => void }) {
  const project = useEditor((s) => s.project);
  const volume = useEditor((s) => s.volume);
  const { cover, pages } = useCoverArt();
  const dialog = useRef<HTMLDialogElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const pageInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [template, setTemplate] = useState<Template>('cover');
  const [ppi, setPpi] = useState<number>(300);
  const [over, setOver] = useState(false);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);
  if (!project) return null;
  const key = artKey(project, volume);

  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : '處理失敗，請再試一次。'); } finally { setBusy(null); }
  };
  const takeCover = (file: File | undefined) => file && run('讀取封面檔中…', async () => { await saveCoverArt(key, { cover: await readCover(file, book) }); });
  const takePages = (list: File[]) => list.length > 0 && run('讀取內頁檔中…', async () => {
    const files = [];
    // 依檔名排序（1、2、10 照數字大小），一張一張讀，避免同時佔用太多記憶體
    for (const f of [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) files.push(await readArt(f));
    await saveCoverArt(key, { pages: { start: pages?.start ?? 1, files } });
  });
  const change = (fit: Partial<CoverArt['fit']>) => { if (cover) void saveCoverArt(key, { cover: { ...cover, fit: { ...cover.fit, ...fit } } }); };

  const spec = book.spec;
  const layout = renderLayout(interiorOf(project));
  const page = { width: book.block.trimWidth, height: book.block.trimHeight, bleed: book.block.bleed, top: layout.marginTop, bottom: layout.marginBottom, inner: layout.marginInner, outer: layout.marginOuter };
  const sheet = (dpi: number) => (template === 'cover' ? coverSheet(spec, dpi) : pageSheet(page, template === 'verso', dpi));
  const size = sheet(ppi);
  const download = () => run('產生模板中…', async () => {
    // 先讓畫面顯示「產生中」
    await new Promise((r) => setTimeout(r, 30));
    const bytes = writePsd(templateDocument(sheet(ppi), ppi, { label: labelPixels }));
    const title = (fullTitle(project.content) || project.name).replace(/[\\/:*?"<>|]/g, '_');
    const vol = project.volumes.length > 1 ? `_${volumeName(project, volume)}` : '';
    const href = URL.createObjectURL(new Blob([bytes], { type: 'image/vnd.adobe.photoshop' }));
    const a = Object.assign(document.createElement('a'), { href, download: `${title}${vol}_${TEMPLATES.find((t) => t.id === template)!.label}模板_${ppi}ppi.psd` });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  });

  const off = cover ? artMismatch(spec, cover.fit, cover.width, cover.height) : 0;
  const want = cover ? artSize(spec, cover.fit) : null;

  return (
    <dialog ref={dialog} className="dialog dialog-art" aria-labelledby="art-title" onClose={onClose}>
      <div className="dialog-body">
        <DialogHeader id="art-title" title="設計檔與模板" onClose={() => dialog.current?.close()} />
        <p className="note">匯入的檔案只用在成品樣張與立體翻頁，不會改動書稿，也不會進交印 PDF。檔案留在這台電腦，不會上傳。</p>

        <section className="art-block" aria-labelledby="art-cover">
          <h3 id="art-cover">封面檔</h3>
          <div className={`art-drop${over ? ' is-over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); void takeCover(e.dataTransfer.files[0]); }}>
            {cover ? <ArtPreview book={book} art={cover} /> : <p className="note">把 PSD、PNG 或 JPG 拖到這裡。整張展開面最好，也可以只有封面。</p>}
            <div className="art-actions">
              <button type="button" className="btn btn-outline btn-sm" disabled={busy !== null} onClick={() => coverInput.current?.click()}>{cover ? '換一個檔案' : '選擇封面檔'}</button>
              {cover && <button type="button" className="btn btn-quiet btn-sm" disabled={busy !== null} onClick={() => void saveCoverArt(key, { cover: null })}>移除，改回書稿封面</button>}
            </div>
            <input ref={coverInput} type="file" hidden accept={ACCEPT} aria-label="封面檔" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void takeCover(f); }} />
          </div>
          {cover && want && (
            <div className="art-fit">
              <label className="mockup-field"><span>檔案內容</span>
                <select className="input input-sm select-sm" aria-label="檔案內容" value={cover.fit.layout} onChange={(e) => change({ layout: e.target.value as ArtLayout })}>
                  {ART_LAYOUTS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                </select>
              </label>
              <label className="toggle"><input type="checkbox" checked={cover.fit.bleed} onChange={(e) => change({ bleed: e.target.checked })} /><span>四周含 {mm(spec.bleed)} mm 出血</span></label>
              <p className="field-hint num">{cover.name}，{cover.width} × {cover.height} px。這種放法應為 {mm(want.width)} × {mm(want.height)} mm。</p>
              {off > 0.015 && <p className="note is-warn" role="status">檔案比例和這本書的尺寸差 {Math.round((Math.exp(off) - 1) * 100)}%。{cover.fit.layout === 'front' ? '已置中裁切' : '已對齊書脊中線'}，請核對書脊寬、勒口與出血。</p>}
              {cover.fit.layout === 'front' && <p className="field-hint">檔案裡沒有書脊與封底，樣張上會用封面靠書脊一側的顏色補成素面。</p>}
              {cover.warnings.map((w) => <p key={w} className="note is-warn">{w}</p>)}
            </div>
          )}
        </section>

        <section className="art-block" aria-labelledby="art-pages">
          <h3 id="art-pages">內頁圖</h3>
          <p className="field-hint">一次選多張，依檔名順序放進立體翻頁，蓋過正文排版的那幾頁。</p>
          <div className="art-actions">
            <button type="button" className="btn btn-outline btn-sm" disabled={busy !== null} onClick={() => pageInput.current?.click()}>{pages ? '換一批內頁圖' : '選擇內頁圖'}</button>
            {pages && (
              <>
                <span className="note num">{pages.files.length} 張</span>
                <label className="mockup-field"><span>從第幾頁開始</span>
                  <input className="input input-sm stage-jump" type="number" min={1} aria-label="從第幾頁開始" value={pages.start} onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1) void saveCoverArt(key, { pages: { ...pages, start: n } }); }} />
                </label>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => void saveCoverArt(key, { pages: null })}>移除</button>
              </>
            )}
          </div>
          {pages && <p className="field-hint">頁數從翻開封面看到的第一頁算起，包含書名頁、版權頁與空白頁。</p>}
          {pages && [...new Set(pages.files.flatMap((f) => f.warnings))].map((w) => <p key={w} className="note is-warn">{w}</p>)}
          <input ref={pageInput} type="file" hidden multiple accept={ACCEPT} aria-label="內頁圖" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void takePages(f); }} />
        </section>

        <section className="art-block" aria-labelledby="art-template">
          <h3 id="art-template">PSD 模板</h3>
          <div className="art-actions">
            <div className="segmented" role="radiogroup" aria-label="模板種類">
              {TEMPLATES.map((t) => <button key={t.id} type="button" role="radio" aria-checked={template === t.id} className="segment" onClick={() => setTemplate(t.id)}>{t.label}</button>)}
            </div>
            <div className="segmented" role="radiogroup" aria-label="模板解析度">
              {TEMPLATE_PPI.map((n) => <button key={n} type="button" role="radio" aria-checked={ppi === n} className="segment" onClick={() => setPpi(n)}>{n} ppi</button>)}
            </div>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy !== null} onClick={download}>下載 PSD 模板</button>
          </div>
          <p className="field-hint num">{size.width} × {size.height} px，RGB，依目前的開本、書脊、勒口與出血產生，附裁切線、摺線與{template === 'cover' ? '安全區' : '版心'}參考線。存檔前請隱藏「{GUIDE_GROUP.slice(0, 2)}」群組。</p>
        </section>

        {busy && <p className="note" role="status">{busy}</p>}
        {error && <p className="dialog-alert" role="alert">{error}</p>}
      </div>
    </dialog>
  );
}

/** 匯入的封面縮圖，疊上各面的範圍。 */
function ArtPreview({ book, art }: { book: Book; art: CoverArt }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    void createImageBitmap(art.image).then((bmp) => {
      const c = canvas.current;
      if (alive && c) {
        const k = Math.min(900 / bmp.width, 480 / bmp.height);
        c.width = Math.round(bmp.width * k);
        c.height = Math.round(bmp.height * k);
        const ctx = c.getContext('2d')!;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        ctx.lineWidth = 2;
        for (const z of Object.values(artZones(book.spec, art.fit, c.width, c.height))) {
          ctx.strokeStyle = 'rgba(255,255,255,.9)';
          ctx.setLineDash([]);
          ctx.strokeRect(z.x, z.y, z.w, z.h);
          ctx.strokeStyle = '#d0342c';
          ctx.setLineDash([6, 5]);
          ctx.strokeRect(z.x, z.y, z.w, z.h);
        }
      }
      bmp.close();
    });
    return () => { alive = false; };
  }, [book.spec, art.image, art.fit]);
  return <canvas ref={canvas} className="art-preview" role="img" aria-label={`匯入的封面檔 ${art.name}，虛線是封面、書脊、封底與勒口的範圍`} />;
}
