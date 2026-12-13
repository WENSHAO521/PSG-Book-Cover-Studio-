import { effectiveEditionRights } from '../core/colophon';
import type { Plate } from '../template/finishes';
import { produce, setAutoFreeze } from 'immer';
import { create } from 'zustand';
import { flushContinuousInputs } from './continuousInputs';
import type { OutputMode, Project } from '../core/types';
import { validatedTrimId } from '../core/trimSizes';

// 書稿可能帶著整本書的內文與圖片；用結構共享產生新版本，復原紀錄不必每一步都複製整份資料。
setAutoFreeze(false);

const HISTORY_LIMIT = 100;
/** 同一欄位在這段時間內的連續輸入合併成一步復原。 */
const COALESCE_MS = 800;

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface EditorState {
  project: Project | null;
  past: Project[];
  future: Project[];
  lastKey: string | null;
  lastAt: number;
  selected: string | null;
  saveState: SaveState;
  /** 儲存失敗的原因 */
  saveError: string;
  outputMode: OutputMode;
  /** 目前編輯的分冊 */
  volume: number;
  /** 輸出時要列印的分冊 */
  printVolumes: number[];
  guides: boolean;
  /** 專業編輯：畫布上點選、拖曳新母版的個別元素 */
  pro: boolean;
  setPro: (on: boolean) => void;
  /** 專業編輯選取中的元素鍵（例如 front.title） */
  element: string | null;
  setElement: (key: string | null) => void;
  /** 列印的是封面印張還是版權頁 */
  printKind: 'jacket' | 'colophon';
  setPrintKind: (k: 'jacket' | 'colophon') => void;
  /** 精裝帶護封時：輸出護封或書殼 */
  printPart: 'jacket' | 'case';
  setPrintPart: (k: 'jacket' | 'case') => void;
  /** 輸出特殊工藝版或刀模版；null 為彩色印刷版 */
  printPlate: Plate | null;
  setPrintPlate: (k: Plate | null) => void;
  /** 列印工藝效果模擬校樣（螢幕模擬，非交印文件） */
  printEffect: boolean;
  setPrintEffect: (on: boolean) => void;
  open: (p: Project) => void;
  close: () => void;
  edit: (key: string, recipe: (draft: Project) => void, options?: { coalesce?: boolean }) => void;
  /** 程式自動同步的資料（例如正文頁數寫入開本）：照樣存檔，但不進復原紀錄 */
  sync: (recipe: (draft: Project) => void) => void;
  undo: () => void;
  redo: () => void;
  select: (field: string | null) => void;
  setSaveState: (s: SaveState, error?: string) => void;
  setOutputMode: (m: OutputMode) => void;
  setGuides: (on: boolean) => void;
  setVolume: (i: number) => void;
  setPrintVolumes: (v: number[]) => void;
}

/** Compare the same derived identity used in the output, not just individual form fields. */
function applyProjectEdit(project: Project, recipe: (draft: Project) => void): Project {
  return produce(project, draft=>{
    recipe(draft);
    // 手動尺寸、正文母版與其他入口都不得留下尺寸已不一致的開本 ID。
    for (const { spec } of draft.volumes) {
      if (spec.trimPresetId !== undefined && !validatedTrimId(spec.trimPresetId, spec.trimWidth, spec.trimHeight)) {
        delete spec.trimPresetId;
      }
    }
    if (draft.content.colophon.rights.editionPdfConfirmed !== true) return;
    const before = project.content.colophon, after = draft.content.colophon;
    const a = effectiveEditionRights(project), b = effectiveEditionRights(draft);
    if (after.date !== before.date || after.jurisdiction !== before.jurisdiction ||
        after.rights.mode !== before.rights.mode || after.rights.legacyDisabled !== before.rights.legacyDisabled ||
        a.holder !== b.holder || a.year !== b.year) after.rights.editionPdfConfirmed = false;
  });
}

/**
 * 暫離編輯器（例如查看法律與授權中心）時保留這本書的編輯工作階段：
 * 回來時若書稿未在別處被改動，就沿用記憶體中的復原紀錄與目前分冊，不重新開啟。
 */
let parkedProject: string | null = null;
export function parkEditorSession(id: string) { parkedProject = id; }
export function takeParkedSession(id: string): boolean {
  const hit = parkedProject === id;
  parkedProject = null;
  return hit;
}

export const useEditor = create<EditorState>((set, get) => ({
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
  setElement: (element) => { if (get().element !== element) set({ element }); },
  printKind: 'jacket',
  setPrintKind: (printKind) => set({ printKind }),
  printPart: 'jacket',
  setPrintPart: (printPart) => set({ printPart }),
  printPlate: null,
  setPrintPlate: (printPlate) => set({ printPlate, printEffect: false }),
  printEffect: false,
  setPrintEffect: (printEffect) => set(printEffect ? { printEffect, printPlate: null } : { printEffect }),
  volume: 0,
  printVolumes: [0],
  open: (project) => set({ project, past: [], future: [], lastKey: null, selected: null, element: null, saveState: 'saved', volume: 0, printVolumes: [0] }),
  close: () => set({ project: null, past: [], future: [], selected: null }),
  edit: (key, recipe, options) => {
    flushContinuousInputs();
    const { project, past, lastKey, lastAt } = get();
    if (!project) return;
    const changed = applyProjectEdit(project, recipe);
    if (changed === project) return;
    const now = Date.now();
    const draft = { ...changed, updatedAt: now };
    const coalesce = options?.coalesce !== false && key === lastKey && now - lastAt < COALESCE_MS;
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
    if (!project) return;
    const changed = applyProjectEdit(project, recipe);
    if (changed === project) return;
    set({ project: { ...changed, updatedAt: Date.now() }, lastKey: null });
  },
  undo: () => {
    flushContinuousInputs();
    const { project, past, future } = get();
    const prev = past[past.length - 1];
    if (!project || !prev) return;
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future], lastKey: null, volume: Math.min(get().volume, prev.volumes.length - 1) });
  },
  redo: () => {
    flushContinuousInputs();
    const { project, past, future } = get();
    const next = future[0];
    if (!project || !next) return;
    set({ project: next, past: [...past, project], future: future.slice(1), lastKey: null, volume: Math.min(get().volume, next.volumes.length - 1) });
  },
  select: (selected) => { if (get().selected !== selected) set({ selected }); },
  setSaveState: (saveState, saveError = '') => { if (get().saveState !== saveState || get().saveError !== saveError) set({ saveState, saveError }); },
  setOutputMode: (outputMode) => set({ outputMode }),
  setGuides: (guides) => set({ guides }),
  setVolume: (volume) => { flushContinuousInputs(); set({ volume }); },
  setPrintVolumes: (printVolumes) => set({ printVolumes }),
}));
