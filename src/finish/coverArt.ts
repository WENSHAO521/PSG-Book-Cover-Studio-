import { geometry } from '../core/geometry';
import type { PanelBox } from '../core/geometry';
import type { Spec } from '../core/types';
import type { PsdDocument, PsdGuide, PsdLayer } from './psd';

/**
 * 外來封面檔（PSD、PNG、JPG）與這本書的展開面怎麼對：判斷是整張展開面還是只有封面、有沒有出血與勒口，
 * 再切出封面、書脊、封底與勒口給成品樣張用。只用在成品樣張，不改書稿，也不進交印檔。
 */

export type ArtLayout = 'spread' | 'noflaps' | 'front';
export const ART_LAYOUTS: { id: ArtLayout; label: string }[] = [
  { id: 'spread', label: '整張展開面' },
  { id: 'noflaps', label: '展開面（沒有勒口）' },
  { id: 'front', label: '只有封面' },
];

export interface ArtFit {
  layout: ArtLayout;
  /** 檔案四周含出血 */
  bleed: boolean;
}

/** 某種對法應有的尺寸（毫米）。 */
export function artSize(spec: Spec, fit: ArtFit): { width: number; height: number } {
  const g = geometry(spec, 'digital');
  const flaps = fit.layout === 'spread' ? g.trim.width : 2 * spec.trimWidth + spec.spine;
  const width = fit.layout === 'front' ? spec.trimWidth : flaps;
  const b = fit.bleed ? 2 * spec.bleed : 0;
  return { width: width + b, height: spec.trimHeight + b };
}

/** 比例差多少（0 為完全相符）。 */
export const artMismatch = (spec: Spec, fit: ArtFit, w: number, h: number): number => {
  const s = artSize(spec, fit);
  return Math.abs(Math.log((w / h) / (s.width / s.height)));
};

/** 依長寬比猜檔案是哪一種；有解析度時再用實際尺寸分辨含不含出血。 */
export function guessFit(spec: Spec, w: number, h: number, ppi: number | null): ArtFit {
  const flaps = geometry(spec, 'digital').panels.length > 3;
  const options: ArtFit[] = (['spread', ...(flaps ? ['noflaps' as const] : []), 'front'] as ArtLayout[]).flatMap((layout) => [{ layout, bleed: true }, { layout, bleed: false }]);
  const score = (f: ArtFit) => {
    const mm = ppi ? Math.abs(Math.log((h / ppi) * 25.4 / artSize(spec, f).height)) : 0;
    // 解析度常常沒設好（72），差太多時不採信
    return artMismatch(spec, f, w, h) + (mm < 0.1 ? mm : 0);
  };
  return options.reduce((a, b) => (score(b) < score(a) - 1e-9 ? b : a));
}

export interface Zone { x: number; y: number; w: number; h: number }
export type ZoneKey = PanelBox['key'];

/**
 * 各面在檔案裡的範圍（像素）。以高度換算比例；寬度對不上時，展開面以書脊中線對齊，只有封面時置中。
 * 範圍可能超出檔案，超出的部分由呼叫端補底色。
 */
export function artZones(spec: Spec, fit: ArtFit, w: number, h: number): Partial<Record<ZoneKey, Zone>> {
  const size = artSize(spec, fit);
  const k = h / size.height;
  const b = fit.bleed ? spec.bleed : 0;
  const y = b * k, zh = spec.trimHeight * k;
  if (fit.layout === 'front') return { front: { x: (w - spec.trimWidth * k) / 2, y, w: spec.trimWidth * k, h: zh } };
  const g = geometry(spec, 'digital');
  const use = g.panels.filter((p) => fit.layout === 'spread' || !p.key.endsWith('Flap'));
  const spine = g.panels.find((p) => p.key === 'spine')!;
  const x0 = use[0]!.x, mid = spine.x + spine.width / 2;
  // 寬度相符時直接照位置切；差太多（超過 1%）才改用書脊中線對齊
  const off = Math.abs(w / k - size.width) / size.width <= 0.01 ? 0 : w / 2 - (mid - x0 + b) * k;
  const kx = off === 0 ? w / size.width : k;
  return Object.fromEntries(use.map((p) => [p.key, { x: off + (p.x - x0 + b) * kx, y, w: p.width * kx, h: zh }]));
}

