import { isCjk } from '../../core/languages';
import type { Interior, InteriorLayout } from '../../core/types';
import { KIND_PROPS, legacyPreset, presetById } from './registry';
import type { CustomStylePreset, EditorialStyles, PageType, PropState, PropValue, ResolvedProp, ResolvedSlot, SlotMap, SlotSetting, Source, StyleKind } from './types';
import { MASTER } from './types';

/**
 * 唯一的樣式解析器。預覽、量測分頁、HTML 與 PDF 都經由 bookClass／bookVars 讀它的結果，
 * 不在各元件或輸出模組各自解析。
 */

export interface StyleContext {
  volumeId?: string;
  pageType?: PageType;
  chapterId?: string;
  /** 特定段落或物件的局部覆寫 */
  local?: SlotMap;
}

/** 系統預設樣式：編首頁沿用一直以來的置中版式（PART-01），其他類用母版自己的設計。 */
const SYSTEM_PRESET: Partial<Record<StyleKind, string>> = { part: 'PART-01' };

/**
 * 舊書稿的設定（partStyle、chapterStyle.kind）視為「全書」層的選擇，原欄位不刪不改：
 * 重複讀檔不會重複轉換，舊版網站打開也照樣能用。
 */
export function legacyBookSlots(layout: Pick<InteriorLayout, 'partStyle' | 'chapterStyle'>): SlotMap {
  const out: SlotMap = {};
  if (layout.partStyle === 'auto') out.part = { preset: MASTER };
  else if (layout.partStyle) out.part = { preset: legacyPreset('partStyle', layout.partStyle) ?? 'PART-01' };
  const cs = layout.chapterStyle;
  if (cs) {
    const id = legacyPreset('chapterStyle.kind', cs.kind);
    if (id) {
      const props: Record<string, PropState> = { align: { m: 'set', v: cs.align === 'left' ? 'start' : cs.align === 'right' ? 'end' : 'center' }, top: { m: 'set', v: cs.top }, rule: cs.rule ? { m: 'set', v: true } : { m: 'off' } };
      const image = { 'image-top': 'top', 'image-bottom': 'bottom', 'image-side': 'side', background: 'background' }[cs.kind as string];
      if (image) {
        props.image = { m: 'set', v: image };
        if (cs.imageId) props.imageId = { m: 'set', v: cs.imageId };
        props.imageSize = { m: 'set', v: cs.imageSize };
        props.imageFit = { m: 'set', v: cs.fit };
        props.imageOpacity = { m: 'set', v: cs.opacity };
      }
      out.chapter = { preset: id, props };
    }
  }
  return out;
}

const merge = (a: SlotMap | undefined, b: SlotMap | undefined): SlotMap | undefined => {
  if (!a) return b;
  if (!b) return a;
  const out: SlotMap = { ...a };
  for (const [k, v] of Object.entries(b) as [StyleKind, SlotSetting][]) {
    const prev = out[k];
    out[k] = { ...(prev ?? {}), ...(v.preset !== undefined ? { preset: v.preset } : {}), props: { ...(prev?.props ?? {}), ...(v.props ?? {}) } };
  }
  return out;
};

const customOf = (styles: EditorialStyles | undefined, id: string): CustomStylePreset | undefined => styles?.custom?.find((c) => c.id === id);

