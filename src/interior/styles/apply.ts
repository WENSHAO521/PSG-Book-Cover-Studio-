import { isCjk } from '../../core/languages';
import type { ChapterKind, ChapterStyle, InteriorLayout } from '../../core/types';
import { chapterStyleDefaults } from '../../core/interior';
import { presetById } from './registry';
import { resolveSlot, type StyleContext } from './resolver';
import type { PageType, ResolvedSlot } from './types';
import { MASTER } from './types';

/**
 * 把解析結果落到排版上：每一章算一次，結果帶在 PreparedChapter 上，
 * 章首、編首、節標題、次級標題的 HTML 都直接帶自己的樣式 class，量測頁與成品頁一致。
 */
export interface ChapterEs {
  /** 加在 .ip-chead 上的 class（只有舊版沒有對應、或與全書不同的樣式才需要） */
  head?: string;
  /** 加在 .ip-chead 上的 CSS 變數（編首頁位置、對齊） */
  headVars?: string;
  /** 二級標題（##）的 class */
  section?: string;
  /** 三、四級標題的 class */
  subhead?: string;
  /** 本章章首構圖與全書不同時，本章要用的通用章首設定（null＝本章改用母版章首） */
  chapterStyle?: ChapterStyle | null;
  verticalImage?: ChapterStyle;
}

export const pageTypeOf = (kind: ChapterKind, appendix = false): PageType => (appendix ? 'appendix' : kind);

const align = (v: unknown): ChapterStyle['align'] => (v === 'end' ? 'right' : v === 'center' ? 'center' : 'left');

/** 章首樣式 → 通用章首設定；保留原有的圖片、顏色、透明度與獨立頁選擇。 */
export function chapterStyleFromSlot(slot: ResolvedSlot, prev?: ChapterStyle, baseId?: string): ChapterStyle | undefined {
  if (slot.preset === MASTER) return undefined;
  const id = baseId ?? presetById(slot.preset)?.id ?? slot.preset;
  const kindFromImage = { top: 'image-top', bottom: 'image-bottom', side: 'image-side', background: 'background' } as const;
  let kind = presetById(id)?.opening ?? 'center';
  if (kind === 'image-top') kind = kindFromImage[(slot.props.image?.value as keyof typeof kindFromImage) ?? 'top'] ?? 'image-top';
  const base = chapterStyleDefaults(kind);
  const p = slot.props;
  return {
    ...base,
    ...(prev?.kind === kind ? { dedicated: prev.dedicated, imageSize: prev.imageSize } : {}),
    ...(prev?.imageId ? { imageId: prev.imageId } : {}),
    ...(prev?.color ? { color: prev.color } : {}),
    ...(prev ? { opacity: prev.opacity, fit: prev.fit } : {}),
    ...(prev?.parts ? { parts: true } : {}),
    ...(prev?.matter ? { matter: true } : {}),
    align: p.align?.value != null ? align(p.align.value) : base.align,
    top: typeof p.top?.value === 'number' ? p.top.value : base.top,
    rule: p.rule?.off ? false : typeof p.rule?.value === 'boolean' ? p.rule.value : base.rule,
    ...(id === 'CH-11' ? {
      ...(p.imageId?.source !== 'system' && typeof p.imageId?.value === 'string' ? { imageId: p.imageId.value || undefined } : {}),
      ...(p.imageSize?.source !== 'system' && typeof p.imageSize?.value === 'number' ? { imageSize: Math.max(10,Math.min(90,p.imageSize.value)) } : {}),
      ...(p.imageFit?.source !== 'system' && (p.imageFit?.value === 'contain' || p.imageFit?.value === 'cover') ? { fit: p.imageFit.value } : {}),
      ...(p.imageOpacity?.source !== 'system' && typeof p.imageOpacity?.value === 'number' ? { opacity: Math.max(5,Math.min(100,p.imageOpacity.value)) } : {}),
    } : {}),
  };
}

