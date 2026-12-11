import type { InteriorLayout } from '../core/types';

/**
 * 正文配色：每款模板保留自己的版式，只換主色（章號、節號、注號、方框標籤、線條）、淺色底與色塊。
 * - 預設色：中國傳統色、學術沉穩、現代明亮三組，另有黑白單色。
 * - 漸變：預設兩色組合，或自訂起訖兩色；漸變只用在色塊（章號底、豎條、圓點、膠囊、重點框邊線、章題線），
 *   文字仍用起始色，避免細字印出深淺不一。
 * - 自訂：任意主色（#rrggbb），可再加一個漸變終色。
 * 各款 template.css 用自己的變數名（國標政經 --red、人文書卷 --zhu…），這裡對應到統一的主色／淺色底；
 * bookVars() 以行內樣式覆寫，優先於 template.css 的預設值。淺色底由主色混白算出。
 */
export type PaletteGroup = 'default' | 'chinese' | 'academic' | 'modern' | 'mono' | 'gradient';
export interface Palette {
  id: string;
  name: string;
  group: PaletteGroup;
  /** 主色；undefined 是模板原色 */
  accent?: string;
  /** 漸變終色 */
  accent2?: string;
  /** 淺色底（方框、色塊）；未填就由主色混白 */
  tint?: string;
  tint2?: string;
  note?: string;
}

export const PALETTE_GROUPS: { id: PaletteGroup; name: string }[] = [
  { id: 'default', name: '原色' },
  { id: 'chinese', name: '傳統色' },
  { id: 'academic', name: '學術沉穩' },
  { id: 'modern', name: '現代明亮' },
  { id: 'mono', name: '單色' },
  { id: 'gradient', name: '漸變' },
];

const P = (group: PaletteGroup, id: string, name: string, accent: string, accent2?: string, note?: string): Palette =>
  ({ id, name, group, accent, ...(accent2 ? { accent2 } : {}), ...(note ? { note } : {}) });

export const PALETTES: Palette[] = [
  { id: 'default', name: '模板原色', group: 'default', note: '這款模板設計時的配色' },
  // 中國傳統色
  P('chinese', 'cinnabar', '朱紅', '#a8261f'),
  P('chinese', 'rouge', '胭脂', '#9d2933'),
  P('chinese', 'ochre', '赭石', '#8a5424'),
  P('chinese', 'turmeric', '薑黃', '#b07c1f'),
  P('chinese', 'bamboo', '竹青', '#3f7a5e'),
  P('chinese', 'forest', '墨綠', '#2a5a43'),
  P('chinese', 'dai', '黛藍', '#2e4e6e'),
  P('chinese', 'indigo', '藏青', '#1f3a68'),
  P('chinese', 'plum', '紫棠', '#5e3b66'),
  P('chinese', 'ink', '玄青', '#2b2d3a'),
  // 學術沉穩
  P('academic', 'oxford', '牛津藍', '#14315a'),
  P('academic', 'cambridge', '劍橋綠', '#4f7f68'),
  P('academic', 'burgundy', '酒紅', '#6d1f2c'),
  P('academic', 'navy', '海軍藍', '#1e3a5f'),
  P('academic', 'olive', '橄欖', '#5b5a2e'),
  P('academic', 'slate', '岩灰', '#475569'),
  // 現代明亮
  P('modern', 'coral', '珊瑚橘', '#d0573b'),
  P('modern', 'teal', '青綠', '#0f7c7a'),
  P('modern', 'royal', '寶藍', '#2450b8'),
  P('modern', 'violet', '紫羅蘭', '#6b46c1'),
  P('modern', 'magenta', '洋紅', '#b5246b'),
  P('modern', 'amber', '琥珀', '#c77d0a'),
  // 單色
  { id: 'mono', name: '黑白單色', group: 'mono', accent: '#262626', tint: '#f1f1f1', tint2: '#e6e6e6', note: '只用黑色印刷，省一色的印製成本' },
  // 漸變
  P('gradient', 'g-sunset', '朱紅→琥珀', '#a8261f', '#d08a1e'),
  P('gradient', 'g-sea', '藏青→青綠', '#1f3a68', '#0f8a86'),
  P('gradient', 'g-forest', '墨綠→竹青', '#1f4a36', '#5f9a6e'),
  P('gradient', 'g-dusk', '紫棠→胭脂', '#4b2f63', '#b0384a'),
  P('gradient', 'g-royal', '寶藍→紫羅蘭', '#1f4fb0', '#7a4bc8'),
  P('gradient', 'g-ink', '玄青→岩灰', '#1c1d26', '#7a8394'),
];

