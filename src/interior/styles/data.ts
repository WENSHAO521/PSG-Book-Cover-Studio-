import type { Interior } from '../../core/types';
import { KIND_LABEL, legacyValue, presetById } from './registry';
import { resolveBookStyles, resolveSlot } from './resolver';
import { chapterStyleFromSlot } from './apply';
import type { CustomStylePreset, EditorialStyles, PageType, PropState, PropValue, SlotMap, SlotSetting, StyleKind } from './types';
import { MASTER } from './types';

/** 讀檔、遷移、套用範圍、換母版與自訂樣式匯入匯出。所有寫入 interior.styles 的動作都經過這裡。 */

export const STYLES_SCHEMA = 1 as const;
const KINDS = Object.keys(KIND_LABEL) as StyleKind[];
const PAGE_TYPES: PageType[] = ['body', 'front', 'back', 'appendix', 'setToc', 'volumeToc'];
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isValue = (v: unknown): v is PropValue => typeof v === 'boolean' || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));

function parseProp(raw: unknown): PropState | undefined {
  if (!isObj(raw)) return undefined;
  if (raw.m === 'master') return { m: 'master' };
  if (raw.m === 'off') return { m: 'off' };
  if (raw.m === 'set' && isValue(raw.v)) return { m: 'set', v: typeof raw.v === 'string' ? raw.v.slice(0, 200) : raw.v };
  return undefined;
}

function parseSlotMap(raw: unknown): SlotMap | undefined {
  if (!isObj(raw)) return undefined;
  const out: SlotMap = {};
  for (const k of KINDS) {
    const s = raw[k];
    if (!isObj(s)) continue;
    const setting: SlotSetting = {};
    // 樣式 ID 照原樣保留（即使目前不認得），由解析器標示「引用不存在的樣式」，不在讀檔時悄悄丟掉
    if (typeof s.preset === 'string' && (s.preset === MASTER || ID.test(s.preset))) setting.preset = s.preset;
    if (isObj(s.props)) {
      const props: Record<string, PropState> = {};
      for (const [key, v] of Object.entries(s.props)) { const p = parseProp(v); if (p && ID.test(key)) props[key] = p; }
      if (Object.keys(props).length) setting.props = props;
    }
    if (setting.preset !== undefined || setting.props) out[k] = setting;
  }
  return Object.keys(out).length ? out : undefined;
}

function parseCustom(raw: unknown): CustomStylePreset | undefined {
  if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id.startsWith('custom-') || !ID.test(raw.id)) return undefined;
  if (!KINDS.includes(raw.kind as StyleKind) || typeof raw.base !== 'string' || typeof raw.name !== 'string') return undefined;
  const props: Record<string, PropValue> = {};
  if (isObj(raw.props)) for (const [k, v] of Object.entries(raw.props)) if (isValue(v) && ID.test(k)) props[k] = v;
  return {
    id: raw.id, kind: raw.kind as StyleKind, base: raw.base, name: raw.name.slice(0, 60) || raw.id, props,
    schema: typeof raw.schema === 'number' ? raw.schema : STYLES_SCHEMA,
    ...(typeof raw.group === 'string' && raw.group ? { group: raw.group.slice(0, 40) } : {}),
    ...(raw.favorite === true ? { favorite: true } : {}),
  };
}

const record = <T>(raw: unknown, parse: (v: unknown) => T | undefined): Record<string, T> | undefined => {
  if (!isObj(raw)) return undefined;
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(raw)) { const p = parse(v); if (p) out[k] = p; }
  return Object.keys(out).length ? out : undefined;
};

/** 讀檔：不認得的欄位丟掉，未來版本的 schema 原樣保留可讀部分。重複讀取結果相同（冪等）。 */
export function parseEditorialStyles(raw: unknown): EditorialStyles | undefined {
  if (!isObj(raw)) return undefined;
  const out: EditorialStyles = { schema: STYLES_SCHEMA };
  const book = parseSlotMap(raw.book);
  if (book) out.book = book;
  const volumes = record(raw.volumes, parseSlotMap);
  if (volumes) out.volumes = volumes;
  if (isObj(raw.pageTypes)) {
    const pt: Partial<Record<PageType, SlotMap>> = {};
    for (const t of PAGE_TYPES) { const m = parseSlotMap(raw.pageTypes[t]); if (m) pt[t] = m; }
    if (Object.keys(pt).length) out.pageTypes = pt;
  }
  const chapters = record(raw.chapters, parseSlotMap);
  if (chapters) out.chapters = chapters;
  if (Array.isArray(raw.custom)) {
    const seen = new Set<string>();
    const custom = raw.custom.map(parseCustom).filter((c): c is CustomStylePreset => !!c && !seen.has(c.id) && !!seen.add(c.id));
    if (custom.length) out.custom = custom;
  }
  for (const key of ['recent', 'favorites'] as const) {
    const list = raw[key];
    if (Array.isArray(list)) { const ids = [...new Set(list.filter((x): x is string => typeof x === 'string' && ID.test(x)))].slice(0, 40); if (ids.length) out[key] = ids; }
  }
  return Object.keys(out).length > 1 ? out : undefined;
}

