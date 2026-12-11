import { useMemo } from 'react';
import type { InteriorLayout } from '../core/types';
import { DEFAULT_GUJI, GUJI_BORDERS, GUJI_COLORS, GUJI_LIMITS, GUJI_PRESETS, GUJI_TAILS, gujiFit, gujiLayoutPatch, gujiLeafSVG, sanitizeGuji, svgCssUrl, type GujiParams } from '../interior/guji';
import { download } from './download';
import { Field, NumberInput } from './fields';

/**
 * 古籍刻本模板的版式參數：四款預設＋逐項調整，右邊即時預覽整葉版框。
 * 每次改參數都依目前開本重算天頭、地腳、訂口、切口與字級，讓行距等於界行寬（文字落在欄線之間）。
 */
export function GujiPanel({ layout, size, onChange }: {
  layout: InteriorLayout;
  size: { width: number; height: number };
  onChange: (patch: ReturnType<typeof gujiLayoutPatch>) => void;
}) {
  const g = layout.guji ?? DEFAULT_GUJI;
  const fit = useMemo(() => gujiFit(g, size), [g, size]);
  const preview = useMemo(() => svgCssUrl(gujiLeafSVG(g, 6).svg), [g]);
  const apply = (next: Partial<GujiParams>, keepPreset = false) => {
    const merged = sanitizeGuji({ ...g, ...next, ...(keepPreset ? {} : { preset: undefined }) });
    onChange(gujiLayoutPatch(merged, size));
  };
  const num = (key: keyof typeof GUJI_LIMITS, label: string, step = 0.5, unit = 'mm') => (
    <NumberInput name={`layout.guji.${key}`} label={label} unit={unit} step={step} min={GUJI_LIMITS[key][0]} max={GUJI_LIMITS[key][1]}
      value={g[key] as number} onChange={(v) => apply({ [key]: v } as Partial<GujiParams>)} />
  );
  const seg = <T extends string | number>(name: string, label: string, value: T, options: [T, string][], set: (v: T) => void) => (
    <Field name={`layout.guji.${name}`} label={label}>
      {() => (
        <div className="segmented segmented-wrap" role="radiogroup" aria-label={label}>
          {options.map(([v, text]) => <button key={String(v)} type="button" role="radio" aria-checked={value === v} className="segment" onClick={() => set(v)}>{text}</button>)}
        </div>
      )}
    </Field>
  );
  const vertical = layout.direction === 'vertical';
  return (
    <fieldset className="group guji-panel" data-testid="guji-panel">
      <legend className="group-title">古籍版式</legend>
      {!vertical && <p className="field-hint">古籍版框只畫在直排頁面。改參數或選預設會把全書改回直排。</p>}
      <div className="segmented segmented-wrap" role="radiogroup" aria-label="古籍版式預設">
        {GUJI_PRESETS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={g.preset === p.id} className="segment" title={p.note}
            onClick={() => onChange(gujiLayoutPatch({ preset: p.id, ...p.params }, size))}>{p.name}</button>
        ))}
      </div>
      <div className="guji-preview" aria-label="整葉版框預覽" role="img"
        style={{ backgroundImage: preview, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center', aspectRatio: '2 / 1.25', margin: '8px 0' }} />
      <p className="field-hint">
        半葉 {g.rows} 行，每行約 {fit.perColumn} 字；字級 {fit.fontSize} pt。
        {fit.scale < 1 ? `版框比開本大，已等比縮為 ${Math.round(fit.scale * 100)}%。` : '版框照原尺寸排入開本。'}
      </p>
      {seg('border', '版框', g.border, Object.entries(GUJI_BORDERS) as [GujiParams['border'], string][], (v) => apply({ border: v }))}
      {num('frame', '版框粗細', 0.1)}
      {num('rule', '欄線粗細', 0.05)}
      {num('rows', '半頁行數', 1, '行')}
      {num('pitch', '界行寬', 0.5)}
      {num('height', '版框高', 1)}
      {num('heart', '中縫寬', 0.5)}
      {num('noseTop', '上象鼻高', 1)}
      {num('noseBottom', '下象鼻高', 1)}
      {num('noseWidth', '象鼻粗細', 0.5)}
      {seg('tail', '魚尾方向', g.tail, Object.entries(GUJI_TAILS) as [GujiParams['tail'], string][], (v) => apply({ tail: v, fish: v === 'single' ? 1 : g.fish === 1 ? 2 : g.fish }))}
      {g.tail !== 'single' && seg('fish', '魚尾數量', g.fish, [[2, '2'], [3, '3'], [4, '4']], (v) => apply({ fish: v }))}
      {seg('blackFish', '魚尾', g.blackFish ? 'black' : 'white', [['black', '黑魚尾'], ['white', '白魚尾']], (v) => apply({ blackFish: v === 'black' }))}
      <Field name="layout.guji.color" label="顏色">
        {() => (
          <div className="segmented segmented-wrap" role="radiogroup" aria-label="版框顏色">
            {(Object.entries(GUJI_COLORS) as [GujiParams['color'], { name: string; hex: string }][]).map(([id, c]) => (
              <button key={id} type="button" role="radio" aria-checked={g.color === id} className="segment" onClick={() => apply({ color: id })}>
                <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: c.hex, marginInlineEnd: 6 }} />{c.name}
              </button>
            ))}
          </div>
        )}
      </Field>
      <p className="field-hint">整葉版框是一張紙對折前的樣子：兩個半葉共用中間的版心，給線裝書印版框底紙用（原尺寸，不縮放）。</p>
      <div className="btn-row">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => download('古籍整葉版框.svg', gujiLeafSVG(g).svg, 'image/svg+xml')}>下載整葉版框 SVG</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={async () => {
          const { gujiLeafPDF } = await import('../interior/gujiPdf');
          const bytes = await gujiLeafPDF(g);
          const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
          const a = document.createElement('a'); a.href = url; a.download = '古籍整葉版框.pdf'; document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }}>下載整葉版框 PDF</button>
      </div>
    </fieldset>
  );
}
