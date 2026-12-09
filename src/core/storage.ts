import { createStore, del, get, keys, set } from 'idb-keyval';
import { canonical, recordKey, type LocalRecord, type SyncLocal } from './cloudSync';
import { parseProject } from './project';
import type { Project } from './types';
import { parseSavedColophonPreset, type SavedColophonPreset } from './colophonPresets';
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
  await putSyncRecord(PREFIX + p.id, p);
}

export async function deleteProject(id: string): Promise<void> {
  if (!store) return;
  await deleteSyncRecord(PREFIX + id);
  await del(TYPESET + id, store);
  await del(TYPESET_CHECK + id, store);
}

// ---------- 書稿快照 ----------
/**
 * 快照：某個時間點的完整書稿，鍵為 snap:<書稿 id>:<時間>:<UUID>。舊鍵仍可讀取。
 * 校次（一校、二校…）也是快照，另帶各頁校樣文字（round），不受 30 份上限影響，只能手動刪。
 */
const SNAP = 'snap:';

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
  const key = `${SNAP}${p.id}:${at}:${crypto.randomUUID()}`;
  await putSyncRecord(key, round ? { at, label, project: p, round } : { at, label, project: p });
  return key;
}

/** 改校次名稱或備註（例如把「三校」改成「付印樣」）。 */
export async function updateRound(key: string, patch: Partial<Pick<ProofRound, 'name' | 'note'>>): Promise<void> {
  if (!store) return;
  const raw = (await get(key, store)) as { round?: unknown; label?: unknown } | undefined;
  const round = parseRound(raw?.round);
  if (!raw || !round) return;
  const next = { ...round, ...patch };
  await putSyncRecord(key, { ...raw, label: next.name, round: next });
}

export async function deleteSnapshot(key: string): Promise<void> {
  if (!store) return;
  await deleteSyncRecord(key);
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
  await putSyncRecord(SERIES + s.id, s);
}

export async function deleteSeries(id: string): Promise<void> {
  if (!store) return;
  await deleteSyncRecord(SERIES + id);
}

// ---------- 本機版權頁排印方案 ----------
// Reuse the existing IndexedDB store; separate from full series presets.
// Deliberately local-only until cloud-sync schema compatibility is designed.
const COLOPHON_PRESET = 'colophon-preset:';
export async function listColophonPresets(): Promise<SavedColophonPreset[]> {
  if (!store) throw new Error('瀏覽器不支援本機儲存');
  const all = (await keys(store)).filter((k): k is string => typeof k === 'string' && k.startsWith(COLOPHON_PRESET));
  const items = await Promise.all(all.map(async key => {
    const value = parseSavedColophonPreset(await get(key,store));
    return value && COLOPHON_PRESET + value.id === key ? [value] : [];
  }));
  return items.flat().sort((a,b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name,'zh-Hant'));
}
export async function saveColophonPreset(preset: SavedColophonPreset): Promise<void> {
  if (!store) throw new Error('瀏覽器不支援本機儲存');
  const parsed = parseSavedColophonPreset(preset);
  if (!parsed) throw new Error('排印方案資料無效');
  await set(COLOPHON_PRESET + parsed.id, parsed, store);
}
export async function deleteColophonPreset(id: string): Promise<void> {
  if (!store) throw new Error('瀏覽器不支援本機儲存');
  await del(COLOPHON_PRESET + id, store);
}

// ---------- 圖片原檔 ----------
/** 匯入圖片時保存的原始檔（書稿裡存的是縮圖或過濾後版本），鍵為 imgorig:<SHA-256 指紋>，同一檔案只存一份。 */
const IMG_ORIGINAL = 'imgorig:';

export async function saveImageOriginal(hash: string, blob: Blob): Promise<void> {
  if (!store) return;
  try {
    if (await get(IMG_ORIGINAL + hash, store)) return;
    await putSyncRecord(IMG_ORIGINAL + hash, blob);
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
  // A transient IndexedDB failure must not masquerade as an unbound folder.
  return ((await get(BACKUP_DIR, store)) as T | undefined) ?? null;
}

export async function saveBackupDir(handle: unknown): Promise<void> {
  if (!store) throw new Error('瀏覽器不支援本機儲存');
  if (handle === null) await del(BACKUP_DIR, store);
  else await set(BACKUP_DIR, handle, store);
}

// 同步只讀明確列入的資料類別。以單筆交易比對並提交資料及共同基準。
function transactionDone(t: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onabort = () => reject(t.error ?? new Error('本機儲存交易中斷'));
    t.onerror = () => reject(t.error ?? new Error('本機儲存交易失敗'));
  });
}

