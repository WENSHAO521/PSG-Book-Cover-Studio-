import { LANGUAGES, type LanguageTag } from './languages';
import type { ColophonLayout } from './types';
import { colophonAlignmentOf } from './colophonAlignment';

/** Typographic presentation only: no rights or field changes. */
export const COLOPHON_MASTERS = [
  {
    "id": "cp01",
    "label": "CP01 · 典章",
    "description": "中文學術出版：雙欄著錄、精確對齊"
  },
  {
    "id": "cp02",
    "label": "CP02 · 經綸",
    "description": "校勘與再版：傳統細線、版本記錄"
  },
  {
    "id": "cp03",
    "label": "CP03 · 寰宇",
    "description": "國際學術出版：段落式著錄"
  },
  {
    "id": "cp04",
    "label": "CP04 · 明序",
    "description": "現代極簡：無裝飾、底部構圖"
  },
  {
    "id": "cp05",
    "label": "CP05 · 方略",
    "description": "機構出版：結構化分區"
  },
  {
    "id": "cp06",
    "label": "CP06 · 博雅",
    "description": "人文與藝術：居中著錄"
  },
  {
    "id": "cp07",
    "label": "CP07 · 開源",
    "description": "授權導向：突出既有權利聲明"
  },
  {
    "id": "cp08",
    "label": "CP08 · 融通",
    "description": "多語出版：獨立語言區塊"
  }
] as const;
export type ColophonMasterId = (typeof COLOPHON_MASTERS)[number]['id'];
export const DEFAULT_COLOPHON_MASTER: ColophonMasterId = 'cp01';
export const colophonMasterOf = (id: unknown) => COLOPHON_MASTERS.find(m => m.id === id) ?? COLOPHON_MASTERS[0];
export const colophonMasterClass = (id: unknown): string => {
  const m = colophonMasterOf(id);
  return ' cp-master-' + m.id;
};
/** Numeric recommendations for a 170 × 240 mm reference page.
 *  These are design presets, not statutory publishing requirements.
 *  Never change rights, field visibility, section order or font slots. */
export type ColophonMasterPreset = Required<Pick<ColophonLayout,
  'fontSize' | 'leading' | 'paragraphGap' | 'blockGap' | 'fieldGap' | 'marginTop' | 'marginSide' | 'marginBottom'>>;

const MASTER_PRESETS: Record<ColophonMasterId, ColophonMasterPreset> = {
  cp01: { fontSize: 9, leading: 1.55, paragraphGap: 2, blockGap: 2, fieldGap: .15, marginTop: 20, marginSide: 18, marginBottom: 24 },
  cp02: { fontSize: 9, leading: 1.6, paragraphGap: 2, blockGap: 3, fieldGap: .2, marginTop: 18, marginSide: 20, marginBottom: 20 },
  cp03: { fontSize: 9.5, leading: 1.45, paragraphGap: 2.5, blockGap: 3, fieldGap: .25, marginTop: 25, marginSide: 22, marginBottom: 24 },
  cp04: { fontSize: 9, leading: 1.4, paragraphGap: 1.5, blockGap: 4, fieldGap: .4, marginTop: 24, marginSide: 24, marginBottom: 28 },
  cp05: { fontSize: 9, leading: 1.5, paragraphGap: 1.5, blockGap: 2.5, fieldGap: .2, marginTop: 18, marginSide: 17, marginBottom: 20 },
  cp06: { fontSize: 9.5, leading: 1.65, paragraphGap: 2.5, blockGap: 4, fieldGap: .4, marginTop: 26, marginSide: 25, marginBottom: 27 },
  cp07: { fontSize: 9, leading: 1.5, paragraphGap: 2, blockGap: 3.5, fieldGap: .2, marginTop: 19, marginSide: 18, marginBottom: 21 },
  cp08: { fontSize: 9, leading: 1.45, paragraphGap: 1.5, blockGap: 2.5, fieldGap: .15, marginTop: 18, marginSide: 16, marginBottom: 20 },
};

/** Scale margins to the selected volume's physical page, not to the UI.
 *  Cap large-format expansion; preserve recommended point size and leading.
 *  This runs only when the user explicitly applies the numeric preset. */
export function colophonMasterPreset(id: unknown, trimWidth = 170, trimHeight = 240): ColophonMasterPreset {
  const base = MASTER_PRESETS[colophonMasterOf(id).id];
  const factor = (size: number, reference: number) =>
    Number.isFinite(size) && size > 0 ? Math.min(1.2, size / reference) : 1;
  const sx = factor(trimWidth, 170);
  const sy = factor(trimHeight, 240);
  return {
    ...base,
    marginTop: Math.round(base.marginTop * sy),
    marginSide: Math.round(base.marginSide * sx),
    marginBottom: Math.round(base.marginBottom * sy),
  };
}

/** Compare effective values, including optional gaps on pre-1.1 projects. */
export function matchesColophonMasterPreset(layout: ColophonLayout, preset: ColophonMasterPreset): boolean {
  const actual = { ...layout, blockGap: layout.blockGap ?? layout.paragraphGap, fieldGap: layout.fieldGap ?? .15 };
  return (Object.keys(preset) as (keyof ColophonMasterPreset)[]).every(key => actual[key] === preset[key]);
}

