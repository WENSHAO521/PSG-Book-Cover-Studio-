import { useSyncExternalStore } from 'react';
import { AUTO_SUFFIX, autoBackupDay } from '../core/autoBackup';
import { readLibrary, serializeLibrary } from '../core/backup';
import { CloudSync, digest, syncChangedFields, type SyncIssue, type SyncResolution } from '../core/cloudSync';
import { parseProject } from '../core/project';
import { listProjects, listSeries, loadBackupDir, onSyncLocalWrite, parseRound, saveBackupDir, saveProject, saveSeries, saveSnapshot, saveSyncResource, syncLocal } from '../core/storage';
import { flushSave } from './saver';
import { useEditor } from './store';
import { parseRoute } from './route';
import { safeWrite, syncFiles, type SyncDirectory } from './syncFolder';

type Permission = 'granted' | 'prompt' | 'denied';
type Picker = (options: { id: string; mode: 'readwrite'; startIn: string }) => Promise<SyncDirectory>;
type Folder = { handle: SyncDirectory; scope: string; name?: string };
const folderName=(binding:Folder|null)=>binding ? (binding.name || binding.handle.name || '已選擇的資料夾（名稱不可用）') : null;
interface Version { key: string; revision: string; at?: number }

export interface AutoBackupState {
  supported: boolean;
  loaded: boolean;
  folder: string | null;
  permission: Permission | null;
  last: { at: number; file: string } | null;
  running: boolean;
  offline: boolean;
  error: string | null;
  issues: SyncIssue[];
  trash: Version[];
  pending: string[];
}

const picker = () => typeof window === 'undefined' ? undefined
  : (window as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker;

let folder: Folder | null = null;
let state: AutoBackupState = { supported: !!picker() && !!globalThis.crypto?.subtle && !!globalThis.navigator?.locks, loaded: false, folder: null, permission: null,
  last: null, running: false, offline: false, error: null, issues: [], trash: [], pending: [] };
let running: Promise<boolean> | null = null;
let engine: CloudSync | null = null;
let initialized: Promise<void> | null = null;
const listeners = new Set<() => void>();
const changed = new Set<() => void>();
const pending = new Map<string, symbol>();
const setState = (patch: Partial<AutoBackupState>) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
};

export const onCloudLibraryChange = (listener: () => void) => { changed.add(listener); return () => { changed.delete(listener); }; };
export function useAutoBackup(): AutoBackupState {
  return useSyncExternalStore((listener) => (listeners.add(listener), () => { listeners.delete(listener); }), () => state, () => state);
}

let deviceId: string | undefined;
function device() {
  if (deviceId) return deviceId;
  const key = 'psg:cloud-device';
  const old = localStorage.getItem(key);
  deviceId = old && /^[a-f0-9-]{36}$/.test(old) ? old : crypto.randomUUID();
  localStorage.setItem(key, deviceId);
  return deviceId;
}

async function permissionOf(handle: SyncDirectory, ask = false): Promise<Permission> {
  const options = { mode: 'readwrite' as const };
  try {
    const q = await handle.queryPermission?.(options) ?? 'granted';
    return q === 'granted' || !ask ? q : await handle.requestPermission?.(options) ?? 'denied';
  } catch { return 'denied'; }
}

export function initAutoBackup(): Promise<void> {
  return initialized ??= (async () => {
    const saved = await loadBackupDir<Folder | SyncDirectory>();
    if (saved && 'handle' in saved) folder = saved;
    else if (saved?.kind === 'directory') {
      folder = { handle: saved, scope: crypto.randomUUID(), name:saved.name };
      await saveBackupDir(folder);
    }
    let last: AutoBackupState['last'] = null;
    if (folder) {
      try { last = JSON.parse(localStorage.getItem('psg:cloud-last:' + folder.scope) ?? 'null'); } catch { /* optional display */ }
    }
    setState({ loaded: true, last, folder: folderName(folder), permission: folder ? await permissionOf(folder.handle) : null });
  })().catch(error=>{initialized=null;throw error;});
}

export const editorLock = (id: string) => 'psg:editor:' + id;

const asObject = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;

