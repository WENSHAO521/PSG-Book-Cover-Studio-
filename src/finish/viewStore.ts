import { create } from 'zustand';
import type { FinishProcess } from '../core/types';
import type { FinishElement } from './elements';
import { DEFAULT_MOCKUP } from './mockup';
import type { MockupOptions } from './mockup';

/**
 * 畫布的工藝預覽模式（不存入書稿）：
 *   design 設計原稿：不加任何模擬效果；
 *   effect 工藝效果：材質與凹凸的螢幕模擬；
 *   plate  加工分版：只顯示所選工藝的加工遮罩（與輸出的分版相同）；
 *   mockup 成品樣張：把封面做成立體書本的示意（含工藝效果、紙張質感與書頁），不是印刷打樣。
 * 與「輔助線」無關：輔助線只負責裁切、出血、折線、安全區與加工範圍的虛線提示。
 */
export type FinishView = 'design' | 'effect' | 'plate' | 'mockup';

interface FinishViewState {
  view: FinishView;
  plate: FinishProcess;
  setView: (v: FinishView) => void;
  setPlate: (p: FinishProcess) => void;
  /** 畫布上目前可加工的元素（由畫布讀出，供工藝面板列出實際存在的元素） */
  elements: FinishElement[];
  setElements: (els: FinishElement[]) => void;
  /** 成品樣張的場景、紙張與背景（光源沿用特殊工藝設定） */
  mockup: MockupOptions;
  setMockup: (m: Partial<MockupOptions>) => void;
  /** 成品樣張改用「立體翻頁」（可旋轉、可翻內頁）；false 為固定場景 */
  stage: boolean;
  setStage: (on: boolean) => void;
}

const same = (a: FinishElement[], b: FinishElement[]) => a.length === b.length && a.every((x, i) => x.key === b[i]!.key && x.hidden === b[i]!.hidden && x.label === b[i]!.label);

export const useFinishView = create<FinishViewState>((set, get) => ({
  view: 'design',
  plate: 'gold',
  setView: (view) => set({ view }),
  setPlate: (plate) => set({ plate }),
  elements: [],
  setElements: (elements) => { if (!same(get().elements, elements)) set({ elements }); },
  mockup: { scene: DEFAULT_MOCKUP.scene, paper: DEFAULT_MOCKUP.paper, backdrop: DEFAULT_MOCKUP.backdrop },
  setMockup: (m) => set({ mockup: { ...get().mockup, ...m } }),
  stage: false,
  setStage: (stage) => set({ stage }),
}));
