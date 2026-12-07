import type { Project } from './types';

/**
 * 自動備份：把整個書庫定時寫進使用者選的資料夾（可以是 Google 雲端硬碟、Dropbox、OneDrive 的同步資料夾）。
 * 每天一個檔，同一天內覆寫；保留最近 KEEP_DAYS 天，更早的自動刪掉。這裡只放不碰瀏覽器的規則，方便測試。
 */
export const AUTO_PREFIX = '全景印務自動備份-';
export const AUTO_SUFFIX = '.qjyw-library.json';
/** 有修改時，兩次自動備份至少隔這麼久，避免每打一個字就寫一次雲端硬碟。 */
export const AUTO_GAP = 10 * 60 * 1000;
export const KEEP_DAYS = 14;

const pad = (n: number) => String(n).padStart(2, '0');
const dayStamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;

/**
 * 檔名帶這台電腦（這個瀏覽器）的代號：兩台電腦選同一個雲端資料夾時各寫各的，
 * 新電腦剛開始用時也不會蓋掉舊電腦當天的備份。
 */
export function autoBackupName(at: number, device = ''): string {
  return `${AUTO_PREFIX}${dayStamp(new Date(at))}${device ? `-${device}` : ''}${AUTO_SUFFIX}`;
}

/** 自動備份檔的日期（當地午夜）；不是自動備份檔回傳 null。 */
export function autoBackupDay(name: string): number | null {
  if (!name.startsWith(AUTO_PREFIX) || !name.endsWith(AUTO_SUFFIX)) return null;
  const m = /^(\d{4})(\d{2})(\d{2})(?:-[0-9a-z]{1,12})?$/.exec(name.slice(AUTO_PREFIX.length, -AUTO_SUFFIX.length));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) || dayStamp(d) !== m.slice(1, 4).join('') ? null : d.getTime();
}

/** 要刪的舊自動備份：只看本程式產生的檔名，留最近 keep 天（每台電腦各一份）；使用者自己放的檔不動。 */
export function autoBackupsToPrune(names: string[], keep = KEEP_DAYS): string[] {
  const dated = names
    .map((name) => ({ name, day: autoBackupDay(name) }))
    .filter((x): x is { name: string; day: number } => x.day !== null);
  const days = [...new Set(dated.map((x) => x.day))].sort((a, b) => b - a);
  const cutoff = days[Math.max(1, keep) - 1];
  return cutoff === undefined ? [] : dated.filter((x) => x.day < cutoff).map((x) => x.name);
}

/** 書庫指紋：書稿與書系範本的 id 與最後修改時間。刪、加、改都會讓它變。 */
export function librarySignature(projects: Pick<Project, 'id' | 'updatedAt'>[], series: { id: string; at: number }[] = []): string {
  const books = projects.map((p) => `${p.id}@${p.updatedAt}`).sort().join('|');
  return series.length ? `${books}#${series.map((s) => `${s.id}@${s.at}`).sort().join('|')}` : books;
}

/**
 * 該不該自動備份：書庫跟上次寫出的不同，而且離上次寫出已超過 AUTO_GAP。
 * force（離開頁面、按「立即備份」）時只要有不同就寫。空書庫不寫，免得蓋掉有內容的備份。
 */
export function autoBackupDue(sig: string, last: { sig: string; at: number } | null, now: number, force = false): boolean {
  if (!sig) return false;
  if (last && last.sig === sig) return false;
  return force || !last || now - last.at >= AUTO_GAP;
}

/** 狀態列文字：「剛剛」「N 分鐘前」「N 小時前」「N 天前」。 */
export function agoText(at: number, now: number): string {
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return '剛剛';
  if (min < 60) return `${min} 分鐘前`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} 小時前`;
  return `${Math.floor(h / 24)} 天前`;
}
