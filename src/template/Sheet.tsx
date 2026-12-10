import { geometry, PRINT_SCALE, PX_PER_MM, round } from '../core/geometry';
import type { Geometry } from '../core/geometry';
import type { Book, OutputMode } from '../core/types';
import { CoverBody } from './CoverBody';
import { coverTemplateDef } from './coverTemplates';
import { effectCss, knockoutCss, plateCss, plateLabel, usedProcesses } from './finishes';
import type { Plate } from './finishes';
import { FinishDefs } from '../finish/filters';
import { finishSettingsOf } from '../finish/model';

/** 工藝效果校樣的固定標示：效果是螢幕模擬，不能當交印文件。 */
export const EFFECT_PROOF_LABEL = '工藝效果模擬校樣（螢幕模擬，非交印文件）';

/** 書脊色帶在設計畫布上高 40 px，換算成毫米。 */
const BAND_MM = 40 / PX_PER_MM;

/**
 * 物理尺寸的輸出印張：頁面、出血延伸與校樣標記都以毫米定位。
 * plate：工藝分版（加工處 100% 黑）；effect：工藝效果模擬校樣（加上材質與凹凸的螢幕模擬，並標示非交印文件）。
 * 兩者都不給時是正式主印版：不含任何模擬像素，只依「主印版加工處」設定鏤空或保留。
 */
export function Sheet({ book, mode, page, plate, effect }: { book: Book; mode: OutputMode; page?: string; plate?: Plate; effect?: boolean }) {
  const g = geometry(book.spec, mode);
  const spine = g.panels.find((p) => p.key === 'spine');
  const tpl = coverTemplateDef(book.style.template);
  const bleedPx = `${round(g.bleed * PX_PER_MM, 3)}px`;
  return (
    <div
      className="psg-sheet"
      data-mode={mode}
      data-plate={plate}
      data-effect={effect && !plate ? '' : undefined}
      style={{ width: `${g.page.width}mm`, height: `${g.page.height}mm`, background: plate ? '#ffffff' : book.style.palette.paper, page } as React.CSSProperties}
    >
      {plate && <style>{plateCss(book.style, plate, `.psg-sheet[data-plate="${plate}"]`)}</style>}
      {!plate && effect && <style>{effectCss(book.style, '.psg-sheet[data-effect]:not([data-plate])')}</style>}
      {!plate && !effect && mode !== 'digital' && <style>{knockoutCss(book.style, '.psg-sheet[data-mode]:not([data-effect]):not([data-plate])')}</style>}
      {(plate || (effect && usedProcesses(book.style).length > 0)) && <FinishDefs settings={finishSettingsOf(book.style)} effect={!plate} />}
      {mode !== 'digital' && tpl.spineBand && spine && g.bleed > 0 && (
        <div
          className="psg-bleed-band"
          style={{
            left: `${g.offset + spine.x}mm`,
            top: `${round(g.offset + g.trim.height - BAND_MM, 3)}mm`,
            width: `${spine.width}mm`,
            height: `${round(BAND_MM + g.bleed, 3)}mm`,
            background: book.style.palette.band,
          }}
        />
      )}
      <div className="psg-trim" style={{ left: `${g.offset}mm`, top: `${g.offset}mm`, width: `${g.trim.width}mm`, height: `${g.trim.height}mm` }}>
        <div className="psg-print" style={{ transform: `scale(${PRINT_SCALE})`, transformOrigin: '0 0', '--psg-bleed': bleedPx } as React.CSSProperties}>
          <CoverBody book={book} />
        </div>
      </div>
      {(mode === 'proof' || plate === 'dieline') && <ProofMarks g={g} />}
      {plate && plate !== 'dieline' && mode === 'proof' && <PlateTag text={plateLabel(plate)} g={g} />}
      {!plate && effect && <EffectTag g={g} />}
    </div>
  );
}