/** Apply just the numeric typography settings. Undo is handled by the editor. */
export function applyColophonMasterPreset(layout: ColophonLayout, preset: ColophonMasterPreset): ColophonLayout {
  return { ...layout, fontSize: preset.fontSize, leading: preset.leading,
    paragraphGap: preset.paragraphGap, blockGap: preset.blockGap, fieldGap: preset.fieldGap,
    marginTop: preset.marginTop, marginSide: preset.marginSide, marginBottom: preset.marginBottom };
}

/** Default typography only; explicit font slots remain authoritative. */
export const colophonMasterFontKind = (id: unknown): 'serif' | 'sans' =>
  ['cp04','cp05','cp07'].includes(colophonMasterOf(id).id) ? 'sans' : 'serif';

export function colophonMasterFamilies(id: unknown, lang: LanguageTag): string[] {
  const kind = colophonMasterFontKind(id);
  const latin = kind === 'sans' ? 'QJ Latin Sans' : 'QJ Latin Serif';
  const cjk = kind === 'sans' ? ['Noto Sans TC','Noto Sans SC'] : ['Noto Serif TC','Noto Serif SC'];
  return [...new Set([latin, ...LANGUAGES[lang].fonts[kind], ...cjk])];
}

/** Reflowable counterpart: no fixed dimensions, positioning or hidden content. */
export const colophonMasterEpubCss = (id: unknown, rules = true, alignment?: ColophonLayout['alignment']): string => {
  const master = colophonMasterOf(id).id;
  const rule = rules ? '1px solid currentColor' : '0';
  const family = colophonMasterFontKind(master) === 'sans' ? 'sans-serif' : 'serif';
  return `
/* Active colophon master: ${master} */
.colophon[class*=" cp-master-"] { writing-mode: horizontal-tb; -epub-writing-mode: horizontal-tb; -webkit-writing-mode: horizontal-tb; text-align: start; font-family: ${family}; font-weight: 400; }
.colophon[class*=" cp-master-"] table { width: 100%; table-layout: fixed; margin: 0; border: 0; }
.colophon[class*=" cp-master-"] th { width: 35%; }
.colophon[class*=" cp-master-"] :is(th,td,p) { white-space: pre-wrap; overflow-wrap: anywhere; vertical-align: top; text-align: start; }
.colophon[class*=" cp-master-"] th { white-space: normal; word-break: keep-all; overflow-wrap: anywhere; }
.colophon > div[lang] { line-break: auto; }
.colophon:lang(zh), .colophon:lang(ja), .colophon > div:lang(zh), .colophon > div:lang(ja) { line-break: strict; }
.colophon[class*=" cp-master-"] td { word-break: normal; min-width: 0; }
.colophon[class*=" cp-master-"] :is(.colophon-catalog,.colophon-rights) > .cp-prose,
.colophon[class*=" cp-master-"]:not(.cp-master-cp03,.cp-master-cp06) td.cp-prose { text-align: justify; text-align-last: start; text-justify: auto; }
.colophon[class*=" cp-master-"] .cp-cip-head { font-weight: bold; }
.colophon:is(.cp-master-cp02,.cp-master-cp06) .cp-cip-head { text-align: center; }
.colophon[class*=" cp-master-"] .colophon-rights p + p { margin-block-start: .45em; }
.colophon[class*=" cp-master-"] > div > * + * { margin-block-start: 1em; }
.colophon[class*=" cp-master-"] > div + div { margin-block-start: 1.5em; padding-block-start: .6em; border-block-start: ${rule}; }
.colophon.cp-master-cp01 th { font-weight: bold; }
.colophon.cp-master-cp01 > div > * + * { border-block-start: ${rule}; padding-block-start: .5em; }
.colophon.cp-master-cp02 th { width: 32%; }
.colophon.cp-master-cp05 th { width: 40%; }
.colophon.cp-master-cp07 th { width: 30%; }
.colophon.cp-master-cp08 th { width: 36%; }
.colophon.cp-master-cp02 > div { border-block: ${rules ? '3px double currentColor' : '0'}; padding-block: .6em; }
.colophon.cp-master-cp02 th { font-weight: bold; }
.colophon:is(.cp-master-cp03,.cp-master-cp04,.cp-master-cp06) :is(table,tbody,tr,th,td) { display: block; width: auto; padding: 0; }
.colophon.cp-master-cp03 :is(th,td), .colophon.cp-master-cp06 :is(th,td) { display: inline; }
.colophon.cp-master-cp03 th { margin-inline-end: .6em; font-weight: bold; }
.colophon:is(.cp-master-cp03,.cp-master-cp04,.cp-master-cp06) tr + tr { margin-block-start: .5em; }
.colophon.cp-master-cp03 .colophon-rights { max-inline-size: 58ch; }
.colophon.cp-master-cp04 th { font-weight: normal; }
.colophon.cp-master-cp05 > div > * + * { padding-block-start: .5em; border-block-start: ${rule}; }
.colophon.cp-master-cp05 th { font-weight: bold; }
.colophon.cp-master-cp06 tr { text-align: ${colophonAlignmentOf(alignment) === 'start' ? 'start' : 'center'}; }
.colophon.cp-master-cp06 th { margin-inline-end: .6em; }
.colophon.cp-master-cp06 th { font-weight: bold; }
.colophon.cp-master-cp06 .colophon-rights { max-inline-size: 56ch; margin-inline: auto; }
.colophon.cp-master-cp07 .colophon-rights { padding-inline-start: .8em; border-inline-start: ${rules ? '2px solid currentColor' : '0'}; }
.colophon.cp-master-cp08 > div + div { margin-block-start: 2em; padding-block-start: 1em; }
`;
};
