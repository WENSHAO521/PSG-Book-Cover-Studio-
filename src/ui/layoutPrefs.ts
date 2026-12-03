import { createContext, useContext } from 'react';
import { create } from 'zustand';
import type { Workspace } from './route';
import { WORKSPACES } from './route';

const KEY = 'qjyw.layout';
export const PANEL_MIN = 280;
export const PANEL_MAX = 640;
type Widths = Partial<Record<Workspace, number | null>>;
interface Saved { panelW: number | null; workspaceWidths: Widths; coverCheckOpen: boolean; navCompact: boolean }

/** 寬度 64rem 以下時印前檢查會擠到畫布下方，沒存過偏好就預設收起（頂欄「N 項提醒」可展開）。 */
const narrowScreen = () => { try { return window.matchMedia('(max-width: 64rem)').matches; } catch { return false; } };

function widthOf(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.min(PANEL_MAX, Math.max(PANEL_MIN, value))) : null;
}

function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    const workspaceWidths: Widths = {};
    for (const ws of WORKSPACES) {
      if (v.workspaceWidths && Object.prototype.hasOwnProperty.call(v.workspaceWidths, ws)) workspaceWidths[ws] = widthOf(v.workspaceWidths[ws]);
    }
    return { panelW: widthOf(v.panelW), workspaceWidths, coverCheckOpen: typeof v.coverCheckOpen === 'boolean' ? v.coverCheckOpen : !narrowScreen(), navCompact: v.navCompact === true };
  } catch {
    return { panelW: null, workspaceWidths: {}, coverCheckOpen: !narrowScreen(), navCompact: false };
  }
}

export const WorkspaceLayoutContext = createContext<Workspace | null>(null);
interface LayoutPrefs extends Saved {
  /** 專注模式只影響畫面，不寫入出版資料。 */
  focus: boolean;
  toggleNavCompact: () => void;
  toggleCoverCheck: () => void;
  setPanelW: (w: number | null, ws?: Workspace | null, save?: boolean) => void;
  toggleFocus: () => void;
}

export const useLayoutPrefs = create<LayoutPrefs>((set, get) => {
  const persist = () => {
    const { panelW, workspaceWidths, coverCheckOpen, navCompact } = get();
    try { localStorage.setItem(KEY, JSON.stringify({ panelW, workspaceWidths, coverCheckOpen, navCompact })); } catch { /* 僅影響下次開啟。 */ }
  };
  return {
    ...load(),
    focus: false,
    toggleNavCompact: () => { set((s) => ({ navCompact: !s.navCompact })); persist(); },
    toggleCoverCheck: () => { set((s) => ({ coverCheckOpen: !s.coverCheckOpen })); persist(); },
    setPanelW: (w, ws, save = true) => {
      const width = widthOf(w);
      if (ws) {
        if (get().workspaceWidths[ws] !== width) set((s) => ({ workspaceWidths: { ...s.workspaceWidths, [ws]: width } }));
      } else if (get().panelW !== width) set({ panelW: width });
      if (save) persist();
    },
    toggleFocus: () => set((s) => ({ focus: !s.focus })),
  };
});

/** 未設定的工作區沿用舊版全局偏好；明確重置為 null 時使用該工作區預設。 */
export function useWorkspacePanelWidth() {
  const ws = useContext(WorkspaceLayoutContext);
  return useLayoutPrefs((s) => ws && Object.prototype.hasOwnProperty.call(s.workspaceWidths, ws) ? s.workspaceWidths[ws] ?? null : s.panelW);
}