async function validate(key: string, value: unknown) {
  const i = key.indexOf(':');
  const kind = key.slice(0, i);
  const id = key.slice(i + 1);
  const raw = asObject(value);
  if (kind === 'imgorig' && value instanceof Blob && await digest(value) === id.toLowerCase()) return;
  if (kind === 'project' && raw?.id === id && parseProject(value).id === id) return;
  if (kind === 'series' && raw?.id === id && typeof raw.name === 'string' && Number.isFinite(raw.at) && parseProject(raw.seed)) return;
  if (kind === 'snap' && raw && Number.isFinite(raw.at) && typeof raw.label === 'string'
    && (!raw.round || parseRound(raw.round)) && id.startsWith(parseProject(raw.project).id + ':')) return;
  if (kind === 'font') {
    const { validateSyncFont } = await import('./customFontStore');
    if (await validateSyncFont(id, value)) return;
  }
  if (kind === 'icc') {
    const { validateSyncProfile } = await import('./icc');
    if (await validateSyncProfile(id, value)) return;
  }
  throw new Error('無法驗證同步資料 ' + key);
}

async function permitApply(key: string, run: () => Promise<boolean>) {
  if (!key.startsWith('project:')) return run();
  const id = key.slice('project:'.length);
  if (navigator.locks) return navigator.locks.request(editorLock(id), { ifAvailable: true }, (lock) => lock ? run() : false);
  const route = parseRoute(location.hash);
  return (route.view !== 'project' || route.id !== id) && await run();
}

async function migrateLegacy(h: SyncDirectory, sync: CloudSync) {
  const newest = new Map<string, { day: number; name: string }>();
  for await (const entry of h.values()) {
    if (entry.kind !== 'file') continue;
    const day = autoBackupDay(entry.name);
    if (day === null) continue;
    const device = /-([a-z0-9]{4})\.qjyw-library\.json$/.exec(entry.name)?.[1] ?? '';
    if ((newest.get(device)?.day ?? -Infinity) < day) newest.set(device, { day, name: entry.name });
  }
  const records = new Map<string, { value: unknown; at: number }[]>();
  const failed: string[] = [];
  for (const file of newest.values()) {
    let backup;
    try {
      backup = readLibrary(await (await (await h.getFileHandle(file.name)).getFile()).text(), { keepIds: true });
    } catch (e) {
      if (e instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(e.name)) throw e;
    }
    if (!backup) { failed.push(file.name); continue; }
    for (const [key, value] of [
      ...backup.projects.map((p) => ['project:' + p.id, p] as const),
      ...backup.series.map((s) => ['series:' + s.id, s] as const),
    ]) {
      records.set(key, [...records.get(key) ?? [], { value, at: backup.exportedAt }]);
    }
  }
  await sync.importLegacy(records);
  return failed;
}

const textOf = (e: unknown) => e instanceof Error ? e.message : String(e);
const withFolderLock = <T,>(run: () => Promise<T>) => navigator.locks ? navigator.locks.request('psg:cloud-sync', run) : run();

