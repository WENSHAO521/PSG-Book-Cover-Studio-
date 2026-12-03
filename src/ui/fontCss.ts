import { useSyncExternalStore } from 'react';

/**
 * 字型樣式表（fonts.css）在首屏後非同步載入；載入前 document.fonts 沒有任何宣告，缺字檢查無從判斷。
 * main.tsx 載入完成後呼叫 markFontCssLoaded，依賴字型清單的檢查以 useFontCssLoaded 作為重算條件。
 */
let loaded = false;
const listeners = new Set<() => void>();

export function markFontCssLoaded() {
  loaded = true;
  for (const l of listeners) l();
}

/** 字型樣式表已載入（非 React 環境用）。 */
export const isFontCssLoaded = () => loaded;

export function useFontCssLoaded(): boolean {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => loaded,
    () => false,
  );
}

/** 字型清單：樣式表還沒載入時給空清單，缺字檢查就不執行（不會誤判為通過，因為載入後會重算）。 */
export function fontFaces(ready: boolean): Iterable<FontFace> {
  return ready && typeof document !== 'undefined' && document.fonts ? document.fonts : [];
}