const deletedKey = (key: string) => 'sync-deleted:' + key;
const baseKey = (scope: string, key: string) => 'sync-base:' + scope + ':' + key;
const syncWrites = new Set<(key: string) => void>();
export function onSyncLocalWrite(listener: (key: string) => void) {
  syncWrites.add(listener);
  return () => { syncWrites.delete(listener); };
}

async function putSyncRecord(key: string, value: unknown) {
  if (!store) throw new Error('瀏覽器不支援本機儲存');
  await store('readwrite', (s) => {
    s.put(value, key);
    s.delete(deletedKey(key));
    return transactionDone(s.transaction);
  });
  syncWrites.forEach((listener) => listener(key));
}

async function deleteSyncRecord(key: string) {
  if (!store) return;
  await store('readwrite', (s) => {
    const request = s.get(key);
    request.onsuccess = () => {
      if (request.result === undefined) return;
      s.put(request.result, deletedKey(key));
      s.delete(key);
    };
    return transactionDone(s.transaction);
  });
  syncWrites.forEach((listener) => listener(key));
}

/** 同一 SHA-256 原圖只寫入一次，並保留原始 MIME 類型。 */
const localEqual = (a: unknown, b: unknown) => a instanceof Blob || b instanceof Blob
  ? a instanceof Blob && b instanceof Blob && a.size === b.size && a.type === b.type
  : canonical(a) === canonical(b);

export function syncLocal(scope: string): SyncLocal {
  return {
    async keys() {
      if (!store) throw new Error('瀏覽器不支援本機儲存');
      const all = await keys(store);
      const prefix = 'sync-base:' + scope + ':';
      return [...new Set(all.flatMap((key) => {
        if (typeof key !== 'string') return [];
        const raw = key.startsWith(prefix) ? key.slice(prefix.length)
          : key.startsWith('sync-deleted:') ? key.slice('sync-deleted:'.length) : key;
        return recordKey(raw) ? [raw] : [];
      }))];
    },
    async read(key) {
      if (!store) throw new Error('瀏覽器不支援本機儲存');
      const fields = [key, deletedKey(key), baseKey(scope, key)];
      const result: LocalRecord = {};
      await store('readonly', (s) => {
        const [value, deleted, base] = fields.map((k) => s.get(k));
        base!.onsuccess = () => Object.assign(result, { value: value!.result, deleted: deleted!.result, base: base!.result });
        return transactionDone(s.transaction);
      });
      return result;
    },
    async commit(key, before, base, update) {
      if (!store) throw new Error('瀏覽器不支援本機儲存');
      let applied = false;
      const tomb = deletedKey(key);
      const baseId = baseKey(scope, key);
      await store('readwrite', (s) => {
        const value = s.get(key);
        const deleted = s.get(tomb);
        const cursor = s.get(baseId);
        cursor.onsuccess = () => {
          if (!localEqual(value.result, before.value) || !localEqual(deleted.result, before.deleted)
            || !localEqual(cursor.result, before.base)) return;
          if (update) {
            if (update.value === undefined) {
              if (value.result !== undefined) s.put(value.result, tomb);
              else if (deleted.result === undefined) s.put(null, tomb);
              s.delete(key);
              if (key.startsWith(PREFIX)) {
                const id = key.slice(PREFIX.length);
                s.delete(TYPESET + id);
                s.delete(TYPESET_CHECK + id);
              }
            } else {
              s.put(update.value, key);
              s.delete(tomb);
            }
          }
          if (!localEqual(cursor.result, base)) s.put(base, baseId);
          applied = true;
        };
        return transactionDone(s.transaction);
      });
      return applied;
    },
  };
}

export const saveSyncResource = (key: string, value: unknown) => putSyncRecord(key, value);
export const removeSyncResource = (key: string) => deleteSyncRecord(key);
export async function listSyncResources<T>(prefix: 'font:' | 'icc:'): Promise<T[]> {
  if (!store) return [];
  const all = (await keys(store)).filter((key): key is string => typeof key === 'string' && key.startsWith(prefix));
  return (await Promise.all(all.map((key) => get<T>(key, store)))).filter((v) => v !== undefined);
}
