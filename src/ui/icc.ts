import { createStore, del, get, keys, set } from 'idb-keyval';
import { iccColorSpace, isIccProfile } from '../core/pdfx';
import { OPEN_ICC_PROFILES, isBuiltinIccId, isRetiredIccId } from '../icc/registry';
import { INTERNATIONAL_TRIAL_PROFILES, isInternationalTrialId } from '../icc/trial-admission';
import { PSG_V2_BUNDLED, isPsgV2Id } from '../icc/open-v2';
import { listSyncResources, removeSyncResource, saveSyncResource } from '../core/storage';

/**
 * 印刷色彩設定檔（ICC）。
 * 內建：固定版本的 CC0 Amethyst 候選設定檔，使用前需確認試印風險。
 * 匯入：印廠另給的 .icc／.icm 存在這個瀏覽器的 IndexedDB，不放進書稿。
 */
const store = typeof indexedDB !== 'undefined' ? createStore('qjyw-icc', 'profiles') : undefined;

export interface IccProfile {
  id: string;
  /** 設定檔內的描述，例如 PSO Coated v3 */
  name: string;
  fileName: string;
  /** CMYK、RGB、GRAY… */
  space: string;
  bytes: Uint8Array;
  addedAt: number;
  backupAllowed?: boolean;
}
type SyncProfile = Omit<IccProfile, 'bytes'> & { data: Blob };

export async function validateSyncProfile(id: string, value: unknown): Promise<boolean> {
  const p = value as Partial<SyncProfile> | null;
  if (!p || p.id !== id || p.backupAllowed !== true || typeof p.name !== 'string' || typeof p.fileName !== 'string'
    || p.space !== 'CMYK' || !(p.data instanceof Blob) || p.data.size > 40 * 1024 * 1024) return false;
  const bytes = new Uint8Array(await p.data.arrayBuffer());
  return isIccProfile(bytes) && iccColorSpace(bytes) === 'CMYK' && id === 'icc-' + await hash(bytes);
}

async function syncedProfiles(): Promise<IccProfile[]> {
  const all = await listSyncResources<SyncProfile>('icc:');
  return Promise.all(all.map(async ({ data, ...meta }) => ({ ...meta, bytes: new Uint8Array(await data.arrayBuffer()) })));
}

export type IccMeta = Omit<IccProfile, 'bytes'> & { size: number; builtin?: boolean; hint?: string; experimental?: boolean; license?: string; sha256?: string; condition?: string; tac?: number; maxK?: number;
  /** psg = PSG Open Color Profiles 2.0 自建；legacy = 1.x Amethyst 候選（舊書照常可用）。 */
  family?: 'psg' | 'legacy' };

/** 內建設定檔的檔案網址（Vite 打包後才決定）。 */
const BUILTIN_URLS = import.meta.glob<string>('../icc/*.icc', { query: '?url', import: 'default' });

const INTERNATIONAL_URLS=import.meta.glob<string>([
  '../icc/candidates/ISOcoated_v1_300_mth.icc',
  '../icc/candidates/ISOwebcoated_v1_300_mth.icc',
  '../icc/candidates/ISOuncoated_v1_300_mth.icc',
  '../icc/candidates/GRACoL2013coated_320_mth.icc',
  '../icc/candidates/JapanColor2011coated_350_mth.icc',
],{query:'?url',import:'default'});
/** PSG 自建描述檔：只打包 manifest 驗證通過的檔案（open-v2.ts 會拒絕未通過者）。 */
const PSG_V2_URLS = import.meta.glob<string>('../icc/open-v2/*.icc', { query: '?url', import: 'default' });
const PSG_V2_ENTRIES = PSG_V2_BUNDLED.map(p => ({
  id: p.id, name: p.name, file: p.file, condition: p.registeredCondition ?? 'PSG', hint: p.label,
  size: p.size, sha256: p.sha256, tac: p.tac, maxK: p.maxK, license: p.license,
}));
export const BUILTIN_PROFILES = [...PSG_V2_ENTRIES, ...OPEN_ICC_PROFILES, ...INTERNATIONAL_TRIAL_PROFILES];
const builtinUrl = (file: string) => PSG_V2_URLS[`../icc/open-v2/${file}`] ?? BUILTIN_URLS[`../icc/${file}`] ?? INTERNATIONAL_URLS[`../icc/candidates/${file}`];

