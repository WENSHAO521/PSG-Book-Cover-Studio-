import type { SyncFiles } from '../core/cloudSync';

export interface SyncFileHandle {
  kind: 'file';
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: Blob | string): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }>;
}

export interface SyncDirectory {
  name: string;
  kind: 'directory';
  queryPermission?(options: { mode: 'readwrite' }): Promise<'granted' | 'prompt' | 'denied'>;
  requestPermission?(options: { mode: 'readwrite' }): Promise<'granted' | 'prompt' | 'denied'>;
  isSameEntry?(other: SyncDirectory): Promise<boolean>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<SyncDirectory>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<SyncFileHandle>;
  removeEntry(name: string): Promise<void>;
  values(): AsyncIterable<SyncFileHandle | { kind: 'directory'; name: string }>;
}

export async function safeWrite(dir: SyncDirectory, name: string, data: Blob | string): Promise<void> {
  const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
  try {
    await writable.write(data);
    await writable.close();
  } catch (e) {
    await writable.abort?.().catch(() => undefined);
    throw e;
  }
}

const missing = (e: unknown) => e instanceof DOMException && e.name === 'NotFoundError';

export async function syncFiles(root: SyncDirectory): Promise<SyncFiles> {
  const dir = await root.getDirectoryHandle('PSG Cloud Sync 2.0', { create: true });
  const areas = new Map<string, Promise<SyncDirectory>>();
  const area = (name: string) => {
    const existing = areas.get(name);
    if (existing) return existing;
    const next = dir.getDirectoryHandle(name, { create: true });
    areas.set(name, next);
    return next;
  };
  return {
    async names(name) {
      const list: string[] = [];
      for await (const entry of (await area(name)).values()) if (entry.kind === 'file') list.push(entry.name);
      return list;
    },
    async read(name, file) {
      try { return await (await (await area(name)).getFileHandle(file)).getFile(); }
      catch (e) { if (!missing(e)) throw e; }
      return undefined;
    },
    async write(name, file, data) { await safeWrite(await area(name), file, data); },
    async remove(name, file) {
      try { await (await area(name)).removeEntry(file); }
      catch (e) { if (!missing(e)) throw e; }
    },
  };
}