/** 校樣標記：出血框、裁切框、各面安全區、四角裁切線、折線與尺寸標註。 */
export function ProofMarks({ g, className = 'psg-proof' }: { g: Geometry; className?: string }) {
  const { page, trim, offset: o } = g;
  const bleed = (g.bleedBox.width - trim.width) / 2;
  const x0 = o, y0 = o, x1 = o + trim.width, y1 = o + trim.height;
  const bx0 = x0 - bleed, by0 = y0 - bleed;
  const folds = g.panels.slice(1).map((p) => o + p.x);
  const crop = 7, gap = 1.5;
  const safe = (key: string, width: number) => (key === 'spine' ? Math.min(3, width * 0.2) : key.endsWith('Flap') ? 8 : 10);
  return (
    <svg className={className} viewBox={`0 0 ${page.width} ${page.height}`} width={`${page.width}mm`} height={`${page.height}mm`} aria-hidden="true">
      <rect x={bx0} y={by0} width={g.bleedBox.width} height={g.bleedBox.height} fill="none" stroke="#E6007E" strokeWidth={0.2} strokeDasharray="1.5,1" />
      <rect x={x0} y={y0} width={trim.width} height={trim.height} fill="none" stroke="#009FE3" strokeWidth={0.22} />
      {g.panels.map((p) => {
        const s = safe(p.key, p.width);
        const sy = p.key.endsWith('Flap') ? 8 : 10;
        return (
          <rect
            key={p.key}
            x={o + p.x + s}
            y={y0 + sy}
            width={Math.max(0.5, p.width - 2 * s)}
            height={trim.height - 2 * sy}
            fill="none"
            stroke="#00A0E9"
            strokeWidth={0.18}
            strokeDasharray="1.2,1.2"
          />
        );
      })}
      <g stroke="#141414" strokeWidth={0.25}>
        {[[x0, -1], [x1, 1]].map(([x, sx]) =>
          [[y0, -1], [y1, 1]].map(([y, sy]) => (
            <g key={`${x}-${y}`}>
              <line x1={x! + sx! * gap} y1={y} x2={x! + sx! * (gap + crop)} y2={y} />
              <line x1={x} y1={y! + sy! * gap} x2={x} y2={y! + sy! * (gap + crop)} />
            </g>
          )),
        )}
      </g>
      <g stroke="#A0713A" strokeWidth={0.25} strokeDasharray="1.2,0.8">
        {folds.map((x) => (
          <g key={x}>
            <line x1={x} y1={by0 - 7} x2={x} y2={y0 - 0.5} />
            <line x1={x} y1={y1 + 0.5} x2={x} y2={y1 + bleed + 7} />
          </g>
        ))}
      </g>
      <g stroke="#5A534C" strokeWidth={0.18}>
        <line x1={x0} y1={by0 - 4} x2={x1} y2={by0 - 4} />
        {[x0, ...folds, x1].map((x) => (
          <line key={x} x1={x} y1={by0 - 5.2} x2={x} y2={by0 - 2.8} />
        ))}
      </g>
      {g.hinge !== undefined && <CaseMarks g={g} />}
      <g fontFamily='"IBM Plex Mono", "Noto Sans TC", sans-serif' fontSize={2.5} fill="#33251E" textAnchor="middle">
        {g.panels.map((p) => (
          <text key={p.key} x={o + p.x + p.width / 2} y={by0 - 5}>
            {p.label} {round(p.width)}mm
          </text>
        ))}
        <text x={bx0 - 5} y={(y0 + y1) / 2} transform={`rotate(-90 ${bx0 - 5} ${(y0 + y1) / 2})`}>
          {g.hinge !== undefined ? `書殼板高 ${trim.height}mm，四邊包邊 ${bleed}mm` : `成品高 ${trim.height}mm，四邊出血 ${bleed}mm`}
        </text>
      </g>
      <text x={x0} y={y1 + bleed + 5.5} fontFamily='"IBM Plex Mono", "Noto Sans TC", sans-serif' fontSize={2.1} fill="#7A7269">
        {g.hinge !== undefined
          ? `書殼展開 ${trim.width}×${trim.height}mm，含包邊 ${g.bleedBox.width}×${g.bleedBox.height}mm。青框為灰板外緣（包邊折線），品紅虛線為裁切線，紫虛線為書槽，棕虛線為書脊板邊。`
          : `展開淨尺寸 ${trim.width}×${trim.height}mm，含出血 ${g.bleedBox.width}×${g.bleedBox.height}mm。青框為裁切線，品紅虛線為出血線，棕虛線為折線，內虛框為安全區。`}
      </text>
    </svg>
  );
}

/** 精裝書殼的書槽線：書脊板兩側各一條書槽外緣。 */
function CaseMarks({ g }: { g: Geometry }) {
  const spine = g.panels.find((p) => p.key === 'spine');
  if (!spine || g.hinge === undefined) return null;
  const o = g.offset;
  const y0 = o - g.bleed - 7, y1 = o + g.trim.height + g.bleed + 7;
  const xs = [o + spine.x - g.hinge, o + spine.x + spine.width + g.hinge];
  return (
    <g stroke="#7B3FA0" strokeWidth={0.22} strokeDasharray="2,1">
      {xs.map((x) => <line key={x} x1={x} y1={y0} x2={x} y2={y1} />)}
    </g>
  );
}

/** 工藝效果校樣的標示（右下角，出血外的頁面邊；數位版沒有頁邊時壓在出血區）。 */
function EffectTag({ g }: { g: Geometry }) {
  return (
    <svg className="psg-proof psg-effect-tag" viewBox={`0 0 ${g.page.width} ${g.page.height}`} width={`${g.page.width}mm`} height={`${g.page.height}mm`} aria-hidden="true">
      <rect x={g.page.width - 92} y={g.page.height - 7.2} width={90} height={5.6} fill="#ffffff" fillOpacity={0.88} />
      <text x={g.page.width - 3.5} y={g.page.height - 3.1} textAnchor="end" fontSize={2.8} fontFamily='"Noto Sans TC", sans-serif' fill="#9a1b1b">{EFFECT_PROOF_LABEL}</text>
    </svg>
  );
}

/** 校樣版的工藝版標示。 */
function PlateTag({ text, g }: { text: string; g: Geometry }) {
  return (
    <svg className="psg-proof" viewBox={`0 0 ${g.page.width} ${g.page.height}`} width={`${g.page.width}mm`} height={`${g.page.height}mm`} aria-hidden="true">
      <text x={g.page.width - 4} y={g.page.height - 3} textAnchor="end" fontSize={3} fontFamily='"Noto Sans TC", sans-serif' fill="#000">{text}（100% K）</text>
    </svg>
  );
}
