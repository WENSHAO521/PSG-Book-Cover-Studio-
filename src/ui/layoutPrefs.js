import { create } from 'zustand';
const KEY = 'qjyw.layout';
function load() {
    try {
        const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
        return { panelW: typeof v.panelW === 'number' ? v.panelW : null };
    }
    catch {
        return { panelW: null };
    }
}
export const PANEL_MIN = 280;
export const PANEL_MAX = 640;
export const useLayoutPrefs = create((set) => ({
    ...load(),
    focus: false,
    setPanelW: (w) => {
        const panelW = w === null ? null : Math.round(Math.min(PANEL_MAX, Math.max(PANEL_MIN, w)));
        set({ panelW });
        try {
            localStorage.setItem(KEY, JSON.stringify({ panelW }));
        }
        catch {
            // 存不了只影響下次開啟
        }
    },
    toggleFocus: () => set((s) => ({ focus: !s.focus })),
}));
