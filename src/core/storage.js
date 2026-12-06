import { createStore, del, get, keys, set } from 'idb-keyval';
import { parseProject } from './project';
/** 書庫存在瀏覽器 IndexedDB。每本書一筆，鍵為 project:<id>。 */
const store = typeof indexedDB !== 'undefined' ? createStore('psg-book-cover-studio', 'projects') : undefined;
const PREFIX = 'project:';
export const storageAvailable = () => store !== undefined;
export async function listProjects() {
    if (!store)
        return [];
    const all = (await keys(store)).filter((k) => typeof k === 'string' && k.startsWith(PREFIX));
    const items = await Promise.all(all.map((k) => get(k, store)));
    return items
        .flatMap((raw) => {
        try {
            return [parseProject(raw)];
        }
        catch {
            return [];
        }
    })
        .sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function loadProject(id) {
    if (!store)
        return null;
    const raw = await get(PREFIX + id, store);
    return raw ? parseProject(raw) : null;
}
export async function saveProject(p) {
    if (!store)
        throw new Error('瀏覽器不支援本機儲存');
    await set(PREFIX + p.id, p, store);
}
export async function deleteProject(id) {
    if (!store)
        return;
    await del(PREFIX + id, store);
    await del(TYPESET + id, store);
    await del(TYPESET_CHECK + id, store);
}
// ---------- 書稿快照 ----------
/** 快照：某個時間點的完整書稿，鍵為 snap:<書稿 id>:<時間>。每本書最多保留 30 份。 */
const SNAP = 'snap:';
const SNAP_LIMIT = 30;
export async function listSnapshots(projectId) {
    if (!store)
        return [];
    const prefix = `${SNAP}${projectId}:`;
    const all = (await keys(store)).filter((k) => typeof k === 'string' && k.startsWith(prefix));
    const items = await Promise.all(all.map(async (key) => {
        const raw = (await get(key, store));
        try {
            return [{ key, at: typeof raw?.at === 'number' ? raw.at : 0, label: typeof raw?.label === 'string' ? raw.label : '', project: parseProject(raw?.project) }];
        }
        catch {
            return [];
        }
    }));
    return items.flat().sort((a, b) => b.at - a.at);
}
export async function saveSnapshot(p, label) {
    if (!store)
        throw new Error('瀏覽器不支援本機儲存');
    const at = Date.now();
    await set(`${SNAP}${p.id}:${at}`, { at, label, project: p }, store);
    const existing = await listSnapshots(p.id);
    await Promise.all(existing.slice(SNAP_LIMIT).map((s) => del(s.key, store)));
}
export async function deleteSnapshot(key) {
    if (!store)
        return;
    await del(key, store);
}
export async function deleteSnapshotsOf(projectId) {
    const all = await listSnapshots(projectId);
    await Promise.all(all.map((s) => deleteSnapshot(s.key)));
}
/** 請瀏覽器把書庫標為「持久」，空間不足時不會自動清掉。Chrome 依使用情況自動核准，Firefox 會詢問。 */
export async function requestPersistence() {
    const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (!s?.persist || !s.persisted)
        return 'unsupported';
    try {
        if (await s.persisted())
            return 'persisted';
        return (await s.persist()) ? 'persisted' : 'best-effort';
    }
    catch {
        return 'best-effort';
    }
}
export async function storageUsage() {
    const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (!s?.estimate)
        return null;
    try {
        const { usage = 0, quota = 0 } = await s.estimate();
        return { usage, quota };
    }
    catch {
        return null;
    }
}
// ---------- 內文實際排出的頁數 ----------
/** 內文排版完成時記下各冊頁數（不寫進書稿，不進復原紀錄），封面印前檢查用來核對書脊。鍵為 typeset:<書稿 id>。 */
const TYPESET = 'typeset:';
export async function saveTypesetPages(projectId, volumeId, pages) {
    if (!store)
        return;
    const key = TYPESET + projectId;
    const prev = (await get(key, store)) ?? {};
    if (prev[volumeId] === pages)
        return;
    await set(key, { ...prev, [volumeId]: pages }, store);
}
export async function loadTypesetPages(projectId) {
    if (!store)
        return {};
    try {
        const v = (await get(TYPESET + projectId, store));
        return Object.fromEntries(Object.entries(v ?? {}).filter((e) => typeof e[1] === 'number'));
    }
    catch {
        return {};
    }
}
const TYPESET_CHECK = 'typesetcheck:';
export async function saveTypesetCheck(projectId, volumeId, check) {
    if (!store)
        return;
    const key = TYPESET_CHECK + projectId;
    const prev = (await get(key, store)) ?? {};
    await set(key, { ...prev, [volumeId]: { ...check, at: Date.now() } }, store);
}
export async function loadTypesetChecks(projectId) {
    if (!store)
        return {};
    try {
        const v = (await get(TYPESET_CHECK + projectId, store));
        return Object.fromEntries(Object.entries(v ?? {}).filter((e) => {
            const c = e[1];
            return !!c && typeof c.pages === 'number' && typeof c.errors === 'number' && typeof c.warnings === 'number';
        }));
    }
    catch {
        return {};
    }
}
// ---------- 書系範本 ----------
/** 書系範本，鍵為 series:<id>。內容是去掉書名、作者、書號與稿件的書稿。 */
const SERIES = 'series:';
export async function listSeries() {
    if (!store)
        return [];
    const all = (await keys(store)).filter((k) => typeof k === 'string' && k.startsWith(SERIES));
    const items = await Promise.all(all.map(async (key) => {
        const raw = (await get(key, store));
        try {
            return [{ id: String(raw?.id ?? key.slice(SERIES.length)), name: typeof raw?.name === 'string' ? raw.name : '未命名書系', at: typeof raw?.at === 'number' ? raw.at : 0, seed: parseProject(raw?.seed) }];
        }
        catch {
            return [];
        }
    }));
    return items.flat().sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
}
export async function saveSeries(s) {
    if (!store)
        throw new Error('瀏覽器不支援本機儲存');
    await set(SERIES + s.id, s, store);
}
export async function deleteSeries(id) {
    if (!store)
        return;
    await del(SERIES + id, store);
}
