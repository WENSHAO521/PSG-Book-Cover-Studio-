import type { Palette } from '../core/types';
import { COVER_SERIES, coverMaster, masterCode, selectableMasters } from './masters/registry';
import { masterForTemplate } from './masters/compat';
import type { CoverMaster } from './masters/types';
import { templateDef, type TemplateDef } from './templates';

/**
 * 書稿 style.template 可存的版式：文衡存 classic，19 款退役舊模板存原 ID，A–E 版式母版存 pcm- ID。
 * 這裡把三者統一成 TemplateDef，給樣式面板、書庫、讀檔與輸出共用。
 */

/** 新母版的六色色盤：紙、主色、正文（同主色）、強調、色塊（輔助色）、定價（強調）。 */
export function paletteOf(m: CoverMaster): Palette {
  const { paper, ink, accent, mute } = m.swatch;
  return { paper, ink, text: ink, accent, band: mute, price: accent };
}

const engineDef = (m: CoverMaster): TemplateDef => ({ id: m.id, name: m.name.zh, note: m.name.en, palette: paletteOf(m), watermark: false, spineBand: false });

/** 由母版引擎排版的新母版（文衡除外，它存 classic 並沿用原版面）。 */
export const isEngineTemplate = (id: string) => {
  const m = coverMaster(id);
  return !!m && m.renderer === 'engine' && !m.templateId;
};

/** 由母版引擎畫出來的封面（A–E 版式母版與文衡）；渲染、輸出擷取、專業編輯與工藝版都看這個。 */
export const isEngineRendered = (id: string) => masterForTemplate(id)?.renderer === 'engine';

/** 任一可存的版式 ID → TemplateDef；不認得時退回文衡。 */
export function coverTemplateDef(id: string): TemplateDef {
  const m = coverMaster(id);
  if (m && m.renderer === 'engine' && !m.templateId) return engineDef(m);
  return templateDef(m?.templateId ?? id);
}

/** 選擇器上的一款：母版與書稿要存的 ID（文衡存 classic，其餘存母版 ID）。 */
export interface PickableMaster {
  master: CoverMaster;
  templateId: string;
}

/** 選擇器上的母版（文衡＋A–E，依編號）。 */
export const PICKABLE: PickableMaster[] = selectableMasters().map((m) => ({ master: m, templateId: m.templateId ?? m.id }));

/** 依書系分組，供選擇器分欄。 */
export const PICKABLE_BY_SERIES = COVER_SERIES.map((s) => ({ series: s, items: PICKABLE.filter((p) => p.master.series === s.id) })).filter((g) => g.items.length > 0);

/** 書稿存的 ID → 選擇器上的母版（退役舊模板回傳 undefined）。 */
export const pickableOf = (templateId: string) => PICKABLE.find((p) => p.templateId === templateId);

/** 書庫、新建書稿等處顯示的名稱：母版編號＋中文名（例如「01 文衡」「A1 朱框」）；退役舊模板顯示原名並註明。 */
export function coverTemplateLabel(templateId: string): string {
  const p = pickableOf(templateId);
  if (p) return `${masterCode(p.master.no)} ${p.master.name.zh}`;
  return `${coverTemplateDef(templateId).name}（舊模板）`;
}
