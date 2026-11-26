import { create } from 'zustand';
import type { OutputMode, Project } from '../core/types';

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
  outputMode: OutputMode;
  guides: boolean;
  open: (p: Project) => void;
  close: () => void;
  edit: (key: string, recipe: (draft: Project) => void) => void;
  undo: () => void;
  redo: () => void;
  select: (field: string | null) => void;
  setSaveState: (s: SaveState) => void;
  setOutputMode: (m: OutputMode) => void;
  setGuides: (on: boolean) => void;
}

export const useEditor = create<EditorState>((set, get) => ({
  project: null,
  past: [],
  future: [],
  lastKey: null,
  lastAt: 0,
  selected: null,
  saveState: 'idle',
  outputMode: 'print',
  guides: false,
  open: (project) => set({ project, past: [], future: [], lastKey: null, selected: null, saveState: 'saved' }),
  close: () => set({ project: null, past: [], future: [], selected: null }),
  edit: (key, recipe) => {
    const { project, past, lastKey, lastAt } = get();
    if (!project) return;
    const draft = structuredClone(project);
    recipe(draft);
    draft.updatedAt = Date.now();
    const now = Date.now();
    const coalesce = key === lastKey && now - lastAt < COALESCE_MS;
    set({
      project: draft,
      past: coalesce ? past : [...past, project].slice(-HISTORY_LIMIT),
      future: [],
      lastKey: key,
      lastAt: now,
    });
  },
  undo: () => {
    const { project, past, future } = get();
    const prev = past[past.length - 1];
    if (!project || !prev) return;
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future], lastKey: null });
  },
  redo: () => {
    const { project, past, future } = get();
    const next = future[0];
    if (!project || !next) return;
    set({ project: next, past: [...past, project], future: future.slice(1), lastKey: null });
  },
  select: (selected) => set({ selected }),
  setSaveState: (saveState) => set({ saveState }),
  setOutputMode: (outputMode) => set({ outputMode }),
  setGuides: (guides) => set({ guides }),
}));
