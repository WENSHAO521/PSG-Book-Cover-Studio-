/**
 * 自訂字體：使用者自己匯入的 TTF、OTF、WOFF、WOFF2（含可變字體）。
 *
 * 字檔預設留在使用者自己的 IndexedDB；僅在另外確認可備份時加入同步資料夾。
 * 這裡只負責讀出字型資訊：名稱、版本、授權、字重、可變軸、字元覆蓋範圍與 OS/2 內嵌權限（fsType），
 * 以及給排版用的記憶體登錄表（customFontMeta）。
 *
 * 讀字型檔的程式在 core/fontParse.ts，只在匯入時動態載入，不影響首屏。
 */
import type { FontAxis } from './fontLibrary';

export type CustomFontFormat = 'ttf' | 'otf' | 'woff' | 'woff2';

export interface CustomFontMeta {
  id: string;
  /** 使用者看到的名稱（預設取字型的 typographic family） */
  name: string;
  /** 字型內的字族名稱 */
  family: string;
  subfamily?: string;
  version?: string;
  /** 來源（使用者填寫：網址、廠商、購買紀錄） */
  source?: string;
  /** 授權說明（name 表第 13 項，使用者可改寫） */
  license?: string;
  licenseUrl?: string;
  /** 使用者確認擁有商用與 PDF 內嵌授權 */
  licenseConfirmed?: boolean;
  /** 另外確認授權允許備份到共同資料夾及在其他裝置使用。 */
  backupAllowed?: boolean;
  copyright?: string;
  format: CustomFontFormat;
  bytes: number;
  /** 實際字重（靜態字型為 usWeightClass；可變字體為 wght 軸範圍內的整百） */
  weights: number[];
  axes?: FontAxis[];
  italic?: boolean;
  base: 'serif' | 'sans';
  /** OS/2 fsType：0 可安裝；2 受限（不可內嵌）；4 預覽列印；8 可編輯；0x100 不可子集；0x200 只能內嵌點陣 */
  fsType: number;
  /** 字元覆蓋範圍（[起, 迄] 碼位區段） */
  ranges: [number, number][];
  glyphs: number;
  /** 各文字的覆蓋數（常用字表命中數 / 總數） */
  coverage: Record<string, [number, number]>;
  importedAt: number;
}

/* ---------------- 碼位區段 ---------------- */

export function mergeRanges(rs: [number, number][]): [number, number][] {
  const s = [...rs].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const r of s) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

export const covers = (ranges: [number, number][], cp: number) => {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    const r = ranges[m]!;
    if (cp < r[0]) hi = m - 1;
    else if (cp > r[1]) lo = m + 1;
    else return true;
  }
  return false;
};

/** OS/2 fsType 的內嵌權限說明；restricted 為 true 時 PDF 不可內嵌。 */
export function embedding(fsType: number): { restricted: boolean; label: string; noSubset: boolean; bitmapOnly: boolean } {
  const restricted = (fsType & 0x000f) === 0x0002;
  const noSubset = !!(fsType & 0x0100);
  const bitmapOnly = !!(fsType & 0x0200);
  const label = restricted ? '受限：字型作者不允許內嵌（不可用於 PDF 輸出）'
    : fsType & 0x0004 ? '預覽與列印：可內嵌 PDF'
    : fsType & 0x0008 ? '可編輯：可內嵌 PDF'
    : '可安裝：可內嵌 PDF';
  return { restricted, label: label + (noSubset ? '；不可子集化（整套內嵌）' : '') + (bitmapOnly ? '；只能內嵌點陣' : ''), noSubset, bitmapOnly };
}

/* ---------------- 執行期登錄表 ---------------- */

const registry = new Map<string, CustomFontMeta>();
const subs = new Set<() => void>();
let version = 0;

/** 已在本機安裝（IndexedDB 有字檔）的自訂字體資訊。 */
export const customFontMeta = (id: string): CustomFontMeta | undefined => registry.get(id);
export const customFontList = (): CustomFontMeta[] => [...registry.values()].sort((a, b) => b.importedAt - a.importedAt);
export const customFontsVersion = () => version;
export function setCustomFonts(list: CustomFontMeta[]) {
  registry.clear();
  for (const m of list) registry.set(m.id, m);
  version++;
  subs.forEach((f) => f());
}
export function onCustomFonts(f: () => void) {
  subs.add(f);
  return () => void subs.delete(f);
}