export function builtinProfiles(): IccMeta[] {
  return BUILTIN_PROFILES.filter((b) => builtinUrl(b.file)).map((b) => ({
    id: b.id,
    name: b.name,
    fileName: b.file,
    space: 'CMYK',
    addedAt: 0,
    size: b.size,
    builtin: true,
    hint: isPsgV2Id(b.id) ? b.hint : b.hint + '（' + b.condition + '）（舊版）',
    experimental: true,
    family: isPsgV2Id(b.id) ? 'psg' as const : 'legacy' as const,
    license: b.license,
    sha256: b.sha256,
    condition: b.condition,
    tac: b.tac,
    maxK: b.maxK,
  }));
}

/** 內建在前，自己匯入的依名稱排序在後。 */
export async function listProfiles(): Promise<IccMeta[]> {
  const builtin = builtinProfiles();
  if (!store) return builtin;
  const all = await keys(store);
  const items = await Promise.all(all.map((k) => get<IccProfile>(k, store)));
  const merged = new Map((await syncedProfiles()).map((p) => [p.id, p]));
  for (const p of items) if (p && !p.backupAllowed) merged.set(p.id, p);
  const own = [...merged.values()]
    .map(({ bytes, ...m }) => ({ ...m, size: bytes.byteLength }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return [...builtin, ...own];
}

const cache = new Map<string, Promise<IccProfile | null>>();

export async function loadProfile(id: string): Promise<IccProfile | null> {
  if (isRetiredIccId(id)) return null;
  const b = BUILTIN_PROFILES.find((x) => x.id === id);
  if (b) {
    const url = builtinUrl(b.file);
    if (!url) return null;
    let p = cache.get(id);
    if (!p) {
      p = (async () => {
        const res = await fetch(await url());
        if (!res.ok) throw new Error(`下載 ${b.file} 失敗（${res.status}）`);
        const bytes = new Uint8Array(await res.arrayBuffer());
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
        const sha256 = [...digest].map(x=>x.toString(16).padStart(2,'0')).join('');
        if (bytes.length !== b.size || !isIccProfile(bytes) || iccColorSpace(bytes) !== 'CMYK' || sha256 !== b.sha256) throw Error('內建 ICC 完整性校驗失敗：'+b.file);
        return { id, name: b.name, fileName: b.file, space: 'CMYK', bytes, addedAt: 0 };
      })();
      cache.set(id, p);
      p.catch(() => cache.delete(id));
    }
    return p;
  }
  if (id.startsWith('psg-open-v1-') || id.startsWith('psg-v2-')) return null;
  const local = store ? await get<IccProfile>(id, store) : undefined;
  return local && !local.backupAllowed ? local : (await syncedProfiles()).find((p) => p.id === id) ?? null;
}

export const removeProfile = async (id: string) => {
  if (store && !isBuiltinIccId(id) && !isPsgV2Id(id) && !isInternationalTrialId(id) && !isRetiredIccId(id)) {
    await del(id, store);
    await removeSyncResource('icc:' + id);
  }
};

export async function allowProfileBackup(id: string, allowed: boolean) {
  if (!store || isBuiltinIccId(id) || isPsgV2Id(id) || isInternationalTrialId(id) || isRetiredIccId(id)) return;
  const p = await loadProfile(id);
  if (!p) return;
  const { bytes, ...meta } = p;
  if (allowed) {
    await saveSyncResource('icc:' + id, { ...meta, backupAllowed: true, data: new Blob([bytes as BlobPart]) } satisfies SyncProfile);
    await set(id, { ...p, backupAllowed: true }, store);
  } else {
    await set(id, { ...p, backupAllowed: false }, store);
    await removeSyncResource('icc:' + id);
  }
}

/**
 * 匯入 .icc／.icm，或 eci.org 下載的 .zip（取出其中的 CMYK 設定檔，RGB 與說明檔略過）。
 * 回傳匯入的設定檔與略過的檔名。
 */
export async function importProfiles(file: File): Promise<{ added: IccMeta[]; skipped: string[] }> {
  if (!/\.zip$/i.test(file.name)) return { added: [await importProfile(file)], skipped: [] };
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const added: IccMeta[] = [];
  const skipped: string[] = [];
  for (const entry of Object.values(zip.files)) {
    const base = entry.name.split('/').pop() ?? '';
    if (entry.dir || entry.name.includes('__MACOSX/') || base.startsWith('._') || !/\.(icc|icm)$/i.test(base)) continue;
    const bytes = await entry.async('uint8array');
    try {
      added.push(await importProfile(new File([bytes as BlobPart], base)));
    } catch {
      skipped.push(base);
    }
  }
  if (!added.length) throw new Error(`${file.name} 裡沒有 CMYK 設定檔${skipped.length ? `（略過 ${skipped.join('、')}）` : ''}。`);
  return { added, skipped };
}

/** 匯入 .icc／.icm：檢查檔頭，讀出描述與色彩空間。只接受 CMYK 輸出設定檔。 */
export async function importProfile(file: File): Promise<IccMeta> {
  if (!store) throw new Error('瀏覽器不支援本機儲存');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isIccProfile(bytes)) throw new Error(`${file.name} 不是 ICC 色彩設定檔。`);
  const space = iccColorSpace(bytes);
  if (space !== 'CMYK') throw new Error(`${file.name} 是 ${space || '未知'} 設定檔；印刷輸出需要 CMYK 設定檔（印廠提供的 .icc／.icm）。`);
  const name = (await describe(bytes)) || file.name.replace(/\.(icc|icm)$/i, '');
  const id = `icc-${await hash(bytes)}`;
  const p: IccProfile = { id, name, fileName: file.name, space, bytes, addedAt: Date.now() };
  await set(id, p, store);
  return { id, name, fileName: file.name, space, addedAt: p.addedAt, size: bytes.byteLength };
}

async function hash(bytes: Uint8Array) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return [...d.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- Little CMS（@psg/lcms-wasm，上游 lcms-wasm／Little CMS，MIT） ----------

type Lcms = import('@psg/lcms-wasm').LcmsInstance;
let engine: Promise<{ lcms: Lcms; L: typeof import('@psg/lcms-wasm') }> | null = null;

export function lcmsEngine() {
  engine ??= (async () => {
    const L = await import('@psg/lcms-wasm');
    const wasm = (await import('@psg/lcms-wasm/dist/lcms.wasm?url')).default;
    const lcms = await L.instantiate({ locateFile: () => wasm });
    return { lcms, L };
  })();
  engine.catch(() => (engine = null));
  return engine;
}

async function describe(bytes: Uint8Array): Promise<string> {
  try {
    const { lcms, L } = await lcmsEngine();
    const p = lcms.cmsOpenProfileFromMem(bytes, bytes.byteLength);
    if (!p) return '';
    const name = lcms.cmsGetProfileInfoASCII(p, L.cmsInfoDescription, 'en', 'US');
    lcms.cmsCloseProfile(p);
    return String(name || '').trim();
  } catch {
    return '';
  }
}

export type RenderIntent = 'perceptual' | 'relative';

/**
 * sRGB 轉 CMYK。分段轉換以免 WASM 記憶體暴增。
 * 輸入是畫布的 RGBA（已在白底上合成），輸出每像素 4 位元組 CMYK 與同尺寸的 RGB（給中性灰處理）。
 */
export async function rgbaToCmyk(
  rgba: Uint8ClampedArray,
  profile: Uint8Array,
  intent: RenderIntent,
  onRow?: (done: number) => void,
): Promise<{ cmyk: Uint8Array; rgb: Uint8Array }> {
  const { lcms, L } = await lcmsEngine();
  const src = lcms.cmsCreate_sRGBProfile();
  const dst = lcms.cmsOpenProfileFromMem(profile, profile.byteLength);
  if (!dst) throw new Error('讀不了這個 ICC 設定檔。');
  const t = lcms.cmsCreateTransform(src, L.TYPE_RGB_8, dst, L.TYPE_CMYK_8, intent === 'perceptual' ? L.INTENT_PERCEPTUAL : L.INTENT_RELATIVE_COLORIMETRIC, L.cmsFLAGS_BLACKPOINTCOMPENSATION);
  if (!t) throw new Error('無法建立色彩轉換。');
  const n = rgba.length / 4;
  const rgb = new Uint8Array(n * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    const a = rgba[i + 3]! / 255;
    rgb[j] = rgba[i]! * a + 255 * (1 - a);
    rgb[j + 1] = rgba[i + 1]! * a + 255 * (1 - a);
    rgb[j + 2] = rgba[i + 2]! * a + 255 * (1 - a);
  }
  const cmyk = new Uint8Array(n * 4);
  const CHUNK = 1 << 20;
  try {
    for (let p = 0; p < n; p += CHUNK) {
      const len = Math.min(CHUNK, n - p);
      const out = lcms.cmsDoTransform(t, rgb.subarray(p * 3, (p + len) * 3), len) as Uint8Array;
      cmyk.set(out.subarray(0, len * 4), p * 4);
      onRow?.((p + len) / n);
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally {
    lcms.cmsDeleteTransform(t);
    lcms.cmsCloseProfile(dst);
    lcms.cmsCloseProfile(src);
  }
  return { cmyk, rgb };
}
