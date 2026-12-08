import { useMemo, useRef, useState } from 'react';
import { applyCoverDraft, useCoverPreview } from './coverPreview';
import { PLACEMENTS, SPINE_SOURCES, TEXTURES } from '../core/extras';
import { bookOf } from '../core/project';
import type { CoverArt, CoverImage, Project, QrSettings, SpineArt } from '../core/types';
import { textureCss } from '../template/art';
import { Field, RangeInput, TextInput } from './fields';
import { downloadCoverOriginal, ImageError, readImage } from './images';
import { Group } from './Sections';
import { useEditor } from './store';
import { Bookshelf } from './Thumbs';

/** 上傳、更換、移除一張圖片。 */
function ImagePicker({ name, label, image, onChange, hint }: { name: string; label: string; image: CoverImage | null; onChange: (img: CoverImage | null) => void; hint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pick = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      onChange(await readImage(file));
    } catch (e) {
      setError(e instanceof ImageError ? e.message : '圖片處理失敗，請換一張再試。');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Field name={name} label={label} hint={hint} error={error}>
      {(id) => (
        <div className="image-picker" id={id}>
          {image ? (
            <img className="image-preview" src={image.src} alt="" width={96} height={Math.round((96 * image.height) / image.width)} />
          ) : (
            <div className="image-empty">尚未選擇圖片</div>
          )}
          <div className="image-actions">
            <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? '處理中' : image ? '更換圖片' : '選擇圖片'}
            </button>
            {image && (
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => onChange(null)}>
                移除
              </button>
            )}
            {image && <span className="muted num image-size">{image.width} × {image.height} px</span>}
            {image?.original && <button type="button" className="btn btn-quiet btn-sm" onClick={async () => {
              setError(null);
              if (!await downloadCoverOriginal(image.original!)) setError('這張原圖目前不在本機，可待同步完成後再試。');
            }}>下載原圖</button>}
          </div>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ''; }} />
        </div>
      )}
    </Field>
  );
}

