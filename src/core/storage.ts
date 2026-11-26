import { createStore, del, get, keys, set } from 'idb-keyval';
import { parseProject } from './project';
import type { Project } from './types';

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
}

// ---------- 書稿快照 ----------
/** 快照：某個時間點的完整書稿，鍵為 snap:<書稿 id>:<時間>。每本書最多保留 30 份。 */
const SNAP = 'snap:';
const SNAP_LIMIT = 30;

export interface Snapshot {
  key: string;
  at: number;
  label: string;
  project: Project;
}

export async function listSnapshots(projectId: string): Promise<Snapshot[]> {
  if (!store) return [];
  const prefix = `${SNAP}${projectId}:`;
  const all = (await keys(store)).filter((k): k is string => typeof k === 'string' && k.startsWith(prefix));
  const items = await Promise.all(
    all.map(async (key) => {
      const raw = (await get(key, store)) as { at?: unknown; label?: unknown; project?: unknown } | undefined;
      try {
        return [{ key, at: typeof raw?.at === 'number' ? raw.at : 0, label: typeof raw?.label === 'string' ? raw.label : '', project: parseProject(raw?.project) }];
      } catch {
        return [];
      }
    }),
  );
  return items.flat().sort((a, b) => b.at - a.at);
}

export async function saveSnapshot(p: Project, label: string): Promise<void> {
  if (!store) throw new Error('瀏覽器不支援本機儲存');
  const at = Date.now();
  await set(`${SNAP}${p.id}:${at}`, { at, label, project: p }, store);
  const existing = await listSnapshots(p.id);
  await Promise.all(existing.slice(SNAP_LIMIT).map((s) => del(s.key, store)));
}

export async function deleteSnapshot(key: string): Promise<void> {
  if (!store) return;
  await del(key, store);
}

export async function deleteSnapshotsOf(projectId: string): Promise<void> {
  const all = await listSnapshots(projectId);
  await Promise.all(all.map((s) => deleteSnapshot(s.key)));
}
