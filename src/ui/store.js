import { produce, setAutoFreeze } from 'immer';
import { create } from 'zustand';
import { flushContinuousInputs } from './continuousInputs';
// 書稿可能帶著整本書的內文與圖片；用結構共享產生新版本，復原紀錄不必每一步都複製整份資料。
setAutoFreeze(false);
const HISTORY_LIMIT = 100;
/** 同一欄位在這段時間內的連續輸入合併成一步復原。 */
const COALESCE_MS = 800;
export const useEditor = create((set, get) => ({
    project: null,
    past: [],
    future: [],
    lastKey: null,
    lastAt: 0,
    selected: null,
    saveState: 'idle',
    saveError: '',
    outputMode: 'print',
    guides: false,
    pro: false,
    setPro: (pro) => set(pro ? { pro } : { pro, element: null }),
    element: null,
    setElement: (element) => { if (get().element !== element)
        set({ element }); },
    printKind: 'jacket',
    setPrintKind: (printKind) => set({ printKind }),
    printPart: 'jacket',
    setPrintPart: (printPart) => set({ printPart }),
    printPlate: null,
    setPrintPlate: (printPlate) => set({ printPlate }),
    volume: 0,
    printVolumes: [0],
    open: (project) => set({ project, past: [], future: [], lastKey: null, selected: null, element: null, saveState: 'saved', volume: 0, printVolumes: [0] }),
    close: () => set({ project: null, past: [], future: [], selected: null }),
    edit: (key, recipe) => {
        flushContinuousInputs();
        const { project, past, lastKey, lastAt } = get();
        if (!project)
            return;
        const changed = produce(project, recipe);
        if (changed === project)
            return;
        const now = Date.now();
        const draft = { ...changed, updatedAt: now };
        const coalesce = key === lastKey && now - lastAt < COALESCE_MS;
        set({
            volume: Math.min(get().volume, draft.volumes.length - 1),
            project: draft,
            past: coalesce ? past : [...past, project].slice(-HISTORY_LIMIT),
            future: [],
            lastKey: key,
            lastAt: now,
        });
    },
    sync: (recipe) => {
        const { project } = get();
        if (!project)
            return;
        const changed = produce(project, recipe);
        if (changed === project)
            return;
        set({ project: { ...changed, updatedAt: Date.now() }, lastKey: null });
    },
    undo: () => {
        flushContinuousInputs();
        const { project, past, future } = get();
        const prev = past[past.length - 1];
        if (!project || !prev)
            return;
        set({ project: prev, past: past.slice(0, -1), future: [project, ...future], lastKey: null, volume: Math.min(get().volume, prev.volumes.length - 1) });
    },
    redo: () => {
        flushContinuousInputs();
        const { project, past, future } = get();
        const next = future[0];
        if (!project || !next)
            return;
        set({ project: next, past: [...past, project], future: future.slice(1), lastKey: null, volume: Math.min(get().volume, next.volumes.length - 1) });
    },
    select: (selected) => { if (get().selected !== selected)
        set({ selected }); },
    setSaveState: (saveState, saveError = '') => { if (get().saveState !== saveState || get().saveError !== saveError)
        set({ saveState, saveError }); },
    setOutputMode: (outputMode) => set({ outputMode }),
    setGuides: (guides) => set({ guides }),
    setVolume: (volume) => { flushContinuousInputs(); set({ volume }); },
    setPrintVolumes: (printVolumes) => set({ printVolumes }),
}));