/** 讀檔後清掉指向已刪除分冊或章節的設定（只清設定，不動稿件）。 */
export function pruneStyles(styles: EditorialStyles | undefined, volumeIds: string[] | undefined, chapterIds: string[]): EditorialStyles | undefined {
  if (!styles) return undefined;
  const keep = <T>(r: Record<string, T> | undefined, ids: string[] | undefined) => {
    if (!r || !ids) return r;
    const out = Object.fromEntries(Object.entries(r).filter(([k]) => ids.includes(k)));
    return Object.keys(out).length ? out : undefined;
  };
  const out: EditorialStyles = { ...styles };
  const v = keep(styles.volumes, volumeIds);
  const c = keep(styles.chapters, chapterIds);
  if (v) out.volumes = v; else delete out.volumes;
  if (c) out.chapters = c; else delete out.chapters;
  return out;
}

// ---------- 套用範圍 ----------

export type StyleScope = { level: 'book' } | { level: 'volume'; id: string } | { level: 'pageType'; id: PageType } | { level: 'chapter'; id: string } | { level: 'chapters'; ids: string[] };

const slotMapAt = (st: EditorialStyles, scope: Exclude<StyleScope, { level: 'chapters' }>, create: boolean): SlotMap | undefined => {
  if (scope.level === 'book') return create ? (st.book ??= {}) : st.book;
  if (scope.level === 'volume') return create ? ((st.volumes ??= {})[scope.id] ??= {}) : st.volumes?.[scope.id];
  if (scope.level === 'pageType') return create ? ((st.pageTypes ??= {})[scope.id] ??= {}) : st.pageTypes?.[scope.id];
  return create ? ((st.chapters ??= {})[scope.id] ??= {}) : st.chapters?.[scope.id];
};

/**
 * 在某個範圍套用樣式。全書層同時寫回舊欄位（partStyle、chapterStyle.kind）讓舊程式路徑與舊版網站一致；
 * preset 為 undefined 時清除該層設定（回到繼承）。
 */
export function applyStyle(it: Interior, scope: StyleScope, kind: StyleKind, preset: string | undefined, props?: Record<string, PropState>): void {
  if (scope.level === 'chapters') { for (const id of scope.ids) applyStyle(it, { level: 'chapter', id }, kind, preset, props); return; }
  const st = (it.styles ??= { schema: STYLES_SCHEMA });
  const map = slotMapAt(st, scope, true)!;
  // 全書章首：先拿掉舊的通用章首設定（保留圖片與顏色），以免舊構圖的位置蓋過新樣式的預設
  const prevCs = scope.level === 'book' && kind === 'chapter' ? it.layout.chapterStyle : undefined;
  if (prevCs) delete it.layout.chapterStyle;
  if (preset === undefined && !props) delete map[kind];
  else map[kind] = { ...(preset !== undefined ? { preset } : {}), ...(props ? { props } : map[kind]?.props ? { props: map[kind]!.props } : {}) };
  if (scope.level === 'book' && kind === 'chapter') {
    const slot = resolveSlot(it, 'chapter');
    const base = slot.preset === MASTER ? undefined : presetById(slot.preset)?.id ?? it.styles?.custom?.find((c) => c.id === slot.preset)?.base;
    const cs = chapterStyleFromSlot(slot, prevCs, base);
    if (cs) it.layout.chapterStyle = cs; else delete it.layout.chapterStyle;
  }
  if (scope.level === 'book' && kind === 'part') {
    const legacy = preset === MASTER ? 'auto' : preset ? legacyValue(preset, 'partStyle') : undefined;
    if (legacy === 'center' || legacy === undefined) delete it.layout.partStyle; else it.layout.partStyle = legacy as NonNullable<typeof it.layout.partStyle>;
  }
  tidy(it);
}

/** 改一個屬性；value 為 undefined 時回到繼承。 */
export function setStyleProp(it: Interior, scope: Exclude<StyleScope, { level: 'chapters' }>, kind: StyleKind, key: string, state: PropState | undefined): void {
  const st = (it.styles ??= { schema: STYLES_SCHEMA });
  const map = slotMapAt(st, scope, true)!;
  const slot = (map[kind] ??= {});
  const props = { ...(slot.props ?? {}) };
  if (state) props[key] = state; else delete props[key];
  if (Object.keys(props).length) slot.props = props; else delete slot.props;
  if (scope.level === 'book' && kind === 'chapter' && ['image','imageId','imageSize','imageFit','imageOpacity','align','top','rule'].includes(key)) {
    const resolved = resolveSlot(it,'chapter');
    const base = it.styles?.custom?.find(c=>c.id===resolved.preset)?.base ?? resolved.preset;
    if (base === 'CH-11') it.layout.chapterStyle = chapterStyleFromSlot(resolved,it.layout.chapterStyle,base);
  }
  tidy(it);
}

