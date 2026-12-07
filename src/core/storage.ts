import { createStore, del, get, keys, set } from 'idb-keyval';
import { parseProject } from './project';
import type { Project } from './types';
import type { ProofPage, ProofRound } from '../interior/proofRounds';

/** 書庫存在瀏覽器 IndexedDB。每本書一筆，鍵為 project:<id>。 */
const store = typeof indexedDB !== 'undefined' ? createStore('psg-book-cover-studio', 'projects') : undefined;
const PREFIX = 'project:';

export const storageAvailable = () => store !== undefined;

export async function listProjects(): Promise<Project[]> {
  if (!store) return [];
  const all = (await keys(store)).filter((k): k is string => typeof k === 'string' && k.startsWith(PREFIX));
  const items = await Promise.all(all.map((k) => get(k, store)));
  return items
    .flatMap((raw) => {
      try {
        return [parseProject(raw)];
      } catch {
        return [];
      }
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadProject(id: string): Promise<Project | null> {
  if (!store) return null;
  const raw = await get(PREFIX + id, store);
  return raw ? parseProject(raw) : null;
}

export async function saveProject(p: Project): Promise<void> {
  if (!store) throw new Error('瀏覽器不支援本機儲存');
  await set(PREFIX + p.id, p, store);
}

export async function deleteProject(id: string): Promise<void> {
  if (!store) return;
  await del(PREFIX + id, store);
  await del(TYPESET + id, store);
  await del(TYPESET_CHECK + id, store);
}

// ---------- 書稿快照 ----------
/**
 * 快照：某個時間點的完整書稿，鍵為 snap:<書稿 id>:<時間>。一般快照每本書最多保留 30 份。
 * 校次（一校、二校…）也是快照，另帶各頁校樣文字（round），不受 30 份上限影響，只能手動刪。
 */
const SNAP = 'snap:';
const SNAP_LIMIT = 30;

export interface Snapshot {
  key: string;
  at: number;
  label: string;
  project: Project;
  round?: ProofRound;
}

const isPages = (v: unknown): v is ProofPage[] => Array.isArray(v) && v.every((x) => !!x && typeof (x as ProofPage).text === 'string' && typeof (x as ProofPage).folio === 'string' && typeof (x as ProofPage).look === 'string');
/** 讀回校次資料；格式不對就當成一般快照。 */
export function parseRound(raw: unknown): ProofRound | undefined {
  const r = raw as Partial<ProofRound> | null | undefined;
  if (!r || typeof r.n !== 'number' || !(r.n >= 1) || typeof r.name !== 'string' || !r.pages || typeof r.pages !== 'object') return undefined;
  const pages = Object.fromEntries(Object.entries(r.pages).filter((e): e is [string, ProofPage[]] => isPages(e[1])));
  return { n: Math.floor(r.n), name: r.name, ...(typeof r.note === 'string' && r.note ? { note: r.note } : {}), pages };
}

export async function listSnapshots(projectId: string): Promise<Snapshot[]> {
  if (!store) return [];
  const prefix = `${SNAP}${projectId}:`;
  const all = (await keys(store)).filter((k): k is string => typeof k === 'string' && k.startsWith(prefix));
  const items = await Promise.all(
    all.map(async (key) => {
      const raw = (await get(key, store)) as { at?: unknown; label?: unknown; project?: unknown; round?: unknown } | undefined;
      try {
        const round = parseRound(raw?.round);
        return [{ key, at: typeof raw?.at === 'number' ? raw.at : 0, label: typeof raw?.label === 'string' ? raw.label : '', project: parseProject(raw?.project), ...(round ? { round } : {}) }];
      } catch {
        return [];
      }
    }),
  );
  return items.flat().sort((a, b) => b.at - a.at);
}

export async function saveSnapshot(p: Project, label: string, round?: ProofRound): Promise<string> {
  if (!store) throw new Error('瀏覽器不支援本機儲存');
  const at = Date.now();
  const key = `${SNAP}${p.id}:${at}`;
  await set(key, round ? { at, label, project: p, round } : { at, label, project: p }, store);
  const existing = (await listSnapshots(p.id)).filter((s) => !s.round);
  await Promise.all(existing.slice(SNAP_LIMIT).map((s) => del(s.key, store)));
  return key;
}

/** 改校次名稱或備註（例如把「三校」改成「付印樣」）。 */
export async function updateRound(key: string, patch: Partial<Pick<ProofRound, 'name' | 'note'>>): Promise<void> {
  if (!store) return;
  const raw = (await get(key, store)) as { round?: unknown; label?: unknown } | undefined;
  const round = parseRound(raw?.round);
  if (!raw || !round) return;
  const next = { ...round, ...patch };
  await set(key, { ...raw, label: next.name, round: next }, store);
}

export async function deleteSnapshot(key: string): Promise<void> {
  if (!store) return;
  await del(key, store);
}

export async function deleteSnapshotsOf(projectId: string): Promise<void> {
  const all = await listSnapshots(projectId);
  await Promise.all(all.map((s) => deleteSnapshot(s.key)));
}

// ---------- 持久儲存 ----------
export type Persistence = 'persisted' | 'best-effort' | 'unsupported';

/** 請瀏覽器把書庫標為「持久」，空間不足時不會自動清掉。Chrome 依使用情況自動核准，Firefox 會詢問。 */
export async function requestPersistence(): Promise<Persistence> {
  const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!s?.persist || !s.persisted) return 'unsupported';
  try {
    if (await s.persisted()) return 'persisted';
    return (await s.persist()) ? 'persisted' : 'best-effort';
  } catch {
    return 'best-effort';
  }
}

export async function storageUsage(): Promise<{ usage: number; quota: number } | null> {
  const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!s?.estimate) return null;
  try {
    const { usage = 0, quota = 0 } = await s.estimate();
    return { usage, quota };
  } catch {
    return null;
  }
}

// ---------- 內文實際排出的頁數 ----------
/** 內文排版完成時記下各冊頁數（不寫進書稿，不進復原紀錄），封面印前檢查用來核對書脊。鍵為 typeset:<書稿 id>。 */
const TYPESET = 'typeset:';

export async function saveTypesetPages(projectId: string, volumeId: string, pages: number): Promise<void> {
  if (!store) return;
  const key = TYPESET + projectId;
  const prev = ((await get(key, store)) as Record<string, number> | undefined) ?? {};
  if (prev[volumeId] === pages) return;
  await set(key, { ...prev, [volumeId]: pages }, store);
}

export async function loadTypesetPages(projectId: string): Promise<Record<string, number>> {
  if (!store) return {};
  try {
    const v = (await get(TYPESET + projectId, store)) as Record<string, unknown> | undefined;
    return Object.fromEntries(Object.entries(v ?? {}).filter((e): e is [string, number] => typeof e[1] === 'number'));
  } catch {
    return {};
  }
}

/** 上次排版時的分頁檢查摘要（溢出頁、連續空白頁、排版提示），品質檢查總覽與出版交付用；鍵為 typesetcheck:<書稿 id>。 */
/** sig：排版當下的內容指紋（interior/signature.ts），舊紀錄沒有。 */
export interface TypesetCheck { pages: number; errors: number; warnings: number; at: number; sig?: string }
const TYPESET_CHECK = 'typesetcheck:';

export async function saveTypesetCheck(projectId: string, volumeId: string, check: Omit<TypesetCheck, 'at'>): Promise<void> {
  if (!store) return;
  const key = TYPESET_CHECK + projectId;
  const prev = ((await get(key, store)) as Record<string, TypesetCheck> | undefined) ?? {};
  await set(key, { ...prev, [volumeId]: { ...check, at: Date.now() } }, store);
}

export async function loadTypesetChecks(projectId: string): Promise<Record<string, TypesetCheck>> {
  if (!store) return {};
  try {
    const v = (await get(TYPESET_CHECK + projectId, store)) as Record<string, unknown> | undefined;
    return Object.fromEntries(Object.entries(v ?? {}).filter((e): e is [string, TypesetCheck] => {
      const c = e[1] as Partial<TypesetCheck> | null;
      return !!c && typeof c.pages === 'number' && typeof c.errors === 'number' && typeof c.warnings === 'number';
    }));
  } catch {
    return {};
  }
}

// ---------- 書系範本 ----------
/** 書系範本，鍵為 series:<id>。內容是去掉書名、作者、書號與稿件的書稿。 */
const SERIES = 'series:';

export interface SeriesPreset {
  id: string;
  name: string;
  at: number;
  seed: Project;
}

export async function listSeries(): Promise<SeriesPreset[]> {
  if (!store) return [];
  const all = (await keys(store)).filter((k): k is string => typeof k === 'string' && k.startsWith(SERIES));
  const items = await Promise.all(all.map(async (key) => {
    const raw = (await get(key, store)) as { id?: unknown; name?: unknown; at?: unknown; seed?: unknown } | undefined;
    try {
      return [{ id: String(raw?.id ?? key.slice(SERIES.length)), name: typeof raw?.name === 'string' ? raw.name : '未命名書系', at: typeof raw?.at === 'number' ? raw.at : 0, seed: parseProject(raw?.seed) }];
    } catch {
      return [];
    }
  }));
  return items.flat().sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
}

export async function saveSeries(s: SeriesPreset): Promise<void> {
  if (!store) throw new Error('瀏覽器不支援本機儲存');
  await set(SERIES + s.id, s, store);
}

export async function deleteSeries(id: string): Promise<void> {
  if (!store) return;
  await del(SERIES + id, store);
}

// ---------- 圖片原檔 ----------
/** 匯入圖片時保存的原始檔（書稿裡存的是縮圖或過濾後版本），鍵為 imgorig:<SHA-256 指紋>，同一檔案只存一份。 */
const IMG_ORIGINAL = 'imgorig:';

export async function saveImageOriginal(hash: string, blob: Blob): Promise<void> {
  if (!store) return;
  try {
    if (await get(IMG_ORIGINAL + hash, store)) return;
    await set(IMG_ORIGINAL + hash, blob, store);
  } catch {
    // 空間不足時不影響匯入，只是沒有原檔可下載
  }
}

export async function loadImageOriginal(hash: string): Promise<Blob | null> {
  if (!store) return null;
  try {
    const v = await get(IMG_ORIGINAL + hash, store);
    return v instanceof Blob ? v : null;
  } catch {
    return null;
  }
}

// ---------- 自動備份資料夾 ----------
/** 使用者選的備份資料夾（FileSystemDirectoryHandle 可以直接存進 IndexedDB），鍵為 setting:backupDir。 */
const BACKUP_DIR = 'setting:backupDir';

export async function loadBackupDir<T>(): Promise<T | null> {
  if (!store) return null;
  try {
    return ((await get(BACKUP_DIR, store)) as T | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveBackupDir(handle: unknown): Promise<void> {
  if (!store) throw new Error('瀏覽器不支援本機儲存');
  if (handle === null) await del(BACKUP_DIR, store);
  else await set(BACKUP_DIR, handle, store);
}