// ---------- 模板 ----------

export const TEMPLATE_PPI = [150, 300, 400] as const;
/** 模板參考圖層群組的名稱；匯入時用它提醒還沒隱藏。 */
export const GUIDE_GROUP = '參考（存檔前請隱藏）';
const ART_LAYER = '設計稿請放在這裡';
/** 參考色塊半透明，疊在設計稿上面也看得到底下 */
const TINT = 0.4;

const COLORS: Record<ZoneKey, [number, number, number]> = {
  front: [120, 190, 150], back: [130, 160, 215], spine: [235, 170, 70], frontFlap: [215, 130, 165], backFlap: [170, 140, 215],
};

interface TemplateInput {
  /** 畫一小塊文字，回傳 RGBA；沒有畫布的環境可以不給 */
  label?: (lines: string[], width: number, height: number, vertical: boolean) => Uint8ClampedArray | null;
}

interface Sheet {
  width: number;
  height: number;
  guides: PsdGuide[];
  zones: { name: string; color: [number, number, number]; left: number; top: number; width: number; height: number; lines: string[]; vertical?: boolean }[];
}

/** 封面模板的版面：含出血的整張展開面，參考線標出裁切線、摺線與安全區。 */
export function coverSheet(spec: Spec, ppi: number): Sheet {
  const g = geometry(spec, 'print');
  const px = (mm: number) => Math.round((mm * ppi) / 25.4);
  const b = g.bleed;
  const width = px(g.page.width), height = px(g.page.height);
  const safe = (key: ZoneKey, w: number) => (key === 'spine' ? 0 : Math.min(key.endsWith('Flap') ? 8 : 10, w / 4));
  const guides: PsdGuide[] = [b, b + g.trim.height, b + 10, b + g.trim.height - 10].map((mm) => ({ at: px(mm), vertical: false }));
  for (const p of g.panels) {
    guides.push({ at: px(b + p.x), vertical: true });
    const s = safe(p.key, p.width);
    if (s) guides.push({ at: px(b + p.x + s), vertical: true }, { at: px(b + p.x + p.width - s), vertical: true });
  }
  guides.push({ at: px(b + g.trim.width), vertical: true });
  if (g.hinge !== undefined) { const s = g.panels.find((p) => p.key === 'spine')!; guides.push({ at: px(b + s.x - g.hinge), vertical: true }, { at: px(b + s.x + s.width + g.hinge), vertical: true }); }
  const zones = g.panels.map((p, i) => {
    // 最外側的面連出血一起上色
    const x0 = i === 0 ? 0 : px(b + p.x), x1 = i === g.panels.length - 1 ? width : px(b + p.x + p.width);
    return { name: p.label, color: COLORS[p.key], left: x0, top: 0, width: x1 - x0, height, lines: [p.label, `${p.width} × ${g.trim.height} mm`], vertical: p.key === 'spine' };
  });
  return { width, height, guides, zones };
}

