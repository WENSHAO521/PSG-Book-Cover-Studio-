import { useSyncExternalStore } from 'react';
import { AUTO_SUFFIX, autoBackupDue, autoBackupName, autoBackupsToPrune, librarySignature } from '../core/autoBackup';
import { serializeLibrary } from '../core/backup';
import { listProjects, listSeries, loadBackupDir, saveBackupDir } from '../core/storage';
import { flushSave } from './saver';

/**
 * 自動備份到使用者選的資料夾（File System Access API，Chrome／Edge）。
 * 資料夾若是 Google 雲端硬碟電腦版、Dropbox 或 OneDrive 的同步資料夾，備份就會自己上雲；
 * 網站不用登入任何雲端帳號，也不需要伺服器或 OAuth 金鑰。
 */

type Perm = 'granted' | 'prompt' | 'denied';
interface DirHandle {
  name: string;
  kind: 'directory';
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<Perm>;
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<Perm>;
  getFileHandle: (name: string, o?: { create?: boolean }) => Promise<FileHandle>;
  removeEntry: (name: string) => Promise<void>;
  values: () => AsyncIterable<FileHandle | { kind: 'directory'; name: string }>;
}
interface FileHandle {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<{ write: (d: string) => Promise<void>; close: () => Promise<void> }>;
}
type Picker = (o?: { id?: string; mode?: 'readwrite'; startIn?: string }) => Promise<DirHandle>;

export interface AutoBackupState {
  /** 瀏覽器能不能寫入資料夾（Chrome、Edge 可以；Safari、Firefox 不行） */
  supported: boolean;
  loaded: boolean;
  folder: string | null;
  permission: Perm | null;
  last: { at: number; sig: string; file: string } | null;
  running: boolean;
  error: string | null;
}

const LAST_KEY = 'qjyw:autoBackup';
const DEVICE_KEY = 'qjyw:backupDevice';

/** 這個瀏覽器的備份代號（4 碼），寫在檔名裡區分不同電腦。 */
function deviceTag(): string {
  try {
    let v = localStorage.getItem(DEVICE_KEY);
    if (!v || !/^[0-9a-z]{4}$/.test(v)) {
      v = Math.random().toString(36).slice(2, 6).padEnd(4, '0');
      localStorage.setItem(DEVICE_KEY, v);
    }
    return v;
  } catch {
    return '';
  }
}
const picker = (): Picker | undefined => (typeof window !== 'undefined' ? (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker : undefined);

function readLast(): AutoBackupState['last'] {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null') as AutoBackupState['last'];
    return v && typeof v.at === 'number' && typeof v.sig === 'string' ? v : null;
  } catch {
    return null;
  }
}

let handle: DirHandle | null = null;
let state: AutoBackupState = { supported: !!picker(), loaded: false, folder: null, permission: null, last: readLast(), running: false, error: null };
const listeners = new Set<() => void>();
const setState = (patch: Partial<AutoBackupState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export function useAutoBackup(): AutoBackupState {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => state, () => state);
}

async function permissionOf(h: DirHandle, ask: boolean): Promise<Perm> {
  try {
    const q = (await h.queryPermission?.({ mode: 'readwrite' })) ?? 'granted';
    if (q === 'granted' || !ask) return q;
    return (await h.requestPermission?.({ mode: 'readwrite' })) ?? 'denied';
  } catch {
    return 'denied';
  }
}

let initDone: Promise<void> | null = null;
/** 讀回上次選的資料夾。瀏覽器重開後權限可能要再按一次「繼續自動備份」。 */
export function initAutoBackup(): Promise<void> {
  initDone ??= (async () => {
    handle = await loadBackupDir<DirHandle>();
    setState({ loaded: true, folder: handle?.name ?? null, permission: handle ? await permissionOf(handle, false) : null });
  })();
  return initDone;
}

const errorText = (e: unknown): string => {
  const name = e instanceof DOMException || e instanceof Error ? e.name : '';
  if (name === 'NotFoundError') return '找不到備份資料夾，可能被移動、改名或刪除。請重新選擇資料夾。';
  if (name === 'NotAllowedError' || name === 'SecurityError') return '瀏覽器沒有允許寫入備份資料夾。請按「繼續自動備份」重新允許。';
  if (name === 'QuotaExceededError' || name === 'NoModificationAllowedError') return '備份資料夾寫不進去（磁碟已滿或檔案被鎖住）。';
  return '自動備份失敗，下次修改後會再試。';
};