/** 套用前顯示影響範圍：會改變外觀的章節數。 */
export function scopeImpact(it: Interior, scope: StyleScope, volumeIds: string[]): { chapters: number; label: string } {
  const body = it.chapters;
  switch (scope.level) {
    case 'book': return { chapters: body.length, label: '全書' };
    case 'volume': return { chapters: body.filter((c) => volumeIds[c.volume] === scope.id).length, label: '本冊' };
    case 'pageType': return { chapters: body.filter((c) => (scope.id === 'front' ? c.kind === 'front' : scope.id === 'back' ? c.kind === 'back' : c.kind === 'body')).length, label: '指定頁面類型' };
    case 'chapter': return { chapters: 1, label: '本章' };
    case 'chapters': return { chapters: scope.ids.length, label: '選取的章節' };
  }
}

function tidy(it: Interior): void {
  const st = it.styles;
  if (!st) return;
  const clean = (m?: SlotMap) => { if (!m) return true; for (const k of Object.keys(m) as StyleKind[]) if (!m[k]?.preset && !m[k]?.props) delete m[k]; return !Object.keys(m).length; };
  if (clean(st.book)) delete st.book;
  for (const r of [st.volumes, st.chapters, st.pageTypes] as (Record<string, SlotMap> | undefined)[]) if (r) for (const k of Object.keys(r)) if (clean(r[k])) delete r[k];
  if (st.volumes && !Object.keys(st.volumes).length) delete st.volumes;
  if (st.chapters && !Object.keys(st.chapters).length) delete st.chapters;
  if (st.pageTypes && !Object.keys(st.pageTypes).length) delete st.pageTypes;
  if (Object.keys(st).length === 1) delete it.styles;
}

// ---------- 換正文母版 ----------

/**
 * 換母版時的三種做法：
 * - inherit（預設）：保留使用者自訂；仍在繼承狀態的子樣式跟著新母版
 * - keep：把目前看到的子樣式固定下來（沿用母版的也固定成當前樣式），換母版後子樣式外觀不變
 * - reset：清除全書、分冊、頁面類型、章節的子樣式設定，全部用新母版預設（自訂樣式庫保留）
 */
export type MasterSwitchMode = 'inherit' | 'keep' | 'reset';
export function switchMasterStyles(it: Interior, mode: MasterSwitchMode = 'inherit'): void {
  if (mode === 'inherit') return;
  if (mode === 'reset') {
    if (it.styles) { delete it.styles.book; delete it.styles.volumes; delete it.styles.pageTypes; delete it.styles.chapters; }
    delete it.layout.partStyle;
    delete it.layout.chapterStyle;
    tidy(it);
    return;
  }
  const resolved = resolveBookStyles(it);
  const st = (it.styles ??= { schema: STYLES_SCHEMA });
  const book = (st.book ??= {});
  for (const [kind, slot] of Object.entries(resolved) as [StyleKind, (typeof resolved)[StyleKind]][]) {
    if (slot.preset !== MASTER && !book[kind]?.preset) book[kind] = { ...(book[kind] ?? {}), preset: slot.preset };
  }
  tidy(it);
}

// ---------- 自訂樣式 ----------