/** 各款 template.css 裡的主色與淺色底變數 */
const VARS: Record<string, { accent: string[]; tint?: string; tint2?: string }> = {
  'psg-cn-gb': { accent: ['--red'], tint: '--rice', tint2: '--rice2' },
  'psg-tw-wenku': { accent: ['--zhu'], tint: '--paper2' },
  'psg-jp-bunko': { accent: ['--ai'] },
  'psg-kr-essay': { accent: ['--slate'], tint: '--mist', tint2: '--mist2' },
  'psg-uk-penguin': { accent: ['--rust'] },
  'psg-us-chicago': { accent: ['--navy'], tint: '--sky' },
  'psg-de-bauhaus': { accent: ['--rot'] },
  'psg-fr-gallimard': { accent: ['--rouge'] },
  'psg-ch-swiss': { accent: ['--rot'] },
  'psg-se-nordic': { accent: ['--salvia'], tint: '--mint', tint2: '--mint2' },
  'psg-cn-songya': { accent: ['--song'], tint: '--qing', tint2: '--qing2' },
  'psg-cn-guji': { accent: ['--zhu'] },
  'psg-cn-yian': { accent: ['--zhe'], tint: '--jian', tint2: '--jian2' },
};

export const isHexColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
export const paletteOf = (id: string | undefined): Palette | undefined => PALETTES.find((p) => p.id === id);
export const isPaletteId = (id: unknown): id is string => typeof id === 'string' && PALETTES.some((p) => p.id === id);

type PaletteLayout = Pick<InteriorLayout, 'template' | 'palette' | 'accentColor' | 'accentColor2'>;

/** 這本書實際用的主色與漸變終色；模板原色時 accent 為 undefined */
export function resolvedPalette(layout: Partial<PaletteLayout>): { accent?: string; accent2?: string; tint?: string; tint2?: string } {
  if (isHexColor(layout.accentColor)) return { accent: layout.accentColor, ...(isHexColor(layout.accentColor2) ? { accent2: layout.accentColor2 } : {}) };
  const p = paletteOf(layout.palette);
  if (!p?.accent) return {};
  return { accent: p.accent, ...(p.accent2 ? { accent2: p.accent2 } : {}), ...(p.tint ? { tint: p.tint } : {}), ...(p.tint2 ? { tint2: p.tint2 } : {}) };
}

const mix = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, white)`;

/** 這本書選的配色要覆寫的 CSS 變數（模板原色時是空的） */
export function paletteVars(layout: PaletteLayout): Record<string, string> {
  const p = resolvedPalette(layout);
  const v = VARS[layout.template];
  if (!p.accent || !v) return {};
  const out: Record<string, string> = { '--accent': p.accent };
  for (const name of v.accent) out[name] = p.accent;
  if (v.tint) out[v.tint] = p.tint ?? mix(p.accent, 7);
  if (v.tint2) out[v.tint2] = p.tint2 ?? mix(p.accent, 12);
  if (p.accent2) {
    out['--accent2'] = p.accent2;
    out['--accent-fill'] = `linear-gradient(135deg, ${p.accent}, ${p.accent2})`;
  }
  return out;
}

/** 有漸變時加在 .ip-book 上的 class（章題線、重點框邊線改用漸變） */
export const paletteClass = (layout: PaletteLayout): string => (resolvedPalette(layout).accent2 && VARS[layout.template] ? 'has-accent-fill' : '');

/** 這本書的主色（EPUB 用）；模板原色時 undefined */
export const paletteAccent = (layout: Partial<PaletteLayout>): string | undefined => resolvedPalette(layout).accent;
