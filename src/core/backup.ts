import { parseProject, ProjectFileError, serializeProject } from './project';
import type { Project } from './types';

/** 整個書庫的備份檔（.qjyw-library.json）：一個檔案裡放所有書稿。 */
export const LIBRARY_APP = 'qjyw-library';
const DAY = 24 * 60 * 60 * 1000;
/** 有修改且離上次備份超過這麼久，就提醒下載備份。 */
export const BACKUP_INTERVAL = 7 * DAY;

export function serializeLibrary(projects: Project[], at = Date.now()): string {
  return JSON.stringify({ app: LIBRARY_APP, version: 1, exportedAt: at, projects: projects.map((p) => JSON.parse(serializeProject(p))) });
}

/** 讀入書庫備份；不是書庫備份時回傳 null（呼叫端改當單本專案檔處理）。 */
export function parseLibrary(raw: string): Project[] | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || (data as { app?: unknown }).app !== LIBRARY_APP) return null;
  const list = (data as { projects?: unknown }).projects;
  if (!Array.isArray(list)) throw new ProjectFileError('書庫備份檔已損壞。');
  return list.flatMap((item) => {
    try {
      return [parseProject(item, { keepId: false })];
    } catch {
      return [];
    }
  });
}

const KEY = 'qjyw:lastBackup';

export function lastBackupAt(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

export function markBackedUp(at = Date.now()) {
  try {
    localStorage.setItem(KEY, String(at));
  } catch {
    /* 私密模式等情況寫不進去，下次仍會提醒 */
  }
}

const PER_KEY = 'qjyw:backups';

/** 單本書下載專案檔的時間（書稿 id → 時間）。只代表那一本，不影響其他書的提醒。 */
export function projectBackups(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(PER_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === 'number')) : {};
  } catch {
    return {};
  }
}

export function markProjectBackedUp(id: string, at = Date.now()) {
  try {
    localStorage.setItem(PER_KEY, JSON.stringify({ ...projectBackups(), [id]: at }));
  } catch {
    /* 寫不進去時下次仍會提醒 */
  }
}

/**
 * 是否該提醒備份：有書稿在它最後一次備份（整庫或單本）之後改過，
 * 而且距那次備份（從沒備份過就從建立時算）已超過七天。
 */
export function backupOverdue(projects: Pick<Project, 'id' | 'createdAt' | 'updatedAt'>[], last: number, now = Date.now(), perProject: Record<string, number> = {}): boolean {
  return projects.some((p) => {
    const since = Math.max(last, perProject[p.id] ?? 0);
    return p.updatedAt > since && now - (since || p.createdAt) > BACKUP_INTERVAL;
  });
}

export const formatBytes = (n: number) =>
  n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

/** 儲存失敗時給使用者看的原因。 */
export function saveErrorText(e: unknown): string {
  const name = e instanceof DOMException || e instanceof Error ? e.name : '';
  if (name === 'QuotaExceededError') return '瀏覽器空間已滿，修改沒有存進去。請先下載專案檔，再到書庫刪除不用的書稿或快照。';
  if (name === 'InvalidStateError' || name === 'UnknownError') return '瀏覽器拒絕寫入（可能是私密瀏覽或磁碟問題）。請先下載專案檔備份。';
  return '無法儲存，請先下載專案檔備份。';
}

/** 書庫概況顯示的「上次備份」：今天、N 天前，或還沒有。 */
export function backupAgo(last: number | null | undefined, now: number): string {
  if (!last) return '還沒有';
  const days = Math.floor((now - last) / 86_400_000);
  return days <= 0 ? '今天' : `${days} 天前`;
}
