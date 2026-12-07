/** 從其他地方（例如校次對紅）要正文排版預覽捲到某一頁：先記下，預覽排好後取走。 */
let pending: { volume: number; index: number } | null = null;
export const PREVIEW_GOTO_EVENT = 'qjyw:preview-goto';

export function requestPreviewPage(volume: number, index: number) {
  pending = { volume, index };
  window.dispatchEvent(new Event(PREVIEW_GOTO_EVENT));
}

export function takePreviewPage(volume: number): number | null {
  if (!pending || pending.volume !== volume) return null;
  const i = pending.index;
  pending = null;
  return i;
}