let running: Promise<boolean> | null = null;
/** 寫一次備份。force：不管間隔，只要書庫跟上次寫出的不同就寫；always：一樣也寫（「立即備份」）。 */
export function runAutoBackup({ force = false, always = false } = {}): Promise<boolean> {
  if (running) return running;
  running = (async () => {
    await initAutoBackup();
    const h = handle;
    if (!h || state.permission !== 'granted') return false;
    try {
      await flushSave();
      const projects = await listProjects();
      if (!projects.length) return false;
      const series = await listSeries().catch(() => []);
      const sig = librarySignature(projects, series);
      const now = Date.now();
      if (!always && !autoBackupDue(sig, state.last, now, force)) return false;
      setState({ running: true });
      const file = autoBackupName(now, deviceTag());
      const fh = await h.getFileHandle(file, { create: true });
      const w = await fh.createWritable();
      await w.write(serializeLibrary(projects, now, series));
      await w.close();
      // 寫的途中換了資料夾：這次寫的是舊資料夾，不算新資料夾的備份
      if (handle !== h) { setState({ running: false }); return false; }
      const last = { at: now, sig, file };
      try { localStorage.setItem(LAST_KEY, JSON.stringify(last)); } catch { /* 下次照樣比對 */ }
      setState({ last, running: false, error: null });
      void prune(h);
      return true;
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      setState({ running: false, error: errorText(e), ...(name === 'NotAllowedError' || name === 'SecurityError' ? { permission: 'prompt' as Perm } : {}) });
      return false;
    }
  })().finally(() => { running = null; });
  return running;
}

async function prune(h: DirHandle) {
  try {
    const names: string[] = [];
    for await (const e of h.values()) if (e.kind === 'file') names.push(e.name);
    for (const n of autoBackupsToPrune(names)) await h.removeEntry(n).catch(() => undefined);
  } catch {
    /* 清不掉舊檔不影響備份 */
  }
}

/** 選資料夾（要在按鈕事件裡呼叫），選好立刻備份一次。回傳 false 表示使用者取消。 */
export async function chooseBackupFolder(): Promise<boolean> {
  const pick = picker();
  if (!pick) return false;
  let h: DirHandle;
  try {
    h = await pick({ id: 'qjyw-backup', mode: 'readwrite', startIn: 'documents' });
  } catch {
    return false;
  }
  await initAutoBackup();
  // 正在寫舊資料夾就先等它寫完，免得它的結果被當成新資料夾的備份
  if (running) await running;
  handle = h;
  await saveBackupDir(h).catch(() => undefined);
  const permission = await permissionOf(h, true);
  setState({ folder: h.name, permission, error: null, last: null });
  try { localStorage.removeItem(LAST_KEY); } catch { /* 無妨 */ }
  if (permission === 'granted') await runAutoBackup({ always: true });
  return true;
}

/** 瀏覽器重開後重新允許寫入（要在按鈕事件裡呼叫）。 */
export async function resumeAutoBackup(): Promise<void> {
  await initAutoBackup();
  if (!handle) return;
  const permission = await permissionOf(handle, true);
  setState({ permission, error: permission === 'granted' ? null : state.error });
  if (permission === 'granted') await runAutoBackup({ force: true });
}

export async function stopAutoBackup(): Promise<void> {
  handle = null;
  await saveBackupDir(null).catch(() => undefined);
  try { localStorage.removeItem(LAST_KEY); } catch { /* 無妨 */ }
  setState({ folder: null, permission: null, last: null, error: null });
}

export interface BackupFile { name: string; at: number; size: number; auto: boolean }

/** 備份資料夾裡所有書庫備份檔（自動的與手動下載放進去的），新的在前。 */
export async function listBackupFiles(): Promise<BackupFile[]> {
  await initAutoBackup();
  const h = handle;
  if (!h || state.permission !== 'granted') return [];
  const out: BackupFile[] = [];
  for await (const e of h.values()) {
    if (e.kind !== 'file' || !e.name.endsWith(AUTO_SUFFIX)) continue;
    const f = await (e as FileHandle).getFile();
    out.push({ name: e.name, at: f.lastModified, size: f.size, auto: e.name.startsWith('全景印務自動備份-') });
  }
  return out.sort((a, b) => b.at - a.at);
}

export async function readBackupFile(name: string): Promise<string> {
  if (!handle) throw new Error('沒有備份資料夾');
  return (await (await handle.getFileHandle(name)).getFile()).text();
}

const CHECK_EVERY = 60 * 1000;
let started = false;
/** 全站啟動一次：每分鐘看一次有沒有新修改；切走分頁或關閉前也補寫一次。 */
export function startAutoBackup() {
  if (started || typeof window === 'undefined' || !picker()) return;
  started = true;
  void initAutoBackup().then(() => runAutoBackup());
  setInterval(() => void runAutoBackup(), CHECK_EVERY);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void runAutoBackup({ force: true });
  });
}
