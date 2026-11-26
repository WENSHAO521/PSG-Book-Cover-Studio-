import { parseProject } from './project';
import type { Project } from './types';

/** 書稿存在網站後端（Cloudflare D1），依 Cloudflare Access 的登入身分分開。 */

export class StorageError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { credentials: 'same-origin', ...init });
  } catch {
    throw new StorageError('連不上伺服器，請檢查網路。', 0);
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new StorageError(body.error ?? `伺服器錯誤（${res.status}）`, res.status);
  return body;
}

export async function listProjects(): Promise<Project[]> {
  const { projects } = await request<{ projects: unknown[] }>('/api/projects');
  return projects.flatMap((raw) => {
    try {
      return [parseProject(raw)];
    } catch {
      return [];
    }
  });
}

export async function loadProject(id: string): Promise<Project | null> {
  try {
    const { project } = await request<{ project: unknown }>(`/api/projects/${encodeURIComponent(id)}`);
    return parseProject(project);
  } catch (e) {
    if (e instanceof StorageError && e.status === 404) return null;
    throw e;
  }
}

export async function saveProject(p: Project): Promise<void> {
  await request(`/api/projects/${encodeURIComponent(p.id)}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(p),
  });
}

export async function deleteProject(id: string): Promise<void> {
  await request(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
