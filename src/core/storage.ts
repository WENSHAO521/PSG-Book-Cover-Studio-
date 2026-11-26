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
