import { chapterEs, pageTypeOf } from './styles/apply';
import { chapterRole } from '../core/structure';
import { specialChapterRole, splitOwnNumber } from '../core/interior';
import { parseChapter as parseChapterRaw, figurePlace, figureTrackSpan, figureSpread, type Block, type Run } from './markdown';
import { mathError } from './math';
import { chapterTitle, findImage } from '../core/interior';
import { reprintConflicts } from '../core/edition';
import type { EditionMode, PrintImageSpec } from '../core/types';
import { IMAGE_CLASS_LABEL, imageClass, ppiLevel, requiredPPI, type PpiLevel } from '../core/imageAssets';
import type { Chapter, InteriorImage, InteriorLayout, PageOverlay } from '../core/types';
import { asymmetricGrid, fontStack, modularGrid, usesMasterOpening, type PageSize } from './engine';
import { checkTextFonts } from '../core/fonts';
import { PILOT, artPPI, defaultPlateOf, masterColumnGap, openingArtFrame } from './masters';
import { moduleSpanRect, spreadImageGeometry } from './masters/gridGeometry';
import type { ComposedVolume } from './compose';
import { overlayPPI } from './overlays';
import { chapterStyleFrame, genericOpening } from './chapterStyle';
import { KIND_LABEL } from './styles/registry';
import { resolveSlot } from './styles/resolver';
import { numberingOf } from './styles/numbering';
import { ALT_TITLE_TAIL } from '../core/interior';
import type { PageType, SlotMap, StyleKind } from './styles/types';

export type CheckSeverity = 'error' | 'warning' | 'pass';

export interface InteriorFinding {
  id: string;
  severity: CheckSeverity;
  title: string;
  detail: string;
  /** 相關章節，點選後打開稿件 */
  chapter?: string;
  /** 相關頁面（本冊第幾張，0 起） */
  page?: number;
  /** 稿件裡的位置（字元位移與長度），點選後選取這段文字 */
  offset?: number;
  length?: number;
}

const FIG = /^\s*!\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)\s*(\{[^}]*\})?\s*$/gm;
const HTML_IMG = /<img\s[^>]*src=["']([^"']+)["'][^>]*>/gi;