export function runAutoBackup({ always = false, resolution }: { always?: boolean; resolution?: SyncResolution } = {}): Promise<boolean> {
  if (running) return always || resolution ? running.then(() => runAutoBackup({ always, resolution })) : running;
  running = (async () => {
    await initAutoBackup();
    const run = async () => {
      const saved = await loadBackupDir<Folder>();
      if (saved?.scope !== folder?.scope) {
        folder = saved;
        engine = null;
        setState({ folder: folderName(saved), last: null, issues: [], trash: [] });
        if (resolution) return false;
      }
      const binding = folder;
      const permission = binding ? await permissionOf(binding.handle) : null;
      setState({ permission, offline: navigator.onLine === false });
      if (!binding || permission !== 'granted') return false;
      setState({ running: true });
      await flushSave();
      if (useEditor.getState().saveState === 'error') throw new Error('本機書稿尚未成功儲存，請先重試儲存');
      const sync = engine ??= new CloudSync(await syncFiles(binding.handle), syncLocal(binding.scope), device(), validate, permitApply);
      const migrated = 'psg:cloud-migrated:' + binding.scope;
      let migrationError: string | null = null;
      if (!localStorage.getItem(migrated)) {
        const failed = await migrateLegacy(binding.handle, sync);
        if (failed.length) migrationError = '部分舊備份無法讀取，原檔已保留：' + failed.join('、');
        else localStorage.setItem(migrated, '1');
      }
      const now = Date.now();
      const submitted = new Map(pending);
      const result = await sync.run(now, resolution);
      if (result.changed) {
        const { refreshSyncFonts } = await import('./customFontStore');
        await refreshSyncFonts();
        changed.forEach((listener) => listener());
      }
      if (always) {
        const name = '全景印務手動備份-' + new Date(now).toISOString().replace(/[:.]/g, '-') + '-' + device().slice(0, 8) + AUTO_SUFFIX;
        await safeWrite(binding.handle, name, serializeLibrary(await listProjects(), now, await listSeries()));
      }
      if (folder !== binding) return false;
      const last = result.issues.some((issue) => issue.kind !== 'conflict')
        ? state.last : { at: now, file: 'PSG Cloud Sync 2.0' };
      if (last) localStorage.setItem('psg:cloud-last:' + binding.scope, JSON.stringify(last));
      for (const [key, marker] of submitted) {
        if (pending.get(key) === marker && !result.issues.some((issue) => issue.key === key)) pending.delete(key);
      }
      setState({ last, issues: result.issues, trash: result.trash, pending: [...pending.keys()], error: migrationError });
      return !migrationError && !result.issues.some(issue=>issue.kind!=='conflict') && (!resolution || result.resolved);
    };
    return withFolderLock(run);
  })().catch((e: unknown) => {
    const permission = e instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(e.name) ? 'prompt' : state.permission;
    setState({ error: textOf(e), permission });
    return false;
  }).finally(() => { running = null; setState({ running: false }); });
  return running;
}

export async function chooseBackupFolder(): Promise<boolean> {
  const pick = picker();
  if (!pick) return false;
  let h: SyncDirectory;
  try { h = await pick.call(window, { id: 'qjyw-backup', mode: 'readwrite', startIn: 'documents' }); }
  catch (e) {
    if (!(e instanceof DOMException && e.name === 'AbortError')) setState({ error: textOf(e) });
    return false;
  }
  try {
    await initAutoBackup();
    if (running) await running;
    await withFolderLock(async () => {
      const current = await loadBackupDir<Folder>();
      const same = current && await h.isSameEntry?.(current.handle);
      const next = { handle: h, scope: same && current ? current.scope : crypto.randomUUID(), name:h.name || (same ? current?.name : undefined) };
      await saveBackupDir(next);
      folder = next;
      engine = null;
      setState({ folder: folderName(next), permission: await permissionOf(h), last: same ? state.last : null, error: null, issues: [], trash: [] });
    });
    return await runAutoBackup();
  } catch (e) { setState({ error: textOf(e) }); return false; }
}

export async function resumeAutoBackup(): Promise<void> {
  if (!state.loaded) await initAutoBackup();
  if (!folder) return;
  const permission = await permissionOf(folder.handle, true);
  setState({ permission });
  if (permission === 'granted') await runAutoBackup();
}

export async function stopAutoBackup(): Promise<void> {
  if (running) await running;
  await withFolderLock(async () => {
    await saveBackupDir(null);
    folder = engine = null;
    setState({ folder: null, permission: null, last: null, error: null, issues: [], trash: [] });
  });
}

export interface ConflictVersionDetails {
  revision: string;
  at: number;
  device: string;
  deleted: boolean;
  fields: string[];
  chapters?: number;
  volumes?: number;
  characters?: number;
  savedAt?: number;
  sameAsLocal: boolean;
}

