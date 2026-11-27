import { createStore, del, get, keys, set } from 'idb-keyval';
import { iccColorSpace, isIccProfile } from '../core/pdfx';

/**
 * 印刷色彩設定檔（ICC）。檔案存在這個瀏覽器的 IndexedDB，不放進書稿，
 * 書稿只記住用哪一個；換電腦時要重新匯入印廠給的 .icc／.icm。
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
}

export type IccMeta = Omit<IccProfile, 'bytes'> & { size: number };

export async function listProfiles(): Promise<IccMeta[]> {
  if (!store) return [];
  const all = await keys(store);
  const items = await Promise.all(all.map((k) => get<IccProfile>(k, store)));
  return items
    .filter((p): p is IccProfile => !!p)
    .map(({ bytes, ...m }) => ({ ...m, size: bytes.byteLength }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const loadProfile = async (id: string) => (store ? (await get<IccProfile>(id, store)) ?? null : null);

export const removeProfile = async (id: string) => {
  if (store) await del(id, store);
};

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
