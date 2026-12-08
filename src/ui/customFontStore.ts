import { createStore, del, entries, get, set } from 'idb-keyval';
import { useSyncExternalStore } from 'react';
import { customFamily } from '../core/fontLibrary';
import { customFontList, customFontsVersion, onCustomFonts, setCustomFonts, type CustomFontMeta } from '../core/customFonts';
import { listSyncResources, removeSyncResource, saveSyncResource } from '../core/storage';

/**
 * 自訂字體的本機儲存（IndexedDB：資料庫 psg-fonts）。
 * 字檔以內容雜湊為鍵，同一個檔案只存一份；書稿只存字體 ID（custom:…）與名稱紀錄，不含字檔，
 * 所以分享或備份書稿不會把字檔一起帶出去（避免散布未授權的商業字體）。
 *
 * 安裝方式：每款字體以 Blob 網址寫成一條 @font-face 規則（<style id="psg-custom-fonts">），
 * 帶 unicode-range（由 cmap 算出），缺字檢查與輸出圖片時的字型內嵌都能和內建字體一樣處理。
 */
const store = typeof indexedDB !== 'undefined' ? createStore('psg-fonts', 'files') : undefined;

interface Record_ { meta: CustomFontMeta; data: ArrayBuffer }
interface SyncFont { meta: CustomFontMeta; data: Blob }

export async function validateSyncFont(id: string, value: unknown): Promise<boolean> {
  const font = value as Partial<SyncFont> | null;
  if (!font?.meta || font.meta.id !== id || font.meta.backupAllowed !== true
    || typeof font.meta.name !== 'string' || !(font.data instanceof Blob) || font.data.size > MAX_FONT_BYTES) return false;
  const { fontIdOf, sniffFormat } = await import('../core/fontParse');
  const data = await font.data.arrayBuffer();
  return sniffFormat(data) === font.meta.format && await fontIdOf(data) === id
    && Array.isArray(font.meta.weights) && font.meta.weights.every(Number.isFinite)
    && Array.isArray(font.meta.ranges) && font.meta.ranges.every((r) => Array.isArray(r) && r.length === 2 && r.every(Number.isFinite));
}

const urls = new Map<string, string>();
let loaded: Promise<void> | null = null;

const MIME: Record<CustomFontMeta['format'], string> = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
const FMT: Record<CustomFontMeta['format'], string> = { ttf: 'truetype', otf: 'opentype', woff: 'woff', woff2: 'woff2' };

function rangeCss(ranges: [number, number][]): string {
  if (!ranges.length || ranges.length > 6000) return '';
  return ranges.map(([a, b]) => (a === b ? `U+${a.toString(16)}` : `U+${a.toString(16)}-${b.toString(16)}`)).join(',');
}

function faceRule(m: CustomFontMeta, url: string): string {
  const wAxis = m.axes?.find((a) => a.tag === 'wght');
  const weight = wAxis ? `${Math.round(wAxis.min)} ${Math.round(wAxis.max)}` : String(m.weights[0] ?? 400);
  const range = rangeCss(m.ranges);
  const variations = m.axes?.length ? '-variations' : '';
  return `@font-face{font-family:"${customFamily(m.id)}";src:url("${url}") format("${FMT[m.format]}${variations}");font-weight:${weight};font-style:${m.italic ? 'italic' : 'normal'};font-display:swap;${range ? `unicode-range:${range};` : ''}}`;
}

function install(list: Record_[]) {
  if (typeof document === 'undefined') return;
  for (const [id, u] of urls) if (!list.some((r) => r.meta.id === id)) { URL.revokeObjectURL(u); urls.delete(id); }
  const rules: string[] = [];
  for (const r of list) {
    let u = urls.get(r.meta.id);
    if (!u) { u = URL.createObjectURL(new Blob([r.data], { type: MIME[r.meta.format] })); urls.set(r.meta.id, u); }
    rules.push(faceRule(r.meta, u));
  }
  let el = document.getElementById('psg-custom-fonts') as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = 'psg-custom-fonts';
    document.head.appendChild(el);
  }
  el.textContent = rules.join('\n');
  setCustomFonts(list.map((r) => r.meta));
}

async function readAll(): Promise<Record_[]> {
  if (!store) return [];
  const all = await entries<string, Record_>(store);
  const local = all.map(([, v]) => v).filter((v) => v?.meta && v.data && !v.meta.backupAllowed);
  const permitted = await listSyncResources<SyncFont>('font:');
  const merged = new Map(local.map((v) => [v.meta.id, v]));
  for (const { meta, data } of permitted) {
    if (!merged.has(meta.id)) merged.set(meta.id, { meta, data: await data.arrayBuffer() });
  }
  return [...merged.values()];
}

/** 讀出本機所有自訂字體並安裝（只做一次；之後由匯入、刪除更新）。 */
export function loadCustomFonts(): Promise<void> {
  return (loaded ??= readAll().then(install, () => undefined));
}
export const refreshSyncFonts = () => readAll().then(install);

/** 匯出必須確認本機字檔可讀；編輯畫面的容錯載入維持原有行為。 */
export async function loadCustomFontsForExport(): Promise<void> {
  install(await readAll());
}

export const MAX_FONT_BYTES = 40 * 1024 * 1024;

/** 匯入字檔：讀出資訊、以內容雜湊去重後存進 IndexedDB 並安裝。回傳字體資訊與是否為重複匯入。 */
export async function importFontFile(file: File): Promise<{ meta: CustomFontMeta; duplicate: boolean }> {
  if (!store) throw new Error('這個瀏覽器不支援本機字體儲存（IndexedDB）');
  if (file.size > MAX_FONT_BYTES) throw new Error(`字檔超過 ${MAX_FONT_BYTES / 1024 / 1024} MB`);
  const data = await file.arrayBuffer();
  const { fontIdOf, parseFont, sniffFormat } = await import('../core/fontParse');
  if (!sniffFormat(data)) throw new Error(`「${file.name}」不是 TTF、OTF、WOFF 或 WOFF2 字型檔`);
  await loadCustomFonts();
  const id = await fontIdOf(data);
  const old = await get<Record_>(id, store);
  if (old) return { meta: old.meta, duplicate: true };
  const info = await parseFont(data);
  const meta: CustomFontMeta = { ...info, id, importedAt: Date.now() };
  await set(id, { meta, data } satisfies Record_, store);
  install(await readAll());
  return { meta, duplicate: false };
}

/** 修改字體資訊（名稱、來源、授權、確認授權）。 */
export async function updateFontMeta(id: string, patch: Partial<Pick<CustomFontMeta, 'name' | 'source' | 'license' | 'licenseUrl' | 'licenseConfirmed' | 'backupAllowed'>>) {
  if (!store) return;
  const r = (await readAll()).find((entry) => entry.meta.id === id);
  if (!r) return;
  const meta = { ...r.meta, ...patch };
  if (meta.backupAllowed) {
    await saveSyncResource('font:' + id, { meta, data: new Blob([r.data]) } satisfies SyncFont);
  } else if (r.meta.backupAllowed) {
    await set(id, { ...r, meta }, store);
    await removeSyncResource('font:' + id);
  }
  await set(id, { ...r, meta }, store);
  install(await readAll());
}

export async function removeFont(id: string) {
  if (!store) return;
  await del(id, store);
  await removeSyncResource('font:' + id);
  install(await readAll());
}

/** 自訂字體清單（匯入、刪除、修改後自動更新）。 */
export function useCustomFonts(): CustomFontMeta[] {
  useSyncExternalStore(onCustomFonts, customFontsVersion, customFontsVersion);
  return customFontList();
}