const newId = () => `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function createCustomStyle(it: Interior, kind: StyleKind, base: string, name: string, props: Record<string, PropValue> = {}): CustomStylePreset {
  const c: CustomStylePreset = { id: newId(), kind, base, name: name.trim().slice(0, 60) || '自訂樣式', props, schema: STYLES_SCHEMA };
  const st = (it.styles ??= { schema: STYLES_SCHEMA });
  (st.custom ??= []).push(c);
  return c;
}

/** 這款樣式被哪些地方引用（刪除前檢查）。 */
export function styleReferences(styles: EditorialStyles | undefined, id: string): string[] {
  if (!styles) return [];
  const out: string[] = [];
  const scan = (label: string, m?: SlotMap) => { for (const [k, s] of Object.entries(m ?? {})) if (s?.preset === id) out.push(`${label}・${KIND_LABEL[k as StyleKind]}`); };
  scan('全書', styles.book);
  for (const [v, m] of Object.entries(styles.volumes ?? {})) scan(`分冊 ${v}`, m);
  for (const [t, m] of Object.entries(styles.pageTypes ?? {})) scan(`頁面類型 ${t}`, m);
  for (const [c, m] of Object.entries(styles.chapters ?? {})) scan(`章節 ${c}`, m);
  return out;
}

/** 刪除自訂樣式；內建樣式不能刪，仍被引用的拒絕刪除並回傳引用處。 */
export function deleteCustomStyle(it: Interior, id: string): { ok: true } | { ok: false; reason: string; refs: string[] } {
  if (presetById(id) || id === MASTER) return { ok: false, reason: '系統內建樣式不能刪除。', refs: [] };
  const refs = styleReferences(it.styles, id);
  if (refs.length) return { ok: false, reason: '這款樣式仍在使用中，請先改用其他樣式。', refs };
  if (it.styles?.custom) it.styles.custom = it.styles.custom.filter((c) => c.id !== id);
  if (it.styles?.custom && !it.styles.custom.length) delete it.styles.custom;
  tidy(it);
  return { ok: true };
}

export const STYLE_FILE_FORMAT = 'psg-editorial-styles';

/** 匯出成 JSON（跨專案重複使用）。 */
export function exportCustomStyles(list: CustomStylePreset[]): string {
  return JSON.stringify({ format: STYLE_FILE_FORMAT, schema: STYLES_SCHEMA, presets: list }, null, 2);
}

/** 匯入：驗證格式、底樣式必須存在；ID 撞到時換新 ID，不覆蓋既有樣式。 */
export function importCustomStyles(it: Interior, json: string): { added: CustomStylePreset[]; errors: string[] } {
  const errors: string[] = [];
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { return { added: [], errors: ['檔案不是有效的 JSON。'] }; }
  if (!isObj(raw) || raw.format !== STYLE_FILE_FORMAT || !Array.isArray(raw.presets)) return { added: [], errors: ['不是全景印務的樣式檔。'] };
  const st = (it.styles ??= { schema: STYLES_SCHEMA });
  const added: CustomStylePreset[] = [];
  raw.presets.forEach((p, i) => {
    const c = parseCustom(p);
    if (!c) { errors.push(`第 ${i + 1} 款格式不正確，已略過。`); return; }
    const base = presetById(c.base);
    if (c.base !== MASTER && (!base || base.kind !== c.kind)) { errors.push(`「${c.name}」的底樣式 ${c.base} 不存在，已略過。`); return; }
    if (st.custom?.some((x) => x.id === c.id)) c.id = newId();
    (st.custom ??= []).push(c);
    added.push(c);
  });
  if (!st.custom?.length) delete st.custom;
  tidy(it);
  return { added, errors };
}

/** 收藏與最近使用。 */
export function markRecent(it: Interior, id: string): void {
  const st = (it.styles ??= { schema: STYLES_SCHEMA });
  st.recent = [id, ...(st.recent ?? []).filter((x) => x !== id)].slice(0, 12);
}
export function toggleFavorite(it: Interior, id: string): void {
  const st = (it.styles ??= { schema: STYLES_SCHEMA });
  const has = st.favorites?.includes(id);
  st.favorites = has ? st.favorites!.filter((x) => x !== id) : [...(st.favorites ?? []), id];
  if (!st.favorites.length) delete st.favorites;
  tidy(it);
}

/** 改名（只限自訂樣式）。 */
export function renameCustomStyle(it: Interior, id: string, name: string): boolean {
  const c = it.styles?.custom?.find((x) => x.id === id);
  const n = name.trim().slice(0, 60);
  if (!c || !n) return false;
  c.name = n;
  return true;
}

/**
 * 把某個範圍目前看到的樣式（底樣式＋改過的屬性）另存成自訂樣式，並讓該範圍改用它。
 * 沿用母版設計時沒有底樣式可存，回傳 undefined。
 */
export function saveAsCustomStyle(it: Interior, scope: Exclude<StyleScope, { level: 'chapters' }>, kind: StyleKind, name: string): CustomStylePreset | undefined {
  const ctx = scope.level === 'volume' ? { volumeId: scope.id } : scope.level === 'chapter' ? { chapterId: scope.id } : scope.level === 'pageType' ? { pageType: scope.id } : {};
  const slot = resolveSlot(it, kind, ctx);
  if (slot.preset === MASTER) return undefined;
  const from = it.styles?.custom?.find((c) => c.id === slot.preset);
  const base = from ? from.base : slot.preset;
  const props: Record<string, PropValue> = {};
  for (const [k, p] of Object.entries(slot.props)) if (p.source !== 'system' && !p.off && p.value !== null) props[k] = p.value;
  const c = createCustomStyle(it, kind, base, name, props);
  if (from?.group) c.group = from.group;
  // 改過的屬性已存進自訂樣式，這一層只留樣式引用
  delete slotMapAt(it.styles!, scope, true)![kind];
  applyStyle(it, scope, kind, c.id);
  return c;
}
