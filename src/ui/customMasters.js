import { create } from 'zustand';
import { cleanEdit } from '../cover/engine/edits';
import { coverMaster, upgradeMasterId } from '../template/masters';
const KEY = 'qjyw.coverCustom';
const HEX = /^#[0-9a-f]{6}$/i;
const PAL = ['paper', 'ink', 'text', 'accent', 'band', 'price'];
export function cleanCustom(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const r = raw;
    const raw0 = typeof r.base === 'string' ? r.base : '';
    const base = upgradeMasterId(raw0) ?? raw0;
    const m = coverMaster(base);
    if (!m || m.renderer !== 'engine' || m.templateId || m.status !== 'active')
        return null;
    const pal = (r.palette ?? {});
    if (!PAL.every((k) => typeof pal[k] === 'string' && HEX.test(pal[k])))
        return null;
    const edits = {};
    for (const [k, v] of Object.entries((r.edits ?? {}))) {
        const e = cleanEdit(v);
        if (e && /^(front|back|spine|frontFlap|backFlap)\./.test(k))
            edits[k] = e;
    }
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 40) : '';
    return {
        id: typeof r.id === 'string' && r.id ? r.id : Math.random().toString(36).slice(2),
        name: name || m.name.zh + '（自訂）',
        base,
        palette: Object.fromEntries(PAL.map((k) => [k, pal[k]])),
        edits,
        noArt: r.noArt === true,
        at: typeof r.at === 'number' ? r.at : Date.now(),
    };
}
function load() {
    try {
        const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
        return (Array.isArray(v) ? v : []).map(cleanCustom).filter((x) => !!x);
    }
    catch {
        return [];
    }
}
function save(list) {
    try {
        localStorage.setItem(KEY, JSON.stringify(list));
    }
    catch {
        // 存不了只影響下次開啟
    }
}
export const useCustomMasters = create((set, get) => ({
    list: load(),
    add: (m) => {
        const prev = get().list.find((x) => x.name === m.name.trim());
        const c = cleanCustom({ ...m, id: prev?.id, at: Date.now() });
        if (!c)
            return null;
        const list = [c, ...get().list.filter((x) => x.id !== c.id)];
        set({ list });
        save(list);
        return c;
    },
    remove: (id) => {
        const list = get().list.filter((x) => x.id !== id);
        set({ list });
        save(list);
    },
}));