/** 內頁模板的版面：單頁含出血，參考線標出裁切線與版心。left 為左頁（裝訂邊在右）。 */
export function pageSheet(page: { width: number; height: number; bleed: number; top: number; bottom: number; inner: number; outer: number }, left: boolean, ppi: number): Sheet {
  const px = (mm: number) => Math.round((mm * ppi) / 25.4);
  const { bleed: b } = page;
  const width = px(page.width + 2 * b), height = px(page.height + 2 * b);
  const l = left ? page.outer : page.inner, r = left ? page.inner : page.outer;
  const guides: PsdGuide[] = [
    ...[b, b + page.height, b + page.top, b + page.height - page.bottom].map((mm) => ({ at: px(mm), vertical: false })),
    ...[b, b + page.width, b + l, b + page.width - r].map((mm) => ({ at: px(mm), vertical: true })),
  ];
  const x = px(b + l), y = px(b + page.top);
  return {
    width, height, guides,
    zones: [
      { name: '頁邊與出血', color: [190, 190, 190], left: 0, top: 0, width, height, lines: [] },
      { name: '版心', color: [120, 190, 150], left: x, top: y, width: px(b + page.width - r) - x, height: px(b + page.height - page.bottom) - y, lines: [left ? '左頁版心（裝訂邊在右）' : '右頁版心（裝訂邊在左）', `頁面 ${page.width} × ${page.height} mm`] },
    ],
  };
}

/** 版面 → PSD 文件：白底、參考群組、給設計稿的空白圖層，加上合併影像。 */
export function templateDocument(sheet: Sheet, ppi: number, { label }: TemplateInput = {}): PsdDocument {
  const { width, height } = sheet;
  const composite = new Uint8ClampedArray(width * height * 4).fill(255);
  const layers: PsdLayer[] = [];
  const paint = (left: number, top: number, w: number, h: number, at: (x: number, y: number) => [number, number, number, number]) => {
    for (let y = Math.max(0, top); y < Math.min(height, top + h); y++) for (let x = Math.max(0, left); x < Math.min(width, left + w); x++) {
      const o = (y * width + x) * 4, [r, g, b, a] = at(x - left, y - top);
      composite[o] = composite[o]! + (r - composite[o]!) * a;
      composite[o + 1] = composite[o + 1]! + (g - composite[o + 1]!) * a;
      composite[o + 2] = composite[o + 2]! + (b - composite[o + 2]!) * a;
    }
  };
  const texts: PsdLayer[] = [];
  for (const z of sheet.zones) {
    layers.push({ name: z.name, left: z.left, top: z.top, width: z.width, height: z.height, solid: z.color, opacity: TINT });
    paint(z.left, z.top, z.width, z.height, () => [...z.color, TINT]);
    // 文字放在每一面的上方三分之一，書脊直放
    const w = Math.min(z.width, z.vertical ? z.width : Math.round(ppi * 2.6)), h = Math.min(z.height, Math.round(ppi * (z.vertical ? 2.6 : 0.8)));
    const rgba = z.lines.length && w > 8 ? label?.(z.lines, w, h, !!z.vertical) : null;
    if (!rgba) continue;
    const left = z.left + Math.round((z.width - w) / 2), top = z.top + Math.round(z.height * 0.3);
    texts.push({ name: `${z.name} 標示`, left, top, width: w, height: h, rgba });
    paint(left, top, w, h, (x, y) => { const o = (y * w + x) * 4; return [rgba[o]!, rgba[o + 1]!, rgba[o + 2]!, rgba[o + 3]! / 255]; });
  }
  return {
    width, height, ppi, guides: sheet.guides, composite,
    layers: [
      { name: '白底', left: 0, top: 0, width, height, solid: [255, 255, 255] },
      { name: ART_LAYER, left: 0, top: 0, width: 0, height: 0 },
      { name: GUIDE_GROUP, layers: [...layers, ...texts] },
    ],
  };
}

/** 內頁圖要裁掉的出血：比例比較像「頁面加出血」時裁掉四周，否則整張當成成品頁面。 */
export function pageCrop(page: { width: number; height: number; bleed: number }, w: number, h: number): Zone {
  const off = (b: number) => Math.abs(Math.log((w / h) / ((page.width + 2 * b) / (page.height + 2 * b))));
  if (!page.bleed || off(0) <= off(page.bleed)) return { x: 0, y: 0, w, h };
  const kx = w / (page.width + 2 * page.bleed), ky = h / (page.height + 2 * page.bleed);
  return { x: page.bleed * kx, y: page.bleed * ky, w: page.width * kx, h: page.height * ky };
}