/** 「樣式」分頁：封面圖片與底紋。 */
export function CoverArtGroups({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const art = project.style.art;
  const setArt = <K extends keyof CoverArt>(k: K, v: CoverArt[K]) => edit(`style.art.${k}`, (p) => { p.style.art[k] = v; });
  const pal = project.style.palette;
  return (
    <>
      <Group title="封面圖片">
        <ImagePicker name="art.image" label="圖片" image={art.image} onChange={(img) => setArt('image', img)}
          hint="JPG、PNG 或 WebP。印刷建議 300 ppi，170 mm 寬的封面約需 2000 像素寬。" />
        {art.image && (
          <>
            <Field name="art.placement" label="位置">
              {(id) => (
                <div className="segmented segmented-wrap" id={id} role="radiogroup" aria-label="圖片位置">
                  {PLACEMENTS.map((pl) => (
                    <button key={pl.id} type="button" role="radio" aria-checked={art.placement === pl.id} className="segment" onClick={() => setArt('placement', pl.id)}>
                      {pl.label}
                    </button>
                  ))}
                </div>
              )}
            </Field>
            <RangeInput name="art.opacity" coverPreview="art.opacity" label="不透明度" value={art.opacity} min={5} max={100} onChange={(v) => setArt('opacity', v)} hint="調低可讓圖片退到文字後面當底圖" />
            {art.placement !== 'spread' && (
              <RangeInput name="art.focusY" coverPreview="art.focusY" label="垂直位置" value={art.focusY} min={0} max={100} onChange={(v) => setArt('focusY', v)} hint="0% 對齊圖片上緣，100% 對齊下緣" />
            )}
          </>
        )}
      </Group>
      <Group title="底紋">
        <Field name="art.texture" label="紋樣" hint="鋪在五個版面的紙色上，文字與條碼不受影響">
          {(id) => (
            <div className="texture-grid" id={id} role="radiogroup" aria-label="底紋">
              {TEXTURES.map((t) => {
                const css = textureCss(t.id, pal.ink);
                return (
                  <button key={t.id} type="button" role="radio" aria-checked={art.texture === t.id} className="texture-item" onClick={() => setArt('texture', t.id)}>
                    <span className="texture-swatch" style={{ background: pal.paper }} aria-hidden="true">
                      {css && <span style={{ backgroundImage: css.image, backgroundSize: css.size }} />}
                    </span>
                    <span className="gallery-name">{t.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </Field>
        {art.texture !== 'none' && (
          <RangeInput name="art.textureStrength" coverPreview="art.textureStrength" label="濃淡" value={art.textureStrength} min={5} max={100} onChange={(v) => setArt('textureStrength', v)} />
        )}
      </Group>
    </>
  );
}

/** 「分冊」分頁：套書書脊連圖與書架預覽。 */
export function SpineArtGroup({ project }: { project: Project }) {
  const edit = useEditor((s) => s.edit);
  const sa = project.style.spineArt;
  const setSa = <K extends keyof SpineArt>(k: K, v: SpineArt[K]) => edit(`style.spineArt.${k}`, (p) => { p.style.spineArt[k] = v; });
  const books = useMemo(() => project.volumes.map((_, i) => bookOf(project, i)), [project]);
  return (
    <Group title="套書書脊連圖">
      <p className="note">一張橫向長圖依各冊書脊寬度切開，套書在書架上並排時會拼成完整畫面。書脊厚度不同也會自動對齊。</p>
      <Field name="spineArt" label="畫面">
        {(id) => (
          <div className="segmented segmented-wrap" id={id} role="radiogroup" aria-label="書脊連圖">
            {SPINE_SOURCES.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={sa.source === s.id} className="segment" onClick={() => setSa('source', s.id)}>
                {s.label}
              </button>
            ))}
          </div>
        )}
      </Field>
      {sa.source === 'image' && (
        <ImagePicker name="spineArt.image" label="長圖" image={sa.image} onChange={(img) => setSa('image', img)}
          hint="橫向長圖，寬度涵蓋全部書脊。例如 5 冊各 30 mm，印刷約需 1800 × 2900 像素。" />
      )}
      {sa.source !== 'none' && (
        <RangeInput name="spineArt.opacity" coverPreview="spineArt.opacity" label="不透明度" value={sa.opacity} min={5} max={100} onChange={(v) => setSa('opacity', v)} hint="書脊文字在圖上方，太深時調低以保持可讀" />
      )}
      <Field name="bookshelf" label={`書架預覽（${books.length} 冊）`}>
        {() => <SpineShelfPreview projectId={project.id} books={books} />}
      </Field>
    </Group>
  );
}

/** 書架只訂閱書脊透明度的暫態預覽，不重新建立整份 Project。 */
function SpineShelfPreview({ projectId, books }: { projectId: string; books: ReturnType<typeof bookOf>[] }) {
  const draft = useCoverPreview(s => s.draft?.key === 'spineArt.opacity' && s.draft.projectId === projectId ? s.draft : null);
  const preview = useMemo(() => draft ? books.map(book => ({ ...book, style: applyCoverDraft(book.style, draft) })) : books, [books, draft]);
  return <Bookshelf books={preview} height={200} />;
}

/** QR Code：有後勒口時放在「勒口」分頁（印在出版機構下方），平裝則在「封底」分頁（印在條碼旁）。 */
export function QrGroup({ qr, onFlap }: { qr: QrSettings; onFlap: boolean }) {
  const edit = useEditor((s) => s.edit);
  const setQr = <K extends keyof QrSettings>(k: K, v: QrSettings[K]) => edit(`content.qr.${k}`, (p) => { p.content.qr[k] = v; });
  return (
    <Group title="QR Code">
      <label className="toggle toggle-field">
        <input type="checkbox" name="qr.show" checked={qr.show} onChange={(e) => setQr('show', e.target.checked)} />
        <span>{onFlap ? '在後勒口出版機構下方放 QR Code' : '在封底條碼旁放 QR Code'}</span>
      </label>
      {qr.show && (
        <>
          <TextInput name="qr" label="連結網址" mono value={qr.url} onChange={(v) => setQr('url', v)} placeholder="https://"
            error={qr.url.trim() && !/^https?:\/\/\S+$/i.test(qr.url.trim()) ? '請填完整網址，以 http:// 或 https:// 開頭' : null}
            hint="書籍頁、出版社網站或試讀連結，印刷前請用手機實際掃一次" />
          <TextInput name="qr.caption" label="說明文字" value={qr.caption} onChange={(v) => setQr('caption', v)} hint="留空不顯示" />
        </>
      )}
    </Group>
  );
}

