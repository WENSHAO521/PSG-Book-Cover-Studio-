import { create } from 'zustand';

const KEY = 'qjyw.layout';
interface Saved { panelW: number | null }
function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    return { panelW: typeof v.panelW === 'number' ? v.panelW : null };
  } catch {
    return { panelW: null };
  }
}

export const PANEL_MIN = 280;
export const PANEL_MAX = 640;

interface LayoutPrefs {
  /** 左側編輯面板寬度（像素）；null 用各工作區的預設寬度 */
  panelW: number | null;
  /** 專注模式：收起左右面板，只留畫布或書頁 */
  focus: boolean;
  setPanelW: (w: number | null) => void;
  toggleFocus: () => void;
}

export const useLayoutPrefs = create<LayoutPrefs>((set) => ({
  ...load(),
  focus: false,
  setPanelW: (w) => {
    const panelW = w === null ? null : Math.round(Math.min(PANEL_MAX, Math.max(PANEL_MIN, w)));
    set({ panelW });
    try {
      localStorage.setItem(KEY, JSON.stringify({ panelW }));
    } catch {
      // 存不了只影響下次開啟
    }
  },
  toggleFocus: () => set((s) => ({ focus: !s.focus })),
}));