/** 稿件裡引用的圖片（含寬度百分比）。 */
type FigureRef = { src: string; width: number; spread?: boolean; span?: boolean; tracks?: { start: number; count: number } };
export function figureRefs(md: string): FigureRef[] {
  const out: FigureRef[] = [];
  for (const m of md.matchAll(FIG)) {
    const tracks = figureTrackSpan(m[2]);
    out.push({ src: m[1]!, width: Number(/width\s*=\s*["']?(\d{1,3})%/.exec(m[2] ?? '')?.[1] ?? 100), ...(tracks ? { tracks } : {}), ...(figureSpread(m[2]) ? { spread: true } : {}), ...(figurePlace(m[2]) === 'span' ? { span: true } : {}) });
  }
  for (const m of md.matchAll(HTML_IMG)) out.push({ src: m[1]!, width: Number(/width=["']?(\d{1,3})%/i.exec(m[0])?.[1] ?? 100) });
  return out;
}

/** 圖片在版面上的寬度（毫米），以版心寬乘上指定百分比估算。 */
const printedWidth = (layout: InteriorLayout, size: PageSize, pct: number, tracks?: FigureRef['tracks']) => {
  const text = size.width - layout.marginInner - layout.marginOuter;
  const modular = modularGrid(layout, size);
  const asym = asymmetricGrid(layout, size) ?? modular;
  const span = tracks && modular?.ok ? moduleSpanRect(modular.grid.tracks, tracks) : undefined;
  // Conservative estimate before final placement: use the widest possible flow.
  const flowWidth = asym?.ok ? Math.max(...asym.grid.body.map(frame => frame.width)) : layout.columns === 2 ? (text - masterColumnGap(layout)) / 2 : text;
  const col = span ? Math.max(span.width, flowWidth) : flowWidth;
  return Math.max(10, (col * Math.min(100, Math.max(10, pct))) / 100);
};

export interface InteriorCheckInput {
  /** 本冊章節 */
  chapters: Chapter[];
  volumeId?: string;
  /** 全書章節（找沒用到的圖片） */
  allChapters: Chapter[];
  images: InteriorImage[];
  layout: InteriorLayout;
  size: PageSize;
  result: ComposedVolume | null;
  /** 頁面圖片（獨立放在頁面上的圖） */
  overlays?: PageOverlay[];
  /** 出版模式；文獻再版時檢查有沒有會改動原文的設定 */
  edition?: EditionMode;
  /** 印廠圖片解析度要求；缺省為一般印刷 */
  printSpec?: Partial<PrintImageSpec>;
}

/** 一張圖在書裡的一處用法與印刷解析度 */
export interface ImageUse {
  image: InteriorImage;
  /** 用在哪裡：插圖、章首插畫、章首樣式、頁面圖片 */
  where: 'figure' | 'art' | 'style' | 'overlay';
  /** 印刷寬度（mm） */
  mm: number;
  /** 有效解析度；向量圖為 0 */
  ppi: number;
  /** 依圖片類型要求的最低 ppi；向量圖為 0 */
  need: number;
  level: PpiLevel;
  chapter?: string;
  /** 插圖的寬度百分比，給縮小建議用 */
  pct?: number;
  frame?: { w: number; h: number };
}

/**
 * 印前圖片報告：逐一列出本冊用到的圖片印多大、有效解析度多少、該類圖片要求多少。
 * 向量圖不受解析度限制，只在內嵌點陣圖或含濾鏡時另外提醒（見 image.notes）。
 */
export function imageUses({ chapters, images, layout, size, overlays = [], printSpec, volumeId }: Pick<InteriorCheckInput, 'chapters' | 'images' | 'layout' | 'size' | 'overlays' | 'printSpec' | 'volumeId'>): ImageUse[] {
  const out: ImageUse[] = [];
  const push = (image: InteriorImage, where: ImageUse['where'], mm: number, ppi: number, extra: Partial<ImageUse> = {}) => {
    const need = requiredPPI(image, printSpec);
    const vector = imageClass(image) === 'vector';
    out.push({ image, where, mm, ppi: vector ? 0 : ppi, need, level: vector ? 'ok' : ppiLevel(ppi, need), ...extra });
  };
  for (const c of chapters) {
    const plateSources = new Set(parseChapter(c.md).blocks.flatMap(b=>b.type==='figure'&&b.record?[b.src]:[]));
    for (const ref of figureRefs(c.md)) {
      const img = findImage(images, ref.src);
      if (!img) continue;
      const normal = printedWidth(layout, size, ref.width, ref.tracks);
      const spread = ref.spread && PILOT.spread.includes(layout.template) ? spreadImageGeometry(size.width-layout.marginInner-layout.marginOuter,(size.height-layout.marginTop-layout.marginBottom)*.65,img,Math.min(100,Math.max(10,ref.width))) : undefined;
      const plateWidth = plateSources.has(ref.src) || (ref.span && layout.columns === 2) ? (size.width-layout.marginInner-layout.marginOuter)*Math.min(100,Math.max(10,ref.width))/100 : 0;
      const mm = Math.max(normal,spread?.width ?? 0,plateWidth);
      push(img, 'figure', mm, Math.round(img.width / (mm / 25.4)), { chapter: c.id, pct: ref.width });
    }
  }
  // Resolve the actual scoped artwork; where no volume ID is supplied,
  // conservatively inspect the possible volume overrides rather than miss an asset.
  if (layout.direction === 'vertical') for (const c of chapters) {
    const title = parseChapter(c.md).titleText;
    const special = !splitOwnNumber(title) ? specialChapterRole(title) : undefined;
    const part = chapterRole(c) === 'part';
    const seen = new Set<string>();
    for (const scope of volumeId ? [volumeId] : [undefined, ...Object.keys(layout.styles?.volumes ?? {})]) {
      const cs = chapterEs(layout, { chapterId: c.id, volumeId: scope, pageType: pageTypeOf(c.kind, special === 'appendix') }, part, c.kind !== 'body' || !!special).verticalImage;
      const id = cs && (c.opts?.art || cs.imageId);
      const img = id ? images.find(i => i.id === id) : undefined;
      if (!cs || !img) continue;
      const frame = chapterStyleFrame(cs, { width: size.width-layout.marginInner-layout.marginOuter, height: size.height-layout.marginTop-layout.marginBottom });
      if (!frame) continue;
      const key = JSON.stringify([id,frame,cs.fit]);
      if (seen.has(key)) continue;
      seen.add(key);
      push(img,'style',frame.w,artPPI(img,frame,cs.fit),{frame,chapter:c.id});
    }
  }
  const art = layout.art;
  if (art?.mode === 'custom' && usesMasterOpening(layout) && layout.chapterOpening !== 'inline') {
    const img = art.imageId ? images.find((i) => i.id === art.imageId) : undefined;
    const frame = openingArtFrame(layout.template, size, art.scale);
    if (img && frame) push(img, 'art', frame.w, artPPI(img, frame, art.fit), { frame });
  }
  const cs = genericOpening(layout) ? layout.chapterStyle : undefined;
  if (cs?.imageId) {
    const img = images.find((i) => i.id === cs.imageId);
    const frame = chapterStyleFrame(cs, size);
    if (img && frame) push(img, 'style', frame.w, artPPI(img, frame, cs.fit), { frame });
  }
  for (const o of overlays) {
    if (o.hidden) continue;
    const img = images.find((i) => i.id === o.imageId);
    if (img) push(img, 'overlay', (size.width * o.width) / 100, overlayPPI(o, img, size.width));
  }
  return out;
}

// 品質檢查與出版交付每次打開都要掃全書；各章解析結果與印出文字按內容記住（這裡只讀不改）。
function memo<T>(fn: (md: string) => T, max = 200): (md: string) => T {
  const cache = new Map<string, T>();
  return (md) => {
    const hit = cache.get(md);
    if (hit !== undefined) return hit;
    const v = fn(md);
    if (cache.size >= max) cache.delete(cache.keys().next().value!);
    cache.set(md, v);
    return v;
  };
}
const parseChapter = memo(parseChapterRaw);

/** 內文印前檢查：缺圖、圖片解析度、沒用到的圖片、版心溢出、連續空白頁、排版提示。 */
/** 樣式系統：每個範圍、每類子樣式都解析一次，引用不存在或不相容的樣式要指出在哪一層。 */
export function styleFindings(layout: InteriorLayout, chapters: Pick<Chapter, 'id' | 'md'>[]): InteriorFinding[] {
  const st = layout.styles;
  if (!st) return [];
  const out: InteriorFinding[] = [];
  const kinds = Object.keys(KIND_LABEL) as StyleKind[];
  // 問題只報在設定它的那一層（下層繼承來的不重複報）
  const scopes: { label: string; ctx: Parameters<typeof resolveSlot>[2]; own?: SlotMap; chapter?: string }[] = [
    { label: '全書', ctx: {} },
    ...Object.entries(st.volumes ?? {}).map(([id, own]) => ({ label: '分冊', ctx: { volumeId: id }, own })),
    ...Object.entries(st.pageTypes ?? {}).map(([id, own]) => ({ label: '頁面類型', ctx: { pageType: id as PageType }, own })),
    ...Object.entries(st.chapters ?? {}).map(([id, own]) => ({ label: `「${chapterTitle(chapters.find((c) => c.id === id)?.md ?? '') || '章節'}」`, ctx: { chapterId: id }, own, chapter: id })),
  ];
  const seen = new Set<string>();
  for (const s of scopes) for (const k of kinds) for (const w of s.own && s.own[k]?.preset === undefined ? [] : resolveSlot({ layout, styles: st }, k, s.ctx).warnings) {
    const key = `${s.label}|${k}|${w}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const missing = w.startsWith('引用了不存在');
    out.push({ id: `style-${seen.size}`, severity: missing ? 'error' : 'warning', title: `${KIND_LABEL[k]}樣式${missing ? '不存在' : '不相容'}（${s.label}）`, detail: `${w}${missing ? '請到章節或目錄設計重新選一款樣式。' : ''}`, ...(s.chapter ? { chapter: s.chapter } : {}) });
  }
  return out;
}

/** 這幾類只有全書一層；分冊、頁面類型、章節層的設定不會生效。 */
const BOOK_ONLY_KINDS: StyleKind[] = ['running', 'paragraph', 'character', 'object'];
const NUMBER_TOKEN = /\{(?:n|nn|cn|CN|roman)\}/;

/**
 * 樣式系統的交印前檢查：設定本身合法，但排出來不會是使用者想要的結果。
 * 雙欄目錄欄寬過窄、開了雙語目錄卻沒有任何副語言標題、直排書設了雙欄目錄、
 * 自訂章號格式沒有數字（每章都一樣）、只有全書層的樣式設在分冊或章節。
 */
export function stylePreflight(layout: InteriorLayout, chapters: Pick<Chapter, 'id' | 'md'>[], size: PageSize): InteriorFinding[] {
  const st = layout.styles;
  if (!st) return [];
  const out: InteriorFinding[] = [];
  const it = { layout, styles: st };
  const vertical = layout.direction === 'vertical';
  const textW = size.width - layout.marginInner - layout.marginOuter;
  // 與排版相同的解析範圍：目錄類型（分冊目錄／總目錄）× 全書與各分冊的覆寫
  const volumeIds: (string | undefined)[] = [undefined, ...Object.keys(st.volumes ?? {})];
  let bilingual = false;
  for (const [scope, pageType, label] of [['volume', 'volumeToc', '分冊目錄'], ['set', 'setToc', '總目錄']] as const) {
    let narrow = false, colsVertical = false;
    for (const volumeId of volumeIds) {
      const p = resolveSlot(it, 'toc', { pageType, ...(volumeId ? { volumeId } : {}) }).props;
      if (p.columns?.value === '2') { if (vertical) colsVertical = true; else if (textW / 2 < 55) narrow = true; }
      if (p.bilingual?.value === true) bilingual = true;
    }
    if (colsVertical) out.push({ id: `toc-cols-vertical-${scope}`, severity: 'warning', title: `${label}設為雙欄，但直排書不排雙欄目錄`, detail: '直排書的目錄沿用母版直排設計，雙欄設定不會生效。' });
    if (narrow) out.push({ id: `toc-cols-narrow-${scope}`, severity: 'warning', title: `${label}雙欄太窄`, detail: `每欄只有約 ${Math.round(textW / 2 - 3)} mm，長章名會折成好幾行。雙欄目錄適合版心寬 110 mm 以上的開本，或改回單欄。` });
  }
  if (bilingual) {
    const any = chapters.some((c) => c.md.split('\n').some((l) => /^#{1,3}\s/.test(l) && ALT_TITLE_TAIL.test(l)));
    if (!any) out.push({ id: 'toc-bilingual-empty', severity: 'warning', title: '開了雙語目錄，但沒有任何章節寫副語言標題', detail: '在標題後寫 {= 副語言標題}，例如「# 轉化鏈分析 {= The Delivery Chain}」。不會自動翻譯。' });
    else if (!layout.language2) out.push({ id: 'toc-bilingual-lang2', severity: 'warning', title: '雙語目錄沒有設定副語言', detail: '在「版式」分頁選副語言，目錄標題才會加副語言字樣，副語言標題也會用對的字體與斷行規則。' });
  }
  const scopes: [string, Parameters<typeof resolveSlot>[2]][] = [['全書', {}], ...Object.keys(st.volumes ?? {}).map((id): [string, Parameters<typeof resolveSlot>[2]] => ['分冊', { volumeId: id }]), ...Object.keys(st.chapters ?? {}).map((id): [string, Parameters<typeof resolveSlot>[2]] => [`「${chapterTitle(chapters.find((c) => c.id === id)?.md ?? '') || '章節'}」`, { chapterId: id }])];
  for (const [label, ctx] of scopes) {
    const n = numberingOf(layout, ctx);
    if (n.format === 'custom' && !NUMBER_TOKEN.test(n.pattern)) out.push({ id: `num-pattern-${label}`, severity: 'warning', title: `自訂章號格式沒有數字（${label}）`, detail: `「${n.pattern}」裡沒有 {n}、{cn} 這類代號，每一章都會印成同一個章號。` });
  }
  const misplaced = (m: SlotMap | undefined) => BOOK_ONLY_KINDS.filter((k) => m?.[k]);
  const stray = [...Object.values(st.volumes ?? {}), ...Object.values(st.pageTypes ?? {}), ...Object.values(st.chapters ?? {})].flatMap(misplaced);
  if (stray.length) out.push({ id: 'style-book-only', severity: 'warning', title: `${[...new Set(stray)].map((k) => KIND_LABEL[k]).join('、')}只能設在全書`, detail: '這幾類樣式加在整本書上，分冊或單章的設定不會生效（可能來自匯入的資料）。請在全書層設定。' });
  return out;
}

export function checkInterior({ chapters, allChapters, images, layout, size, result, overlays = [], edition, printSpec, volumeId }: InteriorCheckInput): InteriorFinding[] {
  const out: InteriorFinding[] = [...styleFindings(layout, allChapters ?? chapters), ...stylePreflight(layout, allChapters ?? chapters, size)];
  // 文獻再版：排版不得改動原文文字、標點與編號
  const conflicts = edition === 'reprint' ? reprintConflicts(layout) : [];
  if (conflicts.length) out.push({ id: 'reprint-conflict', severity: 'error', title: '文獻再版模式下有會改動原文的設定', detail: `${conflicts.join('、')}。到「版式」把出版模式重新選為文獻再版，或改成自訂。` });
  const missing: InteriorFinding[] = [];
  const lowRes = new Map<string, InteriorFinding>();
  for (const c of chapters) {
    const title = chapterTitle(c.md) || '未命名章節';
    for (const ref of figureRefs(c.md)) {
      if (!findImage(images, ref.src)) missing.push({ id: `missing-${c.id}-${ref.src}`, severity: 'error', title: `缺圖：${ref.src}`, detail: `「${title}」引用了這張圖，但圖片庫裡沒有同名檔案。到「圖片」上傳，或改正檔名。`, chapter: c.id });
    }
  }
  const uses = imageUses({ chapters, images, layout, size, overlays, printSpec, volumeId });
  for (const u of uses.filter(u => u.where === 'style' && u.chapter && u.level !== 'ok')) out.push({ id: 'vertical-art-ppi-' + u.chapter + '-' + u.image.id, severity: u.level === 'error' ? 'error' : 'warning', title: `章首圖片 ${u.image.name} 約 ${u.ppi} ppi`, detail: `需至少 ${u.need} ppi。請更換圖片或縮小圖片區域。`, chapter:u.chapter });
  const kindName = (img: InteriorImage) => IMAGE_CLASS_LABEL[imageClass(img)];
  for (const u of uses) {
    if (u.where !== 'figure' || u.level === 'ok' || lowRes.has(u.image.id)) continue;
    const img = u.image;
    lowRes.set(img.id, {
      id: `ppi-${img.id}`,
      severity: u.level === 'error' ? 'error' : 'warning',
      title: `${img.name} 約 ${u.ppi} ppi`,
      detail: `${img.width} × ${img.height} 像素印成約 ${Math.round(u.mm)} mm 寬。${kindName(img)}要求 ${u.need} ppi，${u.level === 'error' ? '會明顯模糊' : '近看可能略顯模糊'}；可換大圖或向量圖（SVG），或用 {width=${Math.max(10, Math.floor(((u.pct ?? 100) * u.ppi) / u.need))}%} 縮小。`,
      chapter: u.chapter,
    });
  }
  for (const img of new Set(uses.map((u) => u.image))) {
    for (const note of img.notes ?? []) if (/點陣化/.test(note)) out.push({ id: `raster-risk-${img.id}`, severity: 'warning', title: `${img.name} 列印時可能部分點陣化`, detail: `${note}。如需全向量，請在繪圖軟體把效果展開成一般圖形再匯入。` });
  }
  out.push(...missing, ...lowRes.values());

  // 寫錯的公式（排版時照原文標紅）
  for (const c of chapters) {
    if (!c.md.includes('$')) continue;
    const title = chapterTitle(c.md) || '未命名章節';
    const { blocks, notes, title: titleRuns } = parseChapter(c.md);
    const list: [string, boolean][] = [];
    const scan = (runs: Run[] | null | undefined) => { for (const r of runs ?? []) if (r.math !== undefined) list.push([r.math, false]); };
    // 章名、段落、標題、框題、圖說、表題、表頭、表格內文、表注與注釋裡的行內公式都要檢查
    scan(titleRuns);
    for (const b of blocks) {
      if ('box' in b && b.box?.title) scan(b.box.title);
      if (b.type === 'math') list.push([b.tex, true]);
      else if (b.type === 'parallel') { scan(b.left); scan(b.right); }
      else if (b.type === 'para' || b.type === 'heading') scan(b.runs);
      else if (b.type === 'figure' || b.type === 'diagram') { scan(b.caption); if(b.type==='figure'&&b.record)for(const row of b.record.rows)for(const cell of row)scan(cell); }
      else if (b.type === 'table') {
        scan(b.caption);
        b.head?.forEach(scan);
        b.rows.forEach((row) => row.forEach(scan));
        b.note?.forEach(scan);
      }
    }
    for (const runs of notes.values()) scan(runs);
    for (const [tex, display] of list) {
      const err = mathError(tex, display);
      if (err) out.push({ id: `math-${c.id}-${tex}`, severity: 'error', title: `公式有誤：${tex.length > 30 ? `${tex.slice(0, 30)}…` : tex}`, detail: `「${title}」：${err}。排版時這段會照原文標紅。`, chapter: c.id });
    }
  }

  // 母版章首的自訂插畫：依插畫框的印刷尺寸檢查解析度
  const art = layout.art;
  if (art?.mode === 'custom' && usesMasterOpening(layout) && layout.chapterOpening !== 'inline') {
    const img = art.imageId ? images.find((i) => i.id === art.imageId) : undefined;
    const frame = openingArtFrame(layout.template, size, art.scale);
    if (!img) out.push({ id: 'art-missing', severity: 'warning', title: '章首插畫還沒選圖片', detail: '版式設定的「章首插畫」選了自訂圖片，但沒有選圖或圖片已刪除；文衡保持純文字，其他母版暫時印母版插畫。' });
    else if (frame) {
      const u = uses.find((x) => x.where === 'art');
      if (u && u.level !== 'ok') out.push({ id: 'art-ppi', severity: u.level, title: `章首插畫 ${img.name} 約 ${u.ppi} ppi`, detail: `${img.width} × ${img.height} 像素印成約 ${Math.round(frame.w)} × ${Math.round(frame.h)} mm。${kindName(img)}要求 ${u.need} ppi，請換至少 ${Math.ceil((frame.w / 25.4) * u.need)} 像素寬的圖，或改用向量圖（SVG）。` });
    }
  }

  // 預設圖版（公版名畫）放大後的有效解析度
  if ((art?.mode ?? 'default') === 'default' && usesMasterOpening(layout) && layout.chapterOpening !== 'inline') {
    const plate = defaultPlateOf(layout.template);
    const frame = openingArtFrame(layout.template, size, art?.scale ?? 100);
    if (plate && frame) {
      const ppi = artPPI(plate, frame, 'cover');
      if (ppi < 300) out.push({ id: 'art-museum-ppi', severity: ppi < 150 ? 'error' : 'warning', title: '預設章首圖版的有效解析度不足', detail: `${plate.credit}，目前約 ${ppi} ppi。請縮小圖版或換成更高解析度的自訂圖片。` });
    }
  }

  // 通用章首樣式的圖片
  const cs = genericOpening(layout) ? layout.chapterStyle : undefined;
  if (cs?.imageId) {
    const img = images.find((i) => i.id === cs.imageId);
    const frame = chapterStyleFrame(cs, size);
    if (!img) out.push({ id: 'cs-missing', severity: 'warning', title: '章首樣式的圖片已刪除', detail: '版式設定的「章首樣式」選的圖在圖片庫裡找不到，章首頁先只排章名。' });
    else if (frame) {
      const u = uses.find((x) => x.where === 'style');
      if (u && u.level !== 'ok') out.push({ id: 'cs-ppi', severity: u.level, title: `章首圖片 ${img.name} 約 ${u.ppi} ppi`, detail: `${img.width} × ${img.height} 像素印成約 ${Math.round(frame.w)} × ${Math.round(frame.h)} mm。${kindName(img)}要求 ${u.need} ppi，請換大一點的圖或把圖片框調小。` });
    }
  }
  // 頁面圖片：依頁寬百分比算出印刷寬度
  for (const o of overlays) {
    if (o.hidden) continue;
    const img = images.find((i) => i.id === o.imageId);
    if (!img) { out.push({ id: `ov-missing-${o.id}`, severity: 'warning', title: '頁面圖片的圖已刪除', detail: '版式設定的「頁面圖片」有一張圖在圖片庫裡找不到，這張不會印出。到版式設定換圖或刪除。' }); continue; }
    if (imageClass(img) === 'vector') continue;
    const ppi = overlayPPI(o, img, size.width);
    const need = requiredPPI(img, printSpec);
    const level = ppiLevel(ppi, need);
    const mm = Math.round((size.width * o.width) / 100);
    if (level !== 'ok' && !out.some((f) => f.id === `ov-ppi-${img.id}`)) out.push({ id: `ov-ppi-${img.id}`, severity: level, title: `頁面圖片 ${img.name} 約 ${ppi} ppi`, detail: `${img.width} × ${img.height} 像素印成約 ${mm} mm 寬。${kindName(img)}要求 ${need} ppi，請在版式設定把圖縮小，或換至少 ${Math.ceil((mm / 25.4) * need)} 像素寬的圖。` });
  }
  const used = new Set(allChapters.flatMap((c) => figureRefs(c.md).map((r) => findImage(images, r.src)?.id)).filter(Boolean));
  if (art?.mode === 'custom' && art.imageId) used.add(art.imageId);
  if (layout.partArt?.mode === 'custom' && layout.partArt.imageId) used.add(layout.partArt.imageId);
  for (const u of uses) used.add(u.image.id);
  for (const o of overlays) used.add(o.imageId);
  if (layout.chapterStyle?.imageId) used.add(layout.chapterStyle.imageId);
  for (const c of allChapters) if (c.opts?.art) used.add(c.opts.art);
  const unused = images.filter((i) => !used.has(i.id));
  if (unused.length) {
    out.push({ id: 'unused', severity: 'warning', title: `${unused.length} 張圖片沒有用到`, detail: `${unused.slice(0, 8).map((i) => i.name).join('、')}${unused.length > 8 ? ' 等' : ''}。不影響輸出，但會讓書稿檔變大；確定不用可在「圖片」刪除。` });
  }

  if (result) out.push(...pageFindings(result));
  if (!out.some((f) => f.severity !== 'pass')) out.push({ id: 'ok', severity: 'pass', title: '內文檢查通過', detail: '沒有缺圖、低解析度圖片或溢出的頁面。' });
  return out;
}

/** 只看排版結果的項目：溢出版心的頁、連續空白頁、排版提示。排版完成後另存一份摘要給品質檢查總覽。 */
export function pageFindings(result: ComposedVolume): InteriorFinding[] {
  const out: InteriorFinding[] = [];
    result.pages.forEach((p, i) => {
      if (p.overflow) out.push({ id: `overflow-${i}`, severity: 'error', title: `第 ${p.folio || `#${i + 1}`} 頁內容超出版心`, detail: p.kind==='title'?'扉頁文字超出版心，請調整書名、作者資訊、開本或版心。':p.kind==='opening'?'編章首頁內容超出可用範圍，請檢查標題、圖表、字號及版心。':p.kind==='index'||p.kind==='index-first'?'索引詞條超出版心，請精簡詞條、增加欄寬或改用單欄。':p.kind==='toc'||p.kind==='toc-first'?'目錄條目超出版心，請調整長標題、字號或開本。':'圖或表太大放不進一頁。縮小圖片寬度、拆開表格，或調整版心。', page: i, chapter: p.chapter });
    });
    let run = 0;
    result.pages.forEach((p, i) => {
      run = p.kind === 'blank' ? run + 1 : 0;
      if (run === 2) out.push({ id: `blank-${i}`, severity: 'warning', title: `連續空白頁（#${i}–#${i + 1}）`, detail: '通常是章首必須在右頁、加上前一章剛好結束在右頁造成。可關閉「每章從右頁開始」或調整前一章。', page: i });
    });
    // 缺圖已在上面逐張列出
    for (const [i, w] of result.warnings.entries()) if (!w.includes('還沒上傳')) out.push({ id: `warn-${i}`, severity: 'warning', title: '排版提示', detail: w });
  return out;
}

/** 印出來的文字：章名、段落、標題、表格、圖說與注釋；公式、圖檔名、錨點、索引鍵等不印的資料不算。 */
const visibleText = memo(visibleTextRaw);
function visibleTextRaw(md: string): string {
  const { titleText, blocks, notes } = parseChapter(md);
  const runs = (list: Run[] | undefined) => (list ?? []).map((r) => (r.math !== undefined || r.code ? '' : r.wari !== undefined ? r.wari : r.t)).join('');
  const block = (b: Block): string => {
    switch (b.type) {
      case 'para': return runs(b.runs) + runs(b.box?.first ? b.box.title : undefined);
      case 'heading': return runs(b.runs);
      case 'table': return [b.caption, ...(b.head ?? []), ...b.rows.flat(), ...(b.note ?? [])].map(runs).join('');
      case 'figure': return runs(b.caption) + (b.record?.rows.flat().map(runs).join('') ?? '');
      case 'diagram': return runs(b.caption);
      case 'parallel': return runs(b.left) + runs(b.right);
      default: return '';
    }
  };
  return [titleText, ...blocks.map(block), ...[...notes.values()].map(runs)].join('');
}

/** 找缺字在原稿的位置時，先遮掉不印的部分（公式、程式碼、標籤、圖檔路徑、屬性、注碼與文獻鍵、索引的隱藏詞）。 */
const GLYPH_MASK = /\$\$[\s\S]*?\$\$|\$[^$\n]+\$|```[\s\S]*?```|`[^`\n]*`|<[^>\n]+>|\]\([^)\n]*\)|\{[^}\n]*\}|\[\^[^\]\n]*\]|\[@[^\]\n]*\]|\|[^\]\n]*\]\]/g;

/**
 * 正文缺字：正文字族堆疊（含西文與日韓、阿拉伯等補充字族）都沒有字形、而且會印出來的字。
 * 這些字在畫面與 PDF 上會改用電腦裡的系統字型，換一台電腦可能變成方塊。
 * 需要瀏覽器的字型清單（document.fonts），清單還沒載入或在測試環境傳空清單時不檢查。
 */
export function glyphFindings(chapters: Chapter[], layout: InteriorLayout, fonts: Iterable<FontFace>): InteriorFinding[] {
  const faces = [...fonts];
  if (!faces.length) return [];
  const families = fontStack(layout.bodyFont, layout);
  const out: InteriorFinding[] = [];
  // 缺字只看字型宣告（不看載入狀態）；章節沒改、字族與字型清單相同就沿用上次結果
  const memoKey = families.join(',') + '|' + faces.length;
  for (const c of chapters) {
    const memo = glyphMemo.get(c);
    if (memo && memo.key === memoKey) {
      if (memo.finding) out.push(memo.finding);
      continue;
    }
    const before = out.length;
    glyphOne(c, families, faces, out);
    glyphMemo.set(c, { key: memoKey, finding: out.length > before ? out[out.length - 1]! : null });
  }
  return out;
}

const glyphMemo = new WeakMap<Chapter, { key: string; finding: InteriorFinding | null }>();

function glyphOne(c: Chapter, families: string[], faces: FontFace[], out: InteriorFinding[]) {
  const report = { notLoaded: new Set<string>(), uncovered: new Set<string>() };
  checkTextFonts(faces, families, 400, 'normal', visibleText(c.md), report);
  const text = c.md.replace(GLYPH_MASK, (m) => ' '.repeat(m.length));
  if (!report.uncovered.size) return;
  const chars = [...report.uncovered];
  const first = Math.min(...chars.map((ch) => text.indexOf(ch)).filter((i) => i >= 0));
  const title = chapterTitle(c.md) || '未命名章節';
  out.push({
    id: `glyph-${c.id}`,
    severity: 'warning',
    title: `「${title}」有 ${chars.length} 個字沒有對應字型`,
    detail: `「${chars.slice(0, 12).join(' ')}${chars.length > 12 ? ' …' : ''}」不在本站提供的字型裡，畫面與 PDF 會改用電腦的系統字型，字形與粗細會和前後文不同，換電腦可能顯示成方塊。可改用通行字形，或以圖片排入。點標題跳到第一處。`,
    chapter: c.id,
    ...(Number.isFinite(first) ? { offset: first, length: [...chars].find((ch) => text.indexOf(ch) === first)?.length ?? 1 } : {}),
  });
}

/** 把缺字項目併入檢查結果；有缺字時拿掉「內文檢查通過」。 */
export function withGlyphs(findings: InteriorFinding[], glyphs: InteriorFinding[]): InteriorFinding[] {
  if (!glyphs.length) return findings;
  const rest = findings.filter((f) => f.id !== 'ok');
  const errors = rest.filter((f) => f.severity === 'error');
  return [...errors, ...glyphs, ...rest.filter((f) => f.severity !== 'error')];
}
