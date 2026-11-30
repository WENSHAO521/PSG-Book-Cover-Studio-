import type { InteriorLayout } from '../core/types';
import { DESIGN_META, isRedesigned } from './design';
import { CATALOG, ENGLISH_MASTERS, isMasterId, LEGACY_TO_MASTER, SPECS, type CatalogEntry } from './masters';

/** 內文版式模板（PSG 編輯母版）：外觀由 masters.css 的 .tpl-<id> 與章首構圖決定，數值設定是套用模板時的預設值，之後可逐項調整。 */
export interface InteriorTemplate {
  id: string;
  name: string;
  note: string;
  /** 強調色（章號、飾線） */
  accent: string;
  defaults: Omit<InteriorLayout, 'template' | 'script'>;
}

const base: InteriorTemplate['defaults'] = {
  bodyFont: 'serif',
  headFont: 'sans',
  fontSize: 10.5,
  leading: 1.75,
  marginTop: 22,
  marginBottom: 24,
  marginInner: 22,
  marginOuter: 18,
  columns: 1,
  chapterRecto: true,
  chapterNumbering: 'cn',
  headingNumbers: false,
  noteNumbering: 'page',
  runningHead: 'both',
  folio: 'bottom-outer',
  justify: true,
  indent: true,
  floatFigures: true,
  direction: 'horizontal',
  punct: true,
  quotes: 'auto',
  autospace: true,
  latinFont: 'match',
  parenFont: 'kai',
  parenScale: 1,
};

/** 母版規格 → 引擎預設值。版心用母版的天頭、地腳、訂口、切口（毫米），字級與行距用母版的點數。 */
function fromMaster(c: CatalogEntry): InteriorTemplate {
  const s = SPECS[c.id]!;
  const font = (f: string): InteriorLayout['bodyFont'] => (f === 'sans' ? 'sans' : f === 'kai' ? 'kai' : 'serif');
  const en = ENGLISH_MASTERS.has(c.id);
  const latinLabel = /^[A-Za-z]/.test(s.chapter.label);
  const numbered = c.series === 'modern' || c.series === 'applied' || /^\d/.test(s.sections[0]);
  return {
    id: c.id,
    name: c.name,
    note: `${c.sub}。${c.concept}`,
    accent: s.accent,
    defaults: {
      ...base,
      ...(c.id === 'psg-wenheng' ? {partIntro:'next' as const, chapterOpening:'dedicated' as const, partFolio:false, chapterFolio:false, balanceLastColumns:true} : {}),
      bodyFont: font(s.body.font),
      headFont: font(s.head),
      fontSize: s.body.size,
      leading: +(s.body.lead / s.body.size).toFixed(3),
      marginTop: s.m.t,
      marginBottom: s.m.b,
      marginInner: s.m.i,
      marginOuter: s.m.o,
      columns: s.cols === 2 ? 2 : 1,
      chapterRecto: true,
      chapterNumbering: en ? 'en' : latinLabel || /\d/.test(s.chapter.label) || !s.chapter.label ? 'arabic' : 'cn',
      headingNumbers: numbered,
      runningHead: s.rh === 'none' ? 'none' : 'both',
      folio: s.folio,
      quotes: en ? 'curly' : 'auto',
      parenFont: en || font(s.body.font) === 'kai' ? 'none' : 'kai',
      ...(isRedesigned(c.id) ? DESIGN_META[c.id]!.layout : {}),
    },
  };
}

/** 48 款 PSG 編輯母版（2026-11 起取代原有 40 款模板） */
export const INTERIOR_TEMPLATES: InteriorTemplate[] = CATALOG.map(fromMaster);

export const DEFAULT_INTERIOR_TEMPLATE = 'psg-wenheng';

/** 舊模板 ID 換成對應的新母版 ID；新 ID 原樣返回，不認得的返回 undefined */
export function resolveTemplateId(id: unknown): string | undefined {
  if (typeof id !== 'string') return undefined;
  if (isMasterId(id)) return id;
  return LEGACY_TO_MASTER[id];
}

export const interiorTemplate = (id: string) => {
  const r = resolveTemplateId(id);
  return INTERIOR_TEMPLATES.find((t) => t.id === r) ?? INTERIOR_TEMPLATES[0]!;
};