/** 解析一個槽：回傳實際樣式、每個屬性的值與來源、相容性警告。 */
export function resolveSlot(interior: Pick<Interior, 'layout'> & { styles?: EditorialStyles }, kind: StyleKind, ctx: StyleContext = {}): ResolvedSlot {
  const { layout, styles } = interior;
  const layers: [Source, SlotMap | undefined][] = [
    ['book', merge(legacyBookSlots(layout), styles?.book)],
    ['volume', ctx.volumeId ? styles?.volumes?.[ctx.volumeId] : undefined],
    ['pageType', ctx.pageType ? styles?.pageTypes?.[ctx.pageType] : undefined],
    ['chapter', ctx.chapterId ? styles?.chapters?.[ctx.chapterId] : undefined],
    ['local', ctx.local],
  ];
  const warnings: string[] = [];
  let preset = SYSTEM_PRESET[kind] ?? MASTER;
  let presetSource: Source = SYSTEM_PRESET[kind] ? 'system' : 'master';
  for (const [source, map] of layers) {
    const p = map?.[kind]?.preset;
    if (p !== undefined) { preset = p; presetSource = source; }
  }

  // 自訂樣式 → 底樣式＋自訂屬性
  const custom = preset !== MASTER ? customOf(styles, preset) : undefined;
  let baseId = custom ? custom.base : preset;
  if (custom && custom.kind !== kind) { warnings.push(`自訂樣式「${custom.name}」不是${kind}類，已改用母版設計。`); baseId = MASTER; }
  const def = baseId === MASTER ? undefined : presetById(baseId);
  if (baseId !== MASTER && (!def || def.kind !== kind)) {
    warnings.push(`引用了不存在的樣式 ${preset}，已改用母版設計。`);
    baseId = MASTER;
  } else if (def?.limits?.vertical && layout.direction === 'vertical' && (!layout.language || isCjk(layout.language))) {
    warnings.push(`${def.id} ${def.name['zh-Hant']}：${def.limits.vertical}。`);
    baseId = MASTER;
  }
  const finalPreset = baseId === MASTER ? MASTER : custom && baseId === custom.base ? custom.id : baseId;

  // 屬性：系統預設 → 樣式預設 → 自訂樣式 → 各層覆寫
  const schema = KIND_PROPS[kind] ?? {};
  const props: Record<string, ResolvedProp> = {};
  const baseline = (key: string): ResolvedProp => {
    const fromPreset = baseId !== MASTER ? presetById(baseId)?.defaults[key] : undefined;
    const fromCustom = custom && baseId === custom.base ? custom.props[key] : undefined;
    if (fromCustom !== undefined) return { value: fromCustom, source: presetSource };
    if (fromPreset !== undefined) return { value: fromPreset, source: presetSource };
    const sys = schema[key]?.default;
    return { value: sys ?? null, source: 'system' };
  };
  const keys = new Set<string>(Object.keys(schema));
  for (const [, map] of layers) for (const k of Object.keys(map?.[kind]?.props ?? {})) keys.add(k);
  for (const key of keys) {
    let r = baseline(key);
    for (const [source, map] of layers) {
      const st = map?.[kind]?.props?.[key];
      if (!st) continue;
      if (st.m === 'set') r = { value: clampProp(kind, key, st.v), source };
      else if (st.m === 'off') r = { value: null, source, off: true };
      else r = { ...baseline(key), source: 'master' };
    }
    props[key] = r;
  }
  return { kind, preset: finalPreset, presetSource, props, warnings };
}

/** 屬性值夾在定義的範圍內；未定義的屬性原樣保留（自訂樣式匯入時可能帶新屬性）。 */
export function clampProp(kind: StyleKind, key: string, v: PropValue): PropValue {
  const d = KIND_PROPS[kind]?.[key];
  if (!d) return v;
  switch (d.type) {
    case 'number': return typeof v === 'number' && Number.isFinite(v) ? Math.min(d.max, Math.max(d.min, v)) : d.default;
    case 'enum': return typeof v === 'string' && d.options.includes(v) ? v : d.default;
    case 'bool': return typeof v === 'boolean' ? v : d.default;
    case 'color': return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d.default;
    case 'text': return typeof v === 'string' ? v.slice(0, 200) : d.default;
  }
}

/** 全書層的解析結果（書本根節點上的 class 用）。 */
export function resolveBookStyles(interior: Pick<Interior, 'layout'> & { styles?: EditorialStyles }, kinds: StyleKind[] = ['part', 'chapter', 'section', 'subhead', 'toc', 'matter', 'running', 'numbering']) {
  return Object.fromEntries(kinds.map((k) => [k, resolveSlot(interior, k)])) as Record<StyleKind, ResolvedSlot>;
}

/** 書本根節點的樣式 class：es-<類>-<樣式 ID>；沿用母版時是 es-<類>-master。 */
export function styleClasses(slots: Partial<Record<StyleKind, ResolvedSlot>>, styles?: EditorialStyles): string {
  // 自訂樣式用底樣式的外觀（class 以底樣式 ID 命名）
  return Object.values(slots).map((s) => `es-${s!.kind}-${customOf(styles, s!.preset)?.base ?? s!.preset}`).join(' ');
}
