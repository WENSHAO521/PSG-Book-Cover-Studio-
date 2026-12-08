import { createStore, del, get, keys, set } from 'idb-keyval';
import { iccColorSpace, isIccProfile } from '../core/pdfx';
import { listSyncResources, removeSyncResource, saveSyncResource } from '../core/storage';

/**
 * 印刷色彩設定檔（ICC）。
 * 內建：src/icc 的 ECI 設定檔，隨網站部署、用到時才下載。ECI 授權允許嵌入 PDF，但不得另行散布，
 * 所以只能放在私有儲存庫、由 Cloudflare Access 保護的內部網站；倉庫或網站公開前必須先移除。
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

export type IccMeta = Omit<IccProfile, 'bytes'> & { size: number; builtin?: boolean; hint?: string };

/** 內建設定檔的檔案網址（Vite 打包後才決定）。 */
const BUILTIN_URLS = import.meta.glob<string>('../icc/*.icc', { query: '?url', import: 'default' });

/** 內建順序：常用的放前面。 */
export const BUILTIN_PROFILES: { file: string; name: string; hint: string }[] = [
  { file: 'PSOcoated_v3.icc', name: 'PSO Coated v3', hint: '銅版紙、雪銅（FOGRA51）' },
  { file: 'PSOuncoated_v3_FOGRA52.icc', name: 'PSO Uncoated v3 (FOGRA52)', hint: '道林紙、模造紙等非塗佈紙' },
  { file: 'PSO_Coated_v3_Matte_laminate.icc', name: 'PSO Coated v3 Matte laminate', hint: '銅版紙上霧膜' },
  { file: 'PSO_Coated_v3_Glossy_laminate.icc', name: 'PSO Coated v3 Glossy laminate', hint: '銅版紙上亮膜' },
  { file: 'eciCMYK_v2.icc', name: 'eciCMYK v2', hint: '通用交換色域（FOGRA53），印刷條件未定時' },
  { file: 'ISOcoated_v2_eci.icc', name: 'ISO Coated v2 (ECI)', hint: '舊版銅版紙標準（FOGRA39），印廠仍用舊標準時' },
  { file: 'ISOcoated_v2_300_eci.icc', name: 'ISO Coated v2 300% (ECI)', hint: 'FOGRA39，總墨量 300%' },
  { file: 'PSO_Uncoated_ISO12647_eci.icc', name: 'PSO Uncoated ISO12647 (ECI)', hint: '舊版非塗佈紙標準（FOGRA47）' },
];

const builtinId = (file: string) => `eci-${file.replace(/\.icc$/i, '')}`;
const builtinUrl = (file: string) => BUILTIN_URLS[`../icc/${file}`];

export function builtinProfiles(): IccMeta[] {
  return BUILTIN_PROFILES.filter((b) => builtinUrl(b.file)).map((b) => ({
    id: builtinId(b.file),
    name: b.name,
    fileName: b.file,
    space: 'CMYK',
    addedAt: 0,
    size: 0,
    builtin: true,
    hint: b.hint,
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
  const b = BUILTIN_PROFILES.find((x) => builtinId(x.file) === id);
  if (b) {
    const url = builtinUrl(b.file);
    if (!url) return null;
    let p = cache.get(id);
    if (!p) {
      p = (async () => {
        const res = await fetch(await url());
        if (!res.ok) throw new Error(`下載 ${b.file} 失敗（${res.status}）`);
        const bytes = new Uint8Array(await res.arrayBuffer());
        return { id, name: b.name, fileName: b.file, space: 'CMYK', bytes, addedAt: 0 };
      })();
      cache.set(id, p);
      p.catch(() => cache.delete(id));
    }
    return p;
  }
  const local = store ? await get<IccProfile>(id, store) : undefined;
  return local && !local.backupAllowed ? local : (await syncedProfiles()).find((p) => p.id === id) ?? null;
}

export const removeProfile = async (id: string) => {
  if (store && !id.startsWith('eci-')) {
    await del(id, store);
    await removeSyncResource('icc:' + id);
  }
};

export async function allowProfileBackup(id: string, allowed: boolean) {
  if (!store || id.startsWith('eci-')) return;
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

// ---------- Little CMS（lcms-wasm，MIT） ----------

type Lcms = import('lcms-wasm').LcmsInstance;
let engine: Promise<{ lcms: Lcms; L: typeof import('lcms-wasm') }> | null = null;

export function lcmsEngine() {
  engine ??= (async () => {
    const L = await import('lcms-wasm');
    const wasm = (await import('lcms-wasm/dist/lcms.wasm?url')).default;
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