const hasLegacy = (id: string) => !!presetById(id)?.legacy?.length;
const sameStyle = (a: ChapterStyle | undefined | null, b: ChapterStyle | undefined | null) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** 解析一章的樣式。ctx 帶章節 ID、頁面類型與分冊。 */
export function chapterEs(layout: InteriorLayout, ctx: StyleContext, part: boolean, matter = false): ChapterEs {
  const it = { layout, styles: layout.styles };
  const vertical = layout.direction === 'vertical' && (!layout.language || isCjk(layout.language));
  // 自訂樣式用底樣式的版式
  const baseId = (p: string) => presetById(p)?.id ?? layout.styles?.custom?.find((c) => c.id === p)?.base ?? p;
  const out: ChapterEs = {};
  if (part) {
    // 編首頁：明確選了樣式（任何一層）才加 es-part；沒選過的書（系統預設）維持母版自己的編首設計。
    // 舊版 part-* 根節點 class 的權重不夠壓過 3.0 母版，所以舊版設定也改由這裡的元素 class 落實。
    const own = resolveSlot(it, 'part', ctx);
    if (own.preset !== MASTER && own.presetSource !== 'system') {
      out.head = `es-part es-${baseId(own.preset)}`;
      const top = own.props.top?.value;
      const al = own.props.align?.value;
      out.headVars = [typeof top === 'number' ? `--es-top:${top / 100}` : '', typeof al === 'string' ? `--es-align:${al}` : ''].filter(Boolean).join(';');
    }
  } else {
    const own = resolveSlot(it, 'chapter', ctx);
    const id = own.preset === MASTER ? undefined : baseId(own.preset);
    if (id && presetById(id) && (vertical || !hasLegacy(id))) out.head = `es-ch es-${id}`;
    if (id === 'CH-11' && vertical && (!matter || layout.chapterStyle?.matter)) out.verticalImage = verticalImageStyle(own, layout.chapterStyle);
    if (id && vertical) {
      const top = own.props.top?.value;
      const al = own.props.align?.value;
      out.headVars = [typeof top === 'number' ? `--es-top:${top / 100}` : '', typeof al === 'string' ? `--es-align:${al}` : '', own.props.rule?.value === false || own.props.rule?.off ? '--es-rule:0' : '', layout.chapterTitleSize ? `--es-title:${layout.chapterTitleSize}pt` : '', layout.chapterLabelSize ? `--es-label:${layout.chapterLabelSize}pt` : ''].filter(Boolean).join(';');
    }
    // 本章與全書不同：算出本章自己的章首設定
    if (ctx.chapterId || ctx.volumeId || ctx.pageType) {
      const book = resolveSlot(it, 'chapter');
      if (own.preset !== book.preset || JSON.stringify(own.props) !== JSON.stringify(book.props)) {
        const cs = chapterStyleFromSlot(own, layout.chapterStyle, own.preset === MASTER ? undefined : baseId(own.preset));
        if (!sameStyle(cs, layout.chapterStyle)) {
          out.chapterStyle = cs ?? null;
          // 本章改回母版章首：母版章首的版面規則改由標題自己的 class 觸發（全書根節點是通用章首時）
          if (!cs) out.head = [out.head, 'es-master-head'].filter(Boolean).join(' ');
        }
      }
    }
  }
  // 書前書後頁（序、前言、後記、參考文獻…）：通用章首沒有套到這些頁時，才用特殊頁面樣式
  if (matter && !part && !layout.chapterStyle?.matter) {
    if (vertical) { delete out.head; delete out.headVars; }
    const fm = resolveSlot(it, 'matter', ctx);
    if (fm.preset !== MASTER) out.head = [out.head, `es-fm es-${baseId(fm.preset)}`].filter(Boolean).join(' ');
  }
  const sec = resolveSlot(it, 'section', ctx);
  if (sec.preset !== MASTER) out.section = `es-sec es-${baseId(sec.preset)}`;
  const sub = resolveSlot(it, 'subhead', ctx);
  if (sub.preset !== MASTER) out.subhead = `es-sub es-${baseId(sub.preset)}`;
  return out;
}

// Scoped image settings use the existing style property system; legacy values
// are read through legacyBookSlots and never require a schema migration.
export function verticalImageStyle(slot: ResolvedSlot, previous?: ChapterStyle): ChapterStyle {
  const cs = chapterStyleFromSlot(slot, previous, 'CH-11')!;
  const p = slot.props;
  const number = (key: string, fallback: number, min: number, max: number) => {
    const v = p[key]?.value;
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max,v)) : fallback;
  };
  return { ...cs, imageId: typeof p.imageId?.value === 'string' ? p.imageId.value || undefined : undefined,
    imageSize: number('imageSize',40,10,60), opacity: number('imageOpacity',100,5,100),
    fit: p.imageFit?.value === 'cover' ? 'cover' : 'contain', dedicated: true };
}