export async function cloudConflictDetails(key: string, revisions: string[]): Promise<{ localPresent: boolean; localSavedAt?: number; versions: ConflictVersionDetails[] }> {
  if (!engine || !folder) throw new Error('請先連接同步資料夾');
  const sync = engine;
  const local = await syncLocal(folder.scope).read(key);
  const nodes = (await sync.graph()).get(key);
  const localRaw = asObject(local.value);
  const versions = await Promise.all(revisions.map(async (revision): Promise<ConflictVersionDetails> => {
    const entry = nodes?.get(revision);
    if (!entry) throw new Error('版本尚未下載完整，請重新同步');
    const value = await sync.readVersion(key, revision);
    const raw = asObject(value);
    const interior = asObject(raw?.interior);
    const chapters = Array.isArray(interior?.chapters) ? interior.chapters : undefined;
    const fields = local.value !== undefined && value !== undefined ? await syncChangedFields(local.value, value, key.startsWith('project:')) : ['record'];
    return {
      revision, at: entry.at, device: entry.device, deleted: entry.content === null, fields,
      sameAsLocal: local.value !== undefined && value !== undefined && fields.length === 0,
      ...(typeof raw?.updatedAt === 'number' ? { savedAt: raw.updatedAt } : {}),
      ...(chapters ? { chapters: chapters.length, characters: chapters.reduce((n: number, c: unknown) => {
        const md = asObject(c)?.md;
        return n + (typeof md === 'string' ? Array.from(md).length : 0);
      }, 0) } : {}),
      ...(Array.isArray(raw?.volumes) ? { volumes: raw.volumes.length } : {}),
    };
  }));
  return { localPresent: local.value !== undefined, ...(typeof localRaw?.updatedAt === 'number' ? { localSavedAt: localRaw.updatedAt } : {}), versions: versions.sort((a,b) => (b.savedAt ?? b.at) - (a.savedAt ?? a.at)) };
}

export async function cloudHistory(): Promise<Version[]> {
  if (!engine) return [];
  return [...await engine.graph()].flatMap(([key, nodes]) =>
    [...nodes].filter(([, entry]) => entry.content !== null).map(([revision, entry]) => ({ key, revision, at: entry.at })),
  ).sort((a, b) => b.at - a.at);
}
export const cloudCheckpoints = () => engine?.checkpoints() ?? Promise.resolve([]);

export async function restoreCloudCopy(key: string, revision: string): Promise<void> {
  if (!engine) throw new Error('請先連接同步資料夾');
  const value = await engine.readVersion(key, revision, true);
  if (value === undefined) throw new Error('這個版本是刪除紀錄');
  const raw = asObject(value)!;
  if (key.startsWith('project:')) {
    const p = parseProject(value, { keepId: false });
    p.name += '（同步復原）';
    await saveProject(p);
  } else if (key.startsWith('series:')) {
    await saveSeries({ id: crypto.randomUUID(), name: String(raw.name) + '（同步復原）', at: Date.now(), seed: parseProject(raw.seed) });
  } else if (key.startsWith('snap:')) {
    await saveSnapshot(parseProject(raw.project), String(raw.label) + '（同步復原）', parseRound(raw.round));
  } else if (folder) {
    if ((await syncLocal(folder.scope).read(key)).value !== undefined) throw new Error('本機已有同一資源，請先在衝突清單選擇版本');
    await saveSyncResource(key, value);
    if (key.startsWith('font:')) await (await import('./customFontStore')).refreshSyncFonts();
  }
  changed.forEach((listener) => listener());
  void runAutoBackup();
}

export interface BackupFile { name: string; at: number; size: number; auto: boolean }

export async function listBackupFiles(): Promise<BackupFile[]> {
  await initAutoBackup();
  // Serialize directory enumeration with sync/migration and folder replacement.
  // Never display a previous binding's files after a new folder has been chosen.
  return withFolderLock(async()=>{
    const binding=folder;
    if(!binding || await permissionOf(binding.handle)!=='granted')return [];
    const out:BackupFile[]=[];
    for await(const entry of binding.handle.values()){
      if(entry.kind!=='file'||!entry.name.endsWith(AUTO_SUFFIX))continue;
      const f=await entry.getFile();
      out.push({name:entry.name,at:f.lastModified,size:f.size,auto:autoBackupDay(entry.name)!==null});
    }
    return folder===binding?out.sort((a,b)=>b.at-a.at):[];
  });
}

export async function readBackupFile(name: string): Promise<string> {
  if (!folder) throw new Error('沒有備份資料夾');
  return (await (await folder.handle.getFileHandle(name)).getFile()).text();
}

let started = false;
export function startAutoBackup() {
  if (started || !state.supported) return;
  started = true;
  onSyncLocalWrite((key) => {
    pending.set(key, Symbol());
    if (folder) setState({ pending: [...pending.keys()] });
  });
  const sync = () => void runAutoBackup();
  sync();
  setInterval(sync, 30_000);
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
}
