import { create } from 'zustand';

const KEY = 'qjyw.layout';
interface Saved { panelW: number | null; coverCheckOpen: boolean; navCompact: boolean }
function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    return { panelW: typeof v.panelW === 'number' && Number.isFinite(v.panelW) ? Math.round(Math.min(PANEL_MAX, Math.max(PANEL_MIN, v.panelW))) : null, coverCheckOpen: v.coverCheckOpen !== false, navCompact: v.navCompact === true };
  } catch {
    return { panelW: null, coverCheckOpen: true, navCompact: false };
  }
}

export const PANEL_MIN = 280;
export const PANEL_MAX = 640;

interface LayoutPrefs {
  /** 左側編輯面板寬度（像素）；null 用各工作區的預設寬度 */
  panelW: number | null;
  /** 專注模式：收起左右面板，只留畫布或書頁 */
  focus: boolean;
  coverCheckOpen: boolean;
  navCompact: boolean;
  toggleNavCompact: () => void;
  toggleCoverCheck: () => void;
  setPanelW: (w: number | null) => void;
  toggleFocus: () => void;
}

export const useLayoutPrefs = create<LayoutPrefs>((set, get) => ({
  ...load(),
  focus: false,
  toggleNavCompact: () => {
    const navCompact = !get().navCompact;
    set({ navCompact });
    persistLayout({ panelW: get().panelW, coverCheckOpen: get().coverCheckOpen, navCompact });
  },
  toggleCoverCheck: () => {
    const coverCheckOpen = !get().coverCheckOpen;
    set({ coverCheckOpen });
    persistLayout({ panelW: get().panelW, coverCheckOpen, navCompact: get().navCompact });
  },
  setPanelW: (w) => {
    const panelW = w === null ? null : Math.round(Math.min(PANEL_MAX, Math.max(PANEL_MIN, w)));
    set({ panelW });
    persistLayout({ panelW, coverCheckOpen: get().coverCheckOpen, navCompact: get().navCompact });
  },
  toggleFocus: () => set((s) => ({ focus: !s.focus })),
}));

function persistLayout(saved: Saved) {
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* 僅影響下次開啟。 */ }
}
